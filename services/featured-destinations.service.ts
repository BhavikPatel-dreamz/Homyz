import { Country } from "country-state-city";
import { CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { cmsPublicService } from "@/services/cms-public.service";
import { getOrCreateDestination } from "@/services/travel-destination.service";
import { selectFeaturedDestinations } from "@/lib/featured-destinations/selection";
import { PUBLIC_LISTING_VISIBILITY_WHERE } from "@/lib/listings/public-visibility";

export const FEATURED_DESTINATIONS_SLUG = "homepage-featured-destinations";
const DEFAULT_DESTINATION_IMAGE = "/images/home/hero-banner.png";

export type FeaturedDestinationSelectionMode = "AUTOMATIC" | "MANUAL" | "HYBRID";
export type DestinationDirectoryTab = "ALL" | "WITH_LISTINGS" | "WITHOUT_LISTINGS" | "FEATURED";

export type FeaturedDestinationCity = {
  id?: string;
  destinationId?: string;
  name: string;
  slug: string;
  country: string;
  countryCode?: string;
  region?: string;
  description?: string;
  imageUrl?: string;
  listingCountLabel?: string;
  latitude?: number;
  longitude?: number;
  priority: number;
};

export type DestinationSeoOverride = {
  metaTitle?: string;
  metaDescription?: string;
  ogImageUrl?: string;
};

export type FeaturedDestinationConfig = {
  title: string;
  subtitle: string;
  enabled: boolean;
  selectionMode: FeaturedDestinationSelectionMode;
  maxDestinations: number;
  minListingCount: number;
  /** Covers selected in a CMS revision for automatic or hybrid destinations. */
  imageOverrides: Record<string, string>;
  /** Optional per-destination SEO overrides keyed by destinationId or destinationKey. */
  destinationSeo?: Record<string, DestinationSeoOverride>;
  cities: FeaturedDestinationCity[];
};

export type DestinationDirectoryItem = {
  key: string;
  destinationId?: string;
  name: string;
  displayTitle?: string;
  country: string;
  countryCode: string;
  region?: string;
  slug: string;
  imageUrl: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  listingCount: number;
  isActive: boolean;
};

export type ResolvedFeaturedDestinations = {
  title: string;
  subtitle: string;
  locations: Array<DestinationDirectoryItem & { href: string }>;
};

const DEFAULT_CONFIG: FeaturedDestinationConfig = {
  title: "Trending destinations",
  subtitle: "",
  enabled: true,
  selectionMode: "AUTOMATIC",
  maxDestinations: 6,
  minListingCount: 1,
  imageOverrides: {},
  cities: [],
};

type ListingStat = { count: number };

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function normalizedCityName(value: string): string {
  return cleanText(value)
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s*[-–]\s*[a-z]{2,3}$/i, "")
    .split(",")[0]
    .trim()
    .toLocaleLowerCase();
}

function resolveCountry(value: unknown): { code: string; name: string } | null {
  const raw = cleanText(value);
  if (!raw) return null;
  const aliases: Record<string, string> = {
    ksa: "SA", "saudi arabia": "SA", uae: "AE", "united arab emirates": "AE",
    uk: "GB", "united kingdom": "GB", usa: "US", "united states": "US",
  };
  // Legacy listing data may contain values such as "Saudi Arabia - SA".
  // Try the full label and its explicit code/name fragments before rejecting
  // it, so those records aggregate into one canonical city.
  const variants = [raw, ...raw.split(/\s*[-–]\s*/).reverse()];
  for (const variant of variants) {
    const candidate = aliases[variant.toLocaleLowerCase()] || variant.toUpperCase();
    const byCode = candidate.length === 2 ? Country.getCountryByCode(candidate) : undefined;
    const country = byCode || Country.getAllCountries().find((item) => item.name.toLocaleLowerCase() === variant.toLocaleLowerCase());
    if (country) return { code: country.isoCode, name: country.name };
  }
  return null;
}

function destinationKey(city: string, countryCode: string): string {
  return `${countryCode.toUpperCase()}::${normalizedCityName(city)}`;
}

