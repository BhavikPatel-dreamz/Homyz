import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { PENDING_AUTH_COOKIE_NAME } from "@/lib/auth/pending-auth";
import { getSessionUser } from "@/lib/auth/session";
import { finishSignupSchema } from "@/lib/validation/auth";
import { authService } from "@/services/auth.service";

// POST /api/v1/auth/finish-signup
// Completes registration either for a verified new user (pending token) or an
// existing incomplete user (live session), then issues a verified sign-in proof.
export const POST = apiHandler(async (req) => {
  const body = finishSignupSchema.parse(await req.json());
  const cookieToken = req.cookies.get(PENDING_AUTH_COOKIE_NAME)?.value ?? null;
  const sessionUser = await getSessionUser();

  const result = await authService.finishUnifiedSignup({
    data: body,
    pendingToken: body.token || cookieToken,
    authenticatedUserId: sessionUser?.id ?? null,
  });

  const response = NextResponse.json(
    {
      success: true,
      data: result,
    },
    { status: sessionUser && !cookieToken && !body.token ? 200 : 201 },
  );
  response.cookies.delete(PENDING_AUTH_COOKIE_NAME);
  return response;
});

