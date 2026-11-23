import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { homepageService } from "@/services/homepage.service";
import { getRequestMeta } from "@/lib/api/request";

// Public, cache-backed discovery data. This intentionally contains no private
// user state; bookings are revalidated by bookingService before confirmation.
export const GET = apiHandler(async (req) => {
  const city = req.nextUrl.searchParams.get("city") || req.nextUrl.searchParams.get("destination") || undefined;
  const meta = getRequestMeta(req);
  const forwardedFor = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const vercelIpCountry = req.headers.get("x-vercel-ip-country");
  const cfIpCountry = req.headers.get("cf-ipcountry");
  
  return ok(await homepageService.getHomepageData({ 
    city,
    requestContext: {
      ip: meta.ip,
      ipCity: null,
      country: vercelIpCountry || cfIpCountry || undefined,
      lat: undefined,
      lng: undefined,
    },
    requestHeaders: req.headers,
  }));
});
