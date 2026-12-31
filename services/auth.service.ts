import { randomInt } from "node:crypto";

import { nanoid } from "nanoid";

import { AppError } from "@/lib/api/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "@/lib/auth/tokens";
import { prisma } from "@/lib/db/prisma";
import { deleteCache } from "@/lib/redis/cache";
import { keys } from "@/lib/redis/keys";
import { assertLoginRateLimit } from "@/lib/services/rate-limit";
import * as email from "@/lib/services/email";
import * as sms from "@/lib/services/sms";
import type {
  FinishSignupInput,
  RegisterInput,
  SendOtpInput,
  UnifiedVerifyOtpInput,
  VerifyAccountLinkInput,
  VerifyOtpInput,
} from "@/lib/validation/auth";
import type { User } from "@/generated/prisma/client";
import { Role, NotificationType } from "@/generated/prisma/enums";

import { toPublicUser, type PublicUser } from "./mappers";
import { isValidE164Phone, normalizeEmail, normalizePhone } from "@/lib/auth/normalization";
import { getMissingProfileFields, hasUsableProfileEmail } from "@/lib/auth/profile-completion";
import { getSafeCallbackUrl } from "@/lib/auth/redirect";
import {
  signPendingAccountLinkToken,
  signPendingSignupToken,
  signVerifiedSignInToken,
  splitDisplayName,
  verifyPendingAuthToken,
  type PendingOAuthAccountData,
} from "@/lib/auth/pending-auth";
import { referralService } from "./referral.service";
import { hostReferralService } from "./host-referral.service";
import { notificationService } from "./notification.service";
import { OTP_TESTING_MODE } from "@/lib/config/otp-testing";

// ── Internal helpers ────────────────────────────────────────────────────────

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1h
const MAX_OTP_RESEND_COOLDOWN_SECONDS = 60;

interface TokenMeta {
  userAgent?: string | null;
  ip?: string | null;
}

interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function issueTokens(
  userId: string,
  role: Role,
  meta?: TokenMeta,
): Promise<IssuedTokens> {
  const accessToken = await signAccessToken(userId, role);
  const { token: refreshToken, expiresAt } = await signRefreshToken(userId);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt,
      userAgent: meta?.userAgent ?? null,
      ip: meta?.ip ?? null,
    },
  });
  return {
    accessToken,
    refreshToken,
    expiresIn: Number(process.env.ACCESS_TOKEN_TTL ?? 900),
  };
}

async function sendEmailVerification(emailAddr: string): Promise<void> {
  // Replace any outstanding tokens for this address, then issue a fresh one.
  await prisma.verificationToken.deleteMany({ where: { identifier: emailAddr } });
  const token = nanoid(48);
  await prisma.verificationToken.create({
    data: {
      identifier: emailAddr,
      token: hashToken(token),
      expires: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    },
  });
  await email.sendVerificationEmail(emailAddr, token);
}

// ── Public service ──────────────────────────────────────────────────────────

async function register(input: RegisterInput): Promise<PublicUser> {
  const emailAddr = normalizeEmail(input.email);

  const existingEmail = await prisma.user.findUnique({ where: { email: emailAddr } });
  if (existingEmail) {
    throw AppError.conflict("An account with this email address already exists");
  }

  let normalizedPhone: string | null = null;
  if (input.phone) {
    normalizedPhone = normalizePhone(input.phone);
    const cleanDigits = normalizedPhone.replace(/\D/g, "");
    const possiblePhones = Array.from(new Set([
      normalizedPhone,
      input.phone,
      cleanDigits,
      `+${cleanDigits}`,
      `00${cleanDigits}`,
    ]));
    const existingPhone = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: { in: possiblePhones } },
          ...(cleanDigits.length >= 7 ? [{ phone: { endsWith: cleanDigits.slice(-10) } }] : []),
        ],
      },
    });
    if (existingPhone) {
      throw AppError.conflict("This mobile number is already registered. Please log in instead.");
    }
  }

  // SECURITY: role is whitelisted to USER | HOST by validation; enforce again
  // here so ADMIN can never be created through this path.
  const role = input.role === "HOST" ? Role.HOST : Role.USER;
  if (input.hostReferralCode && role !== Role.USER) {
    throw AppError.badRequest("Start as a guest account before beginning a host referral journey.");
  }
  const passwordHash = await hashPassword(input.password);
  const referredById = await referralService.resolveReferrerId(input.referralCode);
  await hostReferralService.validateCode(input.hostReferralCode);

  try {
    const user = await prisma.user.create({
      data: {
        email: emailAddr,
        name: input.name ?? null,
        passwordHash,
        role,
        ...(referredById ? { referredById } : {}),
        ...(normalizedPhone ? { phone: normalizedPhone, phoneVerified: new Date() } : {}),
      },
    });

    await hostReferralService.attributeOnRegistration(user.id, input.hostReferralCode);

    await sendEmailVerification(emailAddr);

    // A welcome message is queued through the durable notification outbox.
    // Verification remains a separate, time-limited security email above.
    try {
      await notificationService.create({
        userId: user.id,
        type: NotificationType.SYSTEM,
        title: "Welcome to Homyz",
        message: "Your account is ready. Verify your email address to finish setting up your profile and start planning or hosting stays.",
        entityId: user.id,
        entityType: "account_welcome",
        link: role === Role.HOST ? "/host" : "/profile",
        metadata: { event: "USER_REGISTERED", role: role.toLowerCase() },
        deduplicationKey: `account-welcome:${user.id}`,
      });
    } catch (error) {
      console.warn("[auth.service] Welcome notification was not queued:", error);
    }

    if (referredById) {
      try {
        const referrer = await prisma.user.findUnique({
          where: { id: referredById },
          select: { role: true },
        });
        const referralLink = referrer?.role === Role.HOST ? "/host/refer" : "/profile/tab/invite";

        await notificationService.create({
          userId: referredById,
          type: NotificationType.PROMOTION,
          title: "Friend Joined Homyz!",
          message: `${input.name || "A friend"} just joined Homyz using your referral link. You'll receive points after their first stay!`,
          link: referralLink,
          entityType: "referral_signup",
          metadata: { referredUserId: user.id },
        });
      } catch (err) {
        console.warn("[auth.service] Failed to send referral signup notification:", err);
      }
    }

    return toPublicUser(user);
  } catch (err: unknown) {
    if ((err as { code?: unknown })?.code === "P2002") {
      throw AppError.conflict("An account with this email address or mobile number already exists");
    }
    throw err;
  }
}

