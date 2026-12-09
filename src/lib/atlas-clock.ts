export type AtlasBeat = Readonly<{id: string; seconds: number}>;

/** All panels for a beat consume this same frame-derived state. Cut times must lie on the FPS grid. */
export const atlasClock = (frame: number, fps: number, beats: readonly AtlasBeat[], duration: number) => {
  const end = Math.round(duration * fps);
  const n = Math.min(end - 1, Math.max(0, frame));
  let shot = 0;
  for (let i = 1; i < beats.length; i++) {
    if (n >= Math.round(beats[i].seconds * fps)) shot = i;
    else break;
  }
  const from = Math.round(beats[shot].seconds * fps);
  const until = shot + 1 < beats.length ? Math.round(beats[shot + 1].seconds * fps) : end;
  return {id: beats[shot].id, shot, seconds: n / fps, elapsed: (n - from) / fps, p: (n - from) / Math.max(1, until - from - 1)};
};
