"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/actions/result";
import { AppError } from "@/lib/api/errors";
import { getSessionUser } from "@/lib/auth/session";
import { coHostInvitationSchema, coHostPermissionSchema } from "@/lib/validation/host-profile";
import { CoHostPermissionLevel } from "@/generated/prisma/enums";
import { listingCoHostService } from "@/services/listing-cohost.service";

export async function inviteListingCoHostAction(listingId: string, input: unknown) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await listingCoHostService.invite(actor, listingId, coHostInvitationSchema.parse(input));
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

export async function revokeListingCoHostAction(listingId: string, invitationId: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await listingCoHostService.revoke(actor, listingId, invitationId);
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

export async function resendListingCoHostAction(listingId: string, invitationId: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await listingCoHostService.resend(actor, listingId, invitationId);
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

export async function updateListingCoHostPermissionAction(listingId: string, invitationId: string, input: unknown) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const { permissionLevel } = coHostPermissionSchema.parse(input);
    const result = await listingCoHostService.updatePermission(actor, listingId, invitationId, permissionLevel as CoHostPermissionLevel);
    revalidatePath(`/host/listings/${listingId}`);
    return result;
  });
}

export async function designateListingPrimaryHostAction(listingId: string, invitationId: string | null) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    await listingCoHostService.designatePrimaryHost(actor, listingId, invitationId);
    revalidatePath(`/host/listings/${listingId}`);
    return { primaryHostCoHostId: invitationId };
  });
}

export async function acceptListingCoHostAction(token: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    const result = await listingCoHostService.accept(actor, token);
    revalidatePath("/host/listings");
    revalidatePath("/");
    return result;
  });
}

export async function declineListingCoHostAction(token: string) {
  return runAction(async () => {
    const actor = await getSessionUser();
    if (!actor) throw AppError.unauthorized();
    return listingCoHostService.decline(actor, token);
  });
}
