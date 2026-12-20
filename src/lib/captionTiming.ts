/** Keep the line layout stable without showing the word or its pill before onset. */
export const wordReveal = (frame: number, startFrame: number) => (frame >= startFrame ? 1 : 0);
export const wordStyle = (reveal: number) => ({
  opacity: reveal,
  visibility: reveal === 0 ? ('hidden' as const) : ('visible' as const),
});
