import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { seoService } from "@/services/seo.service";

// GET /api/v1/admin/listings/[id]/seo — Fetch optional Admin SEO override for a listing
export const GET = apiHandler(async (req, { params }) => {
  await requireApiPermission(req, PERMISSIONS.LISTINGS_VIEW);
  const { id } = await params;
  const override = await seoService.getListingSeoOverride(id);
  return ok(override);
});

// PUT /api/v1/admin/listings/[id]/seo — Save or reset optional Admin SEO override for a listing
export const PUT = apiHandler(async (req, { params }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.LISTINGS_EDIT);
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { seo?: Record<string, unknown> | null };
  const updated = await seoService.updateListingSeoOverride(actor, id, body.seo ?? null);
  return ok(updated);
});
