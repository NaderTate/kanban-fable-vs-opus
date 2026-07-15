// Mirrors backend/src/positions.ts so optimistic positions match authoritative
// ones exactly (no reconcile flicker).
export function positionBetween(before: number | null, after: number | null): number {
  if (before == null && after == null) return 0;
  if (before == null) return after! - 1;
  if (after == null) return before + 1;
  return (before + after) / 2;
}
