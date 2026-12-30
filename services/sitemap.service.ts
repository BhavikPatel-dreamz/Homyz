import { CmsContentStatus, CmsContentTypeEnum } from "@/generated/prisma/enums";
import { PUBLIC_LISTING_VISIBILITY_WHERE } from "@/lib/listings/public-visibility";
import { getCampaignEffectiveStatus, validateCampaignPayload, type HostParticipationRecord } from "@/lib/cms/campaign-registry";
import { extractCmsStaticPageSlug } from "@/lib/cms/marketing-sections";
import { prisma } from "@/lib/db/prisma";
import { getCounter, getOrSetCache } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";
import {
  buildDestinationCanonicalPath,
  getTrustedSiteUrl,
  isPrivateOrSensitiveRoute,
  normalizeSeoRoutePath,
  PUBLIC_SEO_ROUTES,
} from "@/lib/seo/seo-config";
import { financialCampaignDiscountsEnabled } from "@/services/campaign-discount.service";
import { campaignEligibilityService } from "@/services/campaign-eligibility.service";
import { resolveFeaturedDestinations } from "@/services/featured-destinations.service";
import { seoService } from "@/services/seo.service";

export const SITEMAP_CHUNK_URL_LIMIT = 45_000;
const SITEMAP_MAX_BYTES = 45 * 1024 * 1024;
const SITEMAP_CACHE_TTL_SECONDS = 300;
const PROPERTY_SCAN_BATCH_SIZE = 5_000;

