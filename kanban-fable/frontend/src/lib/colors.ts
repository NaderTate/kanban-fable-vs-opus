/**
 * The signature system: every user gets a stable, vivid color derived from
 * their id. It threads through presence avatars, card assignees, comment
 * authors, and the activity feed so a person reads as the same color everywhere.
 */
const PALETTE = [
  { bg: "#7C6BF5", ring: "#A99BFF" }, // indigo
  { bg: "#EC4899", ring: "#F9A8D4" }, // pink
  { bg: "#F59E0B", ring: "#FCD34D" }, // amber
  { bg: "#10B981", ring: "#6EE7B7" }, // emerald
  { bg: "#3B82F6", ring: "#93C5FD" }, // blue
  { bg: "#F43F5E", ring: "#FDA4AF" }, // rose
  { bg: "#8B5CF6", ring: "#C4B5FD" }, // violet
  { bg: "#06B6D4", ring: "#67E8F9" }, // cyan
  { bg: "#84CC16", ring: "#BEF264" }, // lime
  { bg: "#F97316", ring: "#FDBA74" }, // orange
  { bg: "#14B8A6", ring: "#5EEAD4" }, // teal
  { bg: "#A855F7", ring: "#D8B4FE" }, // purple
];

function hash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function userColor(id: string): { bg: string; ring: string } {
  return PALETTE[hash(id) % PALETTE.length]!;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
