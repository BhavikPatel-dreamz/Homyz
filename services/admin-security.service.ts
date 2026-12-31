import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { NotificationType } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { AppError, ErrorCode } from "@/lib/api/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashToken } from "@/lib/auth/tokens";
import {
  generateRecoveryCodes,
  generateTotpSetup,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  verifyTotpCode,
} from "@/lib/auth/totp";
import { parseUserAgent, type DeviceType } from "@/lib/auth/device-info";
import { checkRateLimitAsync, resetRateLimit } from "@/lib/services/rate-limit";
import { sendAdminSecurityAlertEmail } from "@/lib/services/email";
import { invalidateUserCache } from "@/lib/redis/invalidation";
import { auditService } from "@/services/audit.service";
import type {
  AdminChangePasswordInput,
  AdminRegenerateRecoveryCodesInput,
  AdminTwoFactorDisableInput,
  LoginHistoryQuery,
} from "@/lib/validation/admin-security";

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const SUSPICIOUS_FAILURE_THRESHOLD = 5;
const TWO_FACTOR_RATE_LIMIT_MAX = 8;
const TWO_FACTOR_RATE_LIMIT_WINDOW_SEC = 10 * 60;
const PASSWORD_CHANGE_RATE_LIMIT_MAX = 6;
const PASSWORD_CHANGE_RATE_LIMIT_WINDOW_SEC = 15 * 60;

export interface SecurityRequestMeta {
  ip?: string | null;
  userAgent?: string | null;
  location?: string | null;
}

export interface AdminSecurityOverviewDTO {
  passwordLastChangedAt: string | null;
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  twoFactorEnabledAt: string | null;
  twoFactorMandatory: boolean;
  remainingRecoveryCodes: number;
  activeSessionsCount: number;
  lastSuccessfulLogin: {
    at: string;
    ip: string | null;
    device: string;
    browser: string;
    os: string;
    location: string | null;
  } | null;
  recentFailedAttemptsCount: number;
  recommendations: Array<{
    id: string;
    severity: "info" | "warning" | "danger";
    title: string;
    description: string;
  }>;
}

