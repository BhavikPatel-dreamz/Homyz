import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { City, Country, State } from "country-state-city";

export interface CityOption {
  id: string;
  name: string;
  stateCode: string | null;
  stateName: string | null;
  countryCode: string;
  countryName: string;
  latitude: number;
  longitude: number;
}

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);

  const { searchParams } = new URL(req.url);
  const query = (searchParams.get("q") || "").trim().toLowerCase();
  const countryCode = (searchParams.get("countryCode") || "").trim().toUpperCase();

  if (!query || query.length < 2) {
    return ok([]);
  }

  const allCities = City.getAllCities();
  const results: CityOption[] = [];
  const seenIds = new Set<string>();

  for (const c of allCities) {
    if (countryCode && c.countryCode !== countryCode) continue;

    const nameLower = c.name.toLowerCase();
    if (!(nameLower.startsWith(query) || nameLower.includes(query))) continue;

    const cityId = `${c.countryCode}:${c.name.toLowerCase().replace(/\s+/g, "_")}`;
    if (seenIds.has(cityId)) continue;
    seenIds.add(cityId);

    const country = Country.getCountryByCode(c.countryCode);
    const state = c.stateCode ? State.getStateByCodeAndCountry(c.stateCode, c.countryCode) : null;

    results.push({
      id: cityId,
      name: c.name,
      stateCode: c.stateCode || null,
      stateName: state?.name || c.stateCode || null,
      countryCode: c.countryCode,
      countryName: country?.name || c.countryCode,
      latitude: c.latitude ? parseFloat(c.latitude) : 0,
      longitude: c.longitude ? parseFloat(c.longitude) : 0,
    });

    if (results.length >= 20) break;
  }

  results.sort((a, b) => {
    const aExact = a.name.toLowerCase() === query ? 0 : 1;
    const bExact = b.name.toLowerCase() === query ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;
    const aStarts = a.name.toLowerCase().startsWith(query) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(query) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    return a.name.localeCompare(b.name);
  });

  return ok(results);
});