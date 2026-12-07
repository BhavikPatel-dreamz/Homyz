import { appendFile } from "node:fs/promises";
import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";

// Email provider abstraction supporting SMTP (nodemailer) and Resend.
// When SMTP (SMTP_HOST / SMTP_URL / EMAIL_SERVER_HOST) or RESEND_API_KEY is
// configured in .env, all application emails (co-host invitations, auth OTPs,
// compliance updates, and notification outbox messages) are sent live.
// During development without a provider, emails are logged to the console.

interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

interface DeliveryOptions {
  /**
   * Some development emails are intentionally written to the terminal when a
   * provider is not configured. Invitations are different: the host needs a
   * real, usable link, so never report them as delivered in console-only mode.
   */
  requireDelivery?: boolean;
}

type SmtpConfig =
  | {
      kind: "url";
      url: string;
      user?: string;
    }
  | {
      kind: "host";
      host: string;
      port: number;
      secure: boolean;
      user?: string;
      pass?: string;
      rejectUnauthorized: boolean;
    };

function resolveSmtpConfig(): SmtpConfig | null {
  const url = (process.env.SMTP_URL || process.env.EMAIL_SERVER || "").trim();
  if (url) {
    return {
      kind: "url",
      url,
      user: (process.env.SMTP_USER || process.env.EMAIL_SERVER_USER || "").trim() || undefined,
    };
  }

  const host = (process.env.SMTP_HOST || process.env.EMAIL_SERVER_HOST || "").trim();
  if (!host) return null;

  const rawPort = (process.env.SMTP_PORT || process.env.EMAIL_SERVER_PORT || "").trim();
  const parsedPort = rawPort ? Number.parseInt(rawPort, 10) : 587;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;

  const rawSecure = (process.env.SMTP_SECURE || process.env.EMAIL_SERVER_SECURE || "").trim().toLowerCase();
  const secure = rawSecure ? rawSecure === "true" || rawSecure === "1" : port === 465;

  const user = (process.env.SMTP_USER || process.env.EMAIL_SERVER_USER || "").trim() || undefined;
  const pass = (process.env.SMTP_PASS || process.env.EMAIL_SERVER_PASSWORD || "").trim() || undefined;
  const rawRejectUnauthorized = (process.env.SMTP_TLS_REJECT_UNAUTHORIZED || "").trim().toLowerCase();
  const rejectUnauthorized = rawRejectUnauthorized === "false" || rawRejectUnauthorized === "0" ? false : true;

  return {
    kind: "host",
    host,
    port,
    secure,
    user,
    pass,
    rejectUnauthorized,
  };
}

function resolvePreferredProvider(): "smtp" | "resend" | null {
  const explicit = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  const hasSmtp = Boolean(resolveSmtpConfig());
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());

  if (explicit === "smtp") return hasSmtp ? "smtp" : null;
  if (explicit === "resend") return hasResend ? "resend" : null;

  if (hasSmtp) return "smtp";
  if (hasResend) return "resend";
  return null;
}

export function isEmailDeliveryConfigured(): boolean {
  return resolvePreferredProvider() !== null;
}

