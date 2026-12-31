import { PrismaAdapter } from "@next-auth/prisma-adapter";
import type { NextAuthOptions } from "next-auth";
import AppleProvider from "next-auth/providers/apple";
import CredentialsProvider from "next-auth/providers/credentials";
import FacebookProvider from "next-auth/providers/facebook";
import GoogleProvider from "next-auth/providers/google";

import { prisma } from "@/lib/db/prisma";
import { assertLoginRateLimit } from "@/lib/services/rate-limit";
import { loginSchema } from "@/lib/validation/auth";
import { authService } from "@/services/auth.service";
import { auditService } from "@/services/audit.service";
import type { Role } from "@/generated/prisma/enums";
import { normalizePhone } from "@/lib/auth/normalization";
import { getMissingProfileFields } from "@/lib/auth/profile-completion";
import {
  extractApproxLocation,
  extractRequestIp,
  extractUserAgent,
} from "@/lib/auth/device-info";
import {
  checkRepeatedFailedLoginsAlert,
  createTrackedWebSession,
  recordAdminLoginSuccessAlerts,
  verifyAdminSecondFactor,
} from "@/services/admin-security.service";

// Build the provider list from whatever credentials are present in the
// environment. OAuth providers are only added when their keys are set, so the
// app runs fine locally with just email/password.
function buildProviders(): NextAuthOptions["providers"] {
  const providers: NextAuthOptions["providers"] = [
    CredentialsProvider({
      name: "Email, Phone OTP, or Social",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        totpCode: { label: "Authenticator Code", type: "text" },
        recoveryCode: { label: "Recovery Code", type: "text" },
        phone: { label: "Phone", type: "text" },
        otpCode: { label: "OTP Code", type: "text" },
        verifiedAuthToken: { label: "Verified Auth Token", type: "text" },
        referralCode: { label: "Referral Code", type: "text" },
        provider: { label: "Provider", type: "text" },
        authMode: { label: "Auth Mode", type: "text" },
      },
      async authorize(credentials, req) {
        const headers = req?.headers as Record<string, string | string[] | undefined> | undefined;
        const rawIp = headers?.["x-forwarded-for"] || headers?.["x-real-ip"] || null;
        const ip = Array.isArray(rawIp) ? rawIp[0] : rawIp;
        const rawUa = headers?.["user-agent"] || null;
        const userAgent = Array.isArray(rawUa) ? rawUa[0] : rawUa;

        // 0. Server-Verified Unified Auth / Finish-Signup Proof Token
        if (credentials?.verifiedAuthToken) {
          const user = await authService.consumeVerifiedSignInToken(credentials.verifiedAuthToken);
          if (!user) return null;
          const { getEffectivePermissionsForUser } = await import("@/lib/permissions/admin-permission-service");
          const effectivePermissions = await getEffectivePermissionsForUser(user.id, user.role, user.adminRole?.slug);
          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
            role: user.role,
            status: user.status,
            adminRoleSlug: user.adminRole?.slug ?? null,
            permissions: effectivePermissions,
          };
        }

        // 1. Phone OTP Verification Sign-In
        if (credentials?.phone && credentials?.otpCode) {
          try {
            const normalizedPhone = normalizePhone(credentials.phone);
            const cleanDigits = normalizedPhone.replace(/\D/g, "");
            const possiblePhones = Array.from(new Set([
              normalizedPhone,
              credentials.phone,
              cleanDigits,
              `+${cleanDigits}`,
              `00${cleanDigits}`,
            ]));

            // authMode is passed from the form so we pick the correct OTP purpose.
            // Signup sends OTPs with PHONE_VERIFICATION; login sends with LOGIN.
            // We try the matching purpose first, then fall back to the other.
            const authMode = credentials?.authMode;
            const primaryPurpose = authMode === "signup" ? "PHONE_VERIFICATION" : "LOGIN";
            const fallbackPurpose = authMode === "signup" ? "LOGIN" : "PHONE_VERIFICATION";

            let verified: { success: true; verified: true } | null = null;
            try {
              verified = await authService.verifyOtp({
                identifier: normalizedPhone,
                code: credentials.otpCode,
                purpose: primaryPurpose,
              });
            } catch (primaryErr: unknown) {
              const primaryMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
              console.warn(`[auth/phone] primary verifyOtp (${primaryPurpose}) failed: ${primaryMsg}. Trying fallback (${fallbackPurpose}).`);
              try {
                verified = await authService.verifyOtp({
                  identifier: normalizedPhone,
                  code: credentials.otpCode,
                  purpose: fallbackPurpose,
                });
              } catch (fallbackErr: unknown) {
                const fallbackMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
                console.warn(`[auth/phone] fallback verifyOtp (${fallbackPurpose}) also failed: ${fallbackMsg}`);
                throw primaryErr;
              }
            }

            if (!verified?.success) {
              return null;
            }

            const user = await authService.findOrCreatePhoneOtpUser({
              normalizedPhone,
              possiblePhones,
              cleanDigits,
              referralCode: credentials.referralCode,
            });

            if (!user) return null;

            if (user.status === "SUSPENDED") {
              throw new Error("Your account is currently unavailable. Please contact support.");
            }

            const { getEffectivePermissionsForUser } = await import("@/lib/permissions/admin-permission-service");
            const effectivePermissions = await getEffectivePermissionsForUser(user.id, user.role, user.adminRole?.slug);

            return {
              id: user.id,
              email: user.email,
              name: user.name,
              image: user.image,
              role: user.role,
              status: user.status,
              adminRoleSlug: user.adminRole?.slug ?? null,
              permissions: effectivePermissions,
            };
          } catch (err: unknown) {
            const errMsg = err instanceof Error ? err.message : String(err);
            console.error("[auth/phone] authorize error:", errMsg);
            // Re-throw with the actual message so NextAuth passes it back as
            // the error string and the UI can show the real reason.
            throw new Error(err instanceof Error ? err.message : "Phone OTP sign-in failed. Please try again.");
          }
        }

        // 2. Social Provider Fallback Sign-In (Explicitly Opted-in Demo Mode Only)
        if (credentials?.provider && process.env.ALLOW_DEMO_SOCIAL === "true") {
          const providerName = credentials.provider.toLowerCase();
          const user = await authService.findOrCreateDemoSocialUser(providerName);

          if (!user) return null;

          const { getEffectivePermissionsForUser } = await import("@/lib/permissions/admin-permission-service");
          const effectivePermissions = await getEffectivePermissionsForUser(user.id, user.role, user.adminRole?.slug);

          return {
            id: user.id,
            email: user.email,
            name: user.name,
            image: user.image,
            role: user.role,
            status: user.status,
            adminRoleSlug: user.adminRole?.slug ?? null,
            permissions: effectivePermissions,
          };
        }


        // 3. Email & Password Sign-In
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const location = extractApproxLocation(headers);
        const clientIp = extractRequestIp(headers) ?? (typeof ip === "string" ? ip : null);
        const clientUa = extractUserAgent(headers) ?? (typeof userAgent === "string" ? userAgent : null);

        // Throttle before touching the password hash.
        assertLoginRateLimit(email.toLowerCase());

        const user = await authService.verifyCredentials(email, password);
        if (!user) {
          await auditService.record({
            action: "LOGIN_FAILED",
            resourceType: "Auth",
            actorEmail: email.toLowerCase(),
            description: `Failed login attempt for ${email.toLowerCase()}`,
            status: "FAILURE",
            ip: clientIp,
            userAgent: clientUa,
            metadata: { method: "password", reason: "invalid_credentials", ...(location ? { location } : {}) },
          });
          void checkRepeatedFailedLoginsAlert({
            email: email.toLowerCase(),
            meta: { ip: clientIp, userAgent: clientUa, location },
          });
          return null;
        }

        // Enforce TOTP two-factor authentication before issuing any session/JWT.
        let authMethod: "password" | "password+totp" | "password+recovery_code" = "password";
        if (user.twoFactorEnabled) {
          const totpCode = typeof credentials?.totpCode === "string" ? credentials.totpCode.trim() : "";
          const recoveryCode = typeof credentials?.recoveryCode === "string" ? credentials.recoveryCode.trim() : "";
          if (!totpCode && !recoveryCode) {
            throw new Error("TWO_FACTOR_REQUIRED");
          }
          try {
            const secondFactor = await verifyAdminSecondFactor(
              user.id,
              { totpCode, recoveryCode },
              { rateLimitPrefix: "login-2fa" },
            );
            authMethod =
              secondFactor.method === "recovery_code"
                ? "password+recovery_code"
                : "password+totp";
          } catch (err) {
            await auditService.record({
              actorId: user.id,
              actorEmail: user.email,
              action: "LOGIN_FAILED",
              resourceType: "Auth",
              resourceId: user.id,
              description: `Failed 2FA verification during login for ${user.email}`,
              status: "FAILURE",
              ip: clientIp,
              userAgent: clientUa,
              metadata: { method: recoveryCode ? "password+recovery_code" : "password+totp", reason: "invalid_2fa", ...(location ? { location } : {}) },
            });
            void checkRepeatedFailedLoginsAlert({
              email: user.email ?? email.toLowerCase(),
              meta: { ip: clientIp, userAgent: clientUa, location },
            });
            throw new Error(
              err instanceof Error ? err.message : "INVALID_TWO_FACTOR_CODE",
            );
          }
        }

        const { getEffectivePermissionsForUser } = await import("@/lib/permissions/admin-permission-service");
        const effectivePermissions = await getEffectivePermissionsForUser(user.id, user.role, user.adminRole?.slug);

        const trackedSession = await createTrackedWebSession(user.id, {
          ip: clientIp,
          userAgent: clientUa,
          location,
        }).catch(() => null);

        await auditService.record({
          actorId: user.id,
          actorEmail: user.email,
          action: user.role === "ADMIN" || user.adminRole ? "ADMIN_LOGIN" : "USER_LOGIN",
          resourceType: "Auth",
          resourceId: user.id,
          description: `Successful login for ${user.email} (${user.adminRole?.name ?? user.role})`,
          ip: clientIp,
          userAgent: clientUa,
          metadata: {
            method: authMethod,
            ...(location ? { location } : {}),
            ...(trackedSession ? { sessionId: trackedSession.sessionId } : {}),
          },
        });

        if (user.role === "ADMIN" || user.adminRole) {
          void recordAdminLoginSuccessAlerts({
            userId: user.id,
            email: user.email,
            meta: { ip: clientIp, userAgent: clientUa, location },
          });
        }

        // Non-secret fields + role, permissions & tracked sessionId flow into JWT.
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
          role: user.role,
          status: user.status,
          adminRoleSlug: user.adminRole?.slug ?? null,
          permissions: effectivePermissions,
          tokenVersion: user.tokenVersion,
          ...(trackedSession ? { sessionId: trackedSession.sessionId } : {}),
        };
      },
    }),
  ];

  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    providers.push(
      GoogleProvider({
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      }),
    );
  }

  if (process.env.FACEBOOK_CLIENT_ID && process.env.FACEBOOK_CLIENT_SECRET) {
    providers.push(
      FacebookProvider({
        clientId: process.env.FACEBOOK_CLIENT_ID,
        clientSecret: process.env.FACEBOOK_CLIENT_SECRET,
      }),
    );
  }

  // Apple's clientSecret is a short-lived ES256 JWT. Supply a pre-generated one
  // via APPLE_CLIENT_SECRET; the provider is skipped when it is absent.
  if (process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET) {
    providers.push(
      AppleProvider({
        clientId: process.env.APPLE_CLIENT_ID,
        clientSecret: process.env.APPLE_CLIENT_SECRET,
      }),
    );
  }

  return providers;
}