export type UserWithAdminDetails = User & {
  adminRole?: {
    name: string;
    slug: string;
    permissions: Array<{ permission: { slug: string } }>;
  } | null;
};

const authUserWithAdminRole = {
  adminRole: {
    select: {
      name: true,
      slug: true,
      permissions: {
        select: { permission: { select: { slug: true } } },
      },
    },
  },
} as const;

async function findUserByPhoneForAuthentication(
  possiblePhones: string[],
  cleanDigits: string,
): Promise<UserWithAdminDetails | null> {
  return prisma.user.findFirst({
    where: {
      OR: [
        { phone: { in: possiblePhones } },
        ...(cleanDigits.length >= 7 ? [{ phone: { endsWith: cleanDigits.slice(-10) } }] : []),
      ],
    },
    include: authUserWithAdminRole,
  });
}

async function findOrCreatePhoneOtpUser(input: {
  normalizedPhone: string;
  possiblePhones: string[];
  cleanDigits: string;
  referralCode?: string;
}): Promise<UserWithAdminDetails | null> {
  const existing = await findUserByPhoneForAuthentication(input.possiblePhones, input.cleanDigits);
  if (existing) return existing;

  try {
    const referredById = await referralService.resolveReferrerId(input.referralCode);
    return await prisma.user.create({
      data: {
        phone: input.normalizedPhone,
        phoneVerified: new Date(),
        role: "USER",
        ...(referredById ? { referredById } : {}),
      },
      include: authUserWithAdminRole,
    });
  } catch {
    // A concurrent OTP sign-in may have created the account first.
    return prisma.user.findFirst({
      where: { phone: input.normalizedPhone },
      include: authUserWithAdminRole,
    });
  }
}

async function findOrCreateDemoSocialUser(providerName: string): Promise<UserWithAdminDetails | null> {
  const email = normalizeEmail(`${providerName}.user@homyz.app`);
  const existing = await prisma.user.findUnique({
    where: { email },
    include: authUserWithAdminRole,
  });
  if (existing) return existing;

  try {
    return await prisma.user.create({
      data: {
        email,
        name: `${providerName.charAt(0).toUpperCase() + providerName.slice(1)} User`,
        role: "USER",
        emailVerified: new Date(),
      },
      include: authUserWithAdminRole,
    });
  } catch {
    return prisma.user.findUnique({ where: { email }, include: authUserWithAdminRole });
  }
}

function isOAuthEmailVerified(
  provider: string,
  profile: Record<string, unknown> | undefined | null,
): boolean {
  if (!profile) return false;
  const emailVerified = profile.email_verified;
  if (emailVerified === true || emailVerified === "true") {
    return true;
  }
  // Facebook only omits email when unconfirmed on the user's account; never trust if explicitly false.
  if (provider.toLowerCase() === "facebook" && typeof profile.email === "string" && emailVerified !== false) {
    return true;
  }
  return false;
}

function extractOAuthPrefillNames(profile: Record<string, unknown> | undefined | null, fallbackName?: string | null) {
  const given = typeof profile?.given_name === "string" ? profile.given_name.trim() : "";
  const family = typeof profile?.family_name === "string" ? profile.family_name.trim() : "";
  const firstFromMeta = typeof profile?.first_name === "string" ? profile.first_name.trim() : "";
  const lastFromMeta = typeof profile?.last_name === "string" ? profile.last_name.trim() : "";
  const rawFull =
    (typeof profile?.name === "string" && profile.name.trim()) ||
    (fallbackName?.trim() ?? "");

  if (given || family) {
    return { firstName: given, lastName: family, name: [given, family].filter(Boolean).join(" ") };
  }
  if (firstFromMeta || lastFromMeta) {
    return {
      firstName: firstFromMeta,
      lastName: lastFromMeta,
      name: [firstFromMeta, lastFromMeta].filter(Boolean).join(" "),
    };
  }
  const split = splitDisplayName(rawFull);
  return { firstName: split.firstName, lastName: split.lastName, name: rawFull };
}

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

async function assertOneTimeJtiUnused(jti: string): Promise<void> {
  const existing = await prisma.verificationToken.findUnique({
    where: { token: hashToken(`jti:${jti}`) },
    select: { token: true },
  });
  if (existing) {
    throw AppError.unauthorized("This verification session has already been used. Please try again.");
  }
}

