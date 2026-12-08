import { ListingLicenseEligibilityStatus, ListingStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { isSaudiArabia } from "@/lib/location/address-countries";

/**
 * Prisma predicate restricting Saudi Arabia listings to those whose official
 * license eligibility has been verified as ELIGIBLE, while leaving non-Saudi
 * markets unrestricted.
 */
export const SAUDI_LICENSE_BOOKABLE_WHERE: Prisma.ListingWhereInput = {
  OR: [
    { country: null },
    {
      NOT: {
        OR: [
          { country: { equals: "SA", mode: "insensitive" } },
          { country: { equals: "KSA", mode: "insensitive" } },
          { country: { contains: "saudi", mode: "insensitive" } },
        ],
      },
    },
    { licenseEligibilityStatus: ListingLicenseEligibilityStatus.ELIGIBLE },
  ],
};

/**
 * Shared Prisma visibility filter for every client-facing listing surface
 * (home page, search, detail, suggestions, favorites, and sitemap).
 */
export const PUBLIC_LISTING_VISIBILITY_WHERE: Prisma.ListingWhereInput = {
  published: true,
  status: ListingStatus.ACTIVE,
  isPaused: false,
  deletedAt: null,
  AND: [SAUDI_LICENSE_BOOKABLE_WHERE],
};

export function hasValidPublicListingLicense(
  listing: { country?: string | null; licenseEligibilityStatus?: ListingLicenseEligibilityStatus | string | null },
): boolean {
  return !isSaudiArabia(listing.country) || listing.licenseEligibilityStatus === ListingLicenseEligibilityStatus.ELIGIBLE;
}

export function isPubliclyBookableListing(
  listing: {
    published?: boolean | null;
    status?: ListingStatus | string | null;
    isPaused?: boolean | null;
    deletedAt?: Date | string | null;
    country?: string | null;
    licenseEligibilityStatus?: ListingLicenseEligibilityStatus | string | null;
  } | null | undefined,
): boolean {
  if (!listing) return false;
  if (!listing.published || listing.status !== ListingStatus.ACTIVE || listing.isPaused || listing.deletedAt) {
    return false;
  }
  return hasValidPublicListingLicense(listing);
}
