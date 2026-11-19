import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { Country } from "country-state-city";

export interface CountryOption {
  name: string;
  isoCode: string;
  phoneCode: string;
  latitude: number;
  longitude: number;
}

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();

  const allCountries = Country.getAllCountries();
  const filtered = allCountries
    .filter((c) => {
      if (!query) return true;
      const nameLower = c.name.toLowerCase();
      const codeLower = c.isoCode.toLowerCase();
      return nameLower.startsWith(query) || nameLower.includes(query) || codeLower === query;
    })
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(query) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(query) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name);
    })
    .map((c): CountryOption => ({
      name: c.name,
      isoCode: c.isoCode,
      phoneCode: c.phoneCode,
      latitude: c.latitude ? parseFloat(c.latitude) : 0,
      longitude: c.longitude ? parseFloat(c.longitude) : 0,
    }));

  return ok(filtered);
});