import { encode, getToken } from "next-auth/jwt";
import type { NextRequest, NextResponse } from "next/server";

function isSecureCookieEnabled(): boolean {
  return Boolean(
    process.env.NEXTAUTH_URL?.startsWith("https://") ||
      process.env.APP_URL?.startsWith("https://"),
  );
}

export async function rotateCurrentSessionCookie(
  req: NextRequest,
  res: NextResponse,
  updates: {
    sessionId: string;
    tokenVersion: number;
  },
): Promise<void> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return;
  if (req.headers.get("authorization")?.startsWith("Bearer ")) return;

  let currentToken = await getToken({ req, secret });
  let usedSecure = isSecureCookieEnabled();
  if (!currentToken) {
    currentToken = await getToken({ req, secret, secureCookie: false });
    if (currentToken) usedSecure = false;
  }
  if (!currentToken) {
    currentToken = await getToken({ req, secret, secureCookie: true });
    if (currentToken) usedSecure = true;
  }
  if (!currentToken) return;

  const maxAge = 30 * 24 * 60 * 60;
  const nextJwt = await encode({
    secret,
    maxAge,
    token: {
      ...currentToken,
      sessionId: updates.sessionId,
      tokenVersion: updates.tokenVersion,
      isRevoked: false,
    },
  });

  const cookieName = usedSecure
    ? "__Secure-next-auth.session-token"
    : "next-auth.session-token";

  res.cookies.set(cookieName, nextJwt, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: usedSecure,
    maxAge,
  });
}