async function consumeOneTimeJti(jti: string): Promise<void> {
  try {
    await prisma.verificationToken.create({
      data: {
        identifier: "consumed_auth_jti",
        token: hashToken(`jti:${jti}`),
        expires: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
  } catch (err: unknown) {
    if (getErrorCode(err) === "P2002") {
      throw AppError.unauthorized("This verification session has already been used. Please try again.");
    }
    throw err;
  }
}

export type OAuthResolutionResult =
  | { action: "ALLOW"; userId: string; profileComplete: boolean }
  | { action: "BLOCKED"; reason: "account_suspended" }
  | { action: "FINISH_SIGNUP"; pendingToken: string }
  | { action: "LINK_VERIFICATION_REQUIRED"; pendingToken: string };

async function resolveOAuthSignIn(input: {
  account: PendingOAuthAccountData;
  profile?: Record<string, unknown> | null;
  user?: { id?: string; name?: string | null; email?: string | null; image?: string | null };
  callbackUrl?: string;
}): Promise<OAuthResolutionResult> {
  const safeCallbackUrl = getSafeCallbackUrl(input.callbackUrl, "/");
  const provider = input.account.provider.toLowerCase();

  // 1. Check existing linked OAuth account first (authoritative primary identity)
  const existingAccount = await prisma.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: input.account.provider,
        providerAccountId: input.account.providerAccountId,
      },
    },
    include: {
      user: {
        include: authUserWithAdminRole,
      },
    },
  });

  if (existingAccount?.user) {
    const existingUser = existingAccount.user;
    if (existingUser.status === "SUSPENDED") {
      return { action: "BLOCKED", reason: "account_suspended" };
    }
    prisma.user.update({
      where: { id: existingUser.id },
      data: { lastLoginAt: new Date() },
    }).catch(() => {});

    const missingFields =
      existingUser.role === "ADMIN" || existingUser.adminRole
        ? []
        : getMissingProfileFields(existingUser);

    return {
      action: "ALLOW",
      userId: existingUser.id,
      profileComplete: missingFields.length === 0,
    };
  }

  const rawEmail =
    (typeof input.profile?.email === "string" && input.profile.email) ||
    input.user?.email ||
    null;
  const normalizedEmail = rawEmail ? normalizeEmail(rawEmail) : "";
  const providerEmailVerified = Boolean(normalizedEmail) && isOAuthEmailVerified(provider, input.profile);
  const prefillNames = extractOAuthPrefillNames(input.profile, input.user?.name);
  const avatarImage =
    input.user?.image ??
    (typeof input.profile?.picture === "string" ? input.profile.picture : null);

  // 2. Check existing user by normalized email (ONLY auto-link when BOTH sides verified email!)
  if (normalizedEmail) {
    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: authUserWithAdminRole,
    });

    if (existingUser) {
      if (existingUser.status === "SUSPENDED") {
        return { action: "BLOCKED", reason: "account_suspended" };
      }

      if (providerEmailVerified && existingUser.emailVerified !== null) {
        try {
          await prisma.account.create({
            data: {
              userId: existingUser.id,
              type: input.account.type,
              provider: input.account.provider,
              providerAccountId: input.account.providerAccountId,
              access_token: input.account.access_token ?? null,
              refresh_token: input.account.refresh_token ?? null,
              expires_at: input.account.expires_at ?? null,
              token_type: input.account.token_type ?? null,
              scope: input.account.scope ?? null,
              id_token: input.account.id_token ?? null,
            },
          });
        } catch (err: unknown) {
          if (getErrorCode(err) !== "P2002") throw err;
        }

        await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            lastLoginAt: new Date(),
            ...(!existingUser.image && avatarImage ? { image: avatarImage } : {}),
          },
        }).catch(() => {});

        const missingFields =
          existingUser.role === "ADMIN" || existingUser.adminRole
            ? []
            : getMissingProfileFields(existingUser);

        return {
          action: "ALLOW",
          userId: existingUser.id,
          profileComplete: missingFields.length === 0,
        };
      }

      // SECURITY: Never auto-merge when either side lacks email verification.
      const { token: pendingToken } = await signPendingAccountLinkToken({
        existingUserId: existingUser.id,
        existingEmail: normalizedEmail,
        hasPassword: Boolean(existingUser.passwordHash),
        oauthAccount: input.account,
        callbackUrl: safeCallbackUrl,
      });
      return { action: "LINK_VERIFICATION_REQUIRED", pendingToken };
    }
  }

  // 3. Brand-new OAuth user -> do NOT create DB user yet; route to Finish signing up
  const { token: pendingToken } = await signPendingSignupToken({
    method: "oauth",
    ...(providerEmailVerified && normalizedEmail ? { verifiedEmail: normalizedEmail } : {}),
    oauthAccount: input.account,
    prefill: {
      firstName: prefillNames.firstName || undefined,
      lastName: prefillNames.lastName || undefined,
      name: prefillNames.name || undefined,
      email: normalizedEmail || undefined,
      image: avatarImage,
    },
    callbackUrl: safeCallbackUrl,
  });

  return { action: "FINISH_SIGNUP", pendingToken };
}

async function linkOAuthAccount(input: {
  email: string;
  account: {
    type: string;
    provider: string;
    providerAccountId: string;
    access_token?: string | null;
    refresh_token?: string | null;
    expires_at?: number | null;
    token_type?: string | null;
    scope?: string | null;
    id_token?: string | null;
  };
  image?: string | null;
}): Promise<void> {
  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (!existingUser || !existingUser.emailVerified) return;

  const existingAccount = await prisma.account.findFirst({
    where: {
      provider: input.account.provider,
      providerAccountId: input.account.providerAccountId,
    },
  });
  if (!existingAccount) {
    await prisma.account.create({
      data: {
        userId: existingUser.id,
        type: input.account.type,
        provider: input.account.provider,
        providerAccountId: input.account.providerAccountId,
        access_token: input.account.access_token,
        refresh_token: input.account.refresh_token,
        expires_at: input.account.expires_at,
        token_type: input.account.token_type,
        scope: input.account.scope,
        id_token: input.account.id_token,
      },
    });
  }

  if (!existingUser.image && input.image) {
    await prisma.user.update({
      where: { id: existingUser.id },
      data: { image: input.image },
    });
  }
}

async function getSessionClaims(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      status: true,
      role: true,
      name: true,
      email: true,
      phone: true,
      birthDate: true,
      image: true,
      tokenVersion: true,
      adminRole: { select: { slug: true } },
    },
  });
}

async function getLiveSessionUser(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      status: true,
      role: true,
      tokenVersion: true,
      adminRole: { select: { slug: true } },
    },
  });
}

async function getDevelopmentAdmin() {
  return prisma.user.findFirst({
    where: { role: "ADMIN" },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      adminRole: { select: { slug: true } },
    },
  });
}

/**
 * Validate email + password. Returns the full user record or null.
 * Rejects suspended accounts with 401. Rate limiting applied by caller.
 */
async function verifyCredentials(
  emailAddr: string,
  password: string,
): Promise<UserWithAdminDetails | null> {
  const user = await prisma.user.findUnique({
    where: { email: emailAddr.toLowerCase() },
    include: {
      adminRole: {
        select: {
          name: true,
          slug: true,
          permissions: {
            select: { permission: { select: { slug: true } } },
          },
        },
      },
    },
  });
  if (!user?.passwordHash) return null;
  if (user.status === "SUSPENDED") {
    throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return null;

  prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  }).catch(() => {});

  return user;
}

