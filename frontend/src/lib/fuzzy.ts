// Lightweight subsequence fuzzy matcher for the command palette (R22). Returns
// a score (higher = better) or -1 for no match. Rewards contiguous and
// word-boundary matches.
export function fuzzyScore(query: string, text: string): number {
  const q = query.toLowerCase().trim();
  const t = text.toLowerCase();
  if (q.length === 0) return 0;
  let score = 0;
  let ti = 0;
  let streak = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi]!;
    const found = t.indexOf(ch, ti);
    if (found === -1) return -1;
    if (found === ti) {
      streak += 1;
      score += 5 + streak * 2;
    } else {
      streak = 0;
      score += 1;
    }
    if (found === 0 || /\s|[-_/]/.test(t[found - 1] ?? "")) score += 8; // word start
    ti = found + 1;
  }
  score -= (t.length - q.length) * 0.05;
  return score;
}
