import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { SUPPORTED_LOCALES } from "@/lib/i18n/config";

const ALLOWED_LOCALES: readonly string[] = SUPPORTED_LOCALES.map((l) => l.code);

function assertValidLocales(locales: string[]): void {
  for (const locale of locales) {
    if (!ALLOWED_LOCALES.includes(locale)) {
      throw AppError.validation(`Unsupported locale: ${locale}`);
    }
  }
}

function assertValidSlug(slug: string | null | undefined): void {
  if (!slug) return;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw AppError.validation("Slug must contain only lowercase letters, numbers, and hyphens");
  }
  if (slug.length > 200) {
    throw AppError.validation("Slug must not exceed 200 characters");
  }
}

function assertValidUrl(url: string | null | undefined, fieldName: string): void {
  if (!url) return;
  if (!/^https?:\/\//i.test(url)) {
    throw AppError.validation(`${fieldName} must be a valid HTTP/HTTPS URL`);
  }
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

type PageSettingsInput = {
  internalName?: string | null;
  publicTitle?: string | null;
  slug?: string | null;
  description?: string | null;
  pageType?: "LANDING" | "ARTICLE" | "POLICY" | "CATEGORY" | "HELP_CENTER" | "HOSTING_RESOURCES" | "CUSTOM";
  parentDocumentId?: string | null;
  categoryId?: string | null;
  featuredMediaAssetId?: string | null;
  statusDisplay?: string | null;
  seoTitle?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  searchVisibility?: boolean;
  breadcrumbTitle?: string | null;
  structuredData?: unknown;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImageAssetId?: string | null;
  ogUrl?: string | null;
  twitterCard?: "SUMMARY" | "SUMMARY_LARGE_IMAGE" | "APP" | "PLAYER";
  twitterSite?: string | null;
  twitterCreator?: string | null;
  headerVisible?: boolean;
  footerVisible?: boolean;
  breadcrumbVisible?: boolean;
  contentWidth?: "NARROW" | "STANDARD" | "WIDE" | "FULL";
  fullWidthLayout?: boolean;
  pageBackground?: string | null;
  sectionSpacing?: "COMPACT" | "COMFORTABLE" | "SPACIOUS";
  themeSettings?: unknown;
  defaultLocale?: string;
  availableLocales?: string[];
  localizedSlugs?: Record<string, string>;
  customCss?: string | null;
  customHeadScripts?: string | null;
  customBodyScripts?: string | null;
  sitemapEnabled?: boolean;
  sitemapPriority?: number;
  sitemapChangeFreq?: "ALWAYS" | "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "NEVER";
  noindex?: boolean;
  nofollow?: boolean;
};

export const pageSettingsService = {
  async get(documentId: string) {
    const settings = await prisma.pageSettings.findUnique({
      where: { documentId },
      include: {
        document: {
          select: {
            slug: true,
            status: true,
            approvalStatus: true,
            translations: { where: { locale: "en" }, select: { title: true } },
          },
        },
      },
    });
    if (!settings) {
      return null;
    }
    return {
      ...settings,
      availableLocales: settings.availableLocales ?? ["en"],
      localizedSlugs: (settings.localizedSlugs as Record<string, string> | null) ?? {},
      themeSettings: settings.themeSettings as Record<string, unknown> | null,
      structuredData: settings.structuredData as Record<string, unknown> | null,
    };
  },

  async upsert(actorId: string, documentId: string, input: PageSettingsInput) {
    assertValidSlug(input.slug);
    assertValidUrl(input.canonicalUrl, "Canonical URL");
    assertValidUrl(input.ogUrl, "Open Graph URL");
    if (input.availableLocales) {
      assertValidLocales(input.availableLocales);
      if (!input.availableLocales.includes(input.defaultLocale ?? "en")) {
        throw AppError.validation("Default locale must be included in available locales");
      }
    }
    if (input.localizedSlugs) {
      for (const [locale, slug] of Object.entries(input.localizedSlugs)) {
        if (!ALLOWED_LOCALES.includes(locale)) {
          throw AppError.validation(`Unsupported locale in localized slugs: ${locale}`);
        }
        assertValidSlug(slug);
      }
    }
    if (input.sitemapPriority !== undefined && (input.sitemapPriority < 0 || input.sitemapPriority > 1)) {
      throw AppError.validation("Sitemap priority must be between 0 and 1");
    }

    const existing = await prisma.pageSettings.findUnique({ where: { documentId } });

    if (input.slug && input.slug !== existing?.slug) {
      const conflict = await prisma.pageSettings.findFirst({
        where: { slug: input.slug, NOT: { documentId } },
      });
      if (conflict) {
        throw AppError.validation(`Slug "${input.slug}" is already in use`);
      }
    }

    const data = {
      internalName: input.internalName ?? null,
      publicTitle: input.publicTitle ?? null,
      slug: input.slug ?? null,
      description: input.description ?? null,
      pageType: input.pageType ?? "LANDING",
      parentDocumentId: input.parentDocumentId ?? null,
      categoryId: input.categoryId ?? null,
      featuredMediaAssetId: input.featuredMediaAssetId ?? null,
      statusDisplay: input.statusDisplay ?? null,
      seoTitle: input.seoTitle ?? null,
      metaDescription: input.metaDescription ?? null,
      canonicalUrl: input.canonicalUrl ?? null,
      robotsIndex: input.robotsIndex ?? true,
      robotsFollow: input.robotsFollow ?? true,
      searchVisibility: input.searchVisibility ?? true,
      breadcrumbTitle: input.breadcrumbTitle ?? null,
      structuredData: input.structuredData !== undefined ? toJson(input.structuredData) : undefined,
      ogTitle: input.ogTitle ?? null,
      ogDescription: input.ogDescription ?? null,
      ogImageAssetId: input.ogImageAssetId ?? null,
      ogUrl: input.ogUrl ?? null,
      twitterCard: input.twitterCard ?? "SUMMARY_LARGE_IMAGE",
      twitterSite: input.twitterSite ?? null,
      twitterCreator: input.twitterCreator ?? null,
      headerVisible: input.headerVisible ?? true,
      footerVisible: input.footerVisible ?? true,
      breadcrumbVisible: input.breadcrumbVisible ?? true,
      contentWidth: input.contentWidth ?? "WIDE",
      fullWidthLayout: input.fullWidthLayout ?? false,
      pageBackground: input.pageBackground ?? null,
      sectionSpacing: input.sectionSpacing ?? "COMFORTABLE",
      themeSettings: input.themeSettings !== undefined ? toJson(input.themeSettings) : undefined,
      defaultLocale: input.defaultLocale ?? "en",
      availableLocales: input.availableLocales ?? ["en"],
      localizedSlugs: input.localizedSlugs !== undefined ? toJson(input.localizedSlugs) : undefined,
      customCss: input.customCss ?? null,
      customHeadScripts: input.customHeadScripts ?? null,
      customBodyScripts: input.customBodyScripts ?? null,
      sitemapEnabled: input.sitemapEnabled ?? true,
      sitemapPriority: input.sitemapPriority ?? 0.5,
      sitemapChangeFreq: input.sitemapChangeFreq ?? "WEEKLY",
      noindex: input.noindex ?? false,
      nofollow: input.nofollow ?? false,
      updatedById: actorId,
    };

    if (existing) {
      return prisma.pageSettings.update({
        where: { documentId },
        data,
      });
    }

    return prisma.pageSettings.create({
      data: {
        documentId,
        createdById: actorId,
        ...data,
      },
    });
  },

  async delete(documentId: string) {
    return prisma.pageSettings.delete({ where: { documentId } });
  },

  async listAvailableLocales(): Promise<string[]> {
    return [...ALLOWED_LOCALES];
  },

  async getEffectiveSettings(documentId: string, locale: string) {
    const settings = await this.get(documentId);
    if (!settings) return null;

    const normalizedLocale = locale.toLowerCase();
    const supportedLocale = ALLOWED_LOCALES.find((l) => l.toLowerCase() === normalizedLocale) ?? "en";

    const localizedTitle = settings.localizedSlugs?.[supportedLocale] ? settings.publicTitle : settings.publicTitle;
    const localizedSlug = settings.localizedSlugs?.[supportedLocale] ?? settings.slug;
    const localizedSeoTitle = settings.seoTitle;
    const localizedMetaDescription = settings.metaDescription;
    const localizedOgTitle = settings.ogTitle;
    const localizedOgDescription = settings.ogDescription;

    return {
      ...settings,
      effectiveLocale: supportedLocale,
      effectivePublicTitle: localizedTitle,
      effectiveSlug: localizedSlug,
      effectiveSeoTitle: localizedSeoTitle,
      effectiveMetaDescription: localizedMetaDescription,
      effectiveOgTitle: localizedOgTitle,
      effectiveOgDescription: localizedOgDescription,
      isFallback: supportedLocale !== settings.defaultLocale && !settings.availableLocales.includes(supportedLocale),
    };
  },
};
