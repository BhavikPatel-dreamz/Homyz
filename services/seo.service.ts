import { nanoid } from "nanoid";
import type { Metadata } from "next";
import {
  CmsContentStatus,
  CmsContentTypeEnum,
  InformationDocumentKind,
  InformationPublicationStatus,
} from "@/generated/prisma/enums";
import { informationCardPath } from "@/lib/information/paths";
import type { AuthUser } from "@/lib/auth/types";
import { AppError } from "@/lib/api/errors";
import { invalidateSeoCache } from "@/lib/cms/cache";
import { getCampaignEffectiveStatus, validateCampaignPayload, type CampaignPayload } from "@/lib/cms/campaign-registry";
import type { GlobalSettingsPayload, StaticPagePayload } from "@/lib/cms/content-types";
import { extractCmsStaticPageSlug } from "@/lib/cms/marketing-sections";
import { prisma } from "@/lib/db/prisma";
import { getCounter, getOrSetCache } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";
import { invalidateListingCache } from "@/lib/redis/invalidation";
import {
  buildDestinationCanonicalPath,
  formatSeoTitle,
  getTrustedSiteUrl,
  hasDisqualifyingSearchFilters,
  isNonProductionEnvironment,
  isPrivateOrSensitiveRoute,
  normalizeSeoRoutePath,
  PageSeoConfigurationSchema,
  PageSeoOverrideSchema,
  parsePositivePageNumber,
  PUBLIC_SEO_ROUTES,
  ResourceSeoOverrideSchema,
  sanitizeGoogleVerificationValue,
  sanitizeSeoText,
  SEO_CONFIG_HOMEPAGE_KEY,
  toAbsoluteSeoUrl,
  type PageSeoConfiguration,
  type PageSeoOverride,
  type PublicSeoRouteDescriptor,
  type ResourceSeoOverride,
  type TwitterCardType,
} from "@/lib/seo/seo-config";
import { auditService } from "@/services/audit.service";
import { cmsSettingsService } from "@/services/cms-settings.service";
import { getPublishedFeaturedDestinationConfig } from "@/services/featured-destinations.service";
import {
  formatListingClassificationLabel,
  getPropertyTypeLabel,
} from "@/lib/constants/property-classification";

const SEO_BUNDLE_CACHE_TTL_SECONDS = 300;
const LISTING_SEO_PREFIX = "LISTING_SEO:";
// The CMS test page must never be exposed as a production SEO target.
const SEO_MANAGEMENT_EXCLUDED_PATHS = new Set([
  "/test-cms-page",
]);

export interface PublishedSeoBundle {
  siteUrl: string;
  siteName: string;
  defaultMetaTitle: string;
  defaultMetaDescription: string;
  titleTemplate: string;
  ogImageUrl: string;
  ogImageAssetId: string | null;
  socialTitle: string;
  socialDescription: string;
  twitterCardType: TwitterCardType;
  googleSiteVerification: string;
  pageOverrides: Record<string, PageSeoOverride>;
}

export interface ManagedSeoRouteItem extends PublicSeoRouteDescriptor {
  status: "DEFAULT" | "DRAFT" | "PUBLISHED" | "MODIFIED_DRAFT";
  draftOverride: PageSeoOverride | null;
  publishedOverride: PageSeoOverride | null;
}

export interface AdminSeoState {
  trustedSiteUrl: string;
  generalSettings: GlobalSettingsPayload;
  routes: ManagedSeoRouteItem[];
  draftRevisionNumber: number | null;
  publishedRevisionNumber: number | null;
  publishedAt: string | null;
}

export interface GeneralSeoUpdateInput {
  siteName?: string;
  defaultMetaTitle: string;
  defaultMetaDescription: string;
  titleTemplate: string;
  ogImageUrl?: string;
  ogImageAssetId?: string | null;
  socialTitle?: string;
  socialDescription?: string;
  twitterCardType?: TwitterCardType;
  googleSiteVerification?: string;
}

function parsePageSeoConfiguration(raw: unknown): PageSeoConfiguration {
  const parsed = PageSeoConfigurationSchema.safeParse(raw ?? { pages: {} });
  return parsed.success ? parsed.data : { pages: {} };
}

function summarizeTitle(text: string | null | undefined, max = 160): string {
  return sanitizeSeoText(text).slice(0, max);
}