async function resendVerification(emailAddr: string): Promise<{ success: true }> {
  const user = await prisma.user.findUnique({
    where: { email: emailAddr.toLowerCase() },
  });
  // Don't reveal whether the account exists / is already verified.
  if (user && !user.emailVerified) {
    await sendEmailVerification(user.email!);
  }
  return { success: true };
}

async function verifyEmail(rawToken: string): Promise<{ success: true }> {
  const token = hashToken(rawToken);
  const vt = await prisma.verificationToken.findUnique({ where: { token } });
  if (!vt) throw AppError.badRequest("Invalid or expired verification token");
  if (vt.expires < new Date()) {
    await prisma.verificationToken.delete({ where: { token } });
    throw AppError.badRequest("Verification token has expired");
  }
  const updated = await prisma.user.update({
    where: { email: vt.identifier },
    data: { emailVerified: new Date() },
  });
  await prisma.verificationToken.delete({ where: { token } });
  // emailVerified changed → drop the cached profile (after commit, fail-open).
  await deleteCache(keys.userProfile(updated.id));
  try {
    await notificationService.create({
      userId: updated.id,
      type: NotificationType.SYSTEM,
      title: "Email address verified",
      message: "Your email address has been verified successfully. Your Homyz account is ready to use.",
      entityId: updated.id,
      entityType: "account_email_verified",
      link: "/profile",
      metadata: { event: "EMAIL_VERIFIED" },
      deduplicationKey: `account-email-verified:${updated.id}`,
    });
  } catch (error) {
    console.warn("[auth.service] Verification confirmation was not queued:", error);
  }
  return { success: true };
}

async function forgotPassword(emailAddr: string): Promise<{ success: true }> {
  const user = await prisma.user.findUnique({
    where: { email: emailAddr.toLowerCase() },
  });
  // Always return success so callers can't enumerate registered emails.
  if (user) {
    const token = nanoid(48);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });
    await email.sendPasswordResetEmail(user.email!, token);
  }
  return { success: true };
}

async function resetPassword(
  rawToken: string,
  newPassword: string,
): Promise<{ success: true }> {
  const tokenHash = hashToken(rawToken);
  const prt = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });
  if (!prt || prt.consumedAt || prt.expiresAt < new Date()) {
    throw AppError.badRequest("Invalid or expired reset token");
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: prt.userId },
      data: { passwordHash },
    }),
    prisma.passwordResetToken.update({
      where: { id: prt.id },
      data: { consumedAt: new Date() },
    }),
    // Invalidate all mobile sessions after a password reset.
    prisma.refreshToken.updateMany({
      where: { userId: prt.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  try {
    await notificationService.create({
      userId: prt.userId,
      type: NotificationType.SYSTEM,
      title: "Password changed successfully",
      message: "Your Homyz password was changed and your existing sessions were signed out for security.",
      entityId: prt.userId,
      entityType: "account_password_changed",
      link: "/profile",
      metadata: { event: "PASSWORD_CHANGED" },
      deduplicationKey: `account-password-changed:${prt.id}`,
    });
  } catch (error) {
    console.warn("[auth.service] Password-change confirmation was not queued:", error);
  }
  return { success: true };
}

async function sendOtp(
  input: SendOtpInput,
): Promise<{ success: true; cooldownSeconds: number; devCode?: string }> {
  const isEmailChannel = input.channel === "EMAIL";
  const isPhone =
    !isEmailChannel &&
    (input.channel === "SMS" ||
      input.purpose === "PHONE_VERIFICATION" ||
      input.identifier.startsWith("+") ||
      /^\d+$/.test(input.identifier.replace(/\D/g, "")));
  const identifier = isPhone ? normalizePhone(input.identifier) : normalizeEmail(input.identifier);

  if (input.unified) {
    if (isPhone && !isValidE164Phone(identifier)) {
      throw AppError.badRequest("Please enter a valid international phone number.");
    }
    if (!isPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      throw AppError.badRequest("Please enter a valid email address.");
    }
  } else if (isPhone && (input.purpose === "PHONE_VERIFICATION" || input.purpose === "LOGIN")) {
    const cleanDigits = identifier.replace(/\D/g, "");
    const possiblePhones = Array.from(new Set([
      identifier,
      input.identifier,
      cleanDigits,
      `+${cleanDigits}`,
      `00${cleanDigits}`,
    ]));

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { phone: { in: possiblePhones } },
          ...(cleanDigits.length >= 7 ? [{ phone: { endsWith: cleanDigits.slice(-10) } }] : []),
        ],
      },
    });

    if (input.purpose === "PHONE_VERIFICATION" && existingUser) {
      if (existingUser.status === "SUSPENDED") {
        throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
      }
      throw AppError.conflict("This mobile number is already registered. Please log in instead.");
    }

    if (input.purpose === "LOGIN") {
      if (!existingUser) {
        throw AppError.notFound("This mobile number is not registered. Please create an account to continue.");
      }
      if (existingUser.status === "SUSPENDED") {
        throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
      }
    }
  }

  assertLoginRateLimit(identifier);

  const configuredCooldownSeconds = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 60);
  const cooldownSeconds = Number.isFinite(configuredCooldownSeconds)
    ? Math.min(MAX_OTP_RESEND_COOLDOWN_SECONDS, Math.max(1, Math.ceil(configuredCooldownSeconds)))
    : MAX_OTP_RESEND_COOLDOWN_SECONDS;
  const now = Date.now();
  const recent = await prisma.otpCode.findFirst({
    where: {
      identifier,
      purpose: input.unified ? { in: ["LOGIN", "PHONE_VERIFICATION"] } : input.purpose,
      // Strictly exclude future timestamps — bad system clocks or seeded data
      // can create records dated ahead of now; they must never block a user.
      createdAt: { lte: new Date(now) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent) {
    const elapsed = Math.max(0, now - recent.createdAt.getTime());
    if (elapsed < cooldownSeconds * 1000) {
      const wait = Math.min(
        cooldownSeconds,
        Math.max(1, Math.ceil((cooldownSeconds * 1000 - elapsed) / 1000)),
      );
      throw AppError.rateLimited(
        `Please wait ${wait}s before requesting another code`,
      );
    }
  }

  // Cryptographically-strong 6-digit code (never logged in production).
  const code = String(randomInt(100000, 1000000));
  const codeHash = await hashPassword(code);
  const ttlSeconds = Number(process.env.OTP_TTL_SECONDS ?? 300);

  await prisma.otpCode.create({
    data: {
      identifier,
      channel: input.channel,
      purpose: input.purpose,
      codeHash,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    },
  });

  if (input.channel === "SMS") {
    await sms.sendOtpSms(identifier, code).catch((err) => {
      console.warn("[sms] Twilio send skipped or failed:", err?.message || err);
    });
  } else {
    await email.sendOtpEmail(identifier, code).catch((err) => {
      console.warn("[email] OTP send skipped or failed:", err?.message || err);
    });
  }
  return {
    success: true,
    cooldownSeconds,
    ...(OTP_TESTING_MODE.shouldReturnDevCode ? { devCode: code } : {}),
  };
}

async function verifyOtp(
  input: VerifyOtpInput,
): Promise<{ success: true; verified: true }> {
  const isPhone = input.purpose === "PHONE_VERIFICATION" || input.purpose === "LOGIN" || input.identifier.startsWith("+") || /^\d+$/.test(input.identifier.replace(/\D/g, ""));
  const isEmailAddress = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.identifier.trim());
  const identifier = isEmailAddress ? normalizeEmail(input.identifier) : isPhone ? normalizePhone(input.identifier) : normalizeEmail(input.identifier);

  const maxAttempts = Number(process.env.OTP_MAX_ATTEMPTS ?? 5);
  const otp = await prisma.otpCode.findFirst({
    where: {
      identifier,
      purpose: input.purpose === "LOGIN" || input.unified ? { in: ["LOGIN", "PHONE_VERIFICATION"] } : input.purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) {
    throw AppError.badRequest("No active code. Please request a new one.");
  }
  if (otp.expiresAt < new Date()) {
    throw AppError.badRequest("This verification code has expired. Request a new code.");
  }
  if (otp.attempts >= maxAttempts) {
    throw AppError.rateLimited("Too many attempts. Please wait and try again later.");
  }

  const isDevMasterCode = OTP_TESTING_MODE.enabled && input.code === OTP_TESTING_MODE.masterCode;
  const valid = isDevMasterCode || (await verifyPassword(input.code, otp.codeHash));
  if (!valid) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    throw AppError.badRequest("Invalid code: the verification code is incorrect. Please try again.");
  }

  await prisma.otpCode.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() },
  });

  // Side effect: mark matching identifier verified on existing records.
  if (!isEmailAddress && (input.purpose === "PHONE_VERIFICATION" || input.purpose === "LOGIN")) {
    await prisma.user.updateMany({
      where: { phone: identifier },
      data: { phoneVerified: new Date() },
    });
    const affected = await prisma.user.findMany({
      where: { phone: identifier },
      select: { id: true },
    });
    await deleteCache(...affected.map((u: { id: string }) => keys.userProfile(u.id)));
  } else if (isEmailAddress) {
    await prisma.user.updateMany({
      where: { email: identifier, emailVerified: null },
      data: { emailVerified: new Date() },
    });
    const affected = await prisma.user.findMany({
      where: { email: identifier },
      select: { id: true },
    });
    await deleteCache(...affected.map((u: { id: string }) => keys.userProfile(u.id)));
  }
  return { success: true, verified: true };
}

