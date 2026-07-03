// Deterministic, distinct avatar color per user id. A hand-tuned palette keeps
// initials readable (white text) with a pleasant range of hues.
const AVATAR_COLORS = [
  "#6d5cf0", // brand violet
  "#e0447a", // rose
  "#2fa4a4", // teal
  "#e08a2f", // amber
  "#3b82c4", // blue
  "#8b45c9", // purple
  "#2f9e5e", // green
  "#c9463b", // red
  "#d17ba0", // pink
  "#5568c9", // indigo
  "#c99a2f", // gold
  "#4aa3d8", // sky
];

export function colorForId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
