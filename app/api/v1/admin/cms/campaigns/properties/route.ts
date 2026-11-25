import { ListingStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

// GET /api/v1/admin/cms/campaigns/properties?q=...&page=1&limit=20&country=...&city=...&category=...
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const searchParams = req.nextUrl.searchParams;
  const q = searchParams.get("q")?.trim() || "";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));
  const country = searchParams.get("country")?.trim() || "";
  const city = searchParams.get("city")?.trim() || "";
  const category = searchParams.get("category")?.trim() || "";

  const where: Prisma.ListingWhereInput = {
    deletedAt: null,
  };

  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { country: { contains: q, mode: "insensitive" } },
      { id: { equals: q } },
    ];
  }

  if (country) {
    where.country = { contains: country, mode: "insensitive" };
  }

  if (city) {
    where.city = { contains: city, mode: "insensitive" };
  }

  if (category) {
    where.OR = [
      { propertyType: { equals: category, mode: "insensitive" } },
      { listingType: { equals: category, mode: "insensitive" } },
    ];
  }

  const [total, listings] = await Promise.all([
    prisma.listing.count({ where }),
    prisma.listing.findMany({
      where,
      select: {
        id: true,
        hostId: true,
        title: true,
        city: true,
        country: true,
        propertyType: true,
        listingType: true,
        price: true,
        published: true,
        status: true,
        isPaused: true,
        photos: true,
        host: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const items = listings.map((l) => {
    const isStageAEligible =
      l.published === true &&
      l.status === ListingStatus.ACTIVE &&
      l.isPaused === false;

    let ineligibilityReason: string | null = null;
    if (!l.published) ineligibilityReason = "Unpublished";
    else if (l.status !== ListingStatus.ACTIVE) ineligibilityReason = `Status: ${l.status}`;
    else if (l.isPaused) ineligibilityReason = "Paused by host";

    return {
      id: l.id,
      title: l.title || "Untitled Property",
      city: l.city || null,
      country: l.country || null,
      category: l.propertyType || l.listingType || null,
      price: Math.round((l.price || 0) / 100),
      rawPrice: l.price || 0,
      photo: Array.isArray(l.photos) && l.photos[0] ? l.photos[0] : null,
      hostId: l.host?.id || l.hostId || "",
      hostName: l.host?.name || "Host",
      status: l.status,
      published: l.published,
      isPaused: l.isPaused,
      isStageAEligible,
      ineligibilityReason,
    };
  });

  return ok({
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  });
});
