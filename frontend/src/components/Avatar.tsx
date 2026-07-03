import { colorForId, initials } from "../lib/colors.ts";

interface AvatarProps {
  id: string;
  name: string;
  size?: number;
  ring?: boolean;
  className?: string;
  title?: string;
}

export function Avatar({ id, name, size = 28, ring = false, className = "", title }: AvatarProps) {
  return (
    <span
      title={title ?? name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${
        ring ? "ring-2 ring-surface" : ""
      } ${className}`}
      style={{
        width: size,
        height: size,
        background: colorForId(id),
        fontSize: Math.round(size * 0.4),
      }}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}

interface AvatarStackProps {
  users: { id: string; name: string }[];
  size?: number;
  max?: number;
}

export function AvatarStack({ users, size = 24, max = 4 }: AvatarStackProps) {
  const shown = users.slice(0, max);
  const extra = users.length - shown.length;
  return (
    <div className="flex items-center">
      <div className="flex -space-x-1.5">
        {shown.map((u) => (
          <Avatar key={u.id} id={u.id} name={u.name} size={size} ring />
        ))}
      </div>
      {extra > 0 && (
        <span
          className="ml-1 inline-flex items-center justify-center rounded-full bg-surface-3 font-semibold text-ink-2 ring-2 ring-surface"
          style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}