function summarizeDescription(text: string | null | undefined, max = 160): string {
  const clean = sanitizeSeoText(text);
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

function formatCategoryLabel(raw: string | null | undefined): string {
  if (!raw) return "";
  return getPropertyTypeLabel(raw);
}

async function assertValidMediaReference(assetId?: string | null): Promise<string | null> {
  if (!assetId || !assetId.trim()) return null;
  const asset = await prisma.cmsMediaAsset.findUnique({
    where: { id: assetId.trim() },
    select: { id: true, url: true },
  });
  if (!asset) {
    throw AppError.validation("Selected social sharing media asset could not be found in the Media Library.");
  }
  return asset.id;
}

async function listPublishedInformationRoutes(
  alreadySeen: Set<string>,
): Promise<{
  descriptors: PublicSeoRouteDescriptor[];
  lastModifiedByPath: Map<string, Date>;
  noIndexByPath: Set<string>;
}> {
  const descriptors: PublicSeoRouteDescriptor[] = [];
  const lastModifiedByPath = new Map<string, Date>();
  const noIndexByPath = new Set<string>();

  try {
    const [documents, categories] = await Promise.all([
      prisma.informationDocument.findMany({
        where: { status: InformationPublicationStatus.PUBLISHED },
        include: {
          translations: { where: { locale: "en" } },
          categories: {
            include: { category: { select: { slug: true, audience: true, status: true } } },
            orderBy: { displayOrder: "asc" },
          },
          pageSettings: {
            select: {
              seoTitle: true,
              metaDescription: true,
              robotsIndex: true,
              searchVisibility: true,
              noindex: true,
            },
          },
        },
        orderBy: [{ kind: "asc" }, { displayOrder: "asc" }, { slug: "asc" }],
      }),
      prisma.informationCategory.findMany({
        where: { status: InformationPublicationStatus.PUBLISHED },
        include: {
          translations: { where: { locale: "en" } },
        },
        orderBy: [{ audience: "asc" }, { displayOrder: "asc" }, { slug: "asc" }],
      }),
    ]);

    for (const doc of documents) {
      const en = doc.translations[0];
      const primaryCategory = doc.categories.find((c) => c.category.status === InformationPublicationStatus.PUBLISHED)?.category;
      const rawPath = informationCardPath({
        slug: doc.slug,
        kind: doc.kind,
        audience: doc.audience,
        categorySlug: primaryCategory?.slug,
      });
      const path = normalizeSeoRoutePath(rawPath);
      if (isPrivateOrSensitiveRoute(path) || SEO_MANAGEMENT_EXCLUDED_PATHS.has(path) || alreadySeen.has(path)) {
        continue;
      }
      alreadySeen.add(path);
      lastModifiedByPath.set(path, doc.updatedAt);

      const ps = doc.pageSettings;
      const defaultIndexable = ps
        ? ps.robotsIndex !== false && ps.searchVisibility !== false && ps.noindex !== true
        : true;
      if (!defaultIndexable) noIndexByPath.add(path);

      const category: PublicSeoRouteDescriptor["category"] =
        doc.kind === InformationDocumentKind.POLICY
          ? "Policies"
          : doc.audience === "HOST"
          ? "Hosting Resources"
          : doc.kind === InformationDocumentKind.ARTICLE
          ? "Help Center"
          : "Information Pages";

      const title = en?.title || doc.slug;
      descriptors.push({
        path,
        label: title,
        category,
        description:
          doc.kind === InformationDocumentKind.POLICY
            ? `Published policy document (${path}).`
            : doc.kind === InformationDocumentKind.ARTICLE
            ? `Published ${doc.audience === "HOST" ? "Hosting Resources" : "Help Center"} article (${path}).`
            : `Published Homyz landing page (${path}).`,
        defaultTitle: summarizeTitle(ps?.seoTitle || en?.metaTitle || title),
        defaultDescription: summarizeDescription(
          ps?.metaDescription || en?.metaDescription || en?.heroDescription || en?.excerpt || `${title} on Homyz.`,
        ),
        defaultIndexable,
      });
    }

    for (const cat of categories) {
      const en = cat.translations[0];
      const title = en?.title || cat.slug;
      const basePath = cat.audience === "HOST" ? "/hosting-resources" : "/help";
      const path = normalizeSeoRoutePath(`${basePath}/${cat.slug}`);
      if (isPrivateOrSensitiveRoute(path) || SEO_MANAGEMENT_EXCLUDED_PATHS.has(path) || alreadySeen.has(path)) {
        continue;
      }
      alreadySeen.add(path);
      lastModifiedByPath.set(path, cat.updatedAt);
      descriptors.push({
        path,
        label: title,
        category: cat.audience === "HOST" ? "Hosting Resources" : "Help Center",
        description: `Published ${cat.audience === "HOST" ? "Hosting Resources" : "Help Center"} category (${path}).`,
        defaultTitle: summarizeTitle(title),
        defaultDescription: summarizeDescription(en?.description || `Browse ${title} articles and guides on Homyz.`),
        defaultIndexable: true,
      });
    }
  } catch (err) {
    console.warn("[seo-service] Failed to enumerate Information routes:", err);
  }

  return { descriptors, lastModifiedByPath, noIndexByPath };
}

async function listPublishedStaticRoutes(alreadySeen?: Set<string>): Promise<PublicSeoRouteDescriptor[]> {
  try {
    const pages = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.STATIC_PAGE,
        status: CmsContentStatus.PUBLISHED,
        slug: { not: null },
      },
      include: {
        publication: {
          include: {
            version: { select: { payload: true } },
          },
        },
      },
      orderBy: { title: "asc" },
      take: 100,
    });

    const items: PublicSeoRouteDescriptor[] = [];
    const seen = alreadySeen ?? new Set<string>(PUBLIC_SEO_ROUTES.map((r) => r.path));
    for (const page of pages) {
      const cleanSlug = page.slug?.trim().replace(/^\/+/, "").toLowerCase();
      if (!cleanSlug) continue;
      const path = normalizeSeoRoutePath(`/${cleanSlug}`);
      if (
        !extractCmsStaticPageSlug(path) ||
        isPrivateOrSensitiveRoute(path) ||
        SEO_MANAGEMENT_EXCLUDED_PATHS.has(path) ||
        seen.has(path)
      ) {
        continue;
      }
      seen.add(path);
      const payload = (page.publication?.version?.payload || {}) as Partial<StaticPagePayload>;
      items.push({
        path,
        label: page.title.trim() || cleanSlug,
        category: "CMS Static Pages",
        description: `Published CMS static page (${path}).`,
        defaultTitle: summarizeTitle(payload.metaTitle || page.title),
        defaultDescription: summarizeDescription(
          payload.metaDescription || payload.heroSubtitle || `${page.title} on Homyz.`,
        ),
        defaultIndexable: true,
      });
    }
    return items;
  } catch {
    return [];
  }
}

async function loadSeoHomepageRecord() {
  const record = await prisma.cmsHomepage.findUnique({
    where: { key: SEO_CONFIG_HOMEPAGE_KEY },
    include: {
      CmsHomepageRevision: {
        orderBy: { revisionNumber: "desc" },
        take: 1,
      },
    },
  });
  if (!record) return null;

  const explicitIds = [record.draftRevisionId, record.publishedRevisionId].filter(
    (id): id is string => Boolean(id),
  );
  const explicitRevs = explicitIds.length
    ? await prisma.cmsHomepageRevision.findMany({ where: { id: { in: explicitIds } } })
    : [];

  const revMap = new Map<string, (typeof record.CmsHomepageRevision)[number]>();
  for (const rev of [...record.CmsHomepageRevision, ...explicitRevs]) {
    revMap.set(rev.id, rev);
  }
  return {
    ...record,
    CmsHomepageRevision: [...revMap.values()].sort((a, b) => b.revisionNumber - a.revisionNumber),
  };
}

async function assertSupportedPublicRoute(path: string): Promise<string> {
  const normalized = normalizeSeoRoutePath(path);
  if (SEO_MANAGEMENT_EXCLUDED_PATHS.has(normalized)) {
    throw AppError.badRequest(`SEO management is unavailable for "${normalized}".`);
  }
  if (isPrivateOrSensitiveRoute(normalized)) {
    throw AppError.badRequest(
      `Private or sensitive route "${normalized}" cannot be indexed or overridden for public search.`,
    );
  }
  if (PUBLIC_SEO_ROUTES.some((route) => route.path === normalized)) {
    return normalized;
  }
  const seen = new Set<string>(PUBLIC_SEO_ROUTES.map((r) => r.path));
  const info = await listPublishedInformationRoutes(seen);
  if (info.descriptors.some((r) => r.path === normalized)) {
    return normalized;
  }
  const slug = extractCmsStaticPageSlug(normalized);
  if (slug) {
    const exists = await prisma.cmsContent.findFirst({
      where: {
        type: CmsContentTypeEnum.STATIC_PAGE,
        status: CmsContentStatus.PUBLISHED,
        slug,
      },
      select: { id: true },
    });
    if (exists) {
      return normalized;
    }
  }
  throw AppError.badRequest(`Unsupported or nonexistent public route "${normalized}".`);
}