export const authOptions: NextAuthOptions = {
  // The adapter is typed against @prisma/client's PrismaClient; our client is
  // generated to a custom output path, so cast to the adapter's expected type.
  adapter: PrismaAdapter(
    prisma as unknown as Parameters<typeof PrismaAdapter>[0],
  ),
  // JWT sessions are required for the Credentials provider and unify web
  // (cookie) + mobile (Bearer) since both carry the same signed claims.
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
  pages: { signIn: "/login" },
  // Over plain HTTP (IP:3000), browsers drop cookies with the Secure flag and uploads return 401.
  useSecureCookies:
    process.env.NEXTAUTH_URL?.startsWith("https://") ||
    process.env.APP_URL?.startsWith("https://") ||
    false,
  providers: buildProviders(),
  callbacks: {
    async redirect({ url, baseUrl }) {
      // Allows relative callback URLs without forcing NEXTAUTH_URL origin
      if (url.startsWith("/")) {
        return url;
      }
      try {
        const parsed = new URL(url);
        if (parsed.origin === baseUrl) {
          return url;
        }
        // If the URL has a path on a different host (e.g. localhost vs server IP), extract internal relative path
        if (parsed.pathname) {
          return `${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      } catch {}
      return baseUrl;
    },
    async signIn({ user, account, profile }) {
      if (account && account.provider !== "credentials") {
        const resolution = await authService.resolveOAuthSignIn({
          account: {
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            type: account.type,
            access_token: account.access_token,
            refresh_token: account.refresh_token,
            expires_at: account.expires_at,
            token_type: account.token_type,
            scope: account.scope,
            id_token: account.id_token,
          },
          profile: (profile ?? null) as Record<string, unknown> | null,
          user: {
            id: user?.id,
            name: user?.name,
            email: user?.email,
            image: user?.image,
          },
        });

        if (resolution.action === "BLOCKED") {
          return `/login?error=${resolution.reason}`;
        }
        if (resolution.action === "FINISH_SIGNUP") {
          return `/finish-signing-up?token=${encodeURIComponent(resolution.pendingToken)}`;
        }
        if (resolution.action === "LINK_VERIFICATION_REQUIRED") {
          return `/finish-signing-up?mode=link&token=${encodeURIComponent(resolution.pendingToken)}`;
        }
        // Linked or recognized existing user
        (user as { id?: string }).id = resolution.userId;
        return true;
      }
      return true;
    },
    async jwt({ token, user, account }) {
      // If OAuth just linked an existing user during signIn(), resolve canonical DB userId
      if (account && account.provider !== "credentials") {
        const linkedAccount = await prisma.account.findUnique({
          where: {
            provider_providerAccountId: {
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
          },
          select: { userId: true },
        });
        if (linkedAccount?.userId) {
          token.id = linkedAccount.userId;
        }
      }
      // `user` is only present at sign-in. Persist id, role, status, adminRoleSlug, tokenVersion, and permissions.
      if (user) {
        const userImage = (user as { image?: string | null; picture?: string | null })?.image ?? (user as { picture?: string | null })?.picture ?? null;
        if (userImage) {
          (token as { picture?: string | null }).picture = userImage;
        }
        if (!token.id || account?.provider === "credentials") {
          token.id = user.id;
        }
        token.role = (user as { role?: Role }).role ?? token.role;
        token.status = (user as { status?: string }).status;
        token.adminRoleSlug = (user as { adminRoleSlug?: string | null }).adminRoleSlug;
        token.permissions = (user as { permissions?: string[] }).permissions;
        token.tokenVersion = (user as { tokenVersion?: number }).tokenVersion ?? 0;
        const newSessionId = (user as { sessionId?: string }).sessionId;
        if (newSessionId) {
          token.sessionId = newSessionId;
        }
      }

      // Check per-device session revocation on JWT refresh
      if (token.sessionId && !token.isRevoked) {
        try {
          const dbSession = await prisma.session.findUnique({
            where: { id: token.sessionId as string },
            select: { userId: true, isRevoked: true, expires: true },
          });
          if (
            !dbSession ||
            dbSession.userId !== token.id ||
            dbSession.isRevoked ||
            dbSession.expires <= new Date()
          ) {
            token.isRevoked = true;
            token.status = "REVOKED";
          }
        } catch {
          // Preserve current state on transient DB glitch
        }
      }

      // Sync session-critical claims from the database. This runs for the initial
      // sign-in too, so a newly authenticated user gets the authoritative
      // profile-completion state in the very first session response.
      if (token.id) {
        try {
          const dbUser = await authService.getSessionClaims(token.id as string);
          if (dbUser) {
            token.name = dbUser.name;
            token.email = dbUser.email;
            (token as { picture?: string | null }).picture = dbUser.image;
            // Administrative/system identities are outside the guest/host
            // registration flow and must retain access after this migration.
            const missingProfileFields =
              dbUser.role === "ADMIN" || dbUser.adminRole
                ? []
                : getMissingProfileFields(dbUser);
            token.missingProfileFields = missingProfileFields;
            token.profileComplete = missingProfileFields.length === 0;
            if (
              token.tokenVersion !== undefined &&
              token.tokenVersion < dbUser.tokenVersion
            ) {
              token.isRevoked = true;
              token.status = "REVOKED";
            } else {
              token.status = dbUser.status;
              token.role = dbUser.role;
              token.adminRoleSlug = dbUser.adminRole?.slug ?? null;
              token.tokenVersion = dbUser.tokenVersion;

              const { getEffectivePermissionsForUser } = await import("@/lib/permissions/admin-permission-service");
              token.permissions = await getEffectivePermissionsForUser(token.id as string, dbUser.role, dbUser.adminRole?.slug);
            }
          }
        } catch {
          // Keep existing claims if DB query fails
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.status = token.status as string | undefined;
        session.user.adminRoleSlug = token.adminRoleSlug as string | null | undefined;
        session.user.permissions = token.permissions as string[] | undefined;
        session.user.tokenVersion = token.tokenVersion as number | undefined;
        session.user.sessionId = typeof token.sessionId === "string" ? token.sessionId : undefined;
        session.user.profileComplete = token.profileComplete as boolean | undefined;
        session.user.missingProfileFields = token.missingProfileFields;
        session.user.name = typeof token.name === "string" ? token.name : null;
        session.user.email = typeof token.email === "string" ? token.email : null;
        const tokenPicture = (token as { picture?: string | null }).picture;
        session.user.image =
          tokenPicture === undefined ? session.user.image : (tokenPicture ?? undefined);
      }
      return session;
    },
  },
};