export function destinationSlug(city: string, country: string): string {
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${normalize(city)}-${normalize(country)}`.replace(/^-+|-+$/g, "");
}

function destinationRoute(item: Pick<DestinationDirectoryItem, "name" | "country" | "countryCode">): string {
  return `/listings?${new URLSearchParams({ city: item.name, destination: item.name, country: item.country, countryCode: item.countryCode }).toString()}`;
}

export function normalizeFeaturedDestinationConfig(input: unknown): FeaturedDestinationConfig {
  const value = input && typeof input === "object" ? input as Record<string, unknown> : {};
  const rawCities = Array.isArray(value.cities) ? value.cities : [];
  const parsed = rawCities.flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    const name = cleanText(item.name);
    const country = cleanText(item.country);
    if (!name || !country) return [];
    const resolvedCountry = resolveCountry(item.countryCode || country);
    return [{
      id: cleanText(item.id) || undefined,
      destinationId: cleanText(item.destinationId) || undefined,
      name,
      country: resolvedCountry?.name || country,
      countryCode: resolvedCountry?.code || cleanText(item.countryCode).toUpperCase() || undefined,
      region: cleanText(item.region) || undefined,
      description: cleanText(item.description) || undefined,
      slug: cleanText(item.slug) || destinationSlug(name, resolvedCountry?.code || country),
      // Earlier drafts persisted the shared placeholder. Treat it as a
      // missing image so a real admin-selected cover can replace it.
      imageUrl: cleanText(item.imageUrl) === DEFAULT_DESTINATION_IMAGE
        ? undefined
        : cleanText(item.imageUrl) || undefined,
      listingCountLabel: cleanText(item.listingCountLabel) || undefined,
      latitude: typeof item.latitude === "number" ? item.latitude : undefined,
      longitude: typeof item.longitude === "number" ? item.longitude : undefined,
      priority: Number.isInteger(item.priority) ? Number(item.priority) : index,
    } satisfies FeaturedDestinationCity];
  });
  const selectionMode = value.selectionMode === "MANUAL" || value.selectionMode === "HYBRID" ? value.selectionMode : "AUTOMATIC";
  const maxDestinations = Number(value.maxDestinations);
  const minListingCount = Number(value.minListingCount);
  const rawImageOverrides = value.imageOverrides && typeof value.imageOverrides === "object"
    ? value.imageOverrides as Record<string, unknown>
    : {};
  const imageOverrides = Object.fromEntries(Object.entries(rawImageOverrides).flatMap(([key, imageUrl]) => {
    const normalizedKey = cleanText(key);
    const normalizedImageUrl = cleanText(imageUrl);
    return normalizedKey && normalizedImageUrl && normalizedImageUrl !== DEFAULT_DESTINATION_IMAGE
      ? [[normalizedKey, normalizedImageUrl]]
      : [];
  }));
  const rawDestinationSeo = value.destinationSeo && typeof value.destinationSeo === "object"
    ? value.destinationSeo as Record<string, unknown>
    : {};
  const destinationSeo = Object.fromEntries(Object.entries(rawDestinationSeo).flatMap(([key, entry]) => {
    const normalizedKey = cleanText(key);
    if (!normalizedKey || !entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const rec = entry as Record<string, unknown>;
    const metaTitle = cleanText(rec.metaTitle).slice(0, 160);
    const metaDescription = cleanText(rec.metaDescription).slice(0, 320);
    const ogImageUrl = cleanText(rec.ogImageUrl).slice(0, 1000);
    if (!metaTitle && !metaDescription && !ogImageUrl) return [];
    return [[normalizedKey, {
      ...(metaTitle ? { metaTitle } : {}),
      ...(metaDescription ? { metaDescription } : {}),
      ...(ogImageUrl ? { ogImageUrl } : {}),
    } satisfies DestinationSeoOverride]];
  }));
  const unique = new Map<string, FeaturedDestinationCity>();
  for (const city of parsed.sort((a, b) => a.priority - b.priority)) {
    const countryCode = city.countryCode || resolveCountry(city.country)?.code || city.country;
    const key = city.destinationId || destinationKey(city.name, countryCode);
    if (!unique.has(key)) unique.set(key, { ...city, priority: unique.size });
  }
  return {
    title: cleanText(value.title) || DEFAULT_CONFIG.title,
    subtitle: cleanText(value.subtitle),
    enabled: value.enabled !== false,
    selectionMode,
    maxDestinations: Number.isInteger(maxDestinations) ? Math.min(21, Math.max(1, maxDestinations)) : DEFAULT_CONFIG.maxDestinations,
    minListingCount: Number.isInteger(minListingCount) ? Math.min(1000, Math.max(1, minListingCount)) : DEFAULT_CONFIG.minListingCount,
    imageOverrides,
    ...(Object.keys(destinationSeo).length > 0 ? { destinationSeo } : {}),
    cities: [...unique.values()],
  };
}

export async function getListingStats(): Promise<Map<string, ListingStat>> {
  const where = { ...PUBLIC_LISTING_VISIBILITY_WHERE, city: { not: null }, country: { not: null } };
  const groups = await prisma.listing.groupBy({ by: ["city", "country"], where, _count: { _all: true } });
  const stats = new Map<string, ListingStat>();
  for (const group of groups) {
    const city = cleanText(group.city);
    const country = resolveCountry(group.country);
    if (!city || !country) continue;
    const key = destinationKey(city, country.code);
    const current = stats.get(key) || { count: 0 };
    current.count += group._count._all;
    stats.set(key, current);
  }
  return stats;
}

function directoryItemFromDestination(
  destination: { id: string; cityName: string | null; countryName: string; countryCode: string; region: string | null; displayTitle: string | null; description: string | null; coverImageUrl: string | null; latitude: number | null; longitude: number | null; slug: string; isActive: boolean },
  stats: Map<string, ListingStat>,
): DestinationDirectoryItem | null {
  if (!destination.cityName) return null;
  const listing = stats.get(destinationKey(destination.cityName, destination.countryCode));
  // Use only destination cover image or default placeholder. Never fall back to listing/property images.
  return {
    key: destinationKey(destination.cityName, destination.countryCode), destinationId: destination.id,
    name: destination.cityName, displayTitle: destination.displayTitle || undefined,
    country: destination.countryName, countryCode: destination.countryCode, region: destination.region || undefined,
    slug: destination.slug, imageUrl: destination.coverImageUrl || DEFAULT_DESTINATION_IMAGE,
    description: destination.description || undefined, latitude: destination.latitude ?? undefined, longitude: destination.longitude ?? undefined,
    listingCount: listing?.count || 0, isActive: destination.isActive,
  };
}

/** Automatic candidates are normalized by country code and city identity before ranking. */
export async function getFeaturedDestinationCandidates(limit = 100): Promise<DestinationDirectoryItem[]> {
  const stats = await getListingStats();
  const keys = [...stats.keys()];
  const destinations = keys.length
    ? await prisma.destination.findMany({
        where: {
          cityName: { not: null },
          OR: keys.map((key) => {
            const [countryCode, normalizedName] = key.split("::");
            return {
              countryCode,
              cityName: {
                equals: normalizedName.replace(/\b\w/g, (letter) => letter.toUpperCase()),
                mode: "insensitive" as const,
              },
            };
          }),
        },
        select: { id: true, cityName: true, countryCode: true, coverImageUrl: true, slug: true, isActive: true },
      })
    : [];
  const destinationByKey = new Map<string, { id: string; coverImageUrl: string | null; slug: string; isActive: boolean }>();
  for (const d of destinations) {
    if (d.cityName) {
      const key = destinationKey(d.cityName, d.countryCode);
      destinationByKey.set(key, { id: d.id, coverImageUrl: d.coverImageUrl, slug: d.slug, isActive: d.isActive });
    }
  }
  return [...stats.entries()].map(([key, listing]) => {
    const [countryCode, normalizedName] = key.split("::");
    const country = Country.getCountryByCode(countryCode);
    const name = normalizedName.replace(/\b\w/g, (letter) => letter.toUpperCase());
    const dest = destinationByKey.get(key);
    return {
      key,
      destinationId: dest?.id,
      name,
      country: country?.name || countryCode,
      countryCode,
      slug: dest?.slug || destinationSlug(name, countryCode),
      imageUrl: dest?.coverImageUrl || DEFAULT_DESTINATION_IMAGE,
      listingCount: listing.count,
      isActive: dest?.isActive ?? true,
    };
  }).sort((a, b) => b.listingCount - a.listingCount || a.country.localeCompare(b.country) || a.name.localeCompare(b.name)).slice(0, Math.min(Math.max(limit, 1), 250));
}

export async function listDestinationDirectory(input: { query?: string; countryCode?: string; tab?: DestinationDirectoryTab; page?: number; limit?: number; featuredDestinationIds?: string[] } = {}) {
  const query = cleanText(input.query);
  const countryCode = resolveCountry(input.countryCode)?.code || cleanText(input.countryCode).toUpperCase();
  const tab = input.tab || "ALL";
  const page = Math.max(1, Number(input.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(input.limit) || 20));
  const where = {
    cityName: { not: null },
    ...(countryCode ? { countryCode } : {}),
    ...(query ? { OR: [{ cityName: { contains: query, mode: "insensitive" as const } }, { countryName: { contains: query, mode: "insensitive" as const } }, { region: { contains: query, mode: "insensitive" as const } }] } : {}),
  };
  const [stats, destinations, inventory] = await Promise.all([
    getListingStats(),
    prisma.destination.findMany({ where, orderBy: [{ countryName: "asc" }, { cityName: "asc" }], take: 500 }),
    getFeaturedDestinationCandidates(250),
  ]);
  const byKey = new Map<string, DestinationDirectoryItem>();
  for (const destination of destinations) {
    const item = directoryItemFromDestination(destination, stats);
    if (item) byKey.set(item.key, item);
  }
  for (const item of inventory) if (!byKey.has(item.key)) byKey.set(item.key, item);
  const featured = new Set(input.featuredDestinationIds || []);
  const filtered = [...byKey.values()].filter((item) => {
    const matchesQuery = !query || `${item.name} ${item.country} ${item.region || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase());
    const matchesCountry = !countryCode || item.countryCode === countryCode;
    const matchesTab = tab === "ALL" || (tab === "WITH_LISTINGS" && item.listingCount > 0) || (tab === "WITHOUT_LISTINGS" && item.listingCount === 0) || (tab === "FEATURED" && Boolean(item.destinationId && featured.has(item.destinationId)));
    return matchesQuery && matchesCountry && matchesTab;
  }).sort((a, b) => b.listingCount - a.listingCount || a.country.localeCompare(b.country) || a.name.localeCompare(b.name));
  const start = (page - 1) * limit;
  return { items: filtered.slice(start, start + limit), total: filtered.length, page, limit, totalPages: Math.max(1, Math.ceil(filtered.length / limit)) };
}

