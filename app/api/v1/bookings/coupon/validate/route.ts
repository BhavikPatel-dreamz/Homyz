import { apiHandler } from "@/lib/api/handler";
import { AppError, ErrorCode } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { requireApiAuth } from "@/lib/permissions/guards";
import { checkRateLimitAsync } from "@/lib/services/rate-limit";
import { quoteBookingSchema } from "@/lib/validation/booking";
import { bookingService } from "@/services/booking.service";

/**
 * Quotes a coupon without creating a redemption. The final booking transaction
 * repeats the campaign checks and creates the short-lived financial reservation.
 */
export const POST = apiHandler(async (req) => {
  const actor = await requireApiAuth(req);
  // Coupon probing is authenticated, but still needs a bounded server-side
  // limit. Redis is used when available with the established in-memory
  // fallback, and quote validation remains the financial authority.
  const rate = await checkRateLimitAsync(`campaign-coupon-validate:${actor.id}`, 12, 60);
  if (!rate.allowed) {
    throw AppError.rateLimited(`Too many coupon attempts. Try again in ${rate.retryAfter}s.`);
  }
  const input = quoteBookingSchema.parse(await req.json());
  if (!input.couponCode) throw AppError.badRequest("Enter a coupon code");

  const quote = await bookingService.getBookingQuote({
    listingId: input.listingId,
    checkIn: input.startDate,
    checkOut: input.endDate,
    guests: input.guests,
    pets: input.pets,
    nonRefundable: input.nonRefundable,
    specialOfferId: input.specialOfferId,
    couponCode: input.couponCode,
    actor,
  });
  if (quote.couponError || quote.campaignDiscount?.source !== "COUPON") {
    const code = quote.couponErrorCode || ErrorCode.INVALID_COUPON;
    throw new AppError(
      code,
      quote.couponError || "Invalid coupon code",
      code === ErrorCode.SERVICE_UNAVAILABLE ? 503 : 400,
    );
  }
  return ok(quote);
});
