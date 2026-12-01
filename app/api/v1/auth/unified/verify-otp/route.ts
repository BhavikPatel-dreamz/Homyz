import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { PENDING_AUTH_COOKIE_NAME } from "@/lib/auth/pending-auth";
import { unifiedVerifyOtpSchema } from "@/lib/validation/auth";
import { authService } from "@/services/auth.service";

// POST /api/v1/auth/unified/verify-otp
// Verifies phone/email OTP and returns backend-determined next step:
// AUTHENTICATED, INCOMPLETE_PROFILE, or FINISH_SIGNUP (with signed HttpOnly cookie).
export const POST = apiHandler(async (req) => {
  const body = unifiedVerifyOtpSchema.parse(await req.json());
  const result = await authService.resolveUnifiedOtpVerification(body);

  const isSecure =
    process.env.NEXTAUTH_URL?.startsWith("https://") ||
    process.env.APP_URL?.startsWith("https://") ||
    false;

  if (result.outcome === "FINISH_SIGNUP") {
    const response = NextResponse.json({
      success: true,
      data: {
        outcome: result.outcome,
        redirectTo: result.redirectTo,
      },
    });
    response.cookies.set(PENDING_AUTH_COOKIE_NAME, result.pendingToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      path: "/",
      maxAge: 30 * 60,
    });
    return response;
  }

  const response = NextResponse.json({
    success: true,
    data: result,
  });
  response.cookies.delete(PENDING_AUTH_COOKIE_NAME);
  return response;
});

