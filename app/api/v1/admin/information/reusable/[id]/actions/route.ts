import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { puckReusableService } from "@/services/puck-reusable.service";

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    expectedVersion: z.number().int().positive().optional(),
    summary: z.string().max(300).optional(),
    pinnedRevisionId: z.string().min(1).optional(),
    isRollback: z.boolean().optional(),
  }),
  z.object({
    action: z.literal("schedule"),
    scheduledPublishAt: z.string().datetime(),
    expectedVersion: z.number().int().positive(),
    summary: z.string().max(300).optional(),
  }),
  z.object({ action: z.literal("cancel_schedule") }),
  z.object({ action: z.literal("duplicate"), title: z.string().max(200).optional() }),
  z.object({ action: z.literal("archive") }),
  z.object({ action: z.literal("restore_revision"), revisionId: z.string().min(1) }),
  z.object({
    action: z.literal("instantiate"),
    title: z.string().max(200).optional(),
    slug: z.string().max(100).optional(),
  }),
]);

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const input = actionSchema.parse(await req.json());

  switch (input.action) {
    case "publish": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
      return ok(await puckReusableService.publish(actor, id, input));
    }
    case "schedule": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_SCHEDULE);
      return ok(await puckReusableService.schedulePublish(actor, id, input));
    }
    case "cancel_schedule": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_SCHEDULE);
      return ok(await puckReusableService.cancelSchedule(actor, id));
    }
    case "duplicate": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
      return created(await puckReusableService.duplicate(actor, id, input.title));
    }
    case "archive": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_UNPUBLISH);
      return ok(await puckReusableService.archive(actor, id));
    }
    case "restore_revision": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      return ok(await puckReusableService.restoreRevisionToDraft(actor, id, input.revisionId));
    }
    case "instantiate": {
      const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
      await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
      return created(await puckReusableService.instantiateTemplateToDraft(actor, id, input));
    }
  }
});

