import { prisma } from "@/lib/db/prisma";
import { getExpiryThresholdDate } from "@/lib/booking/booking-expiry";
import {
  bookingDateKey,
  parseBookingDate,
  shiftBookingDateKey,
} from "@/lib/booking/booking-date";

export type PublicBookedDateRange = { start: string; end: string };

/**
 * Queries confirmed and active pending-hold bookings alongside preloaded host-blocked dates
 * for a listing's initial calendar window without a redundant Listing table round-trip.
 */
export async function getPublicListingBookedDateRanges(options: {
  listingId: string;
  rangeStartKey: string;
  rangeEndKey: string;
  blockedDates?: string[] | null;
}): Promise<PublicBookedDateRange[]> {
  const { listingId, rangeStartKey, rangeEndKey, blockedDates = [] } = options;
  const rangeStart = parseBookingDate(rangeStartKey);
  const rangeEnd = parseBookingDate(rangeEndKey);
  if (Number.isNaN(rangeStart.getTime()) || Number.isNaN(rangeEnd.getTime())) {
    return [];
  }

  const expiryThreshold = getExpiryThresholdDate();
  const bookings = await prisma.booking.findMany({
    where: {
      listingId,
      endDate: { gt: rangeStart },
      startDate: { lt: rangeEnd },
      OR: [
        { status: "CONFIRMED" },
        { status: "PENDING", createdAt: { gt: expiryThreshold } },
      ],
    },
    select: { startDate: true, endDate: true },
    orderBy: { startDate: "asc" },
  });

  const unique = new Map<string, PublicBookedDateRange>();
  for (const b of bookings) {
    const start = bookingDateKey(b.startDate);
    const end = bookingDateKey(b.endDate);
    unique.set(`${start}:${end}`, { start, end });
  }

  for (const date of blockedDates ?? []) {
    if (date >= rangeStartKey && date < rangeEndKey) {
      const start = parseBookingDate(date);
      if (!Number.isNaN(start.getTime())) {
        const end = shiftBookingDateKey(date, 1);
        unique.set(`${date}:${end}`, { start: date, end });
      }
    }
  }

  return [...unique.values()].sort((a, b) => a.start.localeCompare(b.start));
}

