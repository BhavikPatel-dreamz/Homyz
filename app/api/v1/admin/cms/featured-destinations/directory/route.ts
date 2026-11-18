import { apiHandler } from "@/lib/api/handler";
import { ok, created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  createDestinationDirectoryCity,
  listDestinationDirectory,
  type DestinationDirectoryTab,
} from "@/services/featured-destinations.service";

// Server-paginated directory lookup; the browser never needs the full city catalog.
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const params = req.nextUrl.searchParams;
  const tab = params.get("tab");
  const validTab: DestinationDirectoryTab = tab === "WITH_LISTINGS" || tab === "WITHOUT_LISTINGS" || tab === "FEATURED" ? tab : "ALL";
  return ok(await listDestinationDirectory({
    query: params.get("query") || undefined,
    countryCode: params.get("countryCode") || undefined,
    tab: validTab,
    page: Number(params.get("page") || 1),
    limit: Number(params.get("limit") || 20),
    featuredDestinationIds: params.getAll("featuredDestinationId"),
  }));
});

// Creates or reuses the canonical Destination record, independently of listings.
export const POST = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const body = await req.json();
  return created(await createDestinationDirectoryCity({
    country: body.country,
    countryCode: body.countryCode,
    cityName: body.cityName,
    region: body.region,
    displayTitle: body.displayTitle,
    description: body.description,
    coverImageUrl: body.coverImageUrl,
    latitude: typeof body.latitude === "number" ? body.latitude : undefined,
    longitude: typeof body.longitude === "number" ? body.longitude : undefined,
    isActive: body.isActive !== false,
  }));
});
