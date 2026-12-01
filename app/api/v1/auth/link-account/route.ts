import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { PENDING_AUTH_COOKIE_NAME } from "@/lib/auth/pending-auth";
import { verifyAccountLinkSchema } from "@/lib/validation/auth";
import { authService } from "@/services/auth.service";

// POST /api/v1/auth/link-account
// Requires proving identity on an unverified existing account before linking OAuth.
export const POST = apiHandler(async (req) => {
  const body = verifyAccountLinkSchema.parse(await req.json());
  const result = await authService.verifyAndCompleteOAuthLink(body);

  const response = NextResponse.json({
    success: true,
    data: result,
  });
  response.cookies.delete(PENDING_AUTH_COOKIE_NAME);
  return response;
});

