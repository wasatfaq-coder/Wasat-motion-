import type {Beat, Page} from './timeline';

/** Keep the line layout stable without showing the word or its pill before onset. */
export const wordReveal = (frame: number, startFrame: number) => (frame >= startFrame ? 1 : 0);
export const wordStyle = (reveal: number) => ({
  opacity: reveal,
  visibility: reveal === 0 ? ('hidden' as const) : ('visible' as const),
});

const norm = (s: string) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

/** The page's key word is the word the beat inside the page lands on (regulation v3.0, section 10). */
export const keyWordIndex = (page: Page, beats: Beat[]) => {
  const beat = beats.find((b) => b.frame !== null && b.frame >= page.startFrame && b.frame < page.endFrame);
  if (!beat || beat.frame === null) return -1;
  const at = beat.frame;
  const target = norm(beat.word);
  if (!target) return -1;
  // The six-frame tail of the previous word must not steal a repeated
  // word's highlight. Prefer the latest matching onset at the marked frame.
  let current = -1;
  let nearest = -1;
  let distance = Infinity;
  for (const [i, word] of page.words.entries()) {
    if (norm(word.text) !== target) continue;
    if (
      word.startFrame <= at &&
      at < word.endFrame &&
      (current === -1 || word.startFrame >= page.words[current].startFrame)
    )
      current = i;
    const gap = Math.max(word.startFrame - at, at - word.endFrame, 0);
    if (gap < distance) {
      nearest = i;
      distance = gap;
    }
  }
  return current === -1 ? nearest : current;
};