async function resolveUnifiedOtpVerification(input: UnifiedVerifyOtpInput): Promise<
  | {
      outcome: "AUTHENTICATED" | "INCOMPLETE_PROFILE";
      signInToken: string;
      profileComplete: boolean;
      missingFields: string[];
      redirectTo: string;
    }
  | {
      outcome: "FINISH_SIGNUP";
      pendingToken: string;
      redirectTo: string;
    }
> {
  const safeCallbackUrl = getSafeCallbackUrl(input.callbackUrl, "/");
  const isSms = input.channel === "SMS";
  const normalizedIdentifier = isSms
    ? normalizePhone(input.identifier)
    : normalizeEmail(input.identifier);

  if (isSms && !isValidE164Phone(normalizedIdentifier)) {
    throw AppError.badRequest("Please enter a valid international phone number.");
  }
  if (!isSms && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedIdentifier)) {
    throw AppError.badRequest("Please enter a valid email address.");
  }

  await verifyOtp({
    identifier: normalizedIdentifier,
    code: input.code,
    purpose: "LOGIN",
    unified: true,
  });

  let existingUser: UserWithAdminDetails | null = null;
  if (isSms) {
    const cleanDigits = normalizedIdentifier.replace(/\D/g, "");
    const possiblePhones = Array.from(new Set([
      normalizedIdentifier,
      input.identifier.trim(),
      cleanDigits,
      `+${cleanDigits}`,
      `00${cleanDigits}`,
    ]));
    existingUser = await findUserByPhoneForAuthentication(possiblePhones, cleanDigits);
  } else {
    existingUser = await prisma.user.findUnique({
      where: { email: normalizedIdentifier },
      include: authUserWithAdminRole,
    });
  }

  if (existingUser) {
    if (existingUser.status === "SUSPENDED") {
      throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
    }

    await prisma.user.update({
      where: { id: existingUser.id },
      data: {
        lastLoginAt: new Date(),
        ...(isSms && !existingUser.phoneVerified ? { phoneVerified: new Date() } : {}),
        ...(!isSms && !existingUser.emailVerified ? { emailVerified: new Date() } : {}),
      },
    }).catch(() => {});

    const missingFields =
      existingUser.role === "ADMIN" || existingUser.adminRole
        ? []
        : getMissingProfileFields(existingUser);
    const profileComplete = missingFields.length === 0;

    const { token: signInToken } = await signVerifiedSignInToken({
      userId: existingUser.id,
      ...(isSms ? { verifiedPhone: normalizedIdentifier } : { verifiedEmail: normalizedIdentifier }),
    });

    if (profileComplete) {
      return {
        outcome: "AUTHENTICATED",
        signInToken,
        profileComplete: true,
        missingFields: [],
        redirectTo: safeCallbackUrl,
      };
    }

    const qs = new URLSearchParams();
    if (safeCallbackUrl && safeCallbackUrl !== "/") qs.set("callbackUrl", safeCallbackUrl);
    return {
      outcome: "INCOMPLETE_PROFILE",
      signInToken,
      profileComplete: false,
      missingFields,
      redirectTo: `/finish-signing-up${qs.toString() ? `?${qs.toString()}` : ""}`,
    };
  }

  // Brand-new user: do NOT insert into User table until Finish signing up submits!
  const { token: pendingToken } = await signPendingSignupToken({
    method: isSms ? "phone" : "email",
    ...(isSms ? { verifiedPhone: normalizedIdentifier } : { verifiedEmail: normalizedIdentifier }),
    prefill: isSms ? { phone: normalizedIdentifier } : { email: normalizedIdentifier },
    referralCode: input.referralCode,
    hostReferralCode: input.hostReferralCode,
    callbackUrl: safeCallbackUrl,
  });

  const qs = new URLSearchParams();
  if (safeCallbackUrl && safeCallbackUrl !== "/") qs.set("callbackUrl", safeCallbackUrl);
  return {
    outcome: "FINISH_SIGNUP",
    pendingToken,
    redirectTo: `/finish-signing-up${qs.toString() ? `?${qs.toString()}` : ""}`,
  };
}

