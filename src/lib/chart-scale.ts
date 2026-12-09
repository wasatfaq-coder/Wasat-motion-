/** A linear vertical axis shared by all marks, including during their reveal. */
export function chartScale(values: readonly number[], upperBound: number, bottom: number, top: number) {
  if (!values.every(Number.isFinite) || !Number.isFinite(upperBound)) {
    throw new Error('Chart scale expects finite numeric values');
  }
  const lower = Math.min(0, ...values);
  const upper = Math.max(0, upperBound, ...values);
  const span = upper - lower || 1;
  return (value: number) => bottom - ((value - lower) / span) * (bottom - top);
}
