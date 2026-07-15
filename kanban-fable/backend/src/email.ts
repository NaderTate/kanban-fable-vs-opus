import nodemailer from "nodemailer";

const HOST = process.env.SMTP_HOST;
const PORT = Number(process.env.SMTP_PORT ?? 587);
const USER = process.env.SMTP_USER;
const PASS = process.env.SMTP_PASS;
const FROM = process.env.EMAIL_FROM ?? USER ?? "no-reply@localhost";
export const APP_URL = process.env.APP_URL ?? "http://localhost:5173";

const transporter =
  HOST && USER && PASS
    ? nodemailer.createTransport({
        host: HOST,
        port: PORT,
        secure: PORT === 465,
        auth: { user: USER, pass: PASS },
      })
    : null;

if (!transporter) {
  console.warn(
    "[email] SMTP not fully configured; invitation/mention emails will be logged only.",
  );
}

const shell = (title: string, inner: string) => `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#0f1117;padding:32px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
    <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#171a23;border:1px solid #262b38;border-radius:16px;overflow:hidden;">
      <tr><td style="padding:28px 32px 8px;">
        <div style="display:inline-block;font-weight:800;letter-spacing:-.02em;font-size:18px;color:#fff;">
          <span style="display:inline-block;width:24px;height:24px;border-radius:7px;background:linear-gradient(135deg,#6366f1,#8b5cf6);vertical-align:middle;margin-right:8px;"></span>
          Fable 5 <span style="color:#8b8fa3;font-weight:600;">· Kanban</span>
        </div>
      </td></tr>
      <tr><td style="padding:8px 32px 4px;"><h1 style="margin:12px 0 0;font-size:22px;line-height:1.25;color:#f4f5f8;font-weight:700;letter-spacing:-.02em;">${title}</h1></td></tr>
      ${inner}
      <tr><td style="padding:20px 32px 30px;border-top:1px solid #262b38;">
        <p style="margin:16px 0 0;font-size:12px;color:#6b7085;line-height:1.5;">You received this email because someone used Fable 5 · Kanban. If you weren't expecting it, you can safely ignore it.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;

const button = (href: string, label: string) =>
  `<tr><td style="padding:20px 32px 8px;">
    <a href="${href}" style="display:inline-block;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px;">${label}</a>
  </td></tr>`;

const para = (html: string) =>
  `<tr><td style="padding:14px 32px 0;"><p style="margin:0;font-size:15px;line-height:1.6;color:#c4c8d4;">${html}</p></td></tr>`;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&"
      ? "&amp;"
      : c === "<"
        ? "&lt;"
        : c === ">"
          ? "&gt;"
          : c === '"'
            ? "&quot;"
            : "&#39;",
  );
}

async function send(to: string, subject: string, html: string): Promise<void> {
  if (!transporter) {
    console.log(`[email:dev] To ${to} — ${subject}`);
    return;
  }
  await transporter.sendMail({ from: FROM, to, subject, html });
  console.log(`[email] sent to ${to}: ${subject}`);
}

export async function sendInvitationEmail(opts: {
  to: string;
  inviterName: string;
  boardName: string;
  token: string;
}): Promise<void> {
  const link = `${APP_URL}/invite/${opts.token}`;
  const html = shell(
    `${esc(opts.inviterName)} invited you to a board`,
    para(
      `You've been invited to collaborate on <strong style="color:#f4f5f8;">${esc(opts.boardName)}</strong>. Accept the invitation to join the board and start working together in real time.`,
    ) +
      button(link, "Accept invitation") +
      para(
        `Or paste this link into your browser:<br><span style="color:#8b8fa3;word-break:break-all;">${esc(link)}</span>`,
      ),
  );
  await send(opts.to, `${opts.inviterName} invited you to "${opts.boardName}"`, html);
}

export async function sendMentionEmail(opts: {
  to: string;
  mentionerName: string;
  cardTitle: string;
  boardId: string;
  cardId: string;
  body: string;
}): Promise<void> {
  const link = `${APP_URL}/board/${opts.boardId}?card=${opts.cardId}`;
  const html = shell(
    `${esc(opts.mentionerName)} mentioned you`,
    para(
      `<strong style="color:#f4f5f8;">${esc(opts.mentionerName)}</strong> mentioned you in a comment on <strong style="color:#f4f5f8;">${esc(opts.cardTitle)}</strong>:`,
    ) +
      `<tr><td style="padding:14px 32px 0;"><div style="background:#0f1117;border:1px solid #262b38;border-radius:10px;padding:14px 16px;font-size:14px;line-height:1.6;color:#c4c8d4;">${esc(opts.body)}</div></td></tr>` +
      button(link, "View card"),
  );
  await send(
    opts.to,
    `${opts.mentionerName} mentioned you on "${opts.cardTitle}"`,
    html,
  );
}
