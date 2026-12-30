import { prisma } from "@/lib/db/prisma";
import { normalizeSupportedLocale, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import type { PageBuilderRootProps } from "@/components/page-builder/types/schema";

type ExtendedRootProps = PageBuilderRootProps & {
  internalName?: string;
  publicTitle?: string;
  slug?: string;
  pageType?: string;
  parentDocumentId?: string;
  categoryId?: string;
  featuredMediaAssetId?: string;
  statusDisplay?: string;
  seoTitle?: string;
  metaDescription?: string;
  canonicalUrl?: string;
  robotsIndex?: boolean;
  robotsFollow?: boolean;
  searchVisibility?: boolean;
  breadcrumbTitle?: string;
  structuredData?: Record<string, unknown>;
  ogTitle?: string;
  ogDescription?: string;
  ogImageAssetId?: string;
  ogUrl?: string;
  twitterCard?: string;
  twitterSite?: string;
  twitterCreator?: string;
  headerVisible?: boolean;
  footerVisible?: boolean;
  breadcrumbVisible?: boolean;
  contentWidthSetting?: string;
  fullWidthLayout?: boolean;
  pageBackground?: string;
  sectionSpacing?: string;
  themeSettings?: Record<string, unknown>;
  defaultLocale?: string;
  availableLocales?: string[];
  localizedSlugs?: Record<string, string>;
  customCss?: string;
  customHeadScripts?: string;
  customBodyScripts?: string;
  sitemapEnabled?: boolean;
  sitemapPriority?: number;
  sitemapChangeFreq?: string;
  noindex?: boolean;
  nofollow?: boolean;
};

export interface PublicPageSettings {
  // General
  internalName: string | null;
  publicTitle: string | null;
  slug: string | null;
  description: string | null;
  pageType: string;
  parentDocumentId: string | null;
  categoryId: string | null;
  featuredMediaAssetId: string | null;
  statusDisplay: string | null;
  // SEO
  seoTitle: string | null;
  metaDescription: string | null;
  canonicalUrl: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
  searchVisibility: boolean;
  breadcrumbTitle: string | null;
  structuredData: Record<string, unknown> | null;
  // Social
  ogTitle: string | null;
  ogDescription: string | null;
  ogImageAssetId: string | null;
  ogUrl: string | null;
  twitterCard: string;
  twitterSite: string | null;
  twitterCreator: string | null;
  // Layout
  headerVisible: boolean;
  footerVisible: boolean;
  breadcrumbVisible: boolean;
  contentWidth: string;
  fullWidthLayout: boolean;
  pageBackground: string | null;
  sectionSpacing: string;
  themeSettings: Record<string, unknown> | null;
  // Languages
  defaultLocale: string;
  availableLocales: string[];
  localizedSlugs: Record<string, string>;
  // Advanced
  customCss: string | null;
  customHeadScripts: string | null;
  customBodyScripts: string | null;
  sitemapEnabled: boolean;
  sitemapPriority: number;
  sitemapChangeFreq: string;
  noindex: boolean;
  nofollow: boolean;
}

export interface EffectivePageSettings extends PublicPageSettings {
  effectiveLocale: SupportedLocale;
  effectivePublicTitle: string | null;
  effectiveSlug: string | null;
  effectiveSeoTitle: string | null;
  effectiveMetaDescription: string | null;
  effectiveOgTitle: string | null;
  effectiveOgDescription: string | null;
  isFallback: boolean;
  hreflangLinks: Array<{ locale: string; href: string }>;
}

function toEffectiveSettings(
  settings: PublicPageSettings,
  requestedLocale: string,
  baseUrl: string
): EffectivePageSettings {
  const normalizedLocale = normalizeSupportedLocale(requestedLocale);
  const supportedLocale = SUPPORTED_LOCALES.find((l) => l.code === normalizedLocale)?.code ?? "en";

  const availableLocales = settings.availableLocales ?? ["en"];
  const isAvailable = availableLocales.includes(supportedLocale);
  const isFallback = !isAvailable && normalizedLocale !== "en";

  // For fallback, use English if available, otherwise use default locale
  const effectiveLocale: SupportedLocale = isAvailable
    ? supportedLocale
    : (availableLocales.includes("en") ? "en" : normalizeSupportedLocale(settings.defaultLocale));

  const localizedSlugs = settings.localizedSlugs ?? {};

  return {
    ...settings,
    effectiveLocale,
    effectivePublicTitle: settings.publicTitle,
    effectiveSlug: localizedSlugs[effectiveLocale] ?? settings.slug,
    effectiveSeoTitle: settings.seoTitle,
    effectiveMetaDescription: settings.metaDescription,
    effectiveOgTitle: settings.ogTitle,
    effectiveOgDescription: settings.ogDescription,
    isFallback,
    hreflangLinks: availableLocales.map((locale) => ({
      locale,
      href: `${baseUrl}/${locale}${localizedSlugs[locale] ? `/${localizedSlugs[locale]}` : settings.slug ? `/${settings.slug}` : ""}`,
    })),
  };
}

export const pageSettingsPublicService = {
  async getByDocumentId(documentId: string): Promise<PublicPageSettings | null> {
    const settings = await prisma.pageSettings.findUnique({
      where: { documentId },
    });
    if (!settings) return null;

    return {
      internalName: settings.internalName,
      publicTitle: settings.publicTitle,
      slug: settings.slug,
      description: settings.description,
      pageType: settings.pageType,
      parentDocumentId: settings.parentDocumentId,
      categoryId: settings.categoryId,
      featuredMediaAssetId: settings.featuredMediaAssetId,
      statusDisplay: settings.statusDisplay,
      seoTitle: settings.seoTitle,
      metaDescription: settings.metaDescription,
      canonicalUrl: settings.canonicalUrl,
      robotsIndex: settings.robotsIndex,
      robotsFollow: settings.robotsFollow,
      searchVisibility: settings.searchVisibility,
      breadcrumbTitle: settings.breadcrumbTitle,
      structuredData: (settings.structuredData as Record<string, unknown> | null) ?? null,
      ogTitle: settings.ogTitle,
      ogDescription: settings.ogDescription,
      ogImageAssetId: settings.ogImageAssetId,
      ogUrl: settings.ogUrl,
      twitterCard: settings.twitterCard,
      twitterSite: settings.twitterSite,
      twitterCreator: settings.twitterCreator,
      headerVisible: settings.headerVisible,
      footerVisible: settings.footerVisible,
      breadcrumbVisible: settings.breadcrumbVisible,
      contentWidth: settings.contentWidth,
      fullWidthLayout: settings.fullWidthLayout,
      pageBackground: settings.pageBackground,
      sectionSpacing: settings.sectionSpacing,
      themeSettings: (settings.themeSettings as Record<string, unknown> | null) ?? null,
      defaultLocale: settings.defaultLocale,
      availableLocales: settings.availableLocales ?? ["en"],
      localizedSlugs: (settings.localizedSlugs as Record<string, string> | null) ?? {},
      customCss: settings.customCss,
      customHeadScripts: settings.customHeadScripts,
      customBodyScripts: settings.customBodyScripts,
      sitemapEnabled: settings.sitemapEnabled,
      sitemapPriority: settings.sitemapPriority,
      sitemapChangeFreq: settings.sitemapChangeFreq,
      noindex: settings.noindex,
      nofollow: settings.nofollow,
    };
  },

  async getBySlug(slug: string, locale: string = "en"): Promise<EffectivePageSettings | null> {
    const settings = await prisma.pageSettings.findUnique({
      where: { slug },
      include: {
        document: {
          select: { id: true },
        },
      },
    });
    if (!settings) return null;

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com";
    const publicSettings: PublicPageSettings = {
      internalName: settings.internalName,
      publicTitle: settings.publicTitle,
      slug: settings.slug,
      description: settings.description,
      pageType: settings.pageType,
      parentDocumentId: settings.parentDocumentId,
      categoryId: settings.categoryId,
      featuredMediaAssetId: settings.featuredMediaAssetId,
      statusDisplay: settings.statusDisplay,
      seoTitle: settings.seoTitle,
      metaDescription: settings.metaDescription,
      canonicalUrl: settings.canonicalUrl,
      robotsIndex: settings.robotsIndex,
      robotsFollow: settings.robotsFollow,
      searchVisibility: settings.searchVisibility,
      breadcrumbTitle: settings.breadcrumbTitle,
      structuredData: (settings.structuredData as Record<string, unknown> | null) ?? null,
      ogTitle: settings.ogTitle,
      ogDescription: settings.ogDescription,
      ogImageAssetId: settings.ogImageAssetId,
      ogUrl: settings.ogUrl,
      twitterCard: settings.twitterCard,
      twitterSite: settings.twitterSite,
      twitterCreator: settings.twitterCreator,
      headerVisible: settings.headerVisible,
      footerVisible: settings.footerVisible,
      breadcrumbVisible: settings.breadcrumbVisible,
      contentWidth: settings.contentWidth,
      fullWidthLayout: settings.fullWidthLayout,
      pageBackground: settings.pageBackground,
      sectionSpacing: settings.sectionSpacing,
      themeSettings: (settings.themeSettings as Record<string, unknown> | null) ?? null,
      defaultLocale: settings.defaultLocale,
      availableLocales: settings.availableLocales ?? ["en"],
      localizedSlugs: (settings.localizedSlugs as Record<string, string> | null) ?? {},
      customCss: settings.customCss,
      customHeadScripts: settings.customHeadScripts,
      customBodyScripts: settings.customBodyScripts,
      sitemapEnabled: settings.sitemapEnabled,
      sitemapPriority: settings.sitemapPriority,
      sitemapChangeFreq: settings.sitemapChangeFreq,
      noindex: settings.noindex,
      nofollow: settings.nofollow,
    };

    return toEffectiveSettings(publicSettings, locale, baseUrl);
  },

  async getForPuckData(documentId: string, puckData: PageBuilderData, locale: string = "en"): Promise<EffectivePageSettings | null> {
    const settings = await this.getByDocumentId(documentId);
    if (!settings) {
      // Fallback to root props in puck data
      const rootProps = puckData.root.props as ExtendedRootProps;
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com";
      const fallbackSettings: PublicPageSettings = {
        internalName: rootProps.internalName ?? null,
        publicTitle: rootProps.publicTitle ?? rootProps.title,
        slug: rootProps.slug ?? null,
        description: rootProps.description,
        pageType: rootProps.pageType ?? "LANDING",
        parentDocumentId: rootProps.parentDocumentId ?? null,
        categoryId: rootProps.categoryId ?? null,
        featuredMediaAssetId: rootProps.featuredMediaAssetId ?? null,
        statusDisplay: rootProps.statusDisplay ?? null,
        seoTitle: rootProps.seoTitle ?? null,
        metaDescription: rootProps.metaDescription ?? null,
        canonicalUrl: rootProps.canonicalUrl ?? null,
        robotsIndex: rootProps.robotsIndex ?? true,
        robotsFollow: rootProps.robotsFollow ?? true,
        searchVisibility: rootProps.searchVisibility ?? true,
        breadcrumbTitle: rootProps.breadcrumbTitle ?? null,
        structuredData: rootProps.structuredData ?? null,
        ogTitle: rootProps.ogTitle ?? null,
        ogDescription: rootProps.ogDescription ?? null,
        ogImageAssetId: rootProps.ogImageAssetId ?? null,
        ogUrl: rootProps.ogUrl ?? null,
        twitterCard: rootProps.twitterCard ?? "SUMMARY_LARGE_IMAGE",
        twitterSite: rootProps.twitterSite ?? null,
        twitterCreator: rootProps.twitterCreator ?? null,
        headerVisible: rootProps.headerVisible ?? true,
        footerVisible: rootProps.footerVisible ?? true,
        breadcrumbVisible: rootProps.breadcrumbVisible ?? true,
        contentWidth: rootProps.contentWidthSetting ?? "WIDE",
        fullWidthLayout: rootProps.fullWidthLayout ?? false,
        pageBackground: rootProps.pageBackground ?? null,
        sectionSpacing: rootProps.sectionSpacing ?? "COMFORTABLE",
        themeSettings: rootProps.themeSettings ?? null,
        defaultLocale: rootProps.defaultLocale ?? "en",
        availableLocales: rootProps.availableLocales ?? ["en"],
        localizedSlugs: rootProps.localizedSlugs ?? {},
        customCss: rootProps.customCss ?? null,
        customHeadScripts: rootProps.customHeadScripts ?? null,
        customBodyScripts: rootProps.customBodyScripts ?? null,
        sitemapEnabled: rootProps.sitemapEnabled ?? true,
        sitemapPriority: rootProps.sitemapPriority ?? 0.5,
        sitemapChangeFreq: rootProps.sitemapChangeFreq ?? "WEEKLY",
        noindex: rootProps.noindex ?? false,
        nofollow: rootProps.nofollow ?? false,
      };
      return toEffectiveSettings(fallbackSettings, locale, baseUrl);
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com";
    return toEffectiveSettings(settings, locale, baseUrl);
  },
};