function appUrl(): string {
  return process.env.APP_URL ?? "http://localhost:3000";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

let cachedResendApiKey: string | null = null;
let resendClient: Resend | null = null;

function getResendClient(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  if (!resendClient || cachedResendApiKey !== apiKey) {
    resendClient = new Resend(apiKey);
    cachedResendApiKey = apiKey;
  }
  return resendClient;
}

let cachedSmtpSignature: string | null = null;
let smtpTransporter: Transporter | null = null;

function getSmtpTransporter(): { transporter: Transporter; config: SmtpConfig } | null {
  const config = resolveSmtpConfig();
  if (!config) return null;

  const signature =
    config.kind === "url"
      ? `url:${config.url}`
      : `host:${config.host}:${config.port}:${config.secure}:${config.user || ""}:${config.pass || ""}:${config.rejectUnauthorized}`;

  if (!smtpTransporter || cachedSmtpSignature !== signature) {
    smtpTransporter =
      config.kind === "url"
        ? nodemailer.createTransport(config.url, {
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
          })
        : nodemailer.createTransport({
            host: config.host,
            port: config.port,
            secure: config.secure,
            ...(config.user ? { auth: { user: config.user, pass: config.pass ?? "" } } : {}),
            tls: { rejectUnauthorized: config.rejectUnauthorized },
            connectionTimeout: 10_000,
            greetingTimeout: 10_000,
            socketTimeout: 15_000,
          });
    cachedSmtpSignature = signature;
  }

  return { transporter: smtpTransporter, config };
}

function formatFromAddress(raw?: string, fallbackEmail: string = "onboarding@resend.dev"): string {
  if (!raw) return `Homyz <${fallbackEmail}>`;
  const trimmed = raw.trim();

  // 1. If already contains @
  if (trimmed.includes("@")) {
    if (
      fallbackEmail === "onboarding@resend.dev" &&
      (trimmed.includes("@homyz.local") || trimmed.includes(".local"))
    ) {
      return "Homyz <onboarding@resend.dev>";
    }
    if (trimmed.includes("<") && trimmed.includes(">")) return trimmed;
    return `Homyz <${trimmed}>`;
  }

  // 2. If entered as "Name <domain.com>" without username part
  const bracketMatch = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (bracketMatch) {
    const name = bracketMatch[1]?.trim() || "Homyz";
    const domain = bracketMatch[2]?.trim().replace(/^@+/, "");
    return `${name} <no-reply@${domain}>`;
  }

  // 3. Plain domain without brackets, e.g. "homyz.dynamicdreamz.net"
  if (trimmed.includes(".")) {
    return `Homyz <no-reply@${trimmed}>`;
  }

  return `Homyz <${fallbackEmail}>`;
}

function formatSmtpFromAddress(config: SmtpConfig): string {
  const explicitFrom = (process.env.SMTP_FROM || process.env.EMAIL_FROM || "").trim();
  const fallbackUser = config.user && config.user.includes("@") ? config.user : "no-reply@homyz.local";
  return formatFromAddress(explicitFrom || fallbackUser, fallbackUser);
}

async function sendViaSmtp(msg: EmailMessage): Promise<{ providerMessageId: string | null }> {
  const ctx = getSmtpTransporter();
  if (!ctx) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");

  const from = formatSmtpFromAddress(ctx.config);
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;

  const info = await ctx.transporter.sendMail({
    from,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    ...(msg.html ? { html: msg.html } : {}),
    ...(replyTo ? { replyTo } : {}),
  });

  if ((!info.accepted || info.accepted.length === 0) && info.rejected?.length > 0) {
    throw new Error(`SMTP delivery rejected: ${info.rejected.join(", ")}`);
  }

  if (process.env.NODE_ENV !== "production") {
    console.log(`[email:smtp] Live email dispatched: id=${info.messageId} to=${msg.to}`);
  }
  return { providerMessageId: info.messageId ?? null };
}

async function sendViaResend(msg: EmailMessage): Promise<{ providerMessageId: string | null }> {
  const resend = getResendClient();
  if (!resend) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");

  const from = formatFromAddress(process.env.EMAIL_FROM, "onboarding@resend.dev");
  const replyTo = process.env.EMAIL_REPLY_TO?.trim() || undefined;

  const { data, error } = await resend.emails.send({
    from,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    ...(msg.html ? { html: msg.html } : {}),
    ...(replyTo ? { replyTo } : {}),
  });

  if (error) {
    console.warn(`[email:resend] delivery rejected: ${error.message}`);
    throw new Error(`Resend delivery failed: ${error.message}`);
  }

  if (process.env.NODE_ENV !== "production") {
    console.log(`[email:resend] Live email dispatched: id=${data?.id} to=${msg.to}`);
  }
  return { providerMessageId: data?.id ?? null };
}

async function deliver(msg: EmailMessage, options: DeliveryOptions = {}): Promise<void> {
  const testOutbox = process.env.HOMYZ_TEST_EMAIL_OUTBOX_FILE?.trim();
  // The database-backed acceptance suite supplies this explicit test-only
  // outbox. Capturing before provider selection prevents any network delivery
  // while still exercising the invitation service and its generated URL.
  if (testOutbox) {
    await appendFile(testOutbox, `${JSON.stringify(msg)}\n`, "utf8");
    return;
  }

  const provider = resolvePreferredProvider();

  if (provider === "smtp") {
    try {
      await sendViaSmtp(msg);
      return;
    } catch (error) {
      console.warn(
        `[email:smtp] delivery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  if (provider === "resend") {
    await sendViaResend(msg);
    return;
  }

  // Development console fallback when neither SMTP nor Resend is configured
  const from = formatFromAddress(process.env.SMTP_FROM || process.env.EMAIL_FROM);
  if (process.env.NODE_ENV !== "production") {
    console.log(
      `\n[email:dev (no SMTP or Resend configured)] to=${msg.to}\n  from=${from}\n  subject: ${msg.subject}\n  ${msg.text}\n`,
    );
    if (options.requireDelivery) {
      throw new Error(
        "Email delivery is not configured (set SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY), so the invitation email was only logged locally.",
      );
    }
    return;
  }

  console.warn(
    "[email] Neither SMTP nor RESEND_API_KEY configured in production; email not sent",
  );
  if (options.requireDelivery) {
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }
}

/**
 * Operational notifications are sent only when a real provider (SMTP or Resend) is configured.
 * Console development fallback is intentionally not used: an outbox consumer
 * must never record a pretend email delivery.
 */
export async function sendOperationalNotificationEmail(
  message: EmailMessage,
): Promise<{ providerMessageId: string | null }> {
  const provider = resolvePreferredProvider();
  if (!provider) throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");

  if (provider === "smtp") {
    try {
      return await sendViaSmtp(message);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.startsWith("SMTP delivery rejected:")) {
        throw new Error(`EMAIL_PROVIDER_REJECTED:${msg}`);
      }
      throw error;
    }
  }

  try {
    return await sendViaResend(message);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.startsWith("Resend delivery failed:")) {
      throw new Error(`EMAIL_PROVIDER_REJECTED:${msg.replace(/^Resend delivery failed:\s*/, "")}`);
    }
    throw error;
  }
}

function wrapBasicEmailHtml(title: string, bodyHtml: string, footerNote: string): string {
  return `<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f9f9f8; margin: 0; padding: 24px; color: #18181b;">
    <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
      <div style="font-size: 20px; font-weight: 500; margin-bottom: 18px; color: #18181b;">homyz</div>
      <h2 style="font-size: 20px; font-weight: 500; margin: 0 0 12px 0; color: #18181b;">${escapeHtml(title)}</h2>
      <div style="font-size: 14px; line-height: 1.6; color: #3f3f46;">${bodyHtml}</div>
      <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">${escapeHtml(footerNote)}</div>
    </div>
  </body>
</html>`;
}

export async function sendVerificationEmail(
  to: string,
  token: string,
): Promise<void> {
  const url = `${appUrl()}/verify?token=${encodeURIComponent(token)}`;
  await deliver({
    to,
    subject: "Verify your email",
    text: `Confirm your email address to finish setting up your Homyz account:\n${url}`,
    html: wrapBasicEmailHtml(
      "Verify your email address",
      `<p style="margin:0 0 16px;">Confirm your email address to finish setting up your Homyz account.</p><p style="margin:0 0 18px;"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1f1f1f;color:#ffffff;font-weight:500;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:9999px;">Verify email</a></p><p style="margin:0;font-size:12px;color:#71717a;word-break:break-all;">Or open this link: ${escapeHtml(url)}</p>`,
      "© 2026 Homyz, Inc. • Account Security",
    ),
  });
}

export async function sendPasswordResetEmail(
  to: string,
  token: string,
): Promise<void> {
  const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await deliver({
    to,
    subject: "Reset your password",
    text: `Reset your Homyz password using this link (expires in 1 hour):\n${url}`,
    html: wrapBasicEmailHtml(
      "Reset your password",
      `<p style="margin:0 0 16px;">Use the button below to reset your Homyz password. This link expires in 1 hour.</p><p style="margin:0 0 18px;"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1f1f1f;color:#ffffff;font-weight:500;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:9999px;">Reset password</a></p><p style="margin:0;font-size:12px;color:#71717a;word-break:break-all;">Or open this link: ${escapeHtml(url)}</p>`,
      "© 2026 Homyz, Inc. • Account Security",
    ),
  });
}

export async function sendListingCoHostInvitationEmail(params: {
  to: string;
  hostName?: string | null;
  listingTitle: string;
  invitationUrl: string;
}): Promise<void> {
  const host = params.hostName?.trim() || "A Homyz host";
  const hostHtml = escapeHtml(host);
  const listingTitleHtml = escapeHtml(params.listingTitle);
  const invitationUrlHtml = escapeHtml(params.invitationUrl);
  await deliver(
    {
      to: params.to,
      subject: `You're invited to co-host “${params.listingTitle}” on Homyz`,
      text: `${host} invited you to co-host “${params.listingTitle}” on Homyz. Sign in or create an account, then accept the invitation:\n${params.invitationUrl}\n\nThis invitation expires in 7 days.`,
      html: wrapBasicEmailHtml(
        "You're invited to co-host on Homyz",
        `<p style="margin:0 0 14px;">${hostHtml} invited you to help co-host <span style="font-weight:500;color:#18181b;">${listingTitleHtml}</span> on Homyz.</p><p style="margin:0 0 20px;"><a href="${invitationUrlHtml}" style="display:inline-block;background:#1f1f1f;color:#ffffff;font-weight:500;font-size:14px;text-decoration:none;padding:12px 24px;border-radius:9999px;">Accept co-host invitation</a></p><p style="margin:0 0 10px;font-size:12px;color:#71717a;">This invitation expires in 7 days.</p><p style="margin:0;font-size:12px;color:#71717a;word-break:break-all;">If the button doesn't work, open: ${invitationUrlHtml}</p>`,
        "© 2026 Homyz, Inc. • Co-Hosting Invitations",
      ),
    },
    { requireDelivery: true },
  );
}

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  await deliver({
    to,
    subject: "Your Homyz verification code",
    text: `Your verification code is ${code}. It expires shortly. Do not share it with anyone.`,
    html: wrapBasicEmailHtml(
      "Your verification code",
      `<p style="margin:0 0 16px;">Enter the following verification code to continue on Homyz:</p><div style="background:#fafaf9;border:1px dashed #d4d4d8;border-radius:12px;padding:18px;text-align:center;margin:0 0 16px;font-family:'Courier New',Courier,monospace;font-size:30px;font-weight:500;letter-spacing:6px;color:#18181b;">${escapeHtml(code)}</div><p style="margin:0;font-size:12px;color:#71717a;">Do not share this code with anyone.</p>`,
      "© 2026 Homyz, Inc. • Verification",
    ),
  });
}