export interface ActiveSessionDTO {
  id: string;
  type: "web" | "mobile";
  deviceType: DeviceType;
  device: string;
  browser: string;
  os: string;
  ip: string | null;
  location: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface LoginHistoryRowDTO {
  id: string;
  createdAt: string;
  device: string;
  deviceType: DeviceType;
  browser: string;
  os: string;
  ip: string | null;
  location: string | null;
  status: "SUCCESS" | "FAILURE";
  method: string;
  description: string;
}

export async function isAdminTwoFactorMandatory(): Promise<boolean> {
  if (
    process.env.ADMIN_REQUIRE_2FA === "true" ||
    process.env.ADMIN_REQUIRE_2FA === "1"
  ) {
    return true;
  }
  try {
    const setting = await prisma.appSettings.findUnique({
      where: { key: "admin_require_2fa" },
      select: { value: true },
    });
    if (!setting) return false;
    return setting.value === true || setting.value === "true";
  } catch {
    return false;
  }
}

async function notifyAdminSecurityEvent(params: {
  userId: string;
  email: string | null;
  title: string;
  message: string;
  dedupeKey: string;
  dedupeWindowMs?: number;
  details?: Array<{ label: string; value: string }>;
}): Promise<void> {
  const dedupeWindowMs = params.dedupeWindowMs ?? 5 * 60 * 1000;
  try {
    const since = new Date(Date.now() - dedupeWindowMs);
    const existing = await prisma.notification.findFirst({
      where: {
        userId: params.userId,
        entityType: "outbox:admin_security",
        entityId: params.dedupeKey,
        createdAt: { gte: since },
      },
      select: { id: true },
    });
    if (existing) return;

    await prisma.notification.create({
      data: {
        userId: params.userId,
        type: NotificationType.SYSTEM,
        title: params.title,
        message: params.message,
        entityType: "outbox:admin_security",
        entityId: params.dedupeKey,
        link: "/admin/security-access",
      },
    });
  } catch (err) {
    console.warn("[admin-security] failed to create security notification", err);
  }

  if (params.email) {
    try {
      await sendAdminSecurityAlertEmail({
        to: params.email,
        title: params.title,
        message: params.message,
        details: params.details,
        actionLabel: "Open Security & Access",
        actionPath: "/admin/security-access",
      });
    } catch (err) {
      console.warn("[admin-security] failed to send security email", err);
    }
  }
}

function formatMetaDetails(meta: SecurityRequestMeta): Array<{ label: string; value: string }> {
  const parsed = parseUserAgent(meta.userAgent);
  const details: Array<{ label: string; value: string }> = [
    { label: "Time (UTC)", value: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC" },
    { label: "Device", value: `${parsed.device} · ${parsed.browser} (${parsed.os})` },
  ];
  if (meta.ip) details.push({ label: "IP Address", value: meta.ip });
  if (meta.location) details.push({ label: "Location", value: meta.location });
  return details;
}

export async function createTrackedWebSession(
  userId: string,
  meta: SecurityRequestMeta = {},
): Promise<{ sessionId: string; expiresAt: Date }> {
  const rawOpaqueId = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const created = await prisma.session.create({
    data: {
      userId,
      sessionToken: hashToken(rawOpaqueId),
      expires: expiresAt,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      location: meta.location ?? null,
      lastActiveAt: new Date(),
    },
    select: { id: true, expires: true },
  });
  return { sessionId: created.id, expiresAt: created.expires };
}

export async function verifyAdminSecondFactor(
  userId: string,
  input: { totpCode?: string | null; recoveryCode?: string | null },
  options: { rateLimitPrefix?: string } = {},
): Promise<{ method: "totp" | "recovery_code" }> {
  const prefix = options.rateLimitPrefix ?? "admin-2fa-verify";
  const rl = await checkRateLimitAsync(
    `${prefix}:${userId}`,
    TWO_FACTOR_RATE_LIMIT_MAX,
    TWO_FACTOR_RATE_LIMIT_WINDOW_SEC,
  );
  if (!rl.allowed) {
    throw AppError.rateLimited(
      `Too many verification attempts. Try again in ${rl.retryAfter}s.`,
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      twoFactorEnabled: true,
      twoFactorSecretEncrypted: true,
      twoFactorLastUsedStep: true,
    },
  });
  if (!user || !user.twoFactorEnabled || !user.twoFactorSecretEncrypted) {
    throw AppError.badRequest("Two-factor authentication is not enabled.");
  }

  const totpInput = input.totpCode?.trim();
  if (totpInput) {
    const result = verifyTotpCode(
      user.twoFactorSecretEncrypted,
      totpInput,
      user.email || user.id,
      user.twoFactorLastUsedStep,
    );
    if (result.replayed) {
      throw AppError.validation("This verification code has already been used. Wait for the next code.");
    }
    if (!result.valid || result.matchedStep === null) {
      throw AppError.validation("Invalid verification code. Please try again.");
    }

    const updated = await prisma.user.updateMany({
      where: {
        id: userId,
        OR: [
          { twoFactorLastUsedStep: null },
          { twoFactorLastUsedStep: { lt: result.matchedStep } },
        ],
      },
      data: { twoFactorLastUsedStep: result.matchedStep },
    });
    if (updated.count === 0) {
      throw AppError.validation("This verification code has already been used. Wait for the next code.");
    }

    resetRateLimit(`${prefix}:${userId}`);
    return { method: "totp" };
  }

  const recoveryInput = input.recoveryCode?.trim();
  if (recoveryInput) {
    const unusedCodes = await prisma.adminRecoveryCode.findMany({
      where: { userId, usedAt: null },
      select: { id: true, codeHash: true },
    });

    for (const candidate of unusedCodes) {
      const matched = await verifyRecoveryCodeHash(recoveryInput, candidate.codeHash);
      if (matched) {
        const consumed = await prisma.adminRecoveryCode.updateMany({
          where: { id: candidate.id, usedAt: null },
          data: { usedAt: new Date() },
        });
        if (consumed.count === 1) {
          resetRateLimit(`${prefix}:${userId}`);
          return { method: "recovery_code" };
        }
      }
    }

    throw AppError.validation("Invalid or already used recovery code.");
  }

  throw AppError.validation("Enter your 6-digit authenticator code or a recovery code.");
}

export async function recordAdminLoginSuccessAlerts(params: {
  userId: string;
  email: string | null;
  meta: SecurityRequestMeta;
}): Promise<void> {
  const parsed = parseUserAgent(params.meta.userAgent);
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  try {
    const recentLogins = await prisma.auditLog.findMany({
      where: {
        actorId: params.userId,
        action: "ADMIN_LOGIN",
        status: "SUCCESS",
        createdAt: { gte: since },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { userAgent: true },
    });

    const previousLogins = recentLogins.slice(1);
    const hasSeenDevice = previousLogins.some((row) => {
      const prev = parseUserAgent(row.userAgent);
      return (
        prev.device === parsed.device &&
        prev.browser === parsed.browser &&
        prev.os === parsed.os
      );
    });

    if (previousLogins.length > 0 && !hasSeenDevice) {
      await notifyAdminSecurityEvent({
        userId: params.userId,
        email: params.email,
        title: "New device signed in to your admin account",
        message: `A new sign-in was detected from ${parsed.device} using ${parsed.browser} on ${parsed.os}.`,
        dedupeKey: `new-device:${parsed.device}:${parsed.browser}:${parsed.os}`,
        dedupeWindowMs: 30 * 60 * 1000,
        details: formatMetaDetails(params.meta),
      });
    }
  } catch (err) {
    console.warn("[admin-security] new device check failed", err);
  }
}

export async function checkRepeatedFailedLoginsAlert(params: {
  email: string;
  meta: SecurityRequestMeta;
}): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { email: params.email.toLowerCase() },
      select: { id: true, email: true, role: true, adminRoleId: true },
    });
    if (!user || (user.role !== "ADMIN" && !user.adminRoleId)) return;

    const since = new Date(Date.now() - FAILED_LOGIN_WINDOW_MS);
    const failures = await prisma.auditLog.count({
      where: {
        actorEmail: user.email,
        action: { in: ["LOGIN_FAILED", "ADMIN_LOGIN_FAILED"] },
        status: "FAILURE",
        createdAt: { gte: since },
      },
    });

    if (failures >= SUSPICIOUS_FAILURE_THRESHOLD) {
      await notifyAdminSecurityEvent({
        userId: user.id,
        email: user.email,
        title: "Suspicious failed sign-in attempts detected",
        message: `We detected ${failures} failed sign-in attempts for your administrator account in the last 15 minutes.`,
        dedupeKey: `failed-logins:${Math.floor(Date.now() / (30 * 60 * 1000))}`,
        dedupeWindowMs: 30 * 60 * 1000,
        details: formatMetaDetails(params.meta),
      });
    }
  } catch (err) {
    console.warn("[admin-security] repeated failed login check failed", err);
  }
}

