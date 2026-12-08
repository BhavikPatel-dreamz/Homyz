import { AppError } from "@/lib/api/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { prisma } from "@/lib/db/prisma";
import { deleteCache, getOrSetCache, incrCounter } from "@/lib/redis/cache";
import { invalidateUserCache } from "@/lib/redis/invalidation";
import { keys } from "@/lib/redis/keys";
import type {
  ChangePasswordInput,
  CompleteRegistrationProfileInput,
  UpdateProfileInput,
} from "@/lib/validation/user";
import type { UpdateHostPublicProfileInput } from "@/lib/validation/host-profile";

import { deleteManagedMediaUrl } from "@/lib/storage/media";
import { getTravelProfileStats } from "@/services/travel-profile.service";
import type { Prisma } from "@/generated/prisma/client";
import {
  ReviewDirection,
  ReviewStatus,
  TravelProfileVisibility,
  UserStatus,
} from "@/generated/prisma/enums";
import { PUBLIC_LISTING_VISIBILITY_WHERE } from "@/lib/listings/public-visibility";
import { qualificationService } from "@/services/qualification.service";
import { getMissingProfileFields, hasUsableProfileEmail } from "@/lib/auth/profile-completion";
import { normalizeEmail, normalizePhone } from "@/lib/auth/normalization";

import { revivePublicUser, toPublicUser, type PublicUser } from "./mappers";

// The profile payload is a pure function of the target user row (viewer-
// independent), so the key is the target id and the entry is safe to share
// across authorized callers. If getById ever returns viewer-dependent fields,
// this MUST be re-keyed by viewer to avoid cross-user leakage.
const USER_PROFILE_TTL = 180;

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

async function getById(id: string): Promise<PublicUser> {
  return getOrSetCache(
    keys.userProfile(id),
    async () => {
      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) throw AppError.notFound("User not found");
      return toPublicUser(user);
    },
    { ttl: USER_PROFILE_TTL, revive: revivePublicUser },
  );
}

async function updateProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<PublicUser> {
  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { image: true, publicProfile: true },
  });

  const data: {
    name?: string;
    image?: string;
    phone?: string;
    phoneVerified?: Date | null;
    publicProfile?: Prisma.InputJsonValue;
  } = {};
  if (input.name) data.name = input.name;
  if (input.image) data.image = input.image;
  if (input.phone) {
    data.phone = input.phone;
    data.phoneVerified = null;
  }
  if (input.publicProfile !== undefined) {
    const pub = { ...input.publicProfile };
    // Remove values from the retired travel-stamps feature when a profile is
    // saved, so they cannot reappear in future profile responses.
    delete pub.stampsVisible;
    delete pub.selectedStamps;
    delete pub.customStamps;
    if (typeof pub.bio === "string") {
      pub.bio = pub.bio.trim().slice(0, 500) || null;
    }
    data.publicProfile = pub as Prisma.InputJsonValue;
  }

  try {
    const user = await prisma.user.update({ where: { id: userId }, data });
    // Invalidate the cached profile after the write commits (fail-open).
    await deleteCache(keys.userProfile(userId));
    if (input.image && current?.image && current.image !== input.image) {
      await deleteManagedMediaUrl(current.image);
    }
    return toPublicUser(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict("That phone number is already in use");
    }
    throw err;
  }
}

async function completeRegistrationProfile(
  userId: string,
  input: CompleteRegistrationProfileInput,
): Promise<PublicUser> {
  const current = await prisma.user.findUnique({ where: { id: userId } });
  if (!current) throw AppError.notFound("User not found");

  const currentEmail = hasUsableProfileEmail(current.email) ? normalizeEmail(current.email!) : "";
  const currentPhone = current.phone ? normalizePhone(current.phone) : "";
  const email = input.email ? normalizeEmail(input.email) : currentEmail;
  const phone = input.phone ? normalizePhone(input.phone) : currentPhone;
  const birthDate = new Date(`${input.birthDate}T00:00:00.000Z`);

  const missingFields = getMissingProfileFields({
    name: input.name,
    birthDate,
    email,
    phone,
  });
  if (missingFields.length > 0) {
    throw AppError.validation(
      "Complete all required profile fields",
      missingFields.map((field) => ({ path: field, message: `${field} is required` })),
    );
  }

  const phoneDigits = phone.replace(/\D/g, "");
  const duplicate = await prisma.user.findFirst({
    where: {
      id: { not: userId },
      OR: [
        { email: { equals: email, mode: "insensitive" } },
        { phone: { in: Array.from(new Set([phone, phoneDigits, `+${phoneDigits}`, `00${phoneDigits}`])) } },
        ...(phoneDigits.length >= 7 ? [{ phone: { endsWith: phoneDigits.slice(-10) } }] : []),
      ],
    },
    select: { email: true, phone: true },
  });
  if (duplicate?.email && normalizeEmail(duplicate.email) === email) {
    throw AppError.validation("That email address is already in use", [
      { path: "email", message: "That email address is already in use" },
    ]);
  }
  if (duplicate?.phone && normalizePhone(duplicate.phone) === phone) {
    throw AppError.validation("That mobile number is already in use", [
      { path: "phone", message: "That mobile number is already in use" },
    ]);
  }

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        name: input.name.trim(),
        birthDate,
        email,
        phone,
        ...(phone !== currentPhone ? { phoneVerified: null } : {}),
        ...(email !== currentEmail ? { emailVerified: null } : {}),
      },
    });
    await deleteCache(keys.userProfile(userId));
    return toPublicUser(user);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict("That email address or mobile number is already in use");
    }
    throw err;
  }
}

