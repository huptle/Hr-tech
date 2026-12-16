// NUI-15: outgoing email (invites) through SMTP, for example a Gmail or Google Workspace mailbox with an app password.
// Off unless SMTP_USER and SMTP_PASS are set; callers then fall back to a link the admin shares by hand.
import "server-only";

import nodemailer from "nodemailer";

export function mailConfigured(): boolean {
  return !!(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function transport() {
  const port = Number(process.env.SMTP_PORT || 465);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER!.trim(), pass: process.env.SMTP_PASS!.replace(/\s+/g, "") },
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendInviteEmail(input: { to: string; name: string; link: string; inviter: string; expires: Date }) {
  const from = process.env.MAIL_FROM?.trim() || `Huptle <${process.env.SMTP_USER!.trim()}>`;
  const until = input.expires.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const hello = input.name ? `Hi ${input.name},` : "Hi,";
  const text = `${hello}

${input.inviter} has invited you to try Huptle, our people platform.

Open this link to create your account (it works once and expires on ${until}):
${input.link}

If you did not expect this email, you can ignore it.

Huptle`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111;max-width:560px">
<p>${esc(hello)}</p>
<p><b>${esc(input.inviter)}</b> has invited you to try <b>Huptle</b>, our people platform.</p>
<p><a href="${esc(input.link)}" style="display:inline-block;background:#324975;color:#fff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">Create your account</a></p>
<p style="color:#555;font-size:13px">The link works once and expires on ${esc(until)}. If the button does not work, copy this address into your browser:<br>${esc(input.link)}</p>
<p style="color:#555;font-size:13px">If you did not expect this email, you can ignore it.</p></div>`;
  await transport().sendMail({ from, to: input.to, subject: "You're invited to Huptle", text, html });
}