async function finishUnifiedSignup(input: {
  data: FinishSignupInput;
  pendingToken?: string | null;
  authenticatedUserId?: string | null;
}): Promise<{ user: PublicUser; signInToken?: string; callbackUrl: string }> {
  const fullName = `${input.data.firstName.trim()} ${input.data.lastName.trim()}`.replace(/\s+/g, " ").trim();
  const birthDate = new Date(`${input.data.birthDate}T00:00:00.000Z`);

  // Case 1: Incomplete existing user completing missing mandatory fields
  if (input.authenticatedUserId && !input.pendingToken) {
    const current = await prisma.user.findUnique({ where: { id: input.authenticatedUserId } });
    if (!current) throw AppError.notFound("User not found");
    if (current.status === "SUSPENDED") {
      throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
    }

    const currentEmail = hasUsableProfileEmail(current.email) ? normalizeEmail(current.email!) : "";
    const currentPhone = current.phone ? normalizePhone(current.phone) : "";
    const nextEmail = current.emailVerified && currentEmail
      ? currentEmail
      : input.data.email
        ? normalizeEmail(input.data.email)
        : currentEmail;
    const nextPhone = current.phoneVerified && currentPhone
      ? currentPhone
      : input.data.phone
        ? normalizePhone(input.data.phone)
        : currentPhone;

    const missing = getMissingProfileFields({
      name: fullName,
      birthDate,
      email: nextEmail,
      phone: nextPhone,
    });
    if (missing.length > 0) {
      throw AppError.validation(
        "Complete all required registration fields",
        missing.map((field) => ({ path: field, message: `${field} is required` })),
      );
    }

    const phoneDigits = nextPhone.replace(/\D/g, "");
    const duplicate = await prisma.user.findFirst({
      where: {
        id: { not: current.id },
        OR: [
          { email: { equals: nextEmail, mode: "insensitive" } },
          { phone: { in: Array.from(new Set([nextPhone, phoneDigits, `+${phoneDigits}`, `00${phoneDigits}`])) } },
          ...(phoneDigits.length >= 7 ? [{ phone: { endsWith: phoneDigits.slice(-10) } }] : []),
        ],
      },
      select: { email: true, phone: true },
    });
    if (duplicate?.email && normalizeEmail(duplicate.email) === nextEmail) {
      throw AppError.conflict("An account with this email address already exists.");
    }
    if (duplicate?.phone && normalizePhone(duplicate.phone) === nextPhone) {
      throw AppError.conflict("An account with this mobile number already exists.");
    }

    const existingPersonalInfo =
      current.personalInfo && typeof current.personalInfo === "object" && !Array.isArray(current.personalInfo)
        ? (current.personalInfo as Record<string, unknown>)
        : {};

    try {
      const updated = await prisma.user.update({
        where: { id: current.id },
        data: {
          name: fullName,
          birthDate,
          email: nextEmail,
          phone: nextPhone,
          ...(nextPhone !== currentPhone ? { phoneVerified: null } : {}),
          ...(nextEmail !== currentEmail ? { emailVerified: null } : {}),
          personalInfo: {
            ...existingPersonalInfo,
            firstName: input.data.firstName.trim(),
            lastName: input.data.lastName.trim(),
            consentAcceptedAt: new Date().toISOString(),
            marketingOptIn: Boolean(input.data.marketingOptIn),
          },
        },
      });
      await deleteCache(keys.userProfile(current.id));
      return { user: toPublicUser(updated), callbackUrl: "/" };
    } catch (err: unknown) {
      if (getErrorCode(err) === "P2002") {
        throw AppError.conflict("An account with this email address or mobile number already exists.");
      }
      throw err;
    }
  }

  // Case 2: Brand-new verified user completing Finish signing up
  if (!input.pendingToken) {
    throw AppError.unauthorized("Please verify your phone, email, or social account first.");
  }

  const pending = await verifyPendingAuthToken(input.pendingToken, "PENDING_SIGNUP");
  if (!pending) {
    throw AppError.unauthorized("Your verification session expired. Please verify again to continue.");
  }
  await assertOneTimeJtiUnused(pending.jti);

  const finalEmail = pending.verifiedEmail
    ? normalizeEmail(pending.verifiedEmail)
    : input.data.email
      ? normalizeEmail(input.data.email)
      : "";
  const finalPhone = pending.verifiedPhone
    ? normalizePhone(pending.verifiedPhone)
    : input.data.phone
      ? normalizePhone(input.data.phone)
      : "";

  const missing = getMissingProfileFields({
    name: fullName,
    birthDate,
    email: finalEmail,
    phone: finalPhone,
  });
  if (missing.length > 0) {
    throw AppError.validation(
      "Complete all required registration fields",
      missing.map((field) => ({ path: field, message: `${field} is required` })),
    );
  }

  // Enforce atomic duplicate check BEFORE consuming JTI cleanly or inside transaction
  const cleanDigits = finalPhone.replace(/\D/g, "");
  const possiblePhones = Array.from(new Set([finalPhone, cleanDigits, `+${cleanDigits}`, `00${cleanDigits}`]));
  const duplicate = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: finalEmail, mode: "insensitive" } },
        { phone: { in: possiblePhones } },
        ...(cleanDigits.length >= 7 ? [{ phone: { endsWith: cleanDigits.slice(-10) } }] : []),
      ],
    },
    select: { id: true, email: true, phone: true },
  });
  if (duplicate?.email && normalizeEmail(duplicate.email) === finalEmail) {
    throw AppError.conflict("An account with this email address already exists. Please log in instead.");
  }
  if (duplicate?.phone && normalizePhone(duplicate.phone) === finalPhone) {
    throw AppError.conflict("An account with this mobile number already exists. Please log in instead.");
  }

  const role = input.data.role === "HOST" ? Role.HOST : Role.USER;
  if (pending.hostReferralCode && role !== Role.USER) {
    throw AppError.badRequest("Start as a guest account before beginning a host referral journey.");
  }
  await hostReferralService.validateCode(pending.hostReferralCode);
  await consumeOneTimeJti(pending.jti);
  const passwordHash = input.data.password ? await hashPassword(input.data.password) : null;
  const referredById = await referralService.resolveReferrerId(pending.referralCode);

  try {
    const createdUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: fullName,
          email: finalEmail,
          phone: finalPhone,
          birthDate,
          role,
          ...(passwordHash ? { passwordHash } : {}),
          ...(pending.verifiedEmail ? { emailVerified: new Date() } : {}),
          ...(pending.verifiedPhone ? { phoneVerified: new Date() } : {}),
          ...(pending.prefill?.image ? { image: pending.prefill.image } : {}),
          ...(referredById ? { referredById } : {}),
          lastLoginAt: new Date(),
          personalInfo: {
            firstName: input.data.firstName.trim(),
            lastName: input.data.lastName.trim(),
            consentAcceptedAt: new Date().toISOString(),
            marketingOptIn: Boolean(input.data.marketingOptIn),
          },
        },
      });

      if (pending.oauthAccount) {
        await tx.account.create({
          data: {
            userId: user.id,
            type: pending.oauthAccount.type,
            provider: pending.oauthAccount.provider,
            providerAccountId: pending.oauthAccount.providerAccountId,
            access_token: pending.oauthAccount.access_token ?? null,
            refresh_token: pending.oauthAccount.refresh_token ?? null,
            expires_at: pending.oauthAccount.expires_at ?? null,
            token_type: pending.oauthAccount.token_type ?? null,
            scope: pending.oauthAccount.scope ?? null,
            id_token: pending.oauthAccount.id_token ?? null,
          },
        });
      }

      return user;
    });

    await hostReferralService.attributeOnRegistration(createdUser.id, pending.hostReferralCode);

    if (!pending.verifiedEmail && finalEmail) {
      await sendEmailVerification(finalEmail).catch(() => {});
    }

    if (referredById) {
      try {
        const referrer = await prisma.user.findUnique({
          where: { id: referredById },
          select: { role: true },
        });
        const referralLink = referrer?.role === Role.HOST ? "/host/refer" : "/profile/tab/invite";
        await notificationService.create({
          userId: referredById,
          type: NotificationType.PROMOTION,
          title: "Friend Joined Homyz!",
          message: `${fullName} just joined Homyz using your referral link. You'll receive points after their first stay!`,
          link: referralLink,
          entityType: "referral_signup",
          metadata: { referredUserId: createdUser.id },
        });
      } catch (err) {
        console.warn("[auth.service] Failed to send referral signup notification:", err);
      }
    }

    const { token: signInToken } = await signVerifiedSignInToken({
      userId: createdUser.id,
      ...(pending.verifiedEmail ? { verifiedEmail: finalEmail } : {}),
      ...(pending.verifiedPhone ? { verifiedPhone: finalPhone } : {}),
    });

    return {
      user: toPublicUser(createdUser),
      signInToken,
      callbackUrl: getSafeCallbackUrl(pending.callbackUrl, "/"),
    };
  } catch (err: unknown) {
    if (getErrorCode(err) === "P2002") {
      throw AppError.conflict("An account with this email address or mobile number already exists.");
    }
    throw err;
  }
}