async function getSecurityOverview(
  actorId: string,
  actorEmail: string | null,
): Promise<AdminSecurityOverviewDTO> {
  const since30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const now = new Date();

  const [
    user,
    remainingRecoveryCodes,
    webSessionsCount,
    mobileSessionsCount,
    lastLoginLog,
    recentFailedAttemptsCount,
    twoFactorMandatory,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: actorId },
      select: {
        id: true,
        passwordHash: true,
        passwordChangedAt: true,
        twoFactorEnabled: true,
        twoFactorEnabledAt: true,
        lastLoginAt: true,
        email: true,
      },
    }),
    prisma.adminRecoveryCode.count({
      where: { userId: actorId, usedAt: null },
    }),
    prisma.session.count({
      where: { userId: actorId, isRevoked: false, expires: { gt: now } },
    }),
    prisma.refreshToken.count({
      where: { userId: actorId, revokedAt: null, expiresAt: { gt: now } },
    }),
    prisma.auditLog.findFirst({
      where: {
        actorId,
        action: { in: ["ADMIN_LOGIN", "USER_LOGIN"] },
        status: "SUCCESS",
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, ip: true, userAgent: true, metadata: true },
    }),
    prisma.auditLog.count({
      where: {
        status: "FAILURE",
        action: { in: ["LOGIN_FAILED", "ADMIN_LOGIN_FAILED"] },
        createdAt: { gte: since30Days },
        OR: [
          { actorId },
          ...(actorEmail ? [{ actorEmail: actorEmail.toLowerCase() }] : []),
        ],
      },
    }),
    isAdminTwoFactorMandatory(),
  ]);

  if (!user) throw AppError.notFound("Administrator account not found");

  const recommendations: AdminSecurityOverviewDTO["recommendations"] = [];
  if (!user.twoFactorEnabled) {
    recommendations.push({
      id: "enable_2fa",
      severity: twoFactorMandatory ? "danger" : "warning",
      title: twoFactorMandatory
        ? "Two-factor authentication is required"
        : "Enable two-factor authentication",
      description:
        "Protect your administrator account with an authenticator app to prevent unauthorized sign-ins.",
    });
  } else if (remainingRecoveryCodes <= 3) {
    recommendations.push({
      id: "low_recovery_codes",
      severity: "warning",
      title: "Low recovery codes remaining",
      description: `You only have ${remainingRecoveryCodes} unused recovery code(s). Regenerate a fresh set so you don't get locked out.`,
    });
  }

  if (recentFailedAttemptsCount >= 3) {
    recommendations.push({
      id: "recent_failures",
      severity: "danger",
      title: "Review recent failed sign-in attempts",
      description: `There were ${recentFailedAttemptsCount} failed sign-in attempts in the last 30 days. Check your login history and active sessions.`,
    });
  }

  if (webSessionsCount + mobileSessionsCount > 5) {
    recommendations.push({
      id: "many_sessions",
      severity: "info",
      title: "Review active sessions",
      description: "You have more than 5 active devices signed in. Revoke any devices you no longer use.",
    });
  }

  const lastLoginMeta =
    lastLoginLog?.metadata && typeof lastLoginLog.metadata === "object" && !Array.isArray(lastLoginLog.metadata)
      ? (lastLoginLog.metadata as Record<string, unknown>)
      : null;
  const parsedLastUa = parseUserAgent(lastLoginLog?.userAgent);
  const lastSuccessfulLogin = lastLoginLog
    ? {
        at: lastLoginLog.createdAt.toISOString(),
        ip: lastLoginLog.ip ?? null,
        device: parsedLastUa.device,
        browser: parsedLastUa.browser,
        os: parsedLastUa.os,
        location: typeof lastLoginMeta?.location === "string" ? lastLoginMeta.location : null,
      }
    : user.lastLoginAt
      ? {
          at: user.lastLoginAt.toISOString(),
          ip: null,
          device: "Unknown device",
          browser: "Unknown browser",
          os: "Unknown OS",
          location: null,
        }
      : null;

  return {
    passwordLastChangedAt: user.passwordChangedAt ? user.passwordChangedAt.toISOString() : null,
    hasPassword: Boolean(user.passwordHash),
    twoFactorEnabled: user.twoFactorEnabled,
    twoFactorEnabledAt: user.twoFactorEnabledAt ? user.twoFactorEnabledAt.toISOString() : null,
    twoFactorMandatory,
    remainingRecoveryCodes,
    activeSessionsCount: webSessionsCount + mobileSessionsCount,
    lastSuccessfulLogin,
    recentFailedAttemptsCount,
    recommendations,
  };
}