function getDefaultBundleFromSettings(settings: GlobalSettingsPayload): PublishedSeoBundle {
  const seo = settings.seo;
  return {
    siteUrl: getTrustedSiteUrl(),
    siteName: sanitizeSeoText(settings.siteName) || "Homyz",
    defaultMetaTitle: sanitizeSeoText(seo.defaultMetaTitle) || "Homyz — Travel & Hospitality Platform",
    defaultMetaDescription:
      sanitizeSeoText(seo.defaultMetaDescription) || "Stay like a homie. Premium booking and property management.",
    titleTemplate: sanitizeSeoText(seo.titleTemplate) || "%s | Homyz",
    ogImageUrl: seo.ogImageUrl?.trim() || "/images/home/hero.png",
    ogImageAssetId: seo.ogImageAssetId || null,
    socialTitle: sanitizeSeoText(seo.socialTitle || seo.defaultMetaTitle) || "Homyz — Travel & Hospitality Platform",
    socialDescription:
      sanitizeSeoText(seo.socialDescription || seo.defaultMetaDescription) ||
      "Stay like a homie. Premium booking and property management.",
    twitterCardType: seo.twitterCardType === "summary" ? "summary" : "summary_large_image",
    googleSiteVerification: sanitizeSeoText(seo.googleSiteVerification),
    pageOverrides: {},
  };
}

class SeoService {
  /**
   * Cached published SEO defaults and page-specific overrides. Never leaks
   * unpublished drafts to public pages.
   */
  async getPublishedBundle(): Promise<PublishedSeoBundle> {
    let version = 0;
    try {
      version = await getCounter(CACHE_KEYS.SEO_CONFIG_VER());
    } catch {
      version = 0;
    }

    const computeBundle = async (): Promise<PublishedSeoBundle> => {
      const [settings, seoHomepage] = await Promise.all([
        cmsSettingsService.getGlobalSettings(),
        loadSeoHomepageRecord().catch(() => null),
      ]);
      const base = getDefaultBundleFromSettings(settings);
      const publishedRev = seoHomepage?.publishedRevisionId
        ? seoHomepage.CmsHomepageRevision.find((r) => r.id === seoHomepage.publishedRevisionId)
        : null;
      const parsedPages = publishedRev
        ? parsePageSeoConfiguration(publishedRev.configuration).pages
        : {};
      return {
        ...base,
        pageOverrides: parsedPages,
      };
    };

    try {
      return await getOrSetCache(
        CACHE_KEYS.SEO_PUBLIC_BUNDLE(version),
        computeBundle,
        { ttl: SEO_BUNDLE_CACHE_TTL_SECONDS },
      );
    } catch {
      return computeBundle();
    }
  }

  async listSitemapInformationEntries(): Promise<
    Array<{ path: string; lastModified: Date | null; noIndex: boolean; category: PublicSeoRouteDescriptor["category"] }>
  > {
    const seen = new Set<string>(PUBLIC_SEO_ROUTES.map((r) => r.path));
    const { descriptors, lastModifiedByPath, noIndexByPath } = await listPublishedInformationRoutes(seen);
    return descriptors.map((d) => ({
      path: d.path,
      lastModified: lastModifiedByPath.get(d.path) ?? null,
      noIndex: noIndexByPath.has(d.path),
      category: d.category,
    }));
  }

  async getAdminSeoState(): Promise<AdminSeoState> {
    const seen = new Set<string>(PUBLIC_SEO_ROUTES.map((r) => r.path));
    const [generalSettings, infoRoutes, seoRecord] = await Promise.all([
      cmsSettingsService.getGlobalSettings(),
      listPublishedInformationRoutes(seen),
      loadSeoHomepageRecord(),
    ]);
    const staticRoutes = await listPublishedStaticRoutes(seen);

    const draftRev = seoRecord?.draftRevisionId
      ? seoRecord.CmsHomepageRevision.find((r) => r.id === seoRecord.draftRevisionId)
      : seoRecord?.CmsHomepageRevision[0] || null;
    const publishedRev = seoRecord?.publishedRevisionId
      ? seoRecord.CmsHomepageRevision.find((r) => r.id === seoRecord.publishedRevisionId)
      : null;

    const draftPages = draftRev ? parsePageSeoConfiguration(draftRev.configuration).pages : {};
    const publishedPages = publishedRev ? parsePageSeoConfiguration(publishedRev.configuration).pages : {};

    const allDescriptors = [...PUBLIC_SEO_ROUTES, ...infoRoutes.descriptors, ...staticRoutes];
    const routes: ManagedSeoRouteItem[] = allDescriptors.map((route) => {
      const draftOverride = draftPages[route.path] ?? null;
      const publishedOverride = publishedPages[route.path] ?? null;
      let status: ManagedSeoRouteItem["status"] = "DEFAULT";
      if (draftOverride && publishedOverride) {
        status = JSON.stringify(draftOverride) === JSON.stringify(publishedOverride)
          ? "PUBLISHED"
          : "MODIFIED_DRAFT";
      } else if (draftOverride && !publishedOverride) {
        status = "DRAFT";
      } else if (!draftOverride && publishedOverride) {
        status = "MODIFIED_DRAFT";
      }
      return {
        ...route,
        status,
        draftOverride,
        publishedOverride,
      };
    });

    return {
      trustedSiteUrl: getTrustedSiteUrl(),
      generalSettings,
      routes,
      draftRevisionNumber: draftRev?.revisionNumber ?? null,
      publishedRevisionNumber: publishedRev?.revisionNumber ?? null,
      publishedAt: seoRecord?.publishedAt ? seoRecord.publishedAt.toISOString() : null,
    };
  }

