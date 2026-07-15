import type { ActivityDTO } from "../types.ts";

function q(v: unknown): string {
  return typeof v === "string" && v.length > 0 ? `“${v}”` : "a card";
}

/** Human-readable description of an activity entry (actor shown separately). */
export function activityText(a: ActivityDTO): string {
  const d = a.data;
  switch (a.type) {
    case "board.create":
      return `created this board`;
    case "board.rename":
      return `renamed the board to ${q(d.name)}`;
    case "column.create":
      return `added column ${q(d.name)}`;
    case "column.rename":
      return `renamed a column to ${q(d.name)}`;
    case "column.delete":
      return `deleted column ${q(d.name)}`;
    case "column.reorder":
      return `reordered column ${q(d.name)}`;
    case "column.wip":
      return d.wipLimit == null
        ? `cleared the WIP limit on ${q(d.name)}`
        : `set a WIP limit of ${d.wipLimit} on ${q(d.name)}`;
    case "card.create":
      return d.restored
        ? `restored ${q(d.title)}`
        : `created ${q(d.title)} in ${q(d.column)}`;
    case "card.edit":
      return d.dueChanged ? `updated the due date on ${q(d.title)}` : `edited ${q(d.title)}`;
    case "card.move":
      return `moved ${q(d.title)} from ${q(d.from)} to ${q(d.to)}`;
    case "card.delete":
      return `deleted ${q(d.title)}`;
    case "assign.set": {
      const names = Array.isArray(d.names) ? (d.names as string[]) : [];
      if (names.length === 0) return `cleared assignees on ${q(d.title)}`;
      return `assigned ${names.join(", ")} to ${q(d.title)}`;
    }
    case "label.create":
      return `created label ${q(d.name)}`;
    case "label.update":
      return `updated label ${q(d.name)}`;
    case "label.delete":
      return `deleted label ${q(d.name)}`;
    case "card.labels":
      return `changed labels on ${q(d.title)}`;
    case "comment.create":
      return `commented on ${q(d.title)}`;
    case "comment.edit":
      return `edited a comment on ${q(d.title)}`;
    case "comment.delete":
      return `deleted a comment on ${q(d.title)}`;
    case "member.join":
      return `joined the board`;
    case "member.invite":
      return `invited ${q(d.email)} as ${d.role}`;
    case "member.role":
      return `changed ${q(d.name)}'s role to ${d.role}`;
    case "member.kick":
      return `removed ${q(d.name)} from the board`;
    default:
      return a.type;
  }
}
