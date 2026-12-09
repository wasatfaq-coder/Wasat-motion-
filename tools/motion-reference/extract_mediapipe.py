#!/usr/bin/env python3
"""Offline MediaPipe Tasks CPU estimates from an authorized local video.

Coordinates are raw MediaPipe world XYZ estimates (meters), not calibrated
3D. Body origin is the hip midpoint; each hand uses its separate model
origin near its geometric center. Axes are preserved from each model in
the unmirrored camera view (no rig conversion or shared depth/origin is
implied). Image landmarks are used transiently for wrist association only.
"""
import argparse
from contextlib import ExitStack
from fractions import Fraction
import json
import math
from pathlib import Path
import sys
import tempfile

SCHEMA = "wasat.mediapipe-reference.v1"
BODY_IDS = range(11, 33)
WRISTS = {"L": 15, "R": 16}


def unit_score(value):
    return value is not None and math.isfinite(value) and 0 <= value <= 1


def xyz(landmark):
    values = (landmark.x, landmark.y, landmark.z)
    return list(values) if all(value is not None and math.isfinite(value) for value in values) else None


class FrameClock:
    """Use decoded PTS, preserving real gaps, including for VFR sources."""

    def __init__(self):
        self.origin = None
        self.last = -1

    def milliseconds(self, pts, time_base):
        if pts is None or time_base is None or time_base <= 0:
            raise ValueError("video frame has missing/invalid PTS; transcode to a clean local clip")
        absolute = Fraction(pts) * Fraction(time_base) * 1000
        if self.origin is None:
            self.origin = absolute
        # Both VIDEO tasks accept integer milliseconds. Do not invent times
        # to repair a duplicate or backward PTS.
        timestamp = round(absolute - self.origin)
        if timestamp <= self.last:
            raise ValueError("decoded timestamps are not strictly increasing at millisecond resolution")
        self.last = timestamp
        return timestamp


def body_landmarks(result):
    if len(result.pose_world_landmarks) != 1 or len(result.pose_landmarks) != 1:
        return None, None
    world, image = result.pose_world_landmarks[0], result.pose_landmarks[0]
    if len(world) != 33 or len(image) != 33:
        return None, None
    pose = {}
    for index in BODY_IDS:
        point = xyz(world[index])
        visibility = world[index].visibility
        if point is None or not unit_score(visibility):
            return None, None
        pose[str(index)] = [*point, visibility]
    return pose, image


def match_hands(result, pose, body_image, width, height, min_visibility, min_score):
    """Use anatomical pose wrist IDs, not camera-side or native class labels.

    Reject crossed/ambiguous wrists and overlapping/duplicate hand detections
    instead of assigning by index or hiding low-confidence hands.
    """
    if result is None or pose is None or body_image is None:
        return {}
    longest = max(width, height)
    wrist_candidates = {}
    for side, index in WRISTS.items():
        wrist = body_image[index]
        if (pose[str(index)][3] >= min_visibility and unit_score(wrist.visibility)
                and wrist.visibility >= min_visibility and xyz(wrist) is not None
                and 0 <= wrist.x <= 1 and 0 <= wrist.y <= 1):
            wrist_candidates[side] = wrist
    by_side = {}
    for image, world, categories in zip(result.hand_landmarks, result.hand_world_landmarks, result.handedness):
        if len(image) != 21 or len(world) != 21 or not categories:
            continue
        score = categories[0].score  # classifier score, not proof of contact/visibility
        points = [xyz(point) for point in world]
        hand_wrist = image[0]
        if not unit_score(score) or score < min_score or None in points or xyz(hand_wrist) is None:
            continue
        if not (0 <= hand_wrist.x <= 1 and 0 <= hand_wrist.y <= 1):
            continue
        distances = sorted((math.hypot((hand_wrist.x - wrist.x) * width / longest,
                                     (hand_wrist.y - wrist.y) * height / longest), side)
                           for side, wrist in wrist_candidates.items())
        if not distances or distances[0][0] > .10:
            continue
        if len(distances) > 1 and distances[1][0] - distances[0][0] < .025:
            continue
        side = distances[0][1]
        by_side.setdefault(side, []).append({"score": score, "points": points})
    return {side: candidates[0] for side, candidates in by_side.items() if len(candidates) == 1}


def deny_external_io(*_args):
    raise OSError("external streams and references are disabled")


