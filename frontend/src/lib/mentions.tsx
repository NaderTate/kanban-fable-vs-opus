import type { ReactNode } from "react";

export interface MentionMember {
  userId: string;
  name: string;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** User ids mentioned in the body via @FullName (longest names matched first). */
export function extractMentions(body: string, members: MentionMember[]): string[] {
  const ids = new Set<string>();
  const sorted = [...members].sort((a, b) => b.name.length - a.name.length);
  for (const m of sorted) {
    const re = new RegExp(`@${escapeRegex(m.name)}(?![\\p{L}\\p{N}])`, "iu");
    if (re.test(body)) ids.add(m.userId);
  }
  return [...ids];
}

/** Render a comment body with @mentions of known members styled distinctly. */
export function renderBody(body: string, members: MentionMember[]): ReactNode {
  if (members.length === 0) return body;
  const sorted = [...members].sort((a, b) => b.name.length - a.name.length);
  const alt = sorted.map((m) => escapeRegex(m.name)).join("|");
  const re = new RegExp(`@(${alt})(?![\\p{L}\\p{N}])`, "giu");

  const out: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(body)) !== null) {
    if (match.index > last) out.push(body.slice(last, match.index));
    out.push(
      <span
        key={key++}
        className="rounded bg-brand-500/12 px-1 font-semibold text-brand-600"
      >
        {match[0]}
      </span>
    );
    last = match.index + match[0].length;
  }
  if (last < body.length) out.push(body.slice(last));
  return out;
}