async function changePassword(
  actorId: string,
  input: AdminChangePasswordInput,
  currentSessionId: string | undefined,
  meta: SecurityRequestMeta = {},
): Promise<{ success: true; rotatedSessionId: string; tokenVersion: number }> {
  const rl = await checkRateLimitAsync(
    `admin-pw-change:${actorId}`,
    PASSWORD_CHANGE_RATE_LIMIT_MAX,
    PASSWORD_CHANGE_RATE_LIMIT_WINDOW_SEC,
  );
  if (!rl.allowed) {
    throw AppError.rateLimited(
      `Too many password change attempts. Try again in ${rl.retryAfter}s.`,
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: {
      id: true,
      email: true,
      passwordHash: true,
      twoFactorEnabled: true,
      tokenVersion: true,
    },
  });
  if (!user || !user.passwordHash) {
    throw AppError.badRequest("Password change is not available for this account.");
  }

  const validCurrent = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!validCurrent) {
    await auditService.record({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_PASSWORD_CHANGE_FAILED",
      resourceType: "User",
      resourceId: user.id,
      description: "Failed password change attempt (incorrect current password)",
      status: "FAILURE",
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });
    throw AppError.validation("Current password is incorrect.", [
      { path: "currentPassword", message: "Current password is incorrect." },
    ]);
  }

  const isSameAsCurrent = await verifyPassword(input.newPassword, user.passwordHash);
  if (isSameAsCurrent) {
    throw AppError.validation("New password must be different from your current password.", [
      { path: "newPassword", message: "New password must be different from your current password." },
    ]);
  }

  if (user.twoFactorEnabled) {
    await verifyAdminSecondFactor(
      user.id,
      { totpCode: input.totpCode, recoveryCode: input.recoveryCode },
      { rateLimitPrefix: "admin-pw-2fa" },
    );
  }

  const newHash = await hashPassword(input.newPassword);
  const rotatedTokenOpaque = randomBytes(32).toString("hex");
  const newExpires = new Date(Date.now() + SESSION_DURATION_MS);

  const [updatedUser, , , rotatedSession] = await prisma.$transaction([
    prisma.user.update({
      where: { id: actorId },
      data: {
        passwordHash: newHash,
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
      },
      select: { tokenVersion: true, email: true },
    }),
    prisma.session.updateMany({
      where: {
        userId: actorId,
        isRevoked: false,
      },
      data: { isRevoked: true, expires: new Date(0) },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
    prisma.session.create({
      data: {
        userId: actorId,
        sessionToken: hashToken(rotatedTokenOpaque),
        expires: newExpires,
        ip: meta.ip ?? null,
        userAgent: meta.userAgent ?? null,
        location: meta.location ?? null,
        lastActiveAt: new Date(),
      },
      select: { id: true },
    }),
  ]);

  await invalidateUserCache(actorId);
  resetRateLimit(`admin-pw-change:${actorId}`);

  await auditService.record({
    actorId,
    actorEmail: updatedUser.email,
    action: "ADMIN_PASSWORD_CHANGED",
    resourceType: "User",
    resourceId: actorId,
    description: "Administrator changed their password and rotated their session",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    metadata: {
      previousSessionId: currentSessionId ?? null,
      rotatedSessionId: rotatedSession.id,
      twoFactorVerified: user.twoFactorEnabled,
    },
  });

  await notifyAdminSecurityEvent({
    userId: actorId,
    email: updatedUser.email,
    title: "Your administrator password was changed",
    message:
      "Your password was updated and all other active sessions have been signed out.",
    dedupeKey: `pw-changed:${rotatedSession.id}`,
    details: formatMetaDetails(meta),
  });

  return {
    success: true,
    rotatedSessionId: rotatedSession.id,
    tokenVersion: updatedUser.tokenVersion,
  };
}

async function setupTwoFactor(
  actorId: string,
  currentPassword: string,
  meta: SecurityRequestMeta = {},
): Promise<{ qrCodeDataUrl: string; manualKey: string; otpauthUri: string }> {
  const rl = await checkRateLimitAsync(
    `admin-2fa-setup:${actorId}`,
    TWO_FACTOR_RATE_LIMIT_MAX,
    TWO_FACTOR_RATE_LIMIT_WINDOW_SEC,
  );
  if (!rl.allowed) {
    throw AppError.rateLimited(`Too many setup attempts. Try again in ${rl.retryAfter}s.`);
  }

  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, email: true, passwordHash: true, twoFactorEnabled: true },
  });
  if (!user || !user.passwordHash) {
    throw AppError.badRequest("Password verification is unavailable for this account.");
  }
  if (user.twoFactorEnabled) {
    throw AppError.conflict("Two-factor authentication is already enabled.");
  }

  const validPassword = await verifyPassword(currentPassword, user.passwordHash);
  if (!validPassword) {
    throw AppError.validation("Current password is incorrect.", [
      { path: "currentPassword", message: "Current password is incorrect." },
    ]);
  }

  const setup = await generateTotpSetup(user.email || user.id);
  await prisma.user.update({
    where: { id: actorId },
    data: { twoFactorPendingSecretEncrypted: setup.encryptedSecret },
  });

  await auditService.record({
    actorId,
    actorEmail: user.email,
    action: "ADMIN_2FA_SETUP_STARTED",
    resourceType: "User",
    resourceId: actorId,
    description: "Administrator initiated two-factor authentication setup",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });

  return {
    qrCodeDataUrl: setup.qrCodeDataUrl,
    manualKey: setup.manualKey,
    otpauthUri: setup.otpauthUri,
  };
}