async function verifyAndCompleteOAuthLink(input: VerifyAccountLinkInput): Promise<{
  user: PublicUser;
  signInToken: string;
  callbackUrl: string;
  profileComplete: boolean;
}> {
  const pending = await verifyPendingAuthToken(input.token, "PENDING_ACCOUNT_LINK");
  if (!pending) {
    throw AppError.unauthorized("Account linking session expired. Please sign in again.");
  }
  await assertOneTimeJtiUnused(pending.jti);

  const existingUser = await prisma.user.findUnique({
    where: { id: pending.existingUserId },
    include: authUserWithAdminRole,
  });
  if (!existingUser) {
    throw AppError.notFound("Account not found");
  }
  if (existingUser.status === "SUSPENDED") {
    throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
  }

  if (input.method === "PASSWORD") {
    if (!existingUser.passwordHash || !input.password) {
      throw AppError.unauthorized("Incorrect password.");
    }
    const valid = await verifyPassword(input.password, existingUser.passwordHash);
    if (!valid) {
      throw AppError.unauthorized("Incorrect password.");
    }
  } else {
    if (!input.code) {
      throw AppError.badRequest("Verification code is required.");
    }
    await verifyOtp({
      identifier: pending.existingEmail,
      code: input.code,
      purpose: "LOGIN",
      unified: true,
    });
  }

  await consumeOneTimeJti(pending.jti);

  await prisma.$transaction(async (tx) => {
    try {
      await tx.account.create({
        data: {
          userId: existingUser.id,
          type: pending.oauthAccount.type,
          provider: pending.oauthAccount.provider,
          providerAccountId: pending.oauthAccount.providerAccountId,
          access_token: pending.oauthAccount.access_token ?? null,
          refresh_token: pending.oauthAccount.refresh_token ?? null,
          expires_at: pending.oauthAccount.expires_at ?? null,
          token_type: pending.oauthAccount.token_type ?? null,
          scope: pending.oauthAccount.scope ?? null,
          id_token: pending.oauthAccount.id_token ?? null,
        },
      });
    } catch (err: unknown) {
      if (getErrorCode(err) !== "P2002") throw err;
    }

    await tx.user.update({
      where: { id: existingUser.id },
      data: {
        emailVerified: existingUser.emailVerified ?? new Date(),
        lastLoginAt: new Date(),
      },
    });
  });

  await deleteCache(keys.userProfile(existingUser.id));

  const missingFields =
    existingUser.role === "ADMIN" || existingUser.adminRole
      ? []
      : getMissingProfileFields(existingUser);
  const profileComplete = missingFields.length === 0;

  const { token: signInToken } = await signVerifiedSignInToken({
    userId: existingUser.id,
    verifiedEmail: pending.existingEmail,
  });

  return {
    user: toPublicUser(existingUser),
    signInToken,
    callbackUrl: profileComplete
      ? getSafeCallbackUrl(pending.callbackUrl, "/")
      : "/finish-signing-up",
    profileComplete,
  };
}

