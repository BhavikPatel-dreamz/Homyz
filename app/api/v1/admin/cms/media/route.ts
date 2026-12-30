import { apiHandler } from "@/lib/api/handler";
import { ok, created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsMediaService } from "@/services/cms-media.service";
import { AppError } from "@/lib/api/errors";
import { checkRateLimitAsync } from "@/lib/services/rate-limit";

// GET /api/v1/admin/cms/media — List media library assets
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_MEDIA_VIEW);

  const { searchParams } = new URL(req.url);
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawLimit = Number.parseInt(searchParams.get("limit") || "24", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 24;
  const search = searchParams.get("search") || undefined;
  const mimeType = searchParams.get("mimeType") || undefined;
  const rawStatus = (searchParams.get("status") || "READY").toUpperCase();
  const status = rawStatus === "ARCHIVED" || rawStatus === "ALL" ? rawStatus : "READY";

  const result = await cmsMediaService.listMedia({
    page,
    limit,
    search,
    mimeType,
    status,
  });

  return ok(result);
});

// POST /api/v1/admin/cms/media — Upload image to media library
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_MEDIA_UPLOAD);

  const rate = await checkRateLimitAsync(`cms-media-upload:${actor.id}`, 40, 60);
  if (!rate.allowed) {
    throw AppError.rateLimited(`Too many media uploads. Try again in ${rate.retryAfter}s.`);
  }

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const title = (formData.get("title") as string | null) || undefined;
  const altText = (formData.get("altText") as string | null) || undefined;
  const caption = (formData.get("caption") as string | null) || undefined;
  const requestedKind = formData.get("kind");
  const kind = requestedKind === "branding" || requestedKind === "homepage"
    ? requestedKind
    : "cms-media";

  if (!file || typeof file === "string") {
    throw AppError.badRequest("No image file provided in form data");
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  const mediaAsset = await cmsMediaService.uploadMedia(actor, {
    buffer,
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
    title,
    altText,
    caption,
    kind,
  });

  return created(mediaAsset);
});
