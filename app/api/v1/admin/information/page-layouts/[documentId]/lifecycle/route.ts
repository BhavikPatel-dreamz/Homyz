import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationPageLifecycleService } from "@/services/information-page-lifecycle.service";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("validate") }),
  z.object({ action: z.literal("submit_review") }),
  z.object({ action: z.literal("request_changes"), note: z.string().max(1000).optional() }),
  z.object({ action: z.literal("approve") }),
  z.object({
    action: z.literal("publish"),
    version: z.number().int().positive().optional(),
    summary: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("rollback_publish"),
    revisionId: z.string().min(1),
    version: z.number().int().positive().optional(),
    summary: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("schedule"),
    scheduledPublishAt: z.string().datetime(),
    version: z.number().int().positive(),
    summary: z.string().max(300).optional(),
  }),
  z.object({ action: z.literal("cancel_schedule") }),
  z.object({ action: z.literal("unpublish") }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("delete") }),
  z.object({ action: z.literal("discard_draft"), version: z.number().int().positive() }),
]);

export const GET = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { documentId } = await params;
  return ok(await informationPageLifecycleService.getLifecycleSummary(documentId));
});

export const POST = apiHandler(async (req, { params }: { params: Promise<{ documentId: string }> }) => {
  const { documentId } = await params;
  const input = actionSchema.parse(await req.json());

  switch (input.action) {
    case "validate": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
      return ok(await informationPageLifecycleService.validateForPublish(documentId, { actor }));
    }
    case "submit_review": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      return ok(await informationPageLifecycleService.submitForReview(actor, documentId));
    }
    case "request_changes": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      return ok(await informationPageLifecycleService.requestChanges(actor, documentId, input.note));
    }
    case "approve": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
      return ok(await informationPageLifecycleService.approve(actor, documentId));
    }
    case "publish": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
      return ok(await informationPageLifecycleService.publish(actor, documentId, {
        version: input.version,
        summary: input.summary,
      }));
    }
    case "rollback_publish": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
      return ok(await informationPageLifecycleService.publish(actor, documentId, {
        pinnedRevisionId: input.revisionId,
        version: input.version,
        summary: input.summary,
        isRollback: true,
      }));
    }
    case "schedule": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_SCHEDULE);
      return ok(await informationPageLifecycleService.schedulePublish(actor, documentId, {
        scheduledPublishAt: input.scheduledPublishAt,
        version: input.version,
        summary: input.summary,
      }));
    }
    case "cancel_schedule": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_SCHEDULE);
      return ok(await informationPageLifecycleService.cancelSchedule(actor, documentId));
    }
    case "unpublish": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_UNPUBLISH);
      return ok(await informationPageLifecycleService.unpublish(actor, documentId));
    }
    case "archive": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_UNPUBLISH);
      return ok(await informationPageLifecycleService.archive(actor, documentId));
    }
    case "delete": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_MANAGE);
      return ok(await informationPageLifecycleService.deleteLayout(actor, documentId));
    }
    case "discard_draft": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      return ok(await informationPageLifecycleService.discardWorkingDraft(actor, documentId, input.version));
    }
  }
});

