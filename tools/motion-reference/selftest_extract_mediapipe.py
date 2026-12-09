"""Pure local contract tests; run real model inference separately with supplied .tasks."""
from fractions import Fraction
from types import SimpleNamespace
import unittest

from extract_mediapipe import FrameClock, body_landmarks, match_hands


def point(x=.3, y=.4, visibility=.9):
    return SimpleNamespace(x=x, y=y, z=.05, visibility=visibility)


class ExtractionContract(unittest.TestCase):
    def test_vfr_uses_real_presentation_gaps(self):
        clock = FrameClock()
        self.assertEqual([clock.milliseconds(pts, Fraction(1, 90000)) for pts in
                          [15120, 18120, 24120, 27120]], [0, 33, 100, 133])
        with self.assertRaisesRegex(ValueError, "strictly increasing"):
            clock.milliseconds(27120, Fraction(1, 90000))
        with self.assertRaisesRegex(ValueError, "PTS"):
            clock.milliseconds(None, Fraction(1, 90000))

    def test_face_coordinates_not_exported(self):
        world = [point() for _ in range(33)]
        world[0].x = 919
        result = SimpleNamespace(pose_world_landmarks=[world], pose_landmarks=[world])
        body, image = body_landmarks(result)
        self.assertEqual(set(body), {str(i) for i in range(11, 33)})
        self.assertNotIn(919, [value[0] for value in body.values()])
        self.assertEqual(len(image), 33)
        result.pose_world_landmarks = []
        self.assertEqual(body_landmarks(result), (None, None))

    def test_hands_observed_only_when_side_is_clear(self):
        body_image = [point() for _ in range(33)]
        body = {"15": [.3, .4, .05, .9], "16": [.7, .4, .05, .9]}
        body_image[16] = point(x=.7)
        hand = [point(x=.31)] * 21
        # A conflicting native handedness label is not used as body-relative truth.
        categories = [[SimpleNamespace(score=.92, category_name="Right")]]
        result = SimpleNamespace(hand_landmarks=[hand], hand_world_landmarks=[hand], handedness=categories)
        associate = lambda: match_hands(result, body, body_image, 1080, 1920, .6, .65)
        self.assertEqual(associate(), {"L": {"score": .92, "points": [[.31, .4, .05]] * 21}})
        body_image[16] = point(x=.32)
        self.assertEqual(associate(), {})
        body_image[16] = point(x=.7)
        body["15"][3] = .2
        self.assertEqual(associate(), {})


if __name__ == "__main__":
    unittest.main()