export async function createDestinationDirectoryCity(input: { country: string; countryCode?: string; cityName: string; region?: string; displayTitle?: string; description?: string; coverImageUrl?: string; latitude?: number; longitude?: number; isActive?: boolean }): Promise<DestinationDirectoryItem> {
  const country = resolveCountry(input.countryCode || input.country);
  const cityName = cleanText(input.cityName);
  if (!country) throw AppError.badRequest("Select a valid country.");
  if (!cityName) throw AppError.badRequest("City name is required.");
  if (cityName.length > 150) throw AppError.badRequest("City name must be 150 characters or fewer.");
  const canonical = await getOrCreateDestination({ countryCode: country.code, countryName: country.name, cityName, latitude: input.latitude, longitude: input.longitude });
  const updated = await prisma.destination.update({
    where: { id: canonical.id },
    data: {
      region: cleanText(input.region) || null, displayTitle: cleanText(input.displayTitle) || null,
      description: cleanText(input.description) || null, coverImageUrl: cleanText(input.coverImageUrl) || null,
      isActive: input.isActive !== false,
      latitude: Number.isFinite(input.latitude) ? input.latitude : undefined,
      longitude: Number.isFinite(input.longitude) ? input.longitude : undefined,
    },
  });
  const item = directoryItemFromDestination(updated, await getListingStats());
  if (!item) throw AppError.badRequest("A city destination is required.");
  return item;
}