/** Merge the listing-editor fields into the shared public profile. */
async function updateHostPublicProfile(userId: string, input: UpdateHostPublicProfileInput): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { publicProfile: true },
  });
  if (!existing) throw AppError.notFound("User not found");

  const current = { ...((existing.publicProfile as Record<string, unknown> | null) ?? {}) };
  delete current.stampsVisible;
  delete current.selectedStamps;
  delete current.customStamps;
  const currentPrompts = (current.prompts as Record<string, unknown> | undefined) ?? {};
  const uniqueStrings = (values: string[]) => {
    const seen = new Set<string>();
    return values.filter((value) => {
      const key = value.toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const nextProfile = {
    ...current,
    ...(input.bio !== undefined ? { bio: input.bio } : {}),
    ...(input.prompts !== undefined ? { prompts: { ...currentPrompts, ...input.prompts } } : {}),
    ...(input.languages !== undefined ? { languages: uniqueStrings(input.languages) } : {}),
    ...(input.interests !== undefined ? { interests: uniqueStrings(input.interests) } : {}),
  };
  const user = await prisma.user.update({
    where: { id: userId },
    data: { publicProfile: nextProfile },
  });
  await Promise.all([
    deleteCache(keys.userProfile(userId)),
    // Public listing search also reads host-profile languages. Bump its
    // version whenever those languages change so filter counts/results do not
    // wait for the previous cache entry to expire.
    input.languages !== undefined ? incrCounter(keys.listingsPublicVersion()) : Promise.resolve(),
  ]);
  return toPublicUser(user);
}

async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<{ success: true }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.passwordHash) {
    throw AppError.badRequest("Password change is not available for this account");
  }
  const valid = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!valid) throw AppError.badRequest("Current password is incorrect");

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    // Invalidate mobile sessions after a password change.
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await invalidateUserCache(userId);
  return { success: true };
}

async function getTripPhotos(userId: string) {
  return prisma.tripPhoto.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
}

async function createTripPhotos(
  userId: string,
  photos: Array<{ url: string; caption?: string; location?: string; tags?: string[] }>
) {
  if (!photos.length) return [];
  const created = await Promise.all(
    photos.map((p) =>
      prisma.tripPhoto.create({
        data: {
          userId,
          url: p.url,
          caption: p.caption || null,
          location: p.location || null,
          tags: p.tags || [],
        },
      })
    )
  );
  return created;
}

async function updateTripPhoto(
  userId: string,
  photoId: string,
  input: { caption?: string; location?: string; tags?: string[] }
) {
  const photo = await prisma.tripPhoto.findUnique({ where: { id: photoId } });
  if (!photo) throw AppError.notFound("Trip photo not found");
  if (photo.userId !== userId) {
    throw AppError.forbidden("You do not have permission to modify this photo");
  }

  return prisma.tripPhoto.update({
    where: { id: photoId },
    data: {
      ...(input.caption !== undefined && { caption: input.caption }),
      ...(input.location !== undefined && { location: input.location }),
      ...(input.tags !== undefined && { tags: input.tags }),
    },
  });
}

async function deleteTripPhoto(userId: string, photoId: string) {
  const photo = await prisma.tripPhoto.findUnique({ where: { id: photoId } });
  if (!photo) throw AppError.notFound("Trip photo not found");
  if (photo.userId !== userId) {
    throw AppError.forbidden("You do not have permission to delete this photo");
  }

  await prisma.tripPhoto.delete({ where: { id: photoId } });
  await deleteManagedMediaUrl(photo.url);
  return { success: true };
}

