import { NextRequest } from "next/server";
import { ListingStatus } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

/** Eligible public listings used by the Manual and Hybrid section editors. */
export const GET = apiHandler(async (req: NextRequest) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const query = req.nextUrl.searchParams.get("q")?.trim() || "";
  const listings = await prisma.listing.findMany({
    where: {
      published: true,
      status: ListingStatus.ACTIVE,
      isPaused: false,
      deletedAt: null,
      photos: { isEmpty: false },
      ...(query ? {
        OR: [
          { title: { contains: query, mode: "insensitive" } },
          { city: { contains: query, mode: "insensitive" } },
        ],
      } : {}),
    },
    select: { id: true, title: true, city: true, country: true, photos: true },
    orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    take: 30,
  });
  return ok(listings.map((listing) => ({
    id: listing.id,
    title: listing.title,
    city: listing.city,
    country: listing.country,
    imageUrl: listing.photos[0] || "/images/home/hero-banner.png",
  })));
});
