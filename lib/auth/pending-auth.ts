import { SignJWT, jwtVerify } from "jose";
import { nanoid } from "nanoid";
import { OTP_TESTING_MODE } from "@/lib/config/otp-testing";

export const PENDING_AUTH_COOKIE_NAME = "homyz_pending_auth";

const PENDING_SIGNUP_TTL_SECONDS = 30 * 60; // 30 minutes
const VERIFIED_SIGNIN_TTL_SECONDS = 5 * 60; // 5 minutes

export interface PendingOAuthAccountData {
  provider: string;
  providerAccountId: string;
  type: string;
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: number | null;
  token_type?: string | null;
  scope?: string | null;
  id_token?: string | null;
}

export interface PendingSignupPayload {
  kind: "PENDING_SIGNUP";
  jti: string;
  method: "phone" | "email" | "oauth";
  verifiedPhone?: string;
  verifiedEmail?: string;
  oauthAccount?: PendingOAuthAccountData;
  prefill: {
    firstName?: string;
    lastName?: string;
    name?: string;
    email?: string;
    phone?: string;
    image?: string | null;
  };
  referralCode?: string;
  hostReferralCode?: string;
  callbackUrl: string;
}

export interface PendingAccountLinkPayload {
  kind: "PENDING_ACCOUNT_LINK";
  jti: string;
  existingUserId: string;
  existingEmail: string;
  hasPassword: boolean;
  oauthAccount: PendingOAuthAccountData;
  callbackUrl: string;
}

export interface VerifiedSignInPayload {
  kind: "VERIFIED_SIGNIN";
  jti: string;
  userId: string;
  verifiedPhone?: string;
  verifiedEmail?: string;
}

export type AnyPendingAuthPayload =
  | PendingSignupPayload
  | PendingAccountLinkPayload
  | VerifiedSignInPayload;

function getPendingAuthSecret(): Uint8Array {
  const secret =
    process.env.NEXTAUTH_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    OTP_TESTING_MODE.pendingAuthSecret;
  if (!secret) {
    throw new Error("NEXTAUTH_SECRET or JWT_ACCESS_SECRET is required for pending auth tokens");
  }
  return new TextEncoder().encode(secret);
}

export async function signPendingSignupToken(
  payload: Omit<PendingSignupPayload, "kind" | "jti">,
): Promise<{ token: string; jti: string }> {
  const jti = nanoid(24);
  const fullPayload: PendingSignupPayload = {
    kind: "PENDING_SIGNUP",
    jti,
    ...payload,
  };
  const token = await new SignJWT(fullPayload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${PENDING_SIGNUP_TTL_SECONDS}s`)
    .sign(getPendingAuthSecret());
  return { token, jti };
}

export async function signPendingAccountLinkToken(
  payload: Omit<PendingAccountLinkPayload, "kind" | "jti">,
): Promise<{ token: string; jti: string }> {
  const jti = nanoid(24);
  const fullPayload: PendingAccountLinkPayload = {
    kind: "PENDING_ACCOUNT_LINK",
    jti,
    ...payload,
  };
  const token = await new SignJWT(fullPayload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${PENDING_SIGNUP_TTL_SECONDS}s`)
    .sign(getPendingAuthSecret());
  return { token, jti };
}

export async function signVerifiedSignInToken(
  payload: Omit<VerifiedSignInPayload, "kind" | "jti">,
): Promise<{ token: string; jti: string }> {
  const jti = nanoid(24);
  const fullPayload: VerifiedSignInPayload = {
    kind: "VERIFIED_SIGNIN",
    jti,
    ...payload,
  };
  const token = await new SignJWT(fullPayload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime(`${VERIFIED_SIGNIN_TTL_SECONDS}s`)
    .sign(getPendingAuthSecret());
  return { token, jti };
}

export async function verifyPendingAuthToken<
  T extends AnyPendingAuthPayload["kind"] = AnyPendingAuthPayload["kind"],
>(
  token: string,
  expectedKind?: T,
): Promise<Extract<AnyPendingAuthPayload, { kind: T }> | null> {
  if (!token || typeof token !== "string") return null;
  try {
    const { payload } = await jwtVerify(token, getPendingAuthSecret());
    if (!payload || typeof payload.kind !== "string" || typeof payload.jti !== "string") {
      return null;
    }
    if (expectedKind && payload.kind !== expectedKind) {
      return null;
    }
    return payload as unknown as Extract<AnyPendingAuthPayload, { kind: T }>;
  } catch {
    return null;
  }
}

export function splitDisplayName(fullName: string | null | undefined): {
  firstName: string;
  lastName: string;
} {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) return { firstName: "", lastName: "" };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}