async function consumeVerifiedSignInToken(token: string): Promise<UserWithAdminDetails | null> {
  const payload = await verifyPendingAuthToken(token, "VERIFIED_SIGNIN");
  if (!payload) return null;

  await consumeOneTimeJti(payload.jti);

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: authUserWithAdminRole,
  });
  if (!user) return null;
  if (user.status === "SUSPENDED") {
    throw AppError.unauthorized("Your account is currently unavailable. Please contact support.");
  }

  prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  }).catch(() => {});

  return user;
}


// ── Mobile token flows ────────────────────────────────────────────────────────

async function mobileLogin(
  emailAddr: string,
  password: string,
  meta?: TokenMeta,
): Promise<{ user: PublicUser } & IssuedTokens> {
  assertLoginRateLimit(emailAddr.toLowerCase());
  const user = await verifyCredentials(emailAddr, password);
  if (!user) throw AppError.unauthorized("Invalid email or password");
  if (user.twoFactorEnabled) {
    throw AppError.forbidden("Two-factor authentication is required. Please sign in through the web admin portal.");
  }
  const tokens = await issueTokens(user.id, user.role, meta);
  return { user: toPublicUser(user), ...tokens };
}

async function refresh(
  rawRefreshToken: string,
  meta?: TokenMeta,
): Promise<IssuedTokens> {
  const claims = await verifyRefreshToken(rawRefreshToken);
  if (!claims) throw AppError.unauthorized("Invalid refresh token");

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw AppError.unauthorized("Invalid or expired refresh token");
  }

  const user = await prisma.user.findUnique({ where: { id: stored.userId } });
  if (!user) throw AppError.unauthorized("Invalid refresh token");

  // Rotate: mint new pair, revoke the old token and link the replacement.
  const accessToken = await signAccessToken(user.id, user.role);
  const { token: newRefresh, expiresAt } = await signRefreshToken(user.id);
  const created = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(newRefresh),
      expiresAt,
      userAgent: meta?.userAgent ?? null,
      ip: meta?.ip ?? null,
    },
  });
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date(), replacedById: created.id },
  });

  return {
    accessToken,
    refreshToken: newRefresh,
    expiresIn: Number(process.env.ACCESS_TOKEN_TTL ?? 900),
  };
}

async function logout(rawRefreshToken: string): Promise<{ success: true }> {
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return { success: true };
}

async function getIncompleteProfileState(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      birthDate: true,
      emailVerified: true,
      phoneVerified: true,
      status: true,
      role: true,
      personalInfo: true,
      adminRole: { select: { slug: true } },
    },
  });
  if (!user) return null;

  const missingFields =
    user.role === "ADMIN" || user.adminRole ? [] : getMissingProfileFields(user);
  const personal =
    user.personalInfo && typeof user.personalInfo === "object" && !Array.isArray(user.personalInfo)
      ? (user.personalInfo as Record<string, unknown>)
      : {};
  const usableName = !missingFields.includes("name") ? user.name : "";
  const split = splitDisplayName(usableName);
  const firstName =
    typeof personal.firstName === "string" && personal.firstName.trim()
      ? personal.firstName.trim()
      : split.firstName;
  const lastName =
    typeof personal.lastName === "string" && personal.lastName.trim()
      ? personal.lastName.trim()
      : split.lastName;

  return {
    id: user.id,
    status: user.status,
    role: user.role,
    isAdmin: user.role === "ADMIN" || Boolean(user.adminRole),
    profileComplete: missingFields.length === 0,
    missingFields,
    prefill: {
      firstName,
      lastName,
      email: hasUsableProfileEmail(user.email) ? normalizeEmail(user.email!) : "",
      phone: user.phone ? normalizePhone(user.phone) : "",
      birthDate: user.birthDate ? user.birthDate.toISOString().slice(0, 10) : "",
      emailVerified: Boolean(user.emailVerified) && hasUsableProfileEmail(user.email),
      phoneVerified: Boolean(user.phoneVerified) && Boolean(user.phone),
    },
  };
}

export const authService = {
  register,
  verifyCredentials,
  resendVerification,
  verifyEmail,
  forgotPassword,
  resetPassword,
  sendOtp,
  verifyOtp,
  mobileLogin,
  refresh,
  logout,
  findOrCreatePhoneOtpUser,
  findOrCreateDemoSocialUser,
  linkOAuthAccount,
  resolveOAuthSignIn,
  resolveUnifiedOtpVerification,
  finishUnifiedSignup,
  verifyAndCompleteOAuthLink,
  consumeVerifiedSignInToken,
  getIncompleteProfileState,
  getSessionClaims,
  getLiveSessionUser,
  getDevelopmentAdmin,
};
