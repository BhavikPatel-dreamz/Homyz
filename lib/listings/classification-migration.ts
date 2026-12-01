import { resolveLegacyListingClassification } from "@/lib/constants/property-classification";

export interface MigrationCandidateListing {
  id: string;
  placeCategory: string | null;
  propertyType: string | null;
  listingType: string | null;
  legacyPropertyType?: string | null;
  classificationReviewRequired?: boolean;
}

export interface MigrationUpdatePayload {
  placeCategory: string | null;
  propertyType: string | null;
  listingType: string | null;
  legacyPropertyType: string | null;
  classificationReviewRequired: boolean;
}

export interface MigrationListingDelegate {
  findMany(args: {
    select: {
      id: true;
      placeCategory: true;
      propertyType: true;
      listingType: true;
      legacyPropertyType?: true;
      classificationReviewRequired?: true;
    };
  }): Promise<MigrationCandidateListing[]>;
  update(args: {
    where: { id: string };
    data: Partial<MigrationUpdatePayload>;
  }): Promise<unknown>;
}

/**
 * Computes idempotent, zero-data-loss backfill updates for an existing Listing row.
 * Ambiguous/unknown legacy `propertyType` strings are preserved verbatim and flagged for review.
 */
export function computeListingClassificationBackfill(
  listing: MigrationCandidateListing,
): Partial<MigrationUpdatePayload> | null {
  const resolution = resolveLegacyListingClassification({
    placeCategory: listing.placeCategory,
    propertyType: listing.propertyType,
    listingType: listing.listingType,
  });

  const nextLegacyPropertyType =
    listing.legacyPropertyType !== undefined && listing.legacyPropertyType !== null
      ? listing.legacyPropertyType
      : listing.propertyType ?? null;

  const updates: Partial<MigrationUpdatePayload> = {};
  let changed = false;

  if ((listing.legacyPropertyType ?? null) !== nextLegacyPropertyType) {
    updates.legacyPropertyType = nextLegacyPropertyType;
    changed = true;
  }
  if ((listing.placeCategory ?? null) !== resolution.placeCategory) {
    updates.placeCategory = resolution.placeCategory;
    changed = true;
  }
  if ((listing.propertyType ?? null) !== resolution.propertyType) {
    updates.propertyType = resolution.propertyType;
    changed = true;
  }
  if ((listing.listingType ?? null) !== resolution.listingType) {
    updates.listingType = resolution.listingType;
    changed = true;
  }
  if (Boolean(listing.classificationReviewRequired) !== resolution.classificationReviewRequired) {
    updates.classificationReviewRequired = resolution.classificationReviewRequired;
    changed = true;
  }

  return changed ? updates : null;
}

export async function runIdempotentClassificationBackfill(delegate: MigrationListingDelegate) {
  const rows = await delegate.findMany({
    select: {
      id: true,
      placeCategory: true,
      propertyType: true,
      listingType: true,
      legacyPropertyType: true,
      classificationReviewRequired: true,
    },
  });

  let updatedCount = 0;
  let flaggedForReviewCount = 0;
  let unchangedCount = 0;

  for (const row of rows) {
    const patch = computeListingClassificationBackfill(row);
    if (!patch) {
      unchangedCount += 1;
      if (row.classificationReviewRequired) flaggedForReviewCount += 1;
      continue;
    }
    await delegate.update({
      where: { id: row.id },
      data: patch,
    });
    updatedCount += 1;
    if (patch.classificationReviewRequired ?? row.classificationReviewRequired) {
      flaggedForReviewCount += 1;
    }
  }

  return {
    scannedCount: rows.length,
    updatedCount,
    unchangedCount,
    flaggedForReviewCount,
  };
}

/**
 * Restores pre-migration `propertyType` from `legacyPropertyType` if a rollback is ever needed.
 */
export async function rollbackClassificationBackfill(delegate: MigrationListingDelegate) {
  const rows = await delegate.findMany({
    select: {
      id: true,
      placeCategory: true,
      propertyType: true,
      listingType: true,
      legacyPropertyType: true,
      classificationReviewRequired: true,
    },
  });

  let restoredCount = 0;
  for (const row of rows) {
    if (row.legacyPropertyType !== undefined && row.legacyPropertyType !== null && row.propertyType !== row.legacyPropertyType) {
      await delegate.update({
        where: { id: row.id },
        data: {
          propertyType: row.legacyPropertyType,
          classificationReviewRequired: false,
        },
      });
      restoredCount += 1;
    }
  }
  return { scannedCount: rows.length, restoredCount };
}