async function getUserStats(userId: string) {
  // Guest Profile and Travel Profile display the same concepts. Reuse the
  // canonical aggregation so photo uploads and draft albums can never inflate
  // completed stays, and likes are read from stored social reactions.
  return getTravelProfileStats(userId);
}

export type PublicHostProfile = {
  host: {
    id: string;
    name: string | null;
    image: string | null;
    createdAt: Date;
    publicProfile: Record<string, unknown>;
    isSuperhost: boolean;
    isHost: boolean;
    publicTravelProfileId: string | null;
  };
  stats: { reviewCount: number; averageRating: number | null; listingCount: number };
  reviews: Array<{
    id: string;
    rating: number;
    comment: string;
    createdAt: Date;
    author: { name: string | null; image: string | null; id?: string; createdAt?: Date };
    listing: {
      title: string;
      id?: string;
      customSlug?: string | null;
      photos?: string[];
      city?: string | null;
      country?: string | null;
    };
  }>;
  guestStats: { reviewCount: number; averageRating: number | null };
  guestReviews: Array<{
    id: string;
    rating: number;
    comment: string;
    createdAt: Date;
    author: { name: string | null; image: string | null };
  }>;
  listings: Array<{
    id: string;
    customSlug: string | null;
    title: string;
    photos: string[];
    city: string | null;
    country: string | null;
    listingType: string | null;
    price: number;
    isGuestFavorite?: boolean;
    isSuperhost?: boolean;
  }>;
};

const PUBLIC_PROFILE_STRING_FIELDS = [
  "bio",
  "bioTitle",
  "whereILive",
  "myWork",
  "school",
  "spendTooMuchTime",
  "pets",
  "decadeBorn",
  "uselessSkill",
  "funFact",
  "favoriteSong",
  "obsessedWith",
] as const;

const PUBLIC_PROFILE_LIST_FIELDS = ["languages", "interests"] as const;
const PUBLIC_PROMPT_FIELDS = ["homeUnique", "guestsShouldKnow", "education", "perfectGuest", "hobbies"] as const;

function cleanPublicText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/**
 * Public profiles are JSON so they can contain fields introduced by old or
 * future editors. Whitelist only the fields intentionally rendered on a
 * public page instead of forwarding that blob to the browser.
 */
function toSafePublicProfile(value: Prisma.JsonValue | null): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const safe: Record<string, unknown> = {};

  for (const field of PUBLIC_PROFILE_STRING_FIELDS) {
    const text = cleanPublicText(source[field]);
    if (text) safe[field] = text;
  }

  for (const field of PUBLIC_PROFILE_LIST_FIELDS) {
    const values = Array.isArray(source[field])
      ? source[field].map(cleanPublicText).filter((item): item is string => Boolean(item))
      : [cleanPublicText(source[field])].filter((item): item is string => Boolean(item));
    if (values.length > 0) safe[field] = Array.from(new Set(values)).slice(0, 20);
  }

  const rawPrompts = source.prompts;
  if (rawPrompts && typeof rawPrompts === "object" && !Array.isArray(rawPrompts)) {
    const prompts: Record<string, string> = {};
    for (const field of PUBLIC_PROMPT_FIELDS) {
      const text = cleanPublicText((rawPrompts as Record<string, unknown>)[field]);
      if (text) prompts[field] = text;
    }
    if (Object.keys(prompts).length > 0) safe.prompts = prompts;
  }

  return safe;
}

