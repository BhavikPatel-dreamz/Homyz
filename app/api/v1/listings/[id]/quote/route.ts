import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { differenceInBookingNights, parseBookingDate } from "@/lib/booking/booking-date";
import { quoteBookingSchema } from "@/lib/validation/booking";
import { bookingService } from "@/services/booking.service";
import { getAuthContext } from "@/lib/auth/context";
import { getStayEliteCheckoutEligibility } from "@/services/stayelite-checkout-eligibility.service";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/v1/listings/[id]/quote?checkIn=...&checkOut=...&guests=...&specialOfferId=...
// Authoritative price quote calculator for guest marketplace.
export const GET = apiHandler(async (req, ctx: Ctx) => {
  const { id } = await ctx.params;
  const searchParams = req.nextUrl.searchParams;
  const specialOfferId = searchParams.get("specialOfferId") || undefined;

  const parsed = quoteBookingSchema.parse({
    listingId: id,
    startDate: searchParams.get("checkIn") || searchParams.get("startDate") || searchParams.get("checkin"),
    endDate: searchParams.get("checkOut") || searchParams.get("endDate") || searchParams.get("checkout"),
    guests: searchParams.get("guests") || 1,
    pets: searchParams.get("pets") || 0,
    nonRefundable: searchParams.get("nonRefundable") || false,
    specialOfferId,
    couponCode: searchParams.get("couponCode") || undefined,
  });

  // Skip token/DB auth resolution completely for anonymous quote requests.
  const hasSessionCredentials = Boolean(
    req.headers.get("authorization") ||
    req.cookies.getAll().some((cookie) => cookie.name.includes("session-token")),
  );
  const actor = hasSessionCredentials ? await getAuthContext(req) : null;
  const parsedNights = Math.max(
    1,
    differenceInBookingNights(parseBookingDate(parsed.startDate), parseBookingDate(parsed.endDate)),
  );

  // Eligibility metadata is intentionally non-financial while commercial
  // decisions remain blocked; quote totals always remain pricing-service only.
  const [quote, stayElite] = await Promise.all([
    bookingService.getBookingQuote({
      listingId: parsed.listingId,
      checkIn: parsed.startDate,
      checkOut: parsed.endDate,
      guests: parsed.guests,
      pets: parsed.pets,
      nonRefundable: parsed.nonRefundable,
      specialOfferId: parsed.specialOfferId,
      couponCode: parsed.couponCode,
      actor: actor || undefined,
    }),
    actor ? getStayEliteCheckoutEligibility(actor.id, parsedNights) : Promise.resolve(undefined),
  ]);

  return ok({ ...quote, ...(stayElite ? { stayElite } : {}) });
});
