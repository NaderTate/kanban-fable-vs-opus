import { useRef, useState, type KeyboardEvent } from "react";
import { SendHorizonal } from "lucide-react";
import type { Member } from "../lib/types.ts";
import { Avatar } from "./Avatar.tsx";

interface Props {
  members: Member[];
  onSubmit: (body: string) => void | Promise<void>;
  initial?: string;
  submitLabel?: string;
  autoFocus?: boolean;
  onCancel?: () => void;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function CommentComposer({
  members,
  onSubmit,
  initial = "",
  submitLabel = "Comment",
  autoFocus,
  onCancel,
}: Props) {
  const [text, setText] = useState(initial);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState<string | null>(null);
  const [hi, setHi] = useState(0);
  const ref = useRef<HTMLTextAreaElement>(null);

  const suggestions =
    query === null
      ? []
      : members
          .filter((m) => m.name.toLowerCase().includes(query.toLowerCase()))
          .slice(0, 6);

  function detectMention(value: string, caret: number) {
    const upto = value.slice(0, caret);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(upto);
    if (match) {
      setQuery(match[1] ?? "");
      setHi(0);
    } else {
      setQuery(null);
    }
  }

  function pick(member: Member) {
    const el = ref.current;
    if (!el) return;
    const caret = el.selectionStart ?? text.length;
    const upto = text.slice(0, caret);
    const rest = text.slice(caret);
    const replaced = upto.replace(/@([^\s@]*)$/, `@${member.name} `);
    const next = replaced + rest;
    setText(next);
    setChosen((s) => new Set(s).add(member.userId));
    setQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      const pos = replaced.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function buildBody(): string {
    let body = text.trim();
    const chosenMembers = members
      .filter((m) => chosen.has(m.userId))
      .sort((a, b) => b.name.length - a.name.length);
    for (const m of chosenMembers) {
      const re = new RegExp(`@${escapeRe(m.name)}(?![\\w])`, "g");
      body = body.replace(re, `@[${m.name}](${m.userId})`);
    }
    return body;
  }

  async function send() {
    if (!text.trim()) return;
    const body = buildBody();
    setText("");
    setChosen(new Set());
    setQuery(null);
    await onSubmit(body);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (query !== null && suggestions.length) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHi((h) => (h + 1) % suggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHi((h) => (h - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(suggestions[hi]!);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setQuery(null);
        return;
      }
    }
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void send();
    }
    if (e.key === "Escape" && onCancel) onCancel();
  }

  return (
    <div className="relative">
      <div className="rounded-xl border border-border bg-ink-2 focus-within:border-primary">
        <textarea
          ref={ref}
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => {
            setText(e.target.value);
            detectMention(e.target.value, e.target.selectionStart ?? 0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Write a comment…  Type @ to mention"
          className="min-h-[64px] w-full resize-none bg-transparent px-3 py-2.5 text-sm text-text outline-none placeholder:text-faint"
        />
        <div className="flex items-center justify-between px-2.5 pb-2">
          <span className="font-mono text-[10px] text-faint">
            <span className="kbd">{navigator.platform.includes("Mac") ? "⌘" : "Ctrl"}</span>
            <span className="mx-1">+</span>
            <span className="kbd">↵</span> to send
          </span>
          <div className="flex items-center gap-1.5">
            {onCancel && (
              <button className="btn btn-ghost px-2.5 py-1 text-xs" onClick={onCancel}>
                Cancel
              </button>
            )}
            <button
              className="btn btn-primary px-3 py-1.5 text-xs"
              onClick={() => void send()}
              disabled={!text.trim()}
            >
              <SendHorizonal size={13} /> {submitLabel}
            </button>
          </div>
        </div>
      </div>

      {query !== null && suggestions.length > 0 && (
        <div
          className="panel absolute bottom-full z-30 mb-1 w-64 overflow-hidden p-1"
          style={{ background: "var(--color-surface-2)", boxShadow: "var(--shadow-pop)" }}
        >
          {suggestions.map((m, i) => (
            <button
              key={m.userId}
              className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm"
              style={{ background: i === hi ? "var(--color-surface-3)" : "transparent" }}
              onMouseEnter={() => setHi(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
            >
              <Avatar id={m.userId} name={m.name} size={24} />
              <span className="truncate">{m.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
