import { Role } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiRole } from "@/lib/permissions/guards";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { invalidateCmsCache } from "@/lib/cms/cache";
import { incrCounter } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";

// POST /api/v1/host/campaign-invitations/[id]/respond
export const POST = apiHandler(async (req, { params }) => {
  const actor = await requireApiRole(req, [Role.HOST]);
  const { id: campaignId } = await params;

  const body = await req.json();
  const action = body.action as "ACCEPT" | "DECLINE" | "WITHDRAW";
  const listingIds = Array.isArray(body.listingIds) ? body.listingIds : [];
  const termsAcknowledged = Boolean(body.termsAcknowledged);
  const notes = typeof body.notes === "string" ? body.notes : undefined;

  if (!["ACCEPT", "DECLINE", "WITHDRAW"].includes(action)) {
    throw new Error("Invalid action. Must be ACCEPT, DECLINE, or WITHDRAW.");
  }

  const result = await campaignEligibilityService.recordHostParticipation({
    campaignId,
    hostId: actor.id,
    action,
    listingIds,
    termsAcknowledged,
    notes,
  });
  await Promise.all([
    invalidateCmsCache("PROMOTIONAL_CAMPAIGN"),
    incrCounter(CACHE_KEYS.LISTINGS_PUBLIC_VER()).catch(() => undefined),
  ]);

  return ok({
    success: true,
    participation: result,
  });
});
