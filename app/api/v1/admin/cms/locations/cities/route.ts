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

  // Require either a country filter or at least 1 search character so we never
  // return the entire global city dataset unfiltered.
  if (!countryCode && !query) {
    return ok([]);
  }

  const sourceCities = countryCode
    ? City.getCitiesOfCountry(countryCode) ?? []
    : City.getAllCities();

  const matches: Array<{
    id: string;
    name: string;
    stateCode: string | null;
    countryCode: string;
    latitude: number;
    longitude: number;
    rank: number;
  }> = [];
  const seenIds = new Set<string>();

  for (const c of sourceCities) {
    const nameLower = c.name.toLowerCase();
    if (query && !nameLower.includes(query)) continue;

    const cityId = `${c.countryCode}:${nameLower.replace(/\s+/g, "_")}`;
    if (seenIds.has(cityId)) continue;
    seenIds.add(cityId);

    const rank = !query
      ? 2
      : nameLower === query
        ? 0
        : nameLower.startsWith(query)
          ? 1
          : 2;

    matches.push({
      id: cityId,
      name: c.name,
      stateCode: c.stateCode || null,
      countryCode: c.countryCode,
      latitude: c.latitude ? parseFloat(c.latitude) : 0,
      longitude: c.longitude ? parseFloat(c.longitude) : 0,
      rank,
    });
  }

  matches.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));

  const results: CityOption[] = matches.slice(0, 30).map((item) => {
    const country = Country.getCountryByCode(item.countryCode);
    const state = item.stateCode
      ? State.getStateByCodeAndCountry(item.stateCode, item.countryCode)
      : null;

    return {
      id: item.id,
      name: item.name,
      stateCode: item.stateCode,
      stateName: state?.name || item.stateCode || null,
      countryCode: item.countryCode,
      countryName: country?.name || item.countryCode,
      latitude: item.latitude,
      longitude: item.longitude,
    };
  });

  return ok(results);
});