  async updateGeneralSeo(actor: AuthUser, input: GeneralSeoUpdateInput): Promise<GlobalSettingsPayload> {
    const current = await cmsSettingsService.getGlobalSettings();
    const siteName = sanitizeSeoText(input.siteName || current.siteName) || current.siteName;
    const defaultMetaTitle = sanitizeSeoText(input.defaultMetaTitle);
    const defaultMetaDescription = sanitizeSeoText(input.defaultMetaDescription);
    const titleTemplate = sanitizeSeoText(input.titleTemplate) || `%s | ${siteName}`;
    const socialTitle = sanitizeSeoText(input.socialTitle);
    const socialDescription = sanitizeSeoText(input.socialDescription);

    if (!defaultMetaTitle) {
      throw AppError.validation("Default meta title is required.");
    }
    if (!defaultMetaDescription) {
      throw AppError.validation("Default meta description is required.");
    }

    let googleSiteVerification = "";
    try {
      googleSiteVerification = sanitizeGoogleVerificationValue(input.googleSiteVerification || "");
    } catch (err) {
      throw AppError.validation(err instanceof Error ? err.message : "Invalid Search Console verification value.");
    }

    const ogImageUrl = (input.ogImageUrl || "").trim() || current.seo?.ogImageUrl || "/images/home/hero.png";
    const parsedImage = PageSeoOverrideSchema.shape.ogImageUrl.safeParse(ogImageUrl);
    if (!parsedImage.success) {
      throw AppError.validation(parsedImage.error.issues[0]?.message || "Invalid default social sharing image URL.");
    }
    const verifiedAssetId = await assertValidMediaReference(input.ogImageAssetId);

    const nextPayload: GlobalSettingsPayload = {
      ...current,
      siteName,
      seo: {
        ...current.seo,
        defaultMetaTitle: defaultMetaTitle.slice(0, 160),
        defaultMetaDescription: defaultMetaDescription.slice(0, 320),
        titleTemplate: titleTemplate.slice(0, 80),
        ogImageUrl: parsedImage.data,
        ogImageAssetId: verifiedAssetId ?? undefined,
        socialTitle: socialTitle.slice(0, 160),
        socialDescription: socialDescription.slice(0, 320),
        twitterCardType: input.twitterCardType === "summary" ? "summary" : "summary_large_image",
        googleSiteVerification,
      },
    };

    const saved = await cmsSettingsService.updateGlobalSettings(actor, nextPayload);
    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_SEO_GENERAL_UPDATED",
      resourceType: "CMS_SEO",
      resourceId: "GLOBAL_GENERAL_SEO",
      description: `Updated global SEO & social sharing defaults for ${siteName}`,
      metadata: {
        siteName,
        titleTemplate: saved.seo.titleTemplate,
        twitterCardType: saved.seo.twitterCardType,
        hasGoogleVerification: Boolean(saved.seo.googleSiteVerification),
      },
    });
    return saved;
  }

  async saveOrPublishPageOverride(
    actor: AuthUser,
    input: {
      path?: string;
      override?: Partial<PageSeoOverride> | null;
      publish: boolean;
      publishExistingDraftOnly?: boolean;
    },
  ): Promise<AdminSeoState> {
    const existing = await loadSeoHomepageRecord();
    const latestDraft = existing?.draftRevisionId
      ? existing.CmsHomepageRevision.find((r) => r.id === existing.draftRevisionId)
      : existing?.CmsHomepageRevision[0] || null;
    const currentPublished = existing?.publishedRevisionId
      ? existing.CmsHomepageRevision.find((r) => r.id === existing.publishedRevisionId)
      : null;

    const baseDraft = parsePageSeoConfiguration(latestDraft?.configuration || currentPublished?.configuration || { pages: {} });
    const nextPages: Record<string, PageSeoOverride> = { ...baseDraft.pages };
    const affectedPaths: string[] = [];

    if (!input.publishExistingDraftOnly) {
      if (!input.path) {
        throw AppError.badRequest("A page path is required.");
      }
      const normalizedPath = await assertSupportedPublicRoute(input.path);
      affectedPaths.push(normalizedPath);

      if (input.override === null) {
        delete nextPages[normalizedPath];
      } else if (input.override) {
        const validated = PageSeoOverrideSchema.safeParse(input.override);
        if (!validated.success) {
          throw AppError.validation(validated.error.issues[0]?.message || "Invalid SEO override fields.");
        }
        if (validated.data.ogImageAssetId) {
          await assertValidMediaReference(validated.data.ogImageAssetId);
        }
        nextPages[normalizedPath] = {
          ...validated.data,
          updatedAt: new Date().toISOString(),
        };
      }
    } else {
      const oldPublishedPages = parsePageSeoConfiguration(currentPublished?.configuration || { pages: {} }).pages;
      for (const key of new Set([...Object.keys(oldPublishedPages), ...Object.keys(nextPages)])) {
        affectedPaths.push(key);
      }
    }

    const nextConfig = PageSeoConfigurationSchema.parse({ pages: nextPages });
    const changeSummary = input.override === null && affectedPaths[0]
      ? `Reset SEO settings to default for ${affectedPaths[0]}`
      : affectedPaths[0]
      ? `${input.publish ? "Published" : "Saved draft"} SEO settings for ${affectedPaths[0]}`
      : "Published all draft Page SEO overrides";

    const now = new Date();
    const homepageId = existing?.id || `cms_home_${nanoid(18)}`;
    const nextRevNumber = (existing?.CmsHomepageRevision[0]?.revisionNumber ?? 0) + 1;

    await prisma.$transaction(async (tx) => {
      if (!existing) {
        await tx.cmsHomepage.create({
          data: {
            id: homepageId,
            key: SEO_CONFIG_HOMEPAGE_KEY,
            title: "Centralized SEO Page Configuration",
            createdById: actor.id,
            updatedById: actor.id,
            updatedAt: now,
          },
        });
      }

      const revision = await tx.cmsHomepageRevision.create({
        data: {
          id: nanoid(),
          homepageId,
          revisionNumber: nextRevNumber,
          configuration: nextConfig,
          changeSummary,
          createdById: actor.id,
        },
      });

      await tx.cmsHomepage.update({
        where: { id: homepageId },
        data: {
          draftRevisionId: revision.id,
          updatedById: actor.id,
          updatedAt: now,
          ...(input.publish
            ? {
                publishedRevisionId: revision.id,
                publishedAt: now,
                publishedById: actor.id,
              }
            : {}),
        },
      });
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: input.publish ? "CMS_SEO_PAGE_PUBLISHED" : "CMS_SEO_PAGE_DRAFT_SAVED",
      resourceType: "CMS_SEO",
      resourceId: affectedPaths[0] || SEO_CONFIG_HOMEPAGE_KEY,
      description: changeSummary,
      metadata: {
        paths: affectedPaths,
        publish: input.publish,
      },
    });

    if (input.publish) {
      await invalidateSeoCache({
        paths: affectedPaths.length ? affectedPaths : PUBLIC_SEO_ROUTES.map((r) => r.path),
      });
    }

    return this.getAdminSeoState();
  }

  async getListingSeoOverride(listingId: string): Promise<ResourceSeoOverride | null> {
    try {
      const record = await prisma.appSettings.findUnique({
        where: { key: `${LISTING_SEO_PREFIX}${listingId}` },
        select: { value: true },
      });
      if (!record?.value) return null;
      const parsed = ResourceSeoOverrideSchema.safeParse(JSON.parse(record.value));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  async updateListingSeoOverride(
    actor: AuthUser,
    listingId: string,
    input: Partial<ResourceSeoOverride> | null,
  ): Promise<ResourceSeoOverride | null> {
    const listing = await prisma.listing.findUnique({
      where: { id: listingId },
      select: { id: true, title: true, customSlug: true, deletedAt: true },
    });
    if (!listing || listing.deletedAt) {
      throw AppError.notFound("Listing not found.");
    }

    const key = `${LISTING_SEO_PREFIX}${listingId}`;
    if (
      input === null ||
      (!sanitizeSeoText(input.metaTitle) && !sanitizeSeoText(input.metaDescription) && !(input.ogImageUrl || "").trim())
    ) {
      await prisma.appSettings.deleteMany({ where: { key } });
      await auditService.record({
        actorId: actor.id,
        actorEmail: actor.email,
        action: "ADMIN_LISTING_SEO_RESET",
        resourceType: "LISTING",
        resourceId: listingId,
        description: `Reset SEO override for listing "${listing.title}" to automatic defaults`,
      });
      await invalidateListingCache(listingId);
      await invalidateSeoCache({
        paths: [
          `/listings/${listingId}`,
          `/listings/${listingId}/photos`,
          ...(listing.customSlug ? [`/listings/${listing.customSlug}`, `/stay/${listing.customSlug}`] : []),
        ],
      });
      return null;
    }

    const validated = ResourceSeoOverrideSchema.safeParse(input);
    if (!validated.success) {
      throw AppError.validation(validated.error.issues[0]?.message || "Invalid listing SEO override.");
    }
    if (validated.data.ogImageAssetId) {
      await assertValidMediaReference(validated.data.ogImageAssetId);
    }

    await prisma.appSettings.upsert({
      where: { key },
      create: {
        key,
        value: JSON.stringify(validated.data),
        category: "SEO",
        dataType: "JSON",
        isPublic: false,
        description: `Optional Admin SEO override for listing ${listingId}`,
        updatedBy: actor.id,
      },
      update: {
        value: JSON.stringify(validated.data),
        updatedBy: actor.id,
      },
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "ADMIN_LISTING_SEO_UPDATED",
      resourceType: "LISTING",
      resourceId: listingId,
      description: `Updated SEO override for listing "${listing.title}"`,
    });

    await invalidateListingCache(listingId);
    await invalidateSeoCache({
      paths: [
        `/listings/${listingId}`,
        `/listings/${listingId}/photos`,
        ...(listing.customSlug ? [`/listings/${listing.customSlug}`, `/stay/${listing.customSlug}`] : []),
      ],
    });

    return validated.data;
  }

  /**
   * Build final deduplicated Next.js Metadata following exact precedence:
   * 1. Published page-specific SEO override
   * 2. Published resource-specific (property / destination / campaign) SEO override
   * 3. Auto-generated resource/page metadata
   * 4. Global SEO defaults
   */
  private buildMetadataObject(params: {
    bundle: PublishedSeoBundle;
    canonicalPath: string;
    pageOverride?: PageSeoOverride | null;
    resourceOverride?: ResourceSeoOverride | null;
    generatedTitle: string;
    generatedDescription: string;
    generatedOgTitle?: string;
    generatedOgDescription?: string;
    generatedImageUrl?: string | null;
    forceNoIndex?: boolean;
    allowFollowOnNoIndex?: boolean;
    canonicalEvenIfNoIndex?: boolean;
    useAbsoluteTitle?: boolean;
    ogType?: "website" | "article";
  }): Metadata {
    const {
      bundle,
      canonicalPath,
      pageOverride,
      resourceOverride,
      generatedTitle,
      generatedDescription,
      generatedOgTitle,
      generatedOgDescription,
      generatedImageUrl,
      forceNoIndex = false,
      allowFollowOnNoIndex = false,
      canonicalEvenIfNoIndex = false,
      useAbsoluteTitle = false,
      ogType = "website",
    } = params;

    const rawTitle =
      sanitizeSeoText(pageOverride?.metaTitle) ||
      sanitizeSeoText(resourceOverride?.metaTitle) ||
      sanitizeSeoText(generatedTitle) ||
      bundle.defaultMetaTitle;

    const formattedTitle = formatSeoTitle(rawTitle, bundle.titleTemplate, bundle.siteName);
    const description =
      summarizeDescription(pageOverride?.metaDescription) ||
      summarizeDescription(resourceOverride?.metaDescription) ||
      summarizeDescription(generatedDescription) ||
      bundle.defaultMetaDescription;

    const ogTitle =
      sanitizeSeoText(pageOverride?.ogTitle) ||
      sanitizeSeoText(resourceOverride?.metaTitle) ||
      sanitizeSeoText(generatedOgTitle) ||
      formattedTitle;

    const ogDescription =
      sanitizeSeoText(pageOverride?.ogDescription) ||
      summarizeDescription(resourceOverride?.metaDescription) ||
      summarizeDescription(generatedOgDescription) ||
      description;

    const rawImage =
      pageOverride?.ogImageUrl?.trim() ||
      resourceOverride?.ogImageUrl?.trim() ||
      (typeof generatedImageUrl === "string" ? generatedImageUrl.trim() : "") ||
      bundle.ogImageUrl;

    const absoluteImage = toAbsoluteSeoUrl(rawImage, bundle.siteUrl) || toAbsoluteSeoUrl(bundle.ogImageUrl, bundle.siteUrl);
    const absoluteCanonical = toAbsoluteSeoUrl(canonicalPath, bundle.siteUrl) || canonicalPath;

    const indexable =
      !isNonProductionEnvironment() &&
      !forceNoIndex &&
      !isPrivateOrSensitiveRoute(canonicalPath) &&
      (pageOverride ? pageOverride.indexable !== false : true);

    return {
      title: useAbsoluteTitle ? { absolute: formattedTitle } : formattedTitle,
      description,
      alternates: indexable || canonicalEvenIfNoIndex
        ? { canonical: absoluteCanonical }
        : undefined,
      robots: indexable
        ? { index: true, follow: true }
        : { index: false, follow: allowFollowOnNoIndex && !isPrivateOrSensitiveRoute(canonicalPath) && !isNonProductionEnvironment() },
      openGraph: {
        title: ogTitle,
        description: ogDescription,
        url: absoluteCanonical,
        siteName: bundle.siteName,
        type: ogType,
        ...(absoluteImage
          ? {
              images: [
                {
                  url: absoluteImage,
                  width: 1200,
                  height: 630,
                  alt: ogTitle,
                },
              ],
            }
          : {}),
      },
      twitter: {
        card: bundle.twitterCardType,
        title: ogTitle,
        description: ogDescription,
        ...(absoluteImage ? { images: [absoluteImage] } : {}),
      },
    };
  }

  async resolveRootLayoutMetadata(brandingFaviconUrl: string): Promise<Metadata> {
    const bundle = await this.getPublishedBundle();
    const absoluteImage = toAbsoluteSeoUrl(bundle.ogImageUrl, bundle.siteUrl);
    return {
      metadataBase: new URL(bundle.siteUrl),
      title: {
        default: bundle.defaultMetaTitle,
        template: bundle.titleTemplate.includes("%s") ? bundle.titleTemplate : `%s | ${bundle.siteName}`,
      },
      description: bundle.defaultMetaDescription,
      icons: { icon: brandingFaviconUrl },
      ...(isNonProductionEnvironment() ? { robots: { index: false, follow: false } } : {}),
      ...(bundle.googleSiteVerification
        ? { verification: { google: bundle.googleSiteVerification } }
        : {}),
      openGraph: {
        type: "website",
        siteName: bundle.siteName,
        title: bundle.socialTitle || bundle.defaultMetaTitle,
        description: bundle.socialDescription || bundle.defaultMetaDescription,
        ...(absoluteImage ? { images: [{ url: absoluteImage, width: 1200, height: 630, alt: bundle.siteName }] } : {}),
      },
      twitter: {
        card: bundle.twitterCardType,
        title: bundle.socialTitle || bundle.defaultMetaTitle,
        description: bundle.socialDescription || bundle.defaultMetaDescription,
        ...(absoluteImage ? { images: [absoluteImage] } : {}),
      },
    };
  }

  async resolveStaticPublicRouteMetadata(routePath: string): Promise<Metadata> {
    const normalized = normalizeSeoRoutePath(routePath);
    const [bundle, descriptor] = await Promise.all([
      this.getPublishedBundle(),
      Promise.resolve(PUBLIC_SEO_ROUTES.find((r) => r.path === normalized)),
    ]);

    const pageOverride = bundle.pageOverrides[normalized] ?? null;
    const generatedTitle = descriptor
      ? normalized === "/"
        ? bundle.defaultMetaTitle
        : descriptor.defaultTitle
      : bundle.defaultMetaTitle;
    const generatedDescription = descriptor
      ? normalized === "/"
        ? bundle.defaultMetaDescription
        : descriptor.defaultDescription
      : bundle.defaultMetaDescription;

    return this.buildMetadataObject({
      bundle,
      canonicalPath: normalized,
      pageOverride,
      generatedTitle,
      generatedDescription,
      generatedOgTitle: pageOverride?.ogTitle || (normalized === "/" ? bundle.socialTitle : undefined),
      generatedOgDescription: pageOverride?.ogDescription || (normalized === "/" ? bundle.socialDescription : undefined),
      useAbsoluteTitle: true,
    });
  }

  /**
   * Canonical SEO resolver for all Information, Help Center, Hosting Resources,
   * Policy, Company, Program, Editorial, and Puck-rendered pages.
   * Precedence: /admin/cms/seo published override -> Puck PageSettings -> doc/category defaults -> global defaults.
   */
  async resolveInformationPageMetadata(params: {
    canonicalPath: string;
    title?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    ogType?: "website" | "article";
    pageSettings?: {
      effectiveSeoTitle?: string | null;
      effectivePublicTitle?: string | null;
      effectiveMetaDescription?: string | null;
      effectiveOgTitle?: string | null;
      effectiveOgDescription?: string | null;
      effectiveSlug?: string | null;
      canonicalUrl?: string | null;
      ogUrl?: string | null;
      twitterCard?: string | null;
      robotsIndex?: boolean | null;
      robotsFollow?: boolean | null;
      searchVisibility?: boolean | null;
      noindex?: boolean | null;
      nofollow?: boolean | null;
      localizedSlugs?: Record<string, string> | null;
    } | null;
    forceNoIndex?: boolean;
  }): Promise<Metadata> {
    const bundle = await this.getPublishedBundle();
    const normalizedPath = normalizeSeoRoutePath(params.canonicalPath);
    const pageOverride = bundle.pageOverrides[normalizedPath] ?? null;
    const ps = params.pageSettings;

    const psNoIndex = ps
      ? ps.robotsIndex === false || ps.searchVisibility === false || ps.noindex === true
      : false;
    const psNoFollow = ps
      ? ps.robotsFollow === false || ps.nofollow === true
      : false;

    const routeNoSlash = normalizedPath.replace(/^\/+/, "");
    const effectiveSlug = ps?.effectiveSlug?.trim();
    const resolvedPath =
      effectiveSlug && !effectiveSlug.includes("/") && routeNoSlash.includes("/")
        ? `/${routeNoSlash.slice(0, routeNoSlash.lastIndexOf("/"))}/${effectiveSlug}`
        : effectiveSlug
        ? `/${effectiveSlug.replace(/^\/+/, "")}`
        : normalizedPath;

    const generatedTitle =
      sanitizeSeoText(ps?.effectiveSeoTitle) ||
      sanitizeSeoText(ps?.effectivePublicTitle) ||
      sanitizeSeoText(params.title) ||
      bundle.defaultMetaTitle;
    const generatedDescription =
      sanitizeSeoText(ps?.effectiveMetaDescription) ||
      sanitizeSeoText(params.description) ||
      bundle.defaultMetaDescription;

    const baseMeta = this.buildMetadataObject({
      bundle,
      canonicalPath: resolvedPath,
      pageOverride,
      generatedTitle,
      generatedDescription,
      generatedOgTitle: ps?.effectiveOgTitle || undefined,
      generatedOgDescription: ps?.effectiveOgDescription || undefined,
      generatedImageUrl: params.imageUrl || null,
      forceNoIndex: params.forceNoIndex || psNoIndex,
      allowFollowOnNoIndex: !psNoFollow,
      useAbsoluteTitle: true,
      ogType: params.ogType ?? "website",
    });

    // Honor explicit PageSettings canonical URL & hreflang when no /admin/cms/seo override replaced it.
    const absoluteCanonical =
      ps?.canonicalUrl && !pageOverride
        ? toAbsoluteSeoUrl(ps.canonicalUrl, bundle.siteUrl) || baseMeta.alternates?.canonical
        : baseMeta.alternates?.canonical;
    const languages = ps?.localizedSlugs
      ? Object.fromEntries(
          Object.entries(ps.localizedSlugs).map(([locale, slug]) => [
            locale,
            `${bundle.siteUrl}/${slug.replace(/^\/+/, "")}`,
          ]),
        )
      : undefined;

    return {
      ...baseMeta,
      alternates: {
        ...(baseMeta.alternates || {}),
        ...(absoluteCanonical ? { canonical: absoluteCanonical } : {}),
        ...(languages ? { languages } : {}),
      },
      ...(ps?.twitterCard === "SUMMARY"
        ? { twitter: { ...baseMeta.twitter, card: "summary" } }
        : {}),
      ...(ps?.ogUrl && !pageOverride
        ? { openGraph: { ...baseMeta.openGraph, url: ps.ogUrl } }
        : {}),
    };
  }

  async resolveStaticCmsPageMetadata(params: {
    slug: string;
    item?: {
      title: string;
      slug: string | null;
      payload: StaticPagePayload;
    } | null;
  }): Promise<Metadata> {
    const bundle = await this.getPublishedBundle();
    const cleanSlug = params.slug.toLowerCase().replace(/^\/+/, "");
    const path = normalizeSeoRoutePath(`/${cleanSlug}`);
    if (!params.item) {
      return this.buildMetadataObject({
        bundle,
        canonicalPath: path,
        generatedTitle: "Page Not Found",
        generatedDescription: bundle.defaultMetaDescription,
        forceNoIndex: true,
        useAbsoluteTitle: true,
      });
    }

    const pageOverride = bundle.pageOverrides[path] ?? null;
    return this.buildMetadataObject({
      bundle,
      canonicalPath: path,
      pageOverride,
      generatedTitle: params.item.payload.metaTitle || params.item.title,
      generatedDescription: params.item.payload.metaDescription || params.item.payload.heroSubtitle || bundle.defaultMetaDescription,
      useAbsoluteTitle: true,
    });
  }

  async resolveListingMetadata(
    listing: {
      id: string;
      customSlug?: string | null;
      title: string;
      description?: string | null;
      propertyType?: string | null;
      listingType?: string | null;
      hostingType?: string | null;
      city?: string | null;
      country?: string | null;
      photos?: string[] | null;
    },
    options: { isPhotosPage?: boolean } = {},
  ): Promise<Metadata> {
    const [bundle, listingOverride] = await Promise.all([
      this.getPublishedBundle(),
      this.getListingSeoOverride(listing.id),
    ]);

    const locationParts = [listing.city, listing.country].filter((v): v is string => Boolean(v?.trim()));
    const locationStr = locationParts.join(", ");
    const categoryStr = listing.propertyType || listing.listingType
      ? formatListingClassificationLabel({
          propertyType: listing.propertyType,
          listingType: listing.listingType,
        })
      : formatCategoryLabel(listing.hostingType);

    const baseGeneratedTitle = locationStr
      ? `${listing.title}${categoryStr ? ` (${categoryStr})` : ""} in ${locationStr}`
      : `${listing.title}${categoryStr ? ` — ${categoryStr}` : ""}`;

    const generatedTitle = options.isPhotosPage ? `Photo Tour — ${baseGeneratedTitle}` : baseGeneratedTitle;
    const generatedDescription = options.isPhotosPage
      ? `Explore verified room photos and highlights for ${listing.title}${locationStr ? ` in ${locationStr}` : ""} on ${bundle.siteName}.`
      : listing.description?.trim()
      ? listing.description
      : `Book ${listing.title}${categoryStr ? `, a ${categoryStr.toLowerCase()}` : ""}${locationStr ? ` in ${locationStr}` : ""} on ${bundle.siteName}. View availability, pricing, photos, and guest reviews.`;

    const primaryImage = Array.isArray(listing.photos) && listing.photos.length > 0 ? listing.photos[0] : null;
    const canonicalSlug = listing.customSlug || listing.id;
    const canonicalPath = options.isPhotosPage
      ? `/listings/${canonicalSlug}/photos`
      : `/listings/${canonicalSlug}`;

    return this.buildMetadataObject({
      bundle,
      canonicalPath,
      resourceOverride: options.isPhotosPage ? null : listingOverride,
      generatedTitle,
      generatedDescription,
      generatedImageUrl: primaryImage,
      useAbsoluteTitle: true,
    });
  }

  async resolveListingsDiscoveryMetadata(query: {
    campaignId?: string;
    destination?: string;
    city?: string;
    country?: string;
    page?: string;
    allParams?: Record<string, string | string[] | undefined>;
  }): Promise<Metadata> {
    const bundle = await this.getPublishedBundle();
    const hasNoisyFilters = query.allParams ? hasDisqualifyingSearchFilters(query.allParams) : false;
    const pageNum = parsePositivePageNumber(query.page);

    // 1. Public Active Campaign SEO (strictly respects status, lifecycle & public audience)
    if (query.campaignId?.trim()) {
      const campaignMeta = await this.resolvePublicCampaignMetadata(
        bundle,
        query.campaignId.trim(),
        { forceNoIndex: hasNoisyFilters, page: pageNum },
      );
      if (campaignMeta) return campaignMeta;
      // Expired, private, paused, or invalid campaign query falls back to non-indexable base listings
      return this.buildMetadataObject({
        bundle,
        canonicalPath: "/listings",
        pageOverride: bundle.pageOverrides["/listings"] ?? null,
        generatedTitle: "Stays & Vacation Rentals",
        generatedDescription: "Browse verified homes, villas, apartments, and vacation rentals on Homyz.",
        forceNoIndex: true,
        allowFollowOnNoIndex: true,
        canonicalEvenIfNoIndex: true,
        useAbsoluteTitle: true,
      });
    }

    // 2. Destination SEO (matches active destination + published Featured Destinations SEO override)
    const targetCity = sanitizeSeoText(query.city || query.destination);
    if (targetCity) {
      const destinationMeta = await this.resolveDestinationMetadata(
        bundle,
        targetCity,
        sanitizeSeoText(query.country),
        { forceNoIndex: hasNoisyFilters, page: pageNum },
      );
      if (destinationMeta) return destinationMeta;
    }

    // 3. Base /listings page metadata (preserves ?page=N self-canonical when clean; noindex on noisy filter params)
    const canonicalPath = pageNum > 1 && !hasNoisyFilters ? `/listings?page=${pageNum}` : "/listings";
    return this.buildMetadataObject({
      bundle,
      canonicalPath,
      pageOverride: bundle.pageOverrides["/listings"] ?? null,
      generatedTitle: "Stays & Vacation Rentals",
      generatedDescription: "Browse verified homes, villas, apartments, and vacation rentals on Homyz.",
      forceNoIndex: hasNoisyFilters,
      allowFollowOnNoIndex: true,
      canonicalEvenIfNoIndex: true,
      useAbsoluteTitle: true,
    });
  }

  private async resolvePublicCampaignMetadata(
    bundle: PublishedSeoBundle,
    campaignId: string,
    options: { forceNoIndex?: boolean; page?: number } = {},
  ): Promise<Metadata | null> {
    const campaign = await prisma.cmsContent.findUnique({
      where: { id: campaignId },
      include: { publication: { include: { version: true } } },
    });
    if (
      !campaign ||
      campaign.type !== CmsContentTypeEnum.PROMOTIONAL_CAMPAIGN ||
      campaign.status !== CmsContentStatus.PUBLISHED ||
      !campaign.publication
    ) {
      return null;
    }

    let payload: CampaignPayload;
    try {
      payload = validateCampaignPayload(campaign.publication.version.payload);
    } catch {
      return null;
    }

    const metadata =
      campaign.metadata && typeof campaign.metadata === "object" && !Array.isArray(campaign.metadata)
        ? (campaign.metadata as Record<string, unknown>)
        : {};
    const effectiveStatus = getCampaignEffectiveStatus({
      publicationState: campaign.status,
      paused: metadata.paused === true,
      schedule: payload.schedule,
    });
    if (effectiveStatus !== "ACTIVE") {
      return null;
    }

    // Only expose campaign metadata when campaign is genuinely open to the
    // general public (not gated to specific cohorts or geo-restricted visitors).
    if (payload.audience.audienceType !== "ALL" || payload.audience.visitorCountries.length > 0) {
      return null;
    }

    // Never leak coupon codes or private campaign terms into HTML meta tags
    const seo = payload.seo;
    const pageNum = options.page && options.page > 1 ? options.page : 1;
    const baseTitle = payload.publicHeading || payload.campaignName;
    const generatedTitle = pageNum > 1 ? `${baseTitle} — Page ${pageNum}` : baseTitle;
    const generatedDescription =
      payload.description ||
      payload.subtitle ||
      `Explore curated stays featured in ${baseTitle} on ${bundle.siteName}.`;
    const canonicalPath =
      pageNum > 1 && !options.forceNoIndex
        ? `/listings?campaign=${encodeURIComponent(campaign.id)}&page=${pageNum}`
        : `/listings?campaign=${encodeURIComponent(campaign.id)}`;

    return this.buildMetadataObject({
      bundle,
      canonicalPath,
      resourceOverride: seo
        ? {
            metaTitle: seo.metaTitle || "",
            metaDescription: seo.metaDescription || "",
            ogImageUrl: seo.ogImageUrl || "",
            ogImageAssetId: seo.ogImageAssetId ?? null,
          }
        : null,
      generatedTitle,
      generatedDescription,
      generatedImageUrl: payload.coverImageUrl || null,
      forceNoIndex: options.forceNoIndex,
      allowFollowOnNoIndex: true,
      canonicalEvenIfNoIndex: true,
      useAbsoluteTitle: true,
    });
  }

  private async resolveDestinationMetadata(
    bundle: PublishedSeoBundle,
    cityQuery: string,
    countryQuery?: string,
    options: { forceNoIndex?: boolean; page?: number } = {},
  ): Promise<Metadata | null> {
    const [destination, featuredConfig] = await Promise.all([
      prisma.destination.findFirst({
        where: {
          isActive: true,
          OR: [
            { cityName: { equals: cityQuery, mode: "insensitive" } },
            { slug: { equals: cityQuery.toLowerCase(), mode: "insensitive" } },
          ],
          ...(countryQuery
            ? {
                OR: [
                  { countryName: { equals: countryQuery, mode: "insensitive" } },
                  { countryCode: { equals: countryQuery.toUpperCase() } },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          cityName: true,
          countryName: true,
          countryCode: true,
          displayTitle: true,
          description: true,
          coverImageUrl: true,
        },
      }),
      getPublishedFeaturedDestinationConfig().catch(() => null),
    ]);

    const cityName = destination?.cityName || cityQuery;
    const countryName = destination?.countryName || countryQuery || "";
    const countryCode = destination?.countryCode || "";
    const locationStr = [cityName, countryName].filter(Boolean).join(", ");
    const pageNum = options.page && options.page > 1 ? options.page : 1;

    const seoKeyCandidates = [
      destination?.id,
      destination ? `${destination.countryCode.toUpperCase()}::${cityName.toLowerCase()}` : undefined,
      `${(countryQuery || "").toUpperCase()}::${cityName.toLowerCase()}`,
    ].filter((k): k is string => Boolean(k));

    let override: ResourceSeoOverride | null = null;
    if (featuredConfig?.destinationSeo) {
      for (const candidateKey of seoKeyCandidates) {
        const entry = featuredConfig.destinationSeo[candidateKey];
        if (entry && (entry.metaTitle || entry.metaDescription || entry.ogImageUrl)) {
          override = {
            metaTitle: entry.metaTitle || "",
            metaDescription: entry.metaDescription || "",
            ogImageUrl: entry.ogImageUrl || "",
            ogImageAssetId: null,
          };
          break;
        }
      }
    }

    const coverOverride = featuredConfig?.imageOverrides
      ? seoKeyCandidates.map((k) => featuredConfig.imageOverrides[k]).find(Boolean)
      : undefined;

    const baseTitle = locationStr
      ? `Vacation Rentals & Stays in ${locationStr}`
      : `Stays in ${cityName}`;
    const generatedTitle = pageNum > 1 ? `${baseTitle} — Page ${pageNum}` : baseTitle;
    const generatedDescription =
      destination?.description?.trim() ||
      `Explore verified apartments, villas, and homes to book in ${locationStr || cityName} on ${bundle.siteName}.`;

    const canonicalPath = buildDestinationCanonicalPath({
      city: cityName,
      country: countryName || undefined,
      countryCode: countryCode || undefined,
      page: !options.forceNoIndex && pageNum > 1 ? pageNum : undefined,
    });

    // If destination is unrecognized in active catalog (arbitrary location search),
    // preserve clean display metadata while keeping indexable=false.
    const unverifiedDestination = !destination;

    return this.buildMetadataObject({
      bundle,
      canonicalPath,
      resourceOverride: override,
      generatedTitle,
      generatedDescription,
      generatedImageUrl: coverOverride || destination?.coverImageUrl || null,
      forceNoIndex: options.forceNoIndex || unverifiedDestination,
      allowFollowOnNoIndex: true,
      canonicalEvenIfNoIndex: true,
      useAbsoluteTitle: true,
    });
  }
}

export const seoService = new SeoService();
