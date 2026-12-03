import "server-only";

export type TransactionalEmailInput = {
  subject: string;
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string | null;
  footerNote?: string;
};

type SafeLink = { href: string; text: string } | null;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

function resolveInternalLink(path: string | null | undefined): SafeLink {
  if (!path || !path.startsWith("/")) return null;
  const baseUrl = process.env.APP_URL?.trim();
  if (!baseUrl) return null;
  try {
    const base = new URL(baseUrl);
    const href = new URL(path, base).toString();
    if (new URL(href).origin !== base.origin) return null;
    return { href, text: href };
  } catch {
    return null;
  }
}

/**
 * Shared, email-client-safe layout for operational Homyz messages.  Inputs are
 * escaped at the boundary so callers can safely pass user-facing titles and
 * status text without producing executable HTML.
 */
export function renderTransactionalEmail(input: TransactionalEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const title = input.title.trim().slice(0, 240) || "Homyz update";
  const message = input.message.trim().slice(0, 2_000);
  const action = resolveInternalLink(input.actionUrl);
  const actionLabel = input.actionLabel?.trim().slice(0, 80) || "View details";
  const footerNote = input.footerNote?.trim() || "This is an operational Homyz notification.";
  const supportEmail = process.env.SUPPORT_EMAIL?.trim();
  const supportText = supportEmail ? `Need help? Contact ${supportEmail}.` : "Need help? Visit Homyz support.";

  const text = [
    "Homyz",
    "",
    title,
    "",
    message,
    ...(action ? ["", `${actionLabel}: ${action.text}`] : []),
    "",
    supportText,
    footerNote,
  ].join("\n");

  const html = `<!doctype html>
<html lang="en">
  <head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /></head>
  <body style="margin:0;padding:0;background:#f7f7f5;color:#1f2937;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7f7f5">
      <tr><td align="center" style="padding:32px 16px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;overflow:hidden">
          <tr><td style="padding:24px 32px;background:#173f3a;color:#ffffff;font-size:24px;font-weight:700;letter-spacing:-0.4px">homyz</td></tr>
          <tr><td style="padding:32px">
            <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#111827">${escapeHtml(title)}</h1>
            <p style="margin:0;font-size:16px;line-height:1.6;color:#374151">${escapeHtml(message).replace(/\n/g, "<br />")}</p>
            ${action ? `<p style="margin:28px 0 0"><a href="${escapeHtml(action.href)}" style="display:inline-block;background:#173f3a;border-radius:8px;color:#ffffff;font-size:15px;font-weight:700;line-height:1;padding:14px 20px;text-decoration:none">${escapeHtml(actionLabel)}</a></p>` : ""}
          </td></tr>
          <tr><td style="padding:20px 32px;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.5">
            <p style="margin:0 0 6px">${escapeHtml(supportText)}</p>
            <p style="margin:0">${escapeHtml(footerNote)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  return { subject: input.subject.trim().slice(0, 240) || title, text, html };
}
