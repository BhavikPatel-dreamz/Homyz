import { CmsContentStatus, CmsContentTypeEnum, ListingStatus } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";

// GET /api/v1/admin/cms/campaigns/references?kind=destination|property|collection&q=...
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const kind = req.nextUrl.searchParams.get("kind");
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";

  if (kind === "destination") {
    // Campaign CTAs deliberately use the published Featured Destinations
    // projection, rather than every row in the destination directory. This
    // guarantees an admin can only select a destination guests can navigate to.
    const featured = await resolveFeaturedDestinations();
    const normalizedQuery = q.toLocaleLowerCase();
    const destinations = (featured?.locations || [])
      .filter((destination) => {
        if (!destination.destinationId || !destination.isActive) return false;
        if (id) return destination.destinationId === id || destination.slug === id;
        if (!normalizedQuery) return true;
        return `${destination.name} ${destination.country} ${destination.region || ""} ${destination.slug}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      })
      .slice(0, 20)
      .map((destination) => ({
        id: destination.destinationId!,
        name: destination.displayTitle || destination.name,
        city: destination.name,
        country: destination.country,
        countryCode: destination.countryCode,
        slug: destination.slug,
      }));
    return ok(destinations);
  }

  if (kind === "property") {
    const properties = await prisma.listing.findMany({
      where: {
        published: true,
        status: ListingStatus.ACTIVE,
        isPaused: false,
        deletedAt: null,
        ...(id ? { id } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        title: true,
        city: true,
        country: true,
      },
      take: 20,
      orderBy: { updatedAt: "desc" },
    });
    return ok(properties);
  }

  if (kind === "collection") {
    const collections = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.PROPERTY_COLLECTION,
        status: { not: CmsContentStatus.ARCHIVED },
        ...(q ? { title: { contains: q, mode: "insensitive" } } : {}),
      },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
      },
      take: 20,
      orderBy: { updatedAt: "desc" },
    });
    return ok(collections);
  }

  return ok([]);
});