async function verifyAndEnableTwoFactor(
  actorId: string,
  code: string,
  meta: SecurityRequestMeta = {},
): Promise<{ enabled: true; recoveryCodes: string[] }> {
  const rl = await checkRateLimitAsync(
    `admin-2fa-enable:${actorId}`,
    TWO_FACTOR_RATE_LIMIT_MAX,
    TWO_FACTOR_RATE_LIMIT_WINDOW_SEC,
  );
  if (!rl.allowed) {
    throw AppError.rateLimited(`Too many verification attempts. Try again in ${rl.retryAfter}s.`);
  }

  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: {
      id: true,
      email: true,
      twoFactorEnabled: true,
      twoFactorPendingSecretEncrypted: true,
    },
  });
  if (!user) throw AppError.notFound("Administrator account not found.");
  if (user.twoFactorEnabled) {
    throw AppError.conflict("Two-factor authentication is already enabled.");
  }
  if (!user.twoFactorPendingSecretEncrypted) {
    throw AppError.badRequest("Start two-factor setup before verifying a code.");
  }

  const result = verifyTotpCode(
    user.twoFactorPendingSecretEncrypted,
    code,
    user.email || user.id,
    null,
  );
  if (!result.valid || result.matchedStep === null) {
    throw AppError.validation("Invalid 6-digit verification code. Check your authenticator app and try again.");
  }

  const recoveryCodes = generateRecoveryCodes(10);
  const hashedCodes = await Promise.all(
    recoveryCodes.map(async (c) => ({ userId: actorId, codeHash: await hashRecoveryCode(c) })),
  );

  await prisma.$transaction([
    prisma.user.update({
      where: { id: actorId },
      data: {
        twoFactorEnabled: true,
        twoFactorSecretEncrypted: user.twoFactorPendingSecretEncrypted,
        twoFactorPendingSecretEncrypted: null,
        twoFactorEnabledAt: new Date(),
        twoFactorLastUsedStep: result.matchedStep,
      },
    }),
    prisma.adminRecoveryCode.deleteMany({ where: { userId: actorId } }),
    prisma.adminRecoveryCode.createMany({ data: hashedCodes }),
  ]);

  await invalidateUserCache(actorId);
  resetRateLimit(`admin-2fa-enable:${actorId}`);

  await auditService.record({
    actorId,
    actorEmail: user.email,
    action: "ADMIN_2FA_ENABLED",
    resourceType: "User",
    resourceId: actorId,
    description: "Administrator enabled TOTP two-factor authentication",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });

  await notifyAdminSecurityEvent({
    userId: actorId,
    email: user.email,
    title: "Two-factor authentication enabled",
    message:
      "Authenticator-app two-factor authentication is now enabled on your administrator account.",
    dedupeKey: `2fa-enabled:${Date.now()}`,
    details: formatMetaDetails(meta),
  });

  return { enabled: true, recoveryCodes };
}

