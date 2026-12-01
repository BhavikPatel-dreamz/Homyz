import { NextRequest } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import {
  PRIMARY_PROPERTY_CATEGORIES,
  PROPERTY_TYPES,
  canonicalPropertyType,
  getPropertyCategoryLabel,
  propertyTypeLabel,
} from "@/lib/constants/listing-enums";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

/**
 * The authoritative property-type & category catalogue used across listing creation
 * and CMS filtering, enriched with any distinct legacy values stored on existing rows.
 */
export const GET = apiHandler(async (req: NextRequest) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const query = req.nextUrl.searchParams.get("q")?.trim().toLocaleLowerCase() || "";
  const listings = await prisma.listing.findMany({
    where: { deletedAt: null },
    select: { propertyType: true, placeCategory: true },
    orderBy: { createdAt: "desc" },
  });

  const categories = new Map<string, { value: string; label: string }>();
  for (const pt of PROPERTY_TYPES) {
    categories.set(pt.id, { value: pt.id, label: pt.label });
  }
  for (const cat of PRIMARY_PROPERTY_CATEGORIES) {
    if (!categories.has(cat.id)) {
      categories.set(cat.id, { value: cat.id, label: getPropertyCategoryLabel(cat.id) });
    }
  }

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
