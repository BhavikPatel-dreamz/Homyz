import "server-only";

import { AppError } from "@/lib/api/errors";
import { prisma } from "@/lib/db/prisma";
import { CoHostPermissionLevel, ListingCoHostStatus, Role } from "@/generated/prisma/enums";
import type { AuthUser } from "@/lib/auth/types";

export type CoHostCapability =
  | "calendar.view"
  | "calendar.manage"
  | "listing.view"
  | "listing.manage"
  | "reservation.view"
  | "reservation.manage"
  | "guest.message"
  | "financial.view";

const CAPABILITIES: Record<CoHostPermissionLevel, ReadonlySet<CoHostCapability>> = {
  FULL_ACCESS: new Set(["calendar.view", "calendar.manage", "listing.view", "listing.manage", "reservation.view", "reservation.manage", "guest.message", "financial.view"]),
  CALENDAR_AND_MESSAGING: new Set(["calendar.view", "reservation.view", "guest.message"]),
  CALENDAR_ONLY: new Set(["calendar.view", "reservation.view"]),
};

export async function getAcceptedCoHostLevel(actor: Pick<AuthUser, "id" | "role">, listingId: string) {
  if (actor.role === Role.ADMIN) return CoHostPermissionLevel.FULL_ACCESS;
  const assignment = await prisma.listingCoHost.findFirst({
    where: { listingId, userId: actor.id, status: ListingCoHostStatus.ACCEPTED },
    select: { permissionLevel: true },
  });
  return assignment?.permissionLevel ?? null;
}

/** Enforces a property-specific capability for an already-authorized co-host. */
export async function assertCoHostCapability(actor: Pick<AuthUser, "id" | "role">, listingId: string, capability: CoHostCapability) {
  if (actor.role === Role.ADMIN) return;
  const level = await getAcceptedCoHostLevel(actor, listingId);
  if (!level || !CAPABILITIES[level].has(capability)) {
    throw AppError.forbidden("Your co-host permission level does not allow this action.");
  }
}

export function canCoHost(level: CoHostPermissionLevel, capability: CoHostCapability) {
  return CAPABILITIES[level].has(capability);
}
