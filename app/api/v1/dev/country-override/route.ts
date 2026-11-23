import { apiHandler } from "@/lib/api/handler";
import { ok, fail } from "@/lib/api/response";

const SUPPORTED_COUNTRIES = ["IN", "GB", "AU", "AE", "SA", "US"] as const;

function isDevAllowed(req: Request): boolean {
  const isDev = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_DEV_MODE === "true";
  if (!isDev) return false;
  
  const authHeader = req.headers.get("authorization");
  const devToken = process.env.DEV_DIAGNOSTICS_TOKEN;
  if (devToken && authHeader === `Bearer ${devToken}`) return true;
  
  const cookieHeader = req.headers.get("cookie") || "";
  return cookieHeader.includes("homyz_dev_access=true");
}

export const POST = apiHandler(async (req) => {
  if (!isDevAllowed(req)) {
    return fail({ code: "UNAUTHORIZED", message: "Development only" }, 401);
  }

  const body = await req.json();
  const countryCode = body.countryCode?.toUpperCase();
  
  if (!countryCode || !SUPPORTED_COUNTRIES.includes(countryCode as any)) {
    return fail({ code: "BAD_REQUEST", message: `Invalid country code. Supported: ${SUPPORTED_COUNTRIES.join(", ")}` }, 400);
  }

  const headers = new Headers();
  headers.set("Set-Cookie", `homyz_dev_country_override=${countryCode}; Path=/; Max-Age=31536000; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  
  return ok({ 
    success: true, 
    countryCode,
    message: `Development country override set to ${countryCode}. Refresh homepage to apply.`
  });
});

export const DELETE = apiHandler(async (req) => {
  if (!isDevAllowed(req)) {
    return fail({ code: "UNAUTHORIZED", message: "Development only" }, 401);
  }

  const headers = new Headers();
  headers.set("Set-Cookie", `homyz_dev_country_override=; Path=/; Max-Age=0; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
  
  return ok({ 
    success: true, 
    message: "Development country override cleared"
  });
});

export const GET = apiHandler(async (req) => {
  if (!isDevAllowed(req)) {
    return fail({ code: "UNAUTHORIZED", message: "Development only" }, 401);
  }

  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(/homyz_dev_country_override=([^;]+)/);
  
  return ok({
    currentOverride: match ? decodeURIComponent(match[1]) : null,
    supportedCountries: SUPPORTED_COUNTRIES,
  });
});