import type {SceneData} from './timeline';

/** Six-frame attack, twelve-frame release. Overlapping words use the
 * strongest attenuation, never multiply gains. Frames are scene-local. */
export function speechGain(scene: SceneData, frame: number) {
  let gain = 1;
  for (const page of scene.pages)
    for (const word of page.words) {
      const distance = Math.max(0, (word.startFrame - frame) / 6, (frame - word.endFrame) / 12);
      gain = Math.min(gain, 0.4 + 0.6 * distance);
    }
  return gain;
}