async function disableTwoFactor(
  actorId: string,
  input: AdminTwoFactorDisableInput,
  meta: SecurityRequestMeta = {},
): Promise<{ enabled: false }> {
  const mandatory = await isAdminTwoFactorMandatory();
  if (mandatory) {
    throw new AppError(
      ErrorCode.FORBIDDEN,
      "Two-factor authentication is required by platform security policy and cannot be disabled.",
      403,
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, email: true, passwordHash: true, twoFactorEnabled: true },
  });
  if (!user || !user.passwordHash) {
    throw AppError.badRequest("Password verification is unavailable for this account.");
  }
  if (!user.twoFactorEnabled) {
    throw AppError.badRequest("Two-factor authentication is not currently enabled.");
  }

  const validPassword = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!validPassword) {
    throw AppError.validation("Current password is incorrect.", [
      { path: "currentPassword", message: "Current password is incorrect." },
    ]);
  }

  await verifyAdminSecondFactor(
    actorId,
    { totpCode: input.totpCode, recoveryCode: input.recoveryCode },
    { rateLimitPrefix: "admin-2fa-disable" },
  );

  await prisma.$transaction([
    prisma.user.update({
      where: { id: actorId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecretEncrypted: null,
        twoFactorPendingSecretEncrypted: null,
        twoFactorEnabledAt: null,
        twoFactorLastUsedStep: null,
      },
    }),
    prisma.adminRecoveryCode.deleteMany({ where: { userId: actorId } }),
  ]);

  await invalidateUserCache(actorId);

  await auditService.record({
    actorId,
    actorEmail: user.email,
    action: "ADMIN_2FA_DISABLED",
    resourceType: "User",
    resourceId: actorId,
    description: "Administrator disabled two-factor authentication",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });

  await notifyAdminSecurityEvent({
    userId: actorId,
    email: user.email,
    title: "Two-factor authentication disabled",
    message:
      "Two-factor authentication was disabled on your administrator account. If you did not do this, secure your account immediately.",
    dedupeKey: `2fa-disabled:${Date.now()}`,
    details: formatMetaDetails(meta),
  });

  return { enabled: false };
}

