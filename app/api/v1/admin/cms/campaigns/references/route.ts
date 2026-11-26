import { CmsContentStatus, CmsContentTypeEnum, ListingStatus } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { extractCmsStaticPageSlug, MARKETING_INTERNAL_PAGE_OPTIONS } from "@/lib/cms/marketing-sections";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";

// GET /api/v1/admin/cms/campaigns/references?kind=destination|property|collection|internal_page&q=...
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const kind = req.nextUrl.searchParams.get("kind");
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const id = req.nextUrl.searchParams.get("id")?.trim() || "";

  if (kind === "internal_page") {
    const publishedStaticPages = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.STATIC_PAGE,
        status: CmsContentStatus.PUBLISHED,
        slug: { not: null },
      },
      select: {
        slug: true,
        title: true,
      },
      orderBy: { title: "asc" },
      take: 50,
    });

    const combined = [
      ...MARKETING_INTERNAL_PAGE_OPTIONS.map((opt) => ({
        id: opt.path,
        name: opt.label,
        path: opt.path,
        source: "Verified Homyz route",
      })),
      ...publishedStaticPages.flatMap((page) => {
        const cleanSlug = page.slug?.trim().replace(/^\/+/, "");
        if (!cleanSlug) return [];
        const path = `/${cleanSlug}`;
        if (!extractCmsStaticPageSlug(path)) return [];
        return [{
          id: path,
          name: page.title.trim() || path,
          path,
          source: "Published CMS page",
        }];
      }),
    ];

    const seen = new Set<string>();
    const normalizedQuery = q.toLocaleLowerCase();
    const filtered = combined
      .filter((entry) => {
        if (seen.has(entry.path)) return false;
        seen.add(entry.path);
        if (id) return entry.path === id;
        if (!normalizedQuery) return true;
        return `${entry.name} ${entry.path} ${entry.source}`.toLocaleLowerCase().includes(normalizedQuery);
      })
      .slice(0, 50);

    return ok(filtered);
  }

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
