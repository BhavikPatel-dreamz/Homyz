import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { AppError } from "@/lib/api/errors";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsService } from "@/services/cms.service";
import { FEATURED_DESTINATIONS_SLUG } from "@/services/featured-destinations.service";

export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_PUBLISH);
  const content = await prisma.cmsContent.findFirst({
    where: { type: CmsContentTypeEnum.FEATURED_CITIES, slug: FEATURED_DESTINATIONS_SLUG, locale: "en" },
    select: { id: true },
  });
  if (!content) throw AppError.notFound("Save a featured-destinations draft before publishing it.");
  return ok(await cmsService.publishRevision(actor, content.id));
});