async function regenerateRecoveryCodes(
  actorId: string,
  input: AdminRegenerateRecoveryCodesInput,
  meta: SecurityRequestMeta = {},
): Promise<{ recoveryCodes: string[] }> {
  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: { id: true, email: true, passwordHash: true, twoFactorEnabled: true },
  });
  if (!user || !user.passwordHash) {
    throw AppError.badRequest("Password verification is unavailable for this account.");
  }
  if (!user.twoFactorEnabled) {
    throw AppError.badRequest("Two-factor authentication must be enabled to regenerate recovery codes.");
  }

  const validPassword = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!validPassword) {
    throw AppError.validation("Current password is incorrect.", [
      { path: "currentPassword", message: "Current password is incorrect." },
    ]);
  }

  await verifyAdminSecondFactor(
    actorId,
    { totpCode: input.totpCode, recoveryCode: input.recoveryCode },
    { rateLimitPrefix: "admin-2fa-regen" },
  );

  const recoveryCodes = generateRecoveryCodes(10);
  const hashedCodes = await Promise.all(
    recoveryCodes.map(async (c) => ({ userId: actorId, codeHash: await hashRecoveryCode(c) })),
  );

  await prisma.$transaction([
    prisma.adminRecoveryCode.deleteMany({ where: { userId: actorId } }),
    prisma.adminRecoveryCode.createMany({ data: hashedCodes }),
  ]);

  await auditService.record({
    actorId,
    actorEmail: user.email,
    action: "ADMIN_RECOVERY_CODES_REGENERATED",
    resourceType: "User",
    resourceId: actorId,
    description: "Administrator regenerated 2FA recovery codes (previous codes invalidated)",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });

  await notifyAdminSecurityEvent({
    userId: actorId,
    email: user.email,
    title: "Two-factor recovery codes regenerated",
    message:
      "A new set of recovery codes was generated for your administrator account. All previous recovery codes have been invalidated.",
    dedupeKey: `2fa-regen:${Date.now()}`,
    details: formatMetaDetails(meta),
  });

  return { recoveryCodes };
}

async function listActiveSessions(
  actorId: string,
  currentSessionId?: string,
): Promise<ActiveSessionDTO[]> {
  const now = new Date();
  const [webSessions, refreshTokens] = await Promise.all([
    prisma.session.findMany({
      where: { userId: actorId, isRevoked: false, expires: { gt: now } },
      orderBy: { lastActiveAt: "desc" },
      select: {
        id: true,
        ip: true,
        location: true,
        userAgent: true,
        createdAt: true,
        lastActiveAt: true,
        expires: true,
      },
    }),
    prisma.refreshToken.findMany({
      where: { userId: actorId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        ip: true,
        userAgent: true,
        createdAt: true,
        expiresAt: true,
      },
    }),
  ]);

  const rows: ActiveSessionDTO[] = [
    ...webSessions.map((s) => {
      const parsed = parseUserAgent(s.userAgent);
      return {
        id: s.id,
        type: "web" as const,
        deviceType: parsed.deviceType,
        device: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        ip: s.ip,
        location: s.location,
        createdAt: s.createdAt.toISOString(),
        lastActiveAt: s.lastActiveAt.toISOString(),
        expiresAt: s.expires.toISOString(),
        isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
      };
    }),
    ...refreshTokens.map((r) => {
      const parsed = parseUserAgent(r.userAgent);
      return {
        id: r.id,
        type: "mobile" as const,
        deviceType: parsed.deviceType,
        device: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        ip: r.ip,
        location: null,
        createdAt: r.createdAt.toISOString(),
        lastActiveAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        isCurrent: false,
      };
    }),
  ];

  return rows.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime();
  });
}

