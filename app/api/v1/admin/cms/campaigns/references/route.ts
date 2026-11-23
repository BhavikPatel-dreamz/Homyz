import { CmsContentStatus, CmsContentTypeEnum, ListingStatus } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const kind = req.nextUrl.searchParams.get("kind");
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  if (kind === "listing") {
    return ok(await prisma.listing.findMany({
      where: { published: true, status: ListingStatus.ACTIVE, isPaused: false, deletedAt: null, ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { city: { contains: q, mode: "insensitive" } }] } : {}) },
      select: { id: true, title: true, city: true, country: true }, take: 25, orderBy: { updatedAt: "desc" },
    }));
  }
  if (kind === "destination") {
    return ok(await prisma.destination.findMany({
      where: { isActive: true, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { cityName: { contains: q, mode: "insensitive" } }, { countryName: { contains: q, mode: "insensitive" } }] } : {}) },
      select: { id: true, name: true, cityName: true, countryName: true, slug: true }, take: 25, orderBy: { updatedAt: "desc" },
    }));
  }
  if (kind === "collection") {
    return ok(await prisma.cmsContent.findMany({
      where: { type: CmsContentTypeEnum.PROPERTY_COLLECTION, status: { not: CmsContentStatus.ARCHIVED }, ...(q ? { title: { contains: q, mode: "insensitive" } } : {}) },
      select: { id: true, title: true, slug: true, status: true }, take: 25, orderBy: { updatedAt: "desc" },
    }));
  }
  return ok([]);
});
