import type { NextRequest } from "next/server";
import { AppError } from "@/lib/api/errors";

export function assertSameOrigin(req: NextRequest): void {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;

  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) return;

  const originHeader = req.headers.get("origin");
  const refererHeader = req.headers.get("referer");
  const candidate = originHeader || refererHeader;
  if (!candidate) return;

  let sourceOrigin: string;
  try {
    sourceOrigin = new URL(candidate).origin;
  } catch {
    throw AppError.forbidden("Invalid request origin.");
  }

  const allowedOrigins = new Set<string>();
  const requestHost = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const requestProto =
    req.headers.get("x-forwarded-proto") ||
    req.nextUrl.protocol.replace(":", "") ||
    "http";
  if (requestHost) {
    allowedOrigins.add(`${requestProto}://${requestHost}`);
    allowedOrigins.add(`https://${requestHost}`);
    allowedOrigins.add(`http://${requestHost}`);
  }
  for (const envUrl of [process.env.APP_URL, process.env.NEXTAUTH_URL]) {
    if (!envUrl) continue;
    try {
      allowedOrigins.add(new URL(envUrl).origin);
    } catch {
      // Ignore invalid env URL
    }
  }

  if (!allowedOrigins.has(sourceOrigin)) {
    throw AppError.forbidden("Cross-origin request rejected.");
  }
}