/** Public, privacy-safe data for the dedicated user profile page. */
async function getPublicHostProfile(userId: string, options: { reviewLimit?: number } = {}): Promise<PublicHostProfile> {
  const reviewLimit = Math.min(100, Math.max(1, options.reviewLimit ?? 3));
  const host = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      image: true,
      createdAt: true,
      publicProfile: true,
      isSuperhost: true,
      role: true,
      status: true,
      travelProfile: { select: { publicId: true, visibility: true } },
    },
  });
  if (!host || host.status !== UserStatus.ACTIVE) throw AppError.notFound("User not found");

  const rawProfile = host.publicProfile && typeof host.publicProfile === "object" && !Array.isArray(host.publicProfile)
    ? (host.publicProfile as Record<string, unknown>)
    : {};
  const publicListingWhere = {
    hostId: host.id,
    ...PUBLIC_LISTING_VISIBILITY_WHERE,
  };

  // `profileVisible` belonged to the older, general user-profile experience.
  // A host with an active public listing is intentionally discoverable through
  // that listing's “Meet your host” card, so that legacy flag must not turn the
  // linked host profile into a 404. The profile response remains constrained to
  // the allowlisted fields below and to the host's public inventory only.
  const profileIsExplicitlyPrivate = rawProfile.profileVisible === false;
  const publicListingCountWhenPrivate = profileIsExplicitlyPrivate
    ? await prisma.listing.count({ where: publicListingWhere })
    : null;
  if (profileIsExplicitlyPrivate && publicListingCountWhenPrivate === 0) {
    throw AppError.notFound("User profile is private");
  }
  const profile = toSafePublicProfile(host.publicProfile);
  const [listings, listingCount, reviewSummary, latestReviews, guestReviewSummary, guestReviews] = await Promise.all([
    prisma.listing.findMany({
      where: publicListingWhere,
      select: { id: true, customSlug: true, title: true, photos: true, city: true, country: true, listingType: true, price: true, isGuestFavorite: true },
      orderBy: { updatedAt: "desc" },
      take: 12,
    }),
    publicListingCountWhenPrivate === null
      ? prisma.listing.count({ where: publicListingWhere })
      : Promise.resolve(publicListingCountWhenPrivate),
    prisma.review.aggregate({
      where: {
        status: ReviewStatus.PUBLISHED,
        direction: ReviewDirection.GUEST_TO_PROPERTY,
        listing: publicListingWhere,
      },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.findMany({
      where: {
        status: ReviewStatus.PUBLISHED,
        direction: ReviewDirection.GUEST_TO_PROPERTY,
        comment: { not: "" },
        listing: publicListingWhere,
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        author: { select: { name: true, image: true } },
        listing: { select: { id: true, customSlug: true, title: true } },
      },
      orderBy: { createdAt: "desc" },
      take: reviewLimit,
    }),
    prisma.review.aggregate({
      where: {
        status: ReviewStatus.PUBLISHED,
        direction: ReviewDirection.HOST_TO_GUEST,
        targetUserId: host.id,
      },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    prisma.review.findMany({
      where: {
        status: ReviewStatus.PUBLISHED,
        direction: ReviewDirection.HOST_TO_GUEST,
        targetUserId: host.id,
        comment: { not: "" },
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        author: { select: { name: true, image: true } },
      },
      orderBy: { createdAt: "desc" },
      take: reviewLimit,
    }),
  ]);

  const isHost = host.role === "HOST";
  const isSuperhost = isHost && qualificationService.isSuperhost(host);

  return {
    host: {
      id: host.id,
      name: host.name,
      image: host.image,
      createdAt: host.createdAt,
      publicProfile: profile,
      isSuperhost,
      isHost,
      publicTravelProfileId: host.travelProfile?.visibility === TravelProfileVisibility.PUBLIC
        ? host.travelProfile.publicId
        : null,
    },
    stats: {
      reviewCount: reviewSummary._count._all,
      averageRating: reviewSummary._avg.rating === null ? null : Math.round(reviewSummary._avg.rating * 100) / 100,
      listingCount,
    },
    reviews: latestReviews.map((r) => ({
      ...r,
      listing: r.listing ?? { id: "", title: "", customSlug: null },
    })),
    guestStats: {
      reviewCount: guestReviewSummary._count._all,
      averageRating: guestReviewSummary._avg.rating === null
        ? null
        : Math.round(guestReviewSummary._avg.rating * 100) / 100,
    },
    guestReviews,
    listings: (listings as Array<{
      id: string;
      customSlug: string | null;
      title: string;
      photos: string[];
      city: string | null;
      country: string | null;
      listingType: string | null;
      price: number;
      isGuestFavorite?: boolean | null;
    }>).map((l) => ({
      id: l.id,
      customSlug: l.customSlug,
      title: l.title,
      photos: l.photos,
      city: l.city,
      country: l.country,
      listingType: l.listingType,
      price: l.price,
      isGuestFavorite: qualificationService.isGuestFavorite(l),
      isSuperhost,
    })),
  };
}

async function searchUsers(query: string, limit = 10) {
  const term = query.trim();
  return prisma.user.findMany({
    where: term
      ? {
          OR: [
            { name: { contains: term, mode: "insensitive" } },
            { email: { contains: term, mode: "insensitive" } },
          ],
        }
      : {},
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
    },
    take: Math.min(100, Math.max(1, limit)),
  });
}

export const userService = {
  getById,
  updateProfile,
  completeRegistrationProfile,
  updateHostPublicProfile,
  changePassword,
  getTripPhotos,
  createTripPhotos,
  updateTripPhoto,
  deleteTripPhoto,
  getUserStats,
  getPublicHostProfile,
  searchUsers,
};