export interface SitemapUrlItem {
  loc: string;
  lastModified?: Date | null;
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

export interface SitemapReadinessSummary {
  sitemapUrl: string;
  robotsUrl: string;
  totalUrls: number;
  staticPagesCount: number;
  propertiesCount: number;
  destinationsCount: number;
  campaignsCount: number;
  usesSitemapIndex: boolean;
  lastRefreshedAt: string;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderUrlSetXml(items: SitemapUrlItem[]): string {
  const seen = new Set<string>();
  const rows: string[] = [];

  for (const item of items) {
    if (!item.loc || seen.has(item.loc)) continue;
    seen.add(item.loc);
    const parts = [`<loc>${escapeXml(item.loc)}</loc>`];
    if (item.lastModified instanceof Date && !Number.isNaN(item.lastModified.getTime())) {
      parts.push(`<lastmod>${item.lastModified.toISOString()}</lastmod>`);
    }
    if (item.changeFrequency) {
      parts.push(`<changefreq>${item.changeFrequency}</changefreq>`);
    }
    if (typeof item.priority === "number") {
      parts.push(`<priority>${item.priority.toFixed(1)}</priority>`);
    }
    rows.push(`  <url>${parts.join("")}</url>`);
  }

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...rows,
    `</urlset>`,
  ].join("\n");
}

export function renderSitemapIndexXml(entries: Array<{ loc: string; lastModified?: Date | null }>): string {
  const rows = entries.map((entry) => {
    const parts = [`<loc>${escapeXml(entry.loc)}</loc>`];
    if (entry.lastModified instanceof Date && !Number.isNaN(entry.lastModified.getTime())) {
      parts.push(`<lastmod>${entry.lastModified.toISOString()}</lastmod>`);
    }
    return `  <sitemap>${parts.join("")}</sitemap>`;
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...rows,
    `</sitemapindex>`,
  ].join("\n");
}

const ACTIVE_LISTING_WHERE = PUBLIC_LISTING_VISIBILITY_WHERE;

class SitemapService {
  private async getVersion(): Promise<number> {
    try {
      return await getCounter(CACHE_KEYS.SEO_SITEMAP_VER());
    } catch {
      return 0;
    }
  }

  async collectStaticEntries(siteUrl: string): Promise<SitemapUrlItem[]> {
    const [bundle, staticContents, infoEntries, latestListing] = await Promise.all([
      seoService.getPublishedBundle(),
      prisma.cmsContent.findMany({
        where: {
          type: CmsContentTypeEnum.STATIC_PAGE,
          status: CmsContentStatus.PUBLISHED,
          slug: { not: null },
        },
        select: { slug: true, updatedAt: true },
        orderBy: { slug: "asc" },
      }),
      seoService.listSitemapInformationEntries(),
      prisma.listing.findFirst({
        where: ACTIVE_LISTING_WHERE,
        orderBy: { updatedAt: "desc" },
        select: { updatedAt: true },
      }),
    ]);

    const items: SitemapUrlItem[] = [];
    const seenPaths = new Set<string>();
    const baselineUpdatedAt = latestListing?.updatedAt ?? null;

    for (const route of PUBLIC_SEO_ROUTES) {
      const override = bundle.pageOverrides[route.path];
      if (override && override.indexable === false) continue;
      if (isPrivateOrSensitiveRoute(route.path)) continue;
      seenPaths.add(route.path);

      const overrideDate = override?.updatedAt ? new Date(override.updatedAt) : null;
      const lastModified =
        overrideDate && !Number.isNaN(overrideDate.getTime())
          ? overrideDate
          : route.path === "/listings" || route.path === "/"
          ? baselineUpdatedAt
          : null;

      items.push({
        loc: route.path === "/" ? `${siteUrl}/` : `${siteUrl}${route.path}`,
        lastModified,
        changeFrequency: route.path === "/" || route.path === "/listings" ? "daily" : "weekly",
        priority: route.path === "/" ? 1.0 : route.path === "/listings" ? 0.9 : 0.6,
      });
    }

    for (const info of infoEntries) {
      if (seenPaths.has(info.path) || isPrivateOrSensitiveRoute(info.path)) continue;
      const override = bundle.pageOverrides[info.path];
      const isNoIndex = override ? override.indexable === false : info.noIndex;
      if (isNoIndex) continue;
      seenPaths.add(info.path);

      items.push({
        loc: `${siteUrl}${info.path}`,
        lastModified: info.lastModified,
        changeFrequency: info.category === "Information Pages" ? "weekly" : "monthly",
        priority: info.category === "Information Pages" ? 0.7 : 0.6,
      });
    }

    for (const page of staticContents) {
      const cleanSlug = page.slug?.trim().replace(/^\/+/, "").toLowerCase();
      if (!cleanSlug) continue;
      const path = normalizeSeoRoutePath(`/${cleanSlug}`);
      if (
        seenPaths.has(path) ||
        path === "/test-cms-page" ||
        !extractCmsStaticPageSlug(path) ||
        isPrivateOrSensitiveRoute(path)
      ) {
        continue;
      }
      const override = bundle.pageOverrides[path];
      if (override && override.indexable === false) continue;
      seenPaths.add(path);

      items.push({
        loc: `${siteUrl}${path}`,
        lastModified: page.updatedAt,
        changeFrequency: "monthly",
        priority: 0.5,
      });
    }

    return items;
  }

  async collectDestinationEntries(siteUrl: string): Promise<SitemapUrlItem[]> {
    const resolved = await resolveFeaturedDestinations().catch(() => null);
    if (!resolved || !resolved.locations.length) return [];

    const destIds = resolved.locations
      .map((l) => l.destinationId)
      .filter((id): id is string => Boolean(id));
    const dbDestinations = destIds.length
      ? await prisma.destination.findMany({
          where: { id: { in: destIds }, isActive: true },
          select: { id: true, updatedAt: true },
        })
      : [];
    const updatedMap = new Map(dbDestinations.map((d) => [d.id, d.updatedAt]));

    const items: SitemapUrlItem[] = [];
    for (const loc of resolved.locations) {
      if (!loc.isActive) continue;
      if (loc.listingCount <= 0) continue;
      const canonicalPath = buildDestinationCanonicalPath({
        city: loc.name,
        country: loc.country,
        countryCode: loc.countryCode,
      });
      items.push({
        loc: `${siteUrl}${canonicalPath}`,
        lastModified: (loc.destinationId && updatedMap.get(loc.destinationId)) || null,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }
    return items;
  }

  async collectCampaignEntries(siteUrl: string): Promise<SitemapUrlItem[]> {
    const campaigns = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN,
        status: CmsContentStatus.PUBLISHED,
      },
      include: {
        publication: { include: { version: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    const items: SitemapUrlItem[] = [];
    for (const campaign of campaigns) {
      if (!campaign.publication?.version?.payload) continue;
      let payload;
      try {
        payload = validateCampaignPayload(campaign.publication.version.payload);
      } catch {
        continue;
      }

      const metadata =
        campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
          ? (campaign.metadata as Record<string, unknown>)
          : {};
      if (
        getCampaignEffectiveStatus({
          publicationState: campaign.status,
          paused: metadata.paused === true,
          schedule: payload.schedule,
        }) !== "ACTIVE"
      ) {
        continue;
      }
      if (payload.campaignType !== "MARKETING" && !financialCampaignDiscountsEnabled()) {
        continue;
      }
      if (payload.audience.audienceType !== "ALL" || payload.audience.visitorCountries.length > 0) {
        continue;
      }

      const hostParticipations =
        metadata.hostParticipations && typeof metadata.hostParticipations === "object"
          ? (metadata.hostParticipations as Record<string, HostParticipationRecord>)
          : {};
      const eligible = await campaignEligibilityService.resolveCampaignProperties({
        campaignPayload: payload,
        hostParticipations,
        campaignId: campaign.id,
        publishedVersionId: campaign.publication.version.id,
        publicOnly: true,
        limit: 1,
      });
      if (eligible.total <= 0) continue;

      items.push({
        loc: `${siteUrl}/listings?campaign=${encodeURIComponent(campaign.id)}`,
        lastModified: campaign.updatedAt,
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
    return items;
  }

  async collectPropertyChunkEntries(
    siteUrl: string,
    chunkIndex = 0,
    maxPerChunk = SITEMAP_CHUNK_URL_LIMIT,
  ): Promise<SitemapUrlItem[]> {
    const items: SitemapUrlItem[] = [];
    let remaining = maxPerChunk;
    let skip = chunkIndex * maxPerChunk;

    while (remaining > 0) {
      const take = Math.min(PROPERTY_SCAN_BATCH_SIZE, remaining);
      const batch = await prisma.listing.findMany({
        where: ACTIVE_LISTING_WHERE,
        select: {
          id: true,
          customSlug: true,
          updatedAt: true,
        },
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip,
        take,
      });

      for (const listing of batch) {
        const canonicalIdentifier = encodeURIComponent(listing.customSlug?.trim() || listing.id);
        items.push({
          loc: `${siteUrl}/listings/${canonicalIdentifier}`,
          lastModified: listing.updatedAt,
          changeFrequency: "daily",
          priority: 0.8,
        });
      }

      if (batch.length < take) break;
      remaining -= batch.length;
      skip += batch.length;
    }

    return items;
  }

  async getReadinessSummary(): Promise<SitemapReadinessSummary> {
    const siteUrl = getTrustedSiteUrl();
    const [staticItems, destinationItems, campaignItems, propertiesCount] = await Promise.all([
      this.collectStaticEntries(siteUrl),
      this.collectDestinationEntries(siteUrl),
      this.collectCampaignEntries(siteUrl),
      prisma.listing.count({ where: ACTIVE_LISTING_WHERE }),
    ]);

    const totalUrls =
      staticItems.length + destinationItems.length + campaignItems.length + propertiesCount;

    return {
      sitemapUrl: `${siteUrl}/sitemap.xml`,
      robotsUrl: `${siteUrl}/robots.txt`,
      totalUrls,
      staticPagesCount: staticItems.length,
      propertiesCount,
      destinationsCount: destinationItems.length,
      campaignsCount: campaignItems.length,
      usesSitemapIndex: totalUrls > SITEMAP_CHUNK_URL_LIMIT,
      lastRefreshedAt: new Date().toISOString(),
    };
  }

  async renderRootSitemapXml(): Promise<string> {
    const ver = await this.getVersion();
    return getOrSetCache(
      CACHE_KEYS.SEO_SITEMAP_DOC(ver, "root"),
      async () => {
        const siteUrl = getTrustedSiteUrl();
        const [staticItems, destinationItems, campaignItems, propertiesCount] = await Promise.all([
          this.collectStaticEntries(siteUrl),
          this.collectDestinationEntries(siteUrl),
          this.collectCampaignEntries(siteUrl),
          prisma.listing.count({ where: ACTIVE_LISTING_WHERE }),
        ]);

        const totalEstimated =
          staticItems.length + destinationItems.length + campaignItems.length + propertiesCount;

        if (totalEstimated <= SITEMAP_CHUNK_URL_LIMIT) {
          const propertyItems = await this.collectPropertyChunkEntries(siteUrl, 0, SITEMAP_CHUNK_URL_LIMIT);
          const unifiedXml = renderUrlSetXml([
            ...staticItems,
            ...destinationItems,
            ...campaignItems,
            ...propertyItems,
          ]);
          if (Buffer.byteLength(unifiedXml, "utf8") <= SITEMAP_MAX_BYTES) {
            return unifiedXml;
          }
        }

        const latestMod = (items: SitemapUrlItem[]) =>
          items.reduce<Date | null>(
            (latest, item) =>
              item.lastModified && (!latest || item.lastModified > latest) ? item.lastModified : latest,
            null,
          );

        const indexEntries: Array<{ loc: string; lastModified?: Date | null }> = [
          { loc: `${siteUrl}/sitemaps/static.xml`, lastModified: latestMod(staticItems) },
        ];
        if (destinationItems.length > 0) {
          indexEntries.push({
            loc: `${siteUrl}/sitemaps/destinations.xml`,
            lastModified: latestMod(destinationItems),
          });
        }
        if (campaignItems.length > 0) {
          indexEntries.push({
            loc: `${siteUrl}/sitemaps/campaigns.xml`,
            lastModified: latestMod(campaignItems),
          });
        }

        const propertyChunks = Math.max(1, Math.ceil(propertiesCount / SITEMAP_CHUNK_URL_LIMIT));
        for (let i = 0; i < propertyChunks; i += 1) {
          indexEntries.push({ loc: `${siteUrl}/sitemaps/properties-${i}.xml` });
        }

        return renderSitemapIndexXml(indexEntries);
      },
      { ttl: SITEMAP_CACHE_TTL_SECONDS },
    );
  }

  async renderChunkSitemapXml(chunkFilename: string): Promise<string | null> {
    const clean = chunkFilename.trim().toLowerCase();
    const ver = await this.getVersion();
    const siteUrl = getTrustedSiteUrl();

    if (clean === "static.xml") {
      return getOrSetCache(
        CACHE_KEYS.SEO_SITEMAP_DOC(ver, clean),
        async () => renderUrlSetXml(await this.collectStaticEntries(siteUrl)),
        { ttl: SITEMAP_CACHE_TTL_SECONDS },
      );
    }
    if (clean === "destinations.xml") {
      return getOrSetCache(
        CACHE_KEYS.SEO_SITEMAP_DOC(ver, clean),
        async () => renderUrlSetXml(await this.collectDestinationEntries(siteUrl)),
        { ttl: SITEMAP_CACHE_TTL_SECONDS },
      );
    }
    if (clean === "campaigns.xml") {
      return getOrSetCache(
        CACHE_KEYS.SEO_SITEMAP_DOC(ver, clean),
        async () => renderUrlSetXml(await this.collectCampaignEntries(siteUrl)),
        { ttl: SITEMAP_CACHE_TTL_SECONDS },
      );
    }

    const propMatch = /^properties-(\d+)\.xml$/.exec(clean);
    if (propMatch) {
      const chunkIndex = Number.parseInt(propMatch[1], 10);
      if (!Number.isFinite(chunkIndex) || chunkIndex < 0) return null;
      return getOrSetCache(
        CACHE_KEYS.SEO_SITEMAP_DOC(ver, clean),
        async () => renderUrlSetXml(await this.collectPropertyChunkEntries(siteUrl, chunkIndex)),
        { ttl: SITEMAP_CACHE_TTL_SECONDS },
      );
    }

    return null;
  }
}

export const sitemapService = new SitemapService();

