"use server";

import { revalidatePath } from "next/cache";

import { runAction } from "@/lib/actions/result";
import { AppError } from "@/lib/api/errors";
import { getSessionUser } from "@/lib/auth/session";
import { assertRole } from "@/lib/permissions/authorize";
import { assertPermission, PERMISSIONS } from "@/lib/permissions/permissions";
import { assertHostPermission } from "@/lib/permissions/host-permissions-server";
import { prisma } from "@/lib/db/prisma";
import {
  createListingSchema,
  updateListingSchema,
  bulkAvailabilitySchema,
} from "@/lib/validation/listing";
import { listingService } from "@/services/listing.service";
import { saudiLicenseService } from "@/services/saudi-license.service";
import type { SaudiRegistrationDetailsInput } from "@/lib/validation/saudi-license-registration";
import { Role } from "@/generated/prisma/enums";

export async function createListingAction(input: unknown) {
  return runAction(async () => {
    const actor = await getSessionUser();
    assertRole(actor, [Role.USER, Role.HOST, Role.ADMIN]);
    const data = createListingSchema.parse(input);
    const listing = await listingService.create(actor, data);
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function updateListingAction(id: string, input: unknown) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    // The shared editor is also used by Admin. Preserve the Host ownership
    // path while applying the listing-specific Admin permission boundary.
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_EDIT);
    const data = updateListingSchema.parse(input);
    // Ownership (host must own; ADMIN bypasses) is enforced in the service.
    const listing = await listingService.update(actor, id, data);
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    revalidatePath("/host/listings/[id]");
    revalidatePath(`/listings/${id}`);
    revalidatePath("/admin/listings");
    revalidatePath(`/admin/listings/${id}`);
    if (data.propertyType !== undefined || data.listingType !== undefined) {
      revalidatePath(`/host/listings/${id}/property-type`);
    }
    revalidatePath("/host/calendar");
    revalidatePath("/host/today");
    return listing;
  });
}

/** Loads the review summary used only by the editor's About host section. */
export async function getHostAboutForListingAction(listingId: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();

    const listing = await prisma.listing.findFirst({
      where: { id: listingId, deletedAt: null },
      select: {
        id: true,
        hostId: true,
        coHosts: {
          where: { userId: actor.id, status: "ACCEPTED" },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!listing) throw AppError.notFound("Listing not found.");

    const isOwner = listing.hostId === actor.id;
    const isAcceptedCoHost = listing.coHosts.length > 0;
    if (actor.role !== Role.ADMIN && !isOwner && !isAcceptedCoHost) {
      throw AppError.forbidden("You do not have permission to view this listing.");
    }
    if (!isAcceptedCoHost && actor.role === Role.HOST) {
      await assertHostPermission(actor.id, "listing.view");
    }

    return listingService.getHostAboutProfileData(listing.hostId);
  });
}

export async function deleteListingAction(
  id: string,
  feedback?: {
    categories?: string[];
    reasons?: string[];
    customFeedback?: string;
  }
) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_DELETE);
    const result = await listingService.remove(actor, id, feedback);
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath("/host/listings");
    revalidatePath("/admin/listings");
    revalidatePath("/admin/hosts");
    return result;
  });
}

export async function publishListingAction(id: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_APPROVE);
    const listing = await listingService.publish(actor, id);
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    revalidatePath(`/listings/${id}`);
    revalidatePath("/admin/listings");
    revalidatePath(`/admin/listings/${id}`);
    if (listing.customSlug) {
      revalidatePath(`/stay/${listing.customSlug}`);
    }
    return listing;
  });
}

export async function unpublishListingAction(id: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_APPROVE);
    const listing = await listingService.unpublish(actor, id);
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    revalidatePath(`/listings/${id}`);
    revalidatePath("/admin/listings");
    revalidatePath(`/admin/listings/${id}`);
    if (listing.customSlug) {
      revalidatePath(`/stay/${listing.customSlug}`);
    }
    return listing;
  });
}

export async function submitListingForReviewAction(id: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const listing = await listingService.submitForReview(actor, id);
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    return listing;
  });
}

export async function resubmitListingForReviewAction(id: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const listing = await listingService.resubmitForReview(actor, id);
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    return listing;
  });
}

export async function getSaudiRegistrationDetailsAction(listingId: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    return saudiLicenseService.getRegistrationDetails(actor, listingId);
  });
}

export async function saveSaudiRegistrationDetailsAction(listingId: string, input: SaudiRegistrationDetailsInput) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await saudiLicenseService.saveRegistrationDetails(actor, listingId, input);
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

/** Runs Phase 2 verification using the encrypted registration already saved in Phase 1. */
export async function verifySaudiLicenseAction(listingId: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await saudiLicenseService.reverifyForListing(actor, listingId);
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

export async function submitListingFinalApprovalAction(
  listingId: string,
  method: "automatic" | "manual",
) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const listing = await saudiLicenseService.submitFinal(actor, listingId, method);
    revalidatePath("/");
    revalidatePath("/listings");
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${listingId}`);
    return listing;
  });
}

export async function approveListingByAdminAction(id: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    assertRole(actor, [Role.ADMIN]);
    assertPermission(actor, PERMISSIONS.LISTINGS_APPROVE);
    const listing = await listingService.approveListingByAdmin(actor, id);
    revalidatePath("/admin/hosts");
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function requestListingChangesByAdminAction(id: string, requestedChanges: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    assertRole(actor, [Role.ADMIN]);
    assertPermission(actor, PERMISSIONS.LISTINGS_APPROVE);
    const listing = await listingService.requestChangesByAdmin(actor, id, requestedChanges);
    revalidatePath("/admin/hosts");
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function rejectListingByAdminAction(id: string, reason: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    assertRole(actor, [Role.ADMIN]);
    assertPermission(actor, PERMISSIONS.LISTINGS_APPROVE);
    const listing = await listingService.rejectListingByAdmin(actor, id, reason);
    revalidatePath("/admin/hosts");
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function duplicateListingAction(id: string, includePhotos = true, idempotencyKey?: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const listing = await listingService.duplicate(actor, id, { includePhotos, idempotencyKey });
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function togglePauseListingAction(id: string, isPaused: boolean) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_SUSPEND);
    const listing = await listingService.togglePause(actor, id, isPaused);
    revalidatePath("/host/listings");
    revalidatePath("/admin/hosts");
    return listing;
  });
}

export async function updateListingAvailabilityAction(id: string, blockedDates: string[]) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_EDIT);
    const listing = await listingService.updateAvailability(actor, id, blockedDates);
    revalidatePath("/host/calendar");
    revalidatePath("/host/listings");
    return listing;
  });
}

export async function bulkUpdateAvailabilityAction(
  id: string,
  input: {
    action: "BLOCK" | "UNBLOCK" | "RESTORE";
    dates: string[];
  }
) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    if (actor.role === Role.ADMIN) assertPermission(actor, PERMISSIONS.LISTINGS_EDIT);
    const validatedInput = bulkAvailabilitySchema.parse(input);
    const result = await listingService.bulkUpdateAvailability(actor, id, validatedInput);
    revalidatePath("/host/listings");
    revalidatePath(`/host/listings/${id}`);
    revalidatePath("/host/calendar");
    return result;
  });
}
