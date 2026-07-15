import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { config, smtpConfigured } from "./config.ts";

let transporter: Transporter | null = null;

function getTransport(): Transporter | null {
  if (!smtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465, // 465 = implicit TLS; 587 = STARTTLS
      auth: { user: config.smtp.user, pass: config.smtp.pass },
    });
  }
  return transporter;
}

function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Shared branded shell so both emails read as one product (R9/R17 design).
function shell(opts: {
  preheader: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footnote?: string;
}): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f4f4f9;font-family:'Hanken Grotesk',-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(opts.preheader)}</span>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f9;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(16,15,40,0.08);">
          <tr><td style="padding:28px 32px 8px 32px;">
            <table role="presentation" cellpadding="0" cellspacing="0"><tr>
              <td style="width:34px;height:34px;background:#6d5cf0;border-radius:9px;text-align:center;vertical-align:middle;color:#fff;font-weight:800;font-size:18px;">K</td>
              <td style="padding-left:10px;font-weight:700;color:#1a1730;font-size:16px;letter-spacing:-0.01em;">Opus 4.8 · Kanban</td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:12px 32px 0 32px;">
            <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.25;color:#1a1730;font-weight:700;letter-spacing:-0.02em;">${escape(opts.heading)}</h1>
            <div style="font-size:15px;line-height:1.6;color:#55516e;">${opts.bodyHtml}</div>
          </td></tr>
          <tr><td style="padding:24px 32px 8px 32px;">
            <a href="${escape(opts.ctaUrl)}" style="display:inline-block;background:#6d5cf0;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:10px;">${escape(opts.ctaLabel)}</a>
          </td></tr>
          <tr><td style="padding:8px 32px 28px 32px;">
            <p style="margin:12px 0 0 0;font-size:12.5px;line-height:1.5;color:#8b87a3;">${opts.footnote ? escape(opts.footnote) : ""}</p>
            <p style="margin:10px 0 0 0;font-size:12px;color:#a7a4b8;word-break:break-all;">Or paste this link: ${escape(opts.ctaUrl)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

export async function sendInviteEmail(opts: {
  to: string;
  boardName: string;
  inviterName: string;
  role: string;
  acceptUrl: string;
}): Promise<void> {
  const t = getTransport();
  const subject = `${opts.inviterName} invited you to "${opts.boardName}" on Kanban`;
  const html = shell({
    preheader: `Join ${opts.boardName} as ${opts.role}`,
    heading: `You're invited to join ${opts.boardName}`,
    bodyHtml: `<strong style="color:#1a1730;">${escape(opts.inviterName)}</strong> invited you to collaborate on the <strong style="color:#1a1730;">${escape(opts.boardName)}</strong> board as <strong style="color:#1a1730;">${escape(opts.role)}</strong>. Accept the invitation to start working together in real time.`,
    ctaLabel: "Accept invitation",
    ctaUrl: opts.acceptUrl,
    footnote: "This invitation link is single-use and expires in 7 days. If you weren't expecting it, you can ignore this email.",
  });
  if (!t) {
    console.warn("[email] SMTP not configured; invitation email skipped");
    return;
  }
  await t.sendMail({ from: config.smtp.from, to: opts.to, subject, html });
}

export async function sendMentionEmail(opts: {
  to: string;
  mentionerName: string;
  cardTitle: string;
  boardName: string;
  deepLink: string;
  snippet: string;
}): Promise<void> {
  const t = getTransport();
  const subject = `${opts.mentionerName} mentioned you on "${opts.cardTitle}"`;
  const html = shell({
    preheader: `${opts.mentionerName} mentioned you in a comment`,
    heading: `${opts.mentionerName} mentioned you`,
    bodyHtml: `On the card <strong style="color:#1a1730;">${escape(opts.cardTitle)}</strong> in <strong style="color:#1a1730;">${escape(opts.boardName)}</strong>:<br/><br/><span style="display:block;padding:12px 14px;background:#f7f7fb;border-left:3px solid #6d5cf0;border-radius:6px;color:#1a1730;">${escape(opts.snippet)}</span>`,
    ctaLabel: "Open the card",
    ctaUrl: opts.deepLink,
    footnote: "You received this because you were mentioned in a comment.",
  });
  if (!t) {
    console.warn("[email] SMTP not configured; mention email skipped");
    return;
  }
  await t.sendMail({ from: config.smtp.from, to: opts.to, subject, html });
}
