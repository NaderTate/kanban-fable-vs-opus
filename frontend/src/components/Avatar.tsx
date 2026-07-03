import { initials, userColor } from "../lib/colors.ts";

interface AvatarProps {
  id: string;
  name: string;
  size?: number;
  online?: boolean;
  ring?: boolean;
  title?: string;
}

export function Avatar({ id, name, size = 28, online, ring, title }: AvatarProps) {
  const c = userColor(id);
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      title={title ?? name}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: `linear-gradient(140deg, ${c.bg}, ${c.ring})`,
        boxShadow: ring ? `0 0 0 2px var(--color-surface), 0 0 0 3.5px ${c.bg}` : undefined,
        fontFamily: "var(--font-sans)",
      }}
    >
      {initials(name)}
      {online && (
        <span
          className="absolute -bottom-0.5 -right-0.5 rounded-full"
          style={{
            width: Math.max(8, size * 0.3),
            height: Math.max(8, size * 0.3),
            background: "var(--color-success)",
            boxShadow: "0 0 0 2px var(--color-surface)",
            animation: "presence-pulse 2.4s ease-out infinite",
          }}
        />
      )}
    </span>
  );
}