export async function sendTwoFactorOtpEmail(
  to: string,
  code: string,
  roleName: string = "Privileged",
): Promise<void> {
  const text = `Your Homyz Two-Factor Authentication code is: ${code}\n\nThis security code expires in 5 minutes. If you did not request this login attempt for your ${roleName} account, please change your password immediately.`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f9f9f8; margin: 0; padding: 24px; color: #18181b; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
          .logo { font-size: 20px; font-weight: 700; color: #18181b; margin-bottom: 24px; }
          .badge { display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px; }
          .code-box { background: #fafaf9; border: 1px dashed #d4d4d8; border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0; }
          .code { font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; color: #18181b; }
          .expiry { font-size: 12px; color: #71717a; margin-top: 8px; }
          .footer { margin-top: 32px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="logo">homyz</div>
          <div class="badge">${roleName} Security Protection</div>
          <h2 style="font-size: 18px; font-weight: 700; margin: 0 0 8px 0;">Two-Factor Authentication Code</h2>
          <p style="font-size: 13px; color: #52525b; line-height: 1.5; margin: 0;">
            Use the following 6-digit security code to complete your login to Homyz:
          </p>
          <div class="code-box">
            <div class="code">${code}</div>
            <div class="expiry">Valid for 5 minutes • Do not share this code</div>
          </div>
          <p style="font-size: 12px; color: #71717a; line-height: 1.4; margin: 0;">
            If you did not initiate this login request, your password may be compromised. Please reset your password immediately.
          </p>
          <div class="footer">
            © 2026 Homyz, Inc. • High-Security Authentication Verification
          </div>
        </div>
      </body>
    </html>
  `;

  await deliver({
    to,
    subject: `Your Homyz 2FA Code: ${code}`,
    text,
    html,
  });
}

export async function sendAdminInvitationEmail(
  to: string,
  name: string | null,
  invitationUrl: string,
  roleName: string = "Administrator",
  expiresInText: string = "24 hours",
  inviterName?: string,
  customMessage?: string,
): Promise<void> {
  const text = `Hello ${name || "Administrator"},\n\nYou're invited to join the Homyz Admin Panel as a ${roleName}.\n${inviterName ? `Invited by: ${inviterName}\n` : ""}${customMessage ? `\nNote: "${customMessage}"\n` : ""}\nClick below to securely activate your account and create your own password:\n${invitationUrl}\n\nThis invitation expires in ${expiresInText}.\n\nIf you did not expect this invitation, please ignore this email.\n\nBest regards,\nHomyz Admin Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f9f9f8; margin: 0; padding: 24px; color: #18181b; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
          .logo { font-size: 20px; font-weight: 700; color: #18181b; margin-bottom: 24px; }
          .badge { display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px; }
          .role-box { background: #fafaf9; border: 1px solid #e4e4e7; border-radius: 12px; padding: 18px 20px; margin: 20px 0; }
          .role-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: #71717a; margin-bottom: 3px; }
          .role-val { font-size: 16px; font-weight: 700; color: #18181b; }
          .msg-box { font-size: 13px; font-style: italic; color: #52525b; background: #f4f4f5; border-left: 3px solid #fbde9b; padding: 10px 14px; margin-top: 12px; border-radius: 4px; }
          .cta-btn { display: inline-block; background-color: #fbde9b; color: #18181b; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px; margin: 20px 0 12px 0; text-align: center; shadow: 0 2px 4px rgba(0,0,0,0.1); }
          .security-note { font-size: 12px; color: #71717a; line-height: 1.5; margin-top: 24px; padding-top: 16px; border-top: 1px solid #f4f4f5; }
          .footer { margin-top: 24px; font-size: 11px; color: #a1a1aa; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="logo">homyz</div>
          <div class="badge">Admin Invitation</div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">You're invited to join the Admin Panel</h2>
          <p style="font-size: 14px; color: #52525b; line-height: 1.5; margin: 0;">
            Hello <strong>${name || "Administrator"}</strong>, ${inviterName ? `<strong>${inviterName}</strong> has invited you` : "you have been invited"} to join the Homyz administrative team.
          </p>
          <div class="role-box">
            <div class="role-label">Assigned Role</div>
            <div class="role-val">${roleName}</div>
            ${customMessage ? `<div class="msg-box">"${customMessage}"</div>` : ""}
          </div>
          <p style="font-size: 13px; color: #52525b; margin-bottom: 4px;">
            Click below to securely activate your account and create your own password.
          </p>
          <div>
            <a href="${invitationUrl}" class="cta-btn">Accept Invitation & Set Password</a>
          </div>
          <p style="font-size: 12px; color: #71717a; margin-top: 8px;">
            ⏱️ This invitation expires in <strong>${expiresInText}</strong>.
          </p>
          <div class="security-note">
            🔐 <strong>Security Requirement</strong>: For maximum security, you will create your own confidential password directly on Homyz. Nobody else will see or know your password.
          </div>
          <div class="footer">
            © 2026 Homyz, Inc. • High-Security Administrator Invitation
          </div>
        </div>
      </body>
    </html>
  `;

  await deliver({
    to,
    subject: `You're invited to join the Homyz Admin Panel (${roleName})`,
    text,
    html,
  });
}

export async function sendHostDocumentActionEmail(params: {
  to: string;
  applicantName: string;
  applicationId: string;
  documentType: string;
  actionType: "REJECTED" | "RESUBMISSION_REQUESTED";
  reason: string;
  instructions?: string;
}): Promise<void> {
  const { to, applicantName, applicationId, documentType, actionType, reason, instructions } = params;
  const onboardingUrl = `${appUrl()}/onboarding/hosts?appId=${encodeURIComponent(applicationId)}`;
  const title = actionType === "RESUBMISSION_REQUESTED" 
    ? "Document Re-submission Requested" 
    : "Document Update Required";

  const text = `Hello ${applicantName},\n\nRegarding your host registration application (${applicationId}):\nYour ${documentType} requires attention.\n\nReason: ${reason}\n${instructions ? `Instructions: ${instructions}\n` : ""}\nPlease log in to continue your host onboarding resubmission:\n${onboardingUrl}\n\nBest regards,\nHomyz Host Verification Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background-color: #f9f9f8; margin: 0; padding: 24px; color: #18181b; }
          .container { max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
          .logo { font-size: 20px; font-weight: 700; color: #18181b; margin-bottom: 24px; }
          .badge { display: inline-block; background-color: #fee2e2; color: #991b1b; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px; }
          .info-box { background: #fafaf9; border: 1px solid #e4e4e7; border-radius: 12px; padding: 18px 20px; margin: 20px 0; }
          .info-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; color: #71717a; margin-bottom: 3px; }
          .info-val { font-size: 15px; font-weight: 700; color: #18181b; }
          .reason-box { font-size: 13px; color: #7f1d1d; background: #fef2f2; border-left: 3px solid #ef4444; padding: 10px 14px; margin-top: 12px; border-radius: 4px; }
          .cta-btn { display: inline-block; background-color: #fbde9b; color: #18181b; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px; margin: 20px 0 12px 0; text-align: center; }
          .footer { margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="logo">homyz</div>
          <div class="badge">Host Onboarding Verification</div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">${title}</h2>
          <p style="font-size: 14px; color: #52525b; line-height: 1.5; margin: 0;">
            Hello <strong>${applicantName}</strong>, our review team has checked your registration application (<strong>${applicationId}</strong>).
          </p>
          <div class="info-box">
            <div class="info-label">Document</div>
            <div class="info-val">${documentType}</div>
            <div class="reason-box">
              <strong>Reason:</strong> ${reason}
              ${instructions ? `<br/><br/><strong>Instructions:</strong> ${instructions}` : ""}
            </div>
          </div>
          <p style="font-size: 13px; color: #52525b;">
            Please click below to upload a clear replacement document and continue your onboarding.
          </p>
          <div>
            <a href="${onboardingUrl}" class="cta-btn">Update & Upload Document</a>
          </div>
          <div class="footer">
            © 2026 Homyz, Inc. • Host Registration Verification
          </div>
        </div>
      </body>
    </html>
  `;

  await deliver({
    to,
    subject: `[Homyz] ${title} for Application ${applicationId}`,
    text,
    html,
  });
}

export async function sendHostActionInfoRequestEmail(params: {
  to: string;
  applicantName: string;
  applicationId: string;
  informationRequired: string;
  reason: string;
  deadline?: string | Date | null;
}): Promise<void> {
  const { to, applicantName, applicationId, informationRequired, reason, deadline } = params;
  const onboardingUrl = `${appUrl()}/onboarding/hosts?appId=${encodeURIComponent(applicationId)}`;
  const deadlineText = deadline ? new Date(deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null;

  const text = `Hello ${applicantName},\n\nAdditional information is required for your Homyz Host Application (${applicationId}).\n\nInformation Required: ${informationRequired}\nReason: ${reason}\n${deadlineText ? `Deadline: ${deadlineText}\n` : ""}\nPlease log in to provide the required information:\n${onboardingUrl}\n\nBest regards,\nHomyz Compliance Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f9f9f8; padding: 24px; color: #18181b;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
          <div style="font-size: 20px; font-weight: 700; margin-bottom: 16px;">homyz</div>
          <div style="display: inline-block; background-color: #fef3c7; color: #92400e; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px;">Action Required</div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">Additional Information Needed</h2>
          <p style="font-size: 14px; color: #52525b;">Hello <strong>${applicantName}</strong>, our compliance team requires additional information to finalize your host application (<strong>${applicationId}</strong>).</p>
          <div style="background: #fafaf9; border: 1px solid #e4e4e7; border-radius: 12px; padding: 18px; margin: 20px 0;">
            <div style="font-size: 11px; font-weight: 600; text-transform: uppercase; color: #71717a; margin-bottom: 4px;">Information Required</div>
            <div style="font-size: 15px; font-weight: 700; color: #18181b; margin-bottom: 12px;">${informationRequired}</div>
            <div style="font-size: 13px; color: #3f3f46;"><strong>Reason:</strong> ${reason}</div>
            ${deadlineText ? `<div style="font-size: 12px; color: #b45309; margin-top: 8px;">⏱️ Please submit before <strong>${deadlineText}</strong>.</div>` : ""}
          </div>
          <div><a href="${onboardingUrl}" style="display: inline-block; background-color: #fbde9b; color: #18181b; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px;">Submit Required Info</a></div>
          <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">© 2026 Homyz, Inc. • Host Compliance Team</div>
        </div>
      </body>
    </html>
  `;

  await deliver({ to, subject: `[Homyz] Action Required: Application ${applicationId}`, text, html });
}

export async function sendHostApplicationApprovalEmail(params: {
  to: string;
  applicantName: string;
  applicationId: string;
}): Promise<void> {
  const { to, applicantName, applicationId } = params;
  const hostPortalUrl = `${appUrl()}/dashboard/host`;

  const text = `Congratulations ${applicantName}!\n\nYour Homyz Host Application (${applicationId}) has been officially APPROVED.\nYour host account is now ACTIVE and you can access your host dashboard to publish listings.\n\nAccess Host Portal: ${hostPortalUrl}\n\nWelcome to Homyz!`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f9f9f8; padding: 24px; color: #18181b;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
          <div style="font-size: 20px; font-weight: 700; margin-bottom: 16px;">homyz</div>
          <div style="display: inline-block; background-color: #dcfce7; color: #166534; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px;">Application Approved</div>
          <h2 style="font-size: 22px; font-weight: 800; margin: 0 0 8px 0; color: #065f46;">Welcome to Homyz Host Platform! 🎉</h2>
          <p style="font-size: 14px; color: #52525b; line-height: 1.5;">Hello <strong>${applicantName}</strong>, we are thrilled to inform you that your host registration application (<strong>${applicationId}</strong>) has passed compliance and is officially approved.</p>
          <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 13px; color: #14532d;">
            ✓ Your host account is fully activated.<br/>
            ✓ You can now list properties, manage calendars, and accept bookings.
          </div>
          <div><a href="${hostPortalUrl}" style="display: inline-block; background-color: #10b981; color: #ffffff; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px;">Go to Host Portal</a></div>
          <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">© 2026 Homyz, Inc. • Host Management</div>
        </div>
      </body>
    </html>
  `;

  await deliver({ to, subject: `🎉 Approved! Welcome to Homyz Host Platform (${applicationId})`, text, html });
}

export async function sendHostApplicationRejectionEmail(params: {
  to: string;
  applicantName: string;
  applicationId: string;
  reason: string;
  explanation?: string;
}): Promise<void> {
  const { to, applicantName, applicationId, reason, explanation } = params;

  const text = `Hello ${applicantName},\n\nWe regret to inform you that your Homyz Host Application (${applicationId}) could not be approved at this time.\n\nReason: ${reason}\n${explanation ? `Details: ${explanation}\n` : ""}\nThank you for your interest in Homyz.`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f9f9f8; padding: 24px; color: #18181b;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
          <div style="font-size: 20px; font-weight: 700; margin-bottom: 16px;">homyz</div>
          <div style="display: inline-block; background-color: #fee2e2; color: #991b1b; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px;">Application Update</div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">Host Application Status</h2>
          <p style="font-size: 14px; color: #52525b;">Hello <strong>${applicantName}</strong>, after reviewing your application (<strong>${applicationId}</strong>), our review team determined we are unable to approve your host registration at this time.</p>
          <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 13px; color: #991b1b;">
            <strong>Primary Reason:</strong> ${reason}<br/>
            ${explanation ? `<br/><strong>Additional Details:</strong> ${explanation}` : ""}
          </div>
          <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">© 2026 Homyz, Inc. • Host Management</div>
        </div>
      </body>
    </html>
  `;

  await deliver({ to, subject: `[Homyz] Application Status Update (${applicationId})`, text, html });
}

export async function sendHostComplianceStatusEmail(params: {
  to: string;
  applicantName: string;
  type: "EXPIRING_SOON" | "EXPIRED" | "RE_VERIFICATION_REQUESTED" | "ACTION_REQUIRED" | "ISSUE_RESOLVED" | "SUSPENDED";
  title: string;
  details: string;
  reason?: string;
  daysRemaining?: number;
}): Promise<void> {
  const { to, applicantName, type, title, details, reason, daysRemaining } = params;
  const portalUrl = `${appUrl()}/dashboard/host`;

  const badgeColor = type === "ISSUE_RESOLVED" ? "#dcfce7" : type === "EXPIRING_SOON" ? "#fef3c7" : "#fee2e2";
  const badgeTextColor = type === "ISSUE_RESOLVED" ? "#166534" : type === "EXPIRING_SOON" ? "#92400e" : "#991b1b";

  const text = `Hello ${applicantName},\n\nCompliance Notification: ${title}\n\n${details}\n${reason ? `Reason: ${reason}\n` : ""}${daysRemaining !== undefined ? `Days Remaining: ${daysRemaining}\n` : ""}\nPlease log in to your Host Portal: ${portalUrl}\n\nBest regards,\nHomyz Host Compliance Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f9f9f8; padding: 24px; color: #18181b;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
          <div style="font-size: 20px; font-weight: 700; margin-bottom: 16px;">homyz</div>
          <div style="display: inline-block; background-color: ${badgeColor}; color: ${badgeTextColor}; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px;">
            Host Compliance & Monitoring
          </div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">${title}</h2>
          <p style="font-size: 14px; color: #52525b;">Hello <strong>${applicantName}</strong>, here is an important update regarding your host compliance status.</p>
          <div style="background: #fafaf9; border: 1px solid #e4e4e7; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 13px; color: #18181b;">
            <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: 600;">${details}</p>
            ${reason ? `<div style="margin-top: 8px; color: #991b1b;"><strong>Reason / Notes:</strong> ${reason}</div>` : ""}
            ${daysRemaining !== undefined ? `<div style="margin-top: 8px; color: #b45309; font-weight: 700;">⏱️ Days Remaining: ${daysRemaining} day(s)</div>` : ""}
          </div>
          <div><a href="${portalUrl}" style="display: inline-block; background-color: #fbde9b; color: #18181b; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px;">Open Host Portal</a></div>
          <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">© 2026 Homyz, Inc. • Host Compliance Team</div>
        </div>
      </body>
    </html>
  `;

  await deliver({ to, subject: `[Homyz Compliance Alert] ${title}`, text, html });
}

export async function sendHostApplicationSubmittedEmail(params: {
  to: string;
  applicantName: string;
  applicationId: string;
}): Promise<void> {
  const { to, applicantName, applicationId } = params;
  const statusUrl = `${appUrl()}/host/onboarding`;

  const text = `Hello ${applicantName},\n\nThank you for submitting your Homyz Host Application (${applicationId}).\nOur administrative review team will examine your application and verification documents.\n\nYou can view your application status anytime here:\n${statusUrl}\n\nBest regards,\nHomyz Host Operations Team`;

  const html = `
    <!DOCTYPE html>
    <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #f9f9f8; padding: 24px; color: #18181b;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px;">
          <div style="font-size: 20px; font-weight: 700; margin-bottom: 16px;">homyz</div>
          <div style="display: inline-block; background-color: #e0f2fe; color: #0369a1; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 9999px; margin-bottom: 16px;">Application Received</div>
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 8px 0;">Host Application Submitted</h2>
          <p style="font-size: 14px; color: #52525b;">Hello <strong>${applicantName}</strong>, thank you for submitting your host application (Application ID: <strong>${applicationId}</strong>).</p>
          <div style="background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 13px; color: #0369a1;">
            ✓ Your application has been logged and queued for administrative review.<br/>
            ✓ Status: <strong>Submitted / In Review</strong>
          </div>
          <div><a href="${statusUrl}" style="display: inline-block; background-color: #fbde9b; color: #18181b; font-weight: 700; font-size: 14px; text-decoration: none; padding: 14px 28px; border-radius: 9999px;">View Application Status</a></div>
          <div style="margin-top: 24px; font-size: 11px; color: #a1a1aa; border-top: 1px solid #f4f4f5; padding-top: 16px;">© 2026 Homyz, Inc. • Host Operations</div>
        </div>
      </body>
    </html>
  `;

  await deliver({ to, subject: `[Homyz] Host Application Received (${applicationId})`, text, html });
}