async function revokeOwnSession(
  actorId: string,
  actorEmail: string | null,
  sessionId: string,
  meta: SecurityRequestMeta = {},
): Promise<{ revoked: true; sessionId: string; type: "web" | "mobile" }> {
  const web = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true, isRevoked: true },
  });
  if (web) {
    if (web.userId !== actorId) {
      throw AppError.forbidden("You cannot revoke another administrator's session.");
    }
    await prisma.session.update({
      where: { id: sessionId },
      data: { isRevoked: true, expires: new Date(0) },
    });
    await auditService.record({
      actorId,
      actorEmail,
      action: "SESSION_REVOKED",
      resourceType: "Session",
      resourceId: sessionId,
      description: "Administrator revoked their own web session",
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });
    return { revoked: true, sessionId, type: "web" };
  }

  const mobile = await prisma.refreshToken.findUnique({
    where: { id: sessionId },
    select: { id: true, userId: true },
  });
  if (mobile) {
    if (mobile.userId !== actorId) {
      throw AppError.forbidden("You cannot revoke another administrator's session.");
    }
    await prisma.refreshToken.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    await auditService.record({
      actorId,
      actorEmail,
      action: "SESSION_REVOKED",
      resourceType: "RefreshToken",
      resourceId: sessionId,
      description: "Administrator revoked their own mobile session",
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
    });
    return { revoked: true, sessionId, type: "mobile" };
  }

  throw AppError.notFound("Session not found.");
}

async function revokeOtherSessions(
  actorId: string,
  actorEmail: string | null,
  currentSessionId: string | undefined,
  meta: SecurityRequestMeta = {},
): Promise<{ revokedCount: number }> {
  const [webResult, mobileResult] = await Promise.all([
    prisma.session.updateMany({
      where: {
        userId: actorId,
        isRevoked: false,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
      data: { isRevoked: true, expires: new Date(0) },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: actorId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  const revokedCount = webResult.count + mobileResult.count;

  await auditService.record({
    actorId,
    actorEmail,
    action: "ALL_SESSIONS_REVOKED",
    resourceType: "User",
    resourceId: actorId,
    description: `Administrator signed out ${revokedCount} other active session(s)`,
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    metadata: {
      revokedWebSessions: webResult.count,
      revokedMobileSessions: mobileResult.count,
      keptCurrentSessionId: currentSessionId ?? null,
    },
  });

  return { revokedCount };
}

async function listLoginHistory(
  actorId: string,
  actorEmail: string | null,
  query: LoginHistoryQuery,
): Promise<{
  items: LoginHistoryRowDTO[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const skip = (query.page - 1) * query.limit;

  const ownerFilter: Prisma.AuditLogWhereInput = {
    OR: [
      { actorId },
      ...(actorEmail ? [{ actorEmail: actorEmail.toLowerCase() }] : []),
    ],
  };

  const where: Prisma.AuditLogWhereInput = {
    AND: [
      ownerFilter,
      {
        action: {
          in: ["ADMIN_LOGIN", "USER_LOGIN", "LOGIN_FAILED", "ADMIN_LOGIN_FAILED"],
        },
      },
    ],
  };

  if (query.status === "success") {
    where.status = "SUCCESS";
  } else if (query.status === "failed") {
    where.status = "FAILURE";
  }

  if (query.startDate || query.endDate) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (query.startDate) {
      createdAt.gte = new Date(query.startDate);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.endDate)) {
        end.setUTCHours(23, 59, 59, 999);
      }
      createdAt.lte = end;
    }
    where.createdAt = createdAt;
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        action: true,
        status: true,
        ip: true,
        userAgent: true,
        description: true,
        metadata: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.count({ where }),
  ]);

  const items: LoginHistoryRowDTO[] = logs.map((row) => {
    const parsed = parseUserAgent(row.userAgent);
    const meta =
      row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : null;
    const rawMethod = typeof meta?.method === "string" ? meta.method : "password";
    return {
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      device: parsed.device,
      deviceType: parsed.deviceType,
      browser: parsed.browser,
      os: parsed.os,
      ip: row.ip ?? null,
      location: typeof meta?.location === "string" ? meta.location : null,
      status: row.status === "FAILURE" ? "FAILURE" : "SUCCESS",
      method: rawMethod,
      description: row.description,
    };
  });

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export const adminSecurityService = {
  getSecurityOverview,
  changePassword,
  setupTwoFactor,
  verifyAndEnableTwoFactor,
  disableTwoFactor,
  regenerateRecoveryCodes,
  listActiveSessions,
  revokeOwnSession,
  revokeOtherSessions,
  listLoginHistory,
  isAdminTwoFactorMandatory,
  verifyAdminSecondFactor,
  createTrackedWebSession,
  recordAdminLoginSuccessAlerts,
  checkRepeatedFailedLoginsAlert,
};

