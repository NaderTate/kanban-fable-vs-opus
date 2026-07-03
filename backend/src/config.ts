// Central config. Bun auto-loads the repo-root .env (backend is started from repo root).
// Secrets are read here and never logged.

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
