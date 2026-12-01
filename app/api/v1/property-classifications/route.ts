import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { getPropertyClassificationCatalog } from "@/lib/constants/property-classification";

/**
 * GET /api/v1/property-classifications
 * Authoritative master metadata endpoint consumed across Client, Host, and Admin
 * applications (categories, property types, compatibility matrix, descriptions,
 * conditional hospitality room ranges, size units, and display order).
 */
export const GET = apiHandler(async () => {
  return ok(getPropertyClassificationCatalog());
});

