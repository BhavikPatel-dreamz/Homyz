import { NextRequest } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { PROPERTY_TYPES, canonicalPropertyType, propertyTypeLabel } from "@/lib/constants/listing-enums";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

/**
 * The property-type catalogue used when a listing is created, enriched with
 * any types stored on existing listings. Categories must not disappear merely
 * because no published listing exists in the row's current location.
 */
export const GET = apiHandler(async (req: NextRequest) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const query = req.nextUrl.searchParams.get("q")?.trim().toLocaleLowerCase() || "";
  const listings = await prisma.listing.findMany({
    where: { deletedAt: null },
    select: { propertyType: true, placeCategory: true },
    // Recent listing values are considered first when a legacy value is found.
    orderBy: { createdAt: "desc" },
  });

  const categories = new Map<string, { value: string; label: string }>(
    PROPERTY_TYPES.map(({ id, label }) => [id, { value: id, label }]),
  );

  for (const listing of listings) {
    for (const category of [listing.propertyType, listing.placeCategory]) {
      if (category?.trim()) {
        const value = canonicalPropertyType(category);
        if (!categories.has(value)) {
          categories.set(value, { value, label: propertyTypeLabel(value) });
        }
      }
    }
  }

  const options = [...categories.values()].filter(({ value, label }) =>
    !query || value.toLocaleLowerCase().includes(query) || label.toLocaleLowerCase().includes(query),
  );

  return ok(options);
});