def extract(clip, pose_model, hand_model, mirrored, min_visibility, min_hand_score):
    try:
        import av
        import mediapipe as mp
        import numpy as np
    except ImportError as exc:
        raise ValueError("install the optional requirements.txt in a local Python environment") from exc

    base, vision = mp.tasks.BaseOptions, mp.tasks.vision
    mode = vision.RunningMode.VIDEO
    frames = []
    clock = FrameClock()
    with ExitStack() as stack:
        pose_task = stack.enter_context(vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
            base_options=base(model_asset_path=str(pose_model), delegate=base.Delegate.CPU),
            running_mode=mode, num_poses=1, output_segmentation_masks=False,
        )))
        hand_task = stack.enter_context(vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=base(model_asset_path=str(hand_model), delegate=base.Delegate.CPU),
            running_mode=mode, num_hands=2,
        ))) if hand_model else None
        file = stack.enter_context(clip.open("rb"))
        container = stack.enter_context(av.open(file, io_open=deny_external_io, options={
            "protocol_whitelist": "file",
            "format_whitelist": "mov,matroska,webm,avi",
        }))
        if len(container.streams.video) != 1:
            raise ValueError("expected exactly one local video stream")
        for frame in container.decode(video=0):
            if frame.rotation:
                raise ValueError("bake video rotation into the pixels before extracting")
            t_ms = clock.milliseconds(frame.pts, frame.time_base)
            rgb = frame.to_ndarray(format="rgb24")
            if mirrored:
                rgb = rgb[:, ::-1, :]  # correct pixels before detection; never guess sides or flip XYZ
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
            pose, body_image = body_landmarks(pose_task.detect_for_video(image, t_ms))
            hand_result = hand_task.detect_for_video(image, t_ms) if hand_task else None
            hands = match_hands(hand_result, pose, body_image, frame.width, frame.height,
                                min_visibility, min_hand_score)
            frames.append({"tMs": t_ms, "pose": pose, "hands": hands})
    if not frames or not any(frame["pose"] is not None for frame in frames):
        raise ValueError("no usable body observation in this clip")
    return {"schema": SCHEMA, "frames": frames}


def local_file(parser, path, model=False):
    if not path.is_file() or (model and path.suffix.lower() != ".task"):
        parser.error("provide a readable local .task model file" if model else "provide a readable local video file")
    return path.resolve()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("clip", type=Path, help="local single-subject video (MP4/MOV/MKV/WebM/AVI); obtain consent")
    parser.add_argument("--pose-model", type=Path, required=True, help="caller-supplied local MediaPipe .task")
    parser.add_argument("--hand-model", type=Path, help="optional caller-supplied local MediaPipe .task")
    parser.add_argument("--output", type=Path, required=True, help="new .json file; never overwritten")
    parser.add_argument("--mirrored", action="store_true", help="unflip horizontally before inference only for footage stored mirrored")
    parser.add_argument("--min-visibility", type=float, default=.60, help="body-wrist visibility for accepting a hand")
    parser.add_argument("--min-hand-score", type=float, default=.65, help="handedness classifier-score floor")
    args = parser.parse_args(argv)
    clip = local_file(parser, args.clip)
    pose_model = local_file(parser, args.pose_model, model=True)
    hand_model = local_file(parser, args.hand_model, model=True) if args.hand_model else None
    output = args.output
    if output.suffix.lower() != ".json" or output.exists() or output.is_symlink() or not output.parent.is_dir():
        parser.error("--output must be a new .json file in an existing directory")
    if not all(unit_score(score) for score in [args.min_visibility, args.min_hand_score]):
        parser.error("confidence floors must be in [0,1]")

    temp_path = None
    try:
        report = extract(clip, pose_model, hand_model, args.mirrored, args.min_visibility, args.min_hand_score)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, delete=False) as out:
            temp_path = Path(out.name)
            json.dump(report, out, allow_nan=False, separators=(",", ":"))
            out.write("\n")
        # A same-directory hard link publishes atomically without overwriting.
        output.hardlink_to(temp_path)
    except (ValueError, RuntimeError, OSError) as exc:
        parser.exit(1, f"Extraction failed: {exc}\n")
    finally:
        if temp_path:
            temp_path.unlink(missing_ok=True)
    if hand_model and not any(frame["hands"] for frame in report["frames"]):
        print("No hand could be associated confidently with a visible body wrist; hand observations are empty.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
