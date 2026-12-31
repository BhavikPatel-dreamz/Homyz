import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";

import { recordPublicRequest } from "@/lib/diagnostics/public-diagnostics";

/**
 * Records redacted application traffic. Static assets are intentionally
 * excluded so the diagnostics file remains useful instead of being dominated
 * by JavaScript, CSS, and image requests.
 */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;

  // Reading diagnostics must not manufacture another request log entry.
  if (pathname !== "/api/diagnostics.log") {
    event.waitUntil(recordPublicRequest(request.method, pathname));
  }

  const localeMatch = pathname.match(/^\/(en|es|fr|de|hi|ar)(?=\/|$)/);
  const selectedLocale = localeMatch?.[1] ?? "en";
  const publicPath = localeMatch ? pathname.slice(localeMatch[0].length) || "/" : pathname;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-homyz-locale", selectedLocale);
  if (localeMatch && selectedLocale !== "en") {
    const destination = request.nextUrl.clone();
    destination.pathname = publicPath;
    return NextResponse.rewrite(destination, { request: { headers: requestHeaders } });
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml|.*\\.(?:css|js|map|png|jpg|jpeg|gif|webp|svg|ico|woff2?)$).*)"],
};
