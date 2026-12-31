import { prisma } from "@/lib/db/prisma";
import { cookies, headers } from "next/headers";
import { DEFAULT_LOCALE, normalizeSupportedLocale } from "@/lib/i18n/config";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isCmsSource, type CmsSource } from "@/components/page-builder/types/cms-source";
import { resolvePuckCmsSources } from "@/services/information-puck-data.service";
import { pageSettingsPublicService, type EffectivePageSettings } from "@/services/page-settings-public.service";
import { extractGlobalSectionIds } from "@/lib/page-builder/reusable-utils";
import { puckReusableService, type ResolvedGlobalSection } from "@/services/puck-reusable.service";
import { selectLocalizedPuckData } from "@/lib/page-builder/localized-puck-data";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { informationDocumentHref } from "@/services/information-public.service";

export interface PublishedPuckPage {
  data: PageBuilderData;
  resolution: { mode: "public"; sources: Record<string, unknown[]> };
  globalSections: Record<string, ResolvedGlobalSection>;
  pageSettings: EffectivePageSettings | null;
  locale: import("@/lib/i18n/config").SupportedLocale;
  isFallback: boolean;
  canonicalPath: string;
  localizedPaths: Record<string, string>;
}

/** Reads a pinned published revision only. WorkingData is never exposed to public callers. */
export async function resolvePublishedPuckPage(documentId: string, requestedLocale?: string): Promise<PublishedPuckPage | null> {
  const locale = normalizeSupportedLocale(requestedLocale ?? (await headers()).get("x-homyz-locale") ?? (await cookies()).get("homyz_locale")?.value ?? DEFAULT_LOCALE);
  const layout = await prisma.informationPageLayout.findFirst({
    where: { documentId, document: locale === "en" ? { status: "PUBLISHED", approvalStatus: "APPROVED", publishedAt: { lte: new Date() } } : { status: { not: "ARCHIVED" } } },
    select: { id: true, publishedRevisionId: true, document: { select: { slug: true, kind: true, audience: true, categories: { take: 1, select: { category: { select: { slug: true } } } } } } },
  });
  if (!layout) return null;
  const revision = layout.publishedRevisionId ? await prisma.informationPageRevision.findFirst({ where: { id: layout.publishedRevisionId, layoutId: layout.id }, select: { data: true } }) : null;
  const translations = locale === "en" ? [] : await prisma.informationDocumentTranslation.findMany({ where: { documentId }, select: { locale: true, puckPublished: true, puckStatus: true } });
  const translation = translations.find((item) => item.locale === locale);
  const arabicData = translation?.puckStatus === "PUBLISHED" && isValidPageBuilderData(translation.puckPublished) ? translation.puckPublished as PageBuilderData : null;
  if (!revision && !arabicData) return null;
  const defaultData = revision?.data as PageBuilderData | undefined;
  const { data, isFallback } = arabicData
    ? { data: arabicData, isFallback: false }
    : defaultData ? selectLocalizedPuckData({ defaultData, localizedData: null, locale, translationStatus: "MISSING" }) : { data: null, isFallback: false };
  if (!data) return null;
  const collected = new Map<string, CmsSource>();
  function walk(value: unknown, depth = 0): void {
    if (depth > 20 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item) => walk(item, depth + 1)); return; }
    for (const [key, child] of Object.entries(value)) {
      if (key === "cmsSource" && isCmsSource(child) && child.mode !== "static") collected.set(JSON.stringify(child), child);
      else walk(child, depth + 1);
    }
  }
  walk(data);
  const entries = [...collected.entries()];
  const globalIds = Array.from(extractGlobalSectionIds(data.content));
  const [resolved, globalSections, pageSettings] = await Promise.all([
    resolvePuckCmsSources(entries.map(([, source]) => source), { mode: "public", locale, currentDocumentId: documentId }),
    puckReusableService.batchResolveGlobalSections(globalIds, { mode: "public", locale }),
    pageSettingsPublicService.getForPuckData(documentId, data, locale),
  ]);

  const canonicalPath = documentId === "homepage" ? "/" : informationDocumentHref(layout.document) ?? `/${layout.document.slug}`;
  const localizedSlug = pageSettings?.localizedSlugs[locale];
  const localizedPaths = Object.fromEntries(translations
    .filter((item) => item.puckStatus === "PUBLISHED" && isValidPageBuilderData(item.puckPublished))
    .map((item) => [item.locale, `/${item.locale}${canonicalPath === "/" ? "" : pageSettings?.localizedSlugs[item.locale] ? canonicalPath.replace(/[^/]+$/, pageSettings.localizedSlugs[item.locale]) : canonicalPath}`]));
  const root = data.root.props;
  return {
    data,
    resolution: { mode: "public" as const, sources: Object.fromEntries(entries.map(([key], index) => [key, resolved[index]?.items ?? []])) },
    globalSections,
    pageSettings: pageSettings ? {
      ...pageSettings, effectiveLocale: isFallback ? "en" : locale, isFallback,
      effectiveSeoTitle: locale !== "en" && !isFallback ? root?.seoTitle ?? root?.title ?? null : pageSettings.effectiveSeoTitle,
      effectiveMetaDescription: locale !== "en" && !isFallback ? root?.metaDescription ?? root?.description ?? null : pageSettings.effectiveMetaDescription,
      effectiveOgTitle: locale !== "en" && !isFallback ? root?.ogTitle ?? root?.title ?? null : pageSettings.effectiveOgTitle,
      effectiveOgDescription: locale !== "en" && !isFallback ? root?.ogDescription ?? root?.description ?? null : pageSettings.effectiveOgDescription,
    } : null,
    locale,
    isFallback,
    canonicalPath,
    localizedPaths,
  };
}
