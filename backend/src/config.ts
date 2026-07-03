// Central config. Bun auto-loads .env from the process CWD; to stay correct no
// matter where the backend is launched from, we also explicitly load the
// repo-root .env (one level up from backend/) for any keys not already set.
// Secrets are read here and never logged.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

function loadRootEnv(): void {
  try {
    // config.ts -> backend/src/config.ts; repo root is two levels up.
    const envPath = fileURLToPath(new URL("../../.env", import.meta.url));
    const raw = readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined || process.env[key] === "") {
        process.env[key] = val;
      }
    }
  } catch {
    // No root .env found (e.g. running from a different layout) — rely on
    // whatever Bun auto-loaded from CWD instead.
  }
}

loadRootEnv();

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    // Email is optional-at-boot: we warn rather than crash so the app still runs
    // for everything except sending mail.
    return "";
  }
  return v;
}

export const config = {
  port: Number(process.env.BACKEND_PORT ?? 4319),
  appUrl: req("APP_URL", "http://localhost:5173").replace(/\/$/, ""),
  dbPath: process.env.DB_PATH ?? "kanban.db",
  smtp: {
    host: req("SMTP_HOST"),
    port: Number(req("SMTP_PORT", "587")),
    user: req("SMTP_USER"),
    pass: req("SMTP_PASS"),
    from: req("EMAIL_FROM"),
  },
  session: {
    // 30 days
    ttlMs: 1000 * 60 * 60 * 24 * 30,
  },
  invite: {
    // 7 days
    ttlMs: 1000 * 60 * 60 * 24 * 7,
  },
};

export function smtpConfigured(): boolean {
  return Boolean(config.smtp.host && config.smtp.user && config.smtp.pass && config.smtp.from);
}