export async function materializeFeaturedDestinationConfig(input: FeaturedDestinationConfig): Promise<FeaturedDestinationConfig> {
  const cities = await Promise.all(input.cities.map(async (city, priority) => {
    if (city.destinationId) {
      const destination = await prisma.destination.findUnique({ where: { id: city.destinationId } });
      if (destination?.cityName) return { ...city, destinationId: destination.id, name: destination.cityName, country: destination.countryName, countryCode: destination.countryCode, region: destination.region || city.region, slug: destination.slug, imageUrl: city.imageUrl || destination.coverImageUrl || undefined, priority };
    }
    const directory = await createDestinationDirectoryCity({ country: city.country, countryCode: city.countryCode, cityName: city.name, region: city.region, description: city.description, coverImageUrl: city.imageUrl, latitude: city.latitude, longitude: city.longitude });
    return { ...city, destinationId: directory.destinationId, country: directory.country, countryCode: directory.countryCode, name: directory.name, slug: directory.slug, imageUrl: directory.imageUrl, priority };
  }));
  return { ...input, cities };
}

export async function getPublishedFeaturedDestinationConfig(): Promise<FeaturedDestinationConfig | null> {
  const content = await cmsPublicService.getPublishedContent<Record<string, unknown>>(CmsContentTypeEnum.FEATURED_CITIES, FEATURED_DESTINATIONS_SLUG);
  return content ? normalizeFeaturedDestinationConfig(content.payload) : null;
}

