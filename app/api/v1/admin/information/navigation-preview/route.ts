import { InformationAudience, InformationNavigationPlacement } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationAdminService } from "@/services/information-admin.service";
import { isSafeInformationHref } from "@/lib/information/content";

/** Protected draft navigation preview. It never replaces the public endpoint. */
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_PREVIEW);
  const query = req.nextUrl.searchParams;
  const placement = query.get("placement") as InformationNavigationPlacement | null;
  if (!placement || !Object.values(InformationNavigationPlacement).includes(placement)) return ok([]);
  const audience = query.get("audience") as InformationAudience | null;
  const locale = query.get("locale") || "en";
  const rows = await informationAdminService.listNavigation(locale);
  return ok(rows.filter((row) => row.placement === placement && (!audience || row.audience === "PUBLIC" || row.audience === audience) && row.status !== "ARCHIVED" && row.resolvedHref && isSafeInformationHref(row.resolvedHref)).map((row) => ({ id: row.id, label: row.label, href: row.resolvedHref as string, audience: row.audience })));
});
