import { Fragment } from "react";

const MENTION_RE = /@\[([^\]]+)\]\(([0-9a-fA-F-]+)\)/g;

/** Renders comment body with `@[Name](id)` mentions highlighted distinctly (R17). */
export function MentionText({ body, meId }: { body: string; meId?: string }) {
  const parts: React.ReactNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  MENTION_RE.lastIndex = 0;
  let key = 0;
  while ((m = MENTION_RE.exec(body))) {
    if (m.index > last) parts.push(<Fragment key={key++}>{body.slice(last, m.index)}</Fragment>);
    const isMe = m[2] === meId;
    parts.push(
      <span
        key={key++}
        className="rounded px-1 font-medium"
        style={{
          background: isMe
            ? "color-mix(in srgb, var(--color-primary) 28%, transparent)"
            : "color-mix(in srgb, var(--color-primary) 14%, transparent)",
          color: "#b9aefc",
        }}
      >
        @{m[1]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < body.length) parts.push(<Fragment key={key++}>{body.slice(last)}</Fragment>);
  return <span className="whitespace-pre-wrap break-words">{parts}</span>;
}