async function getPublishedConfig(): Promise<FeaturedDestinationConfig | null> {
  return getPublishedFeaturedDestinationConfig();
}

async function resolvePinnedDestinations(
  cities: FeaturedDestinationCity[],
  stats: Map<string, ListingStat>,
  imageOverrides: FeaturedDestinationConfig["imageOverrides"],
): Promise<DestinationDirectoryItem[]> {
  const ids = cities.flatMap((city) => city.destinationId ? [city.destinationId] : []);
  const destinations = ids.length ? await prisma.destination.findMany({ where: { id: { in: ids } } }) : [];
  const byId = new Map(destinations.map((destination) => [destination.id, destination]));
  const seen = new Set<string>();
  const resolved: DestinationDirectoryItem[] = [];
  for (const city of cities) {
    const destination = city.destinationId ? byId.get(city.destinationId) : undefined;
    const country = resolveCountry(destination?.countryCode || city.countryCode || city.country);
    const name = destination?.cityName || city.name;
    if (!country || !name) continue;
    const key = destinationKey(name, country.code);
    if (seen.has(key)) continue;
    seen.add(key);
    const listing = stats.get(key);
    // A cover selected in the currently published CMS revision always wins.
    // Canonical city media is used next; property photos are never used here.
    const destinationId = destination?.id || city.destinationId;
    const override = imageOverrides[destinationId || ""] || imageOverrides[key];
    resolved.push({ key, destinationId, name, displayTitle: destination?.displayTitle || undefined, country: destination?.countryName || country.name, countryCode: country.code, region: destination?.region || city.region, slug: destination?.slug || city.slug || destinationSlug(name, country.code), imageUrl: override || city.imageUrl || destination?.coverImageUrl || DEFAULT_DESTINATION_IMAGE, description: destination?.description || city.description, latitude: destination?.latitude ?? city.latitude, longitude: destination?.longitude ?? city.longitude, listingCount: listing?.count || 0, isActive: destination?.isActive ?? true });
  }
  return resolved;
}

export async function resolveFeaturedDestinations(): Promise<ResolvedFeaturedDestinations | null> {
  const config = await getPublishedConfig();
  // No published configuration (never published or unpublished) -> hide section entirely
  if (!config) return null;
  // Published but disabled -> hide the section. A draft change to this flag
  // cannot affect this result because only the published revision is read.
  if (!config.enabled) return null;
  const stats = await getListingStats();
  const automatic = (await getFeaturedDestinationCandidates(250))
    .filter((item) => item.listingCount >= config.minListingCount)
    .map((item) => ({
      ...item,
      imageUrl: config.imageOverrides[item.destinationId || ""] || config.imageOverrides[item.key] || item.imageUrl,
    }));
  const pinned = await resolvePinnedDestinations(config.cities, stats, config.imageOverrides);
  const selected = selectFeaturedDestinations({
    mode: config.selectionMode,
    maxDestinations: config.maxDestinations,
    pinned,
    automatic,
  });
  // An enabled Manual/Hybrid revision with no matching cities is intentionally
  // empty. Do not substitute automatic destinations for a published choice.
  return { title: config.title, subtitle: config.subtitle, locations: selected.map((item) => ({ ...item, href: destinationRoute(item) })) };
}

export async function getFeaturedDestinationsAdminState() {
  const content = await prisma.cmsContent.findFirst({
    where: { type: CmsContentTypeEnum.FEATURED_CITIES, slug: FEATURED_DESTINATIONS_SLUG, locale: "en", status: { not: CmsContentStatus.ARCHIVED } },
    include: { versions: { orderBy: { versionNumber: "desc" } }, publication: { include: { version: true } } },
  });
  const draft = content?.versions.find((version) => version.id === content.draftVersionId) ?? content?.versions[0];
  const configuration = normalizeFeaturedDestinationConfig(draft?.payload);
  const directory = await listDestinationDirectory({ featuredDestinationIds: configuration.cities.flatMap((city) => city.destinationId ? [city.destinationId] : []) });
  return {
    content: content ? { id: content.id, status: content.status, updatedAt: content.updatedAt, draftVersionNumber: draft?.versionNumber ?? null, publishedVersionNumber: content.publication?.version.versionNumber ?? null, publishedAt: content.publication?.publishedAt ?? null } : null,
    configuration,
    directory,
  };
}
