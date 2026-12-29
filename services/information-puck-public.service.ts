import { prisma } from "@/lib/db/prisma";
import { cookies } from "next/headers";
import { DEFAULT_LOCALE, normalizeSupportedLocale } from "@/lib/i18n/config";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isCmsSource, type CmsSource } from "@/components/page-builder/types/cms-source";
import { resolvePuckCmsSources } from "@/services/information-puck-data.service";
import { pageSettingsPublicService, type EffectivePageSettings } from "@/services/page-settings-public.service";
import { extractGlobalSectionIds } from "@/lib/page-builder/reusable-utils";
import { puckReusableService, type ResolvedGlobalSection } from "@/services/puck-reusable.service";
import { selectLocalizedPuckData } from "@/lib/page-builder/localized-puck-data";

export interface PublishedPuckPage {
  data: PageBuilderData;
  resolution: { mode: "public"; sources: Record<string, unknown[]> };
  globalSections: Record<string, ResolvedGlobalSection>;
  pageSettings: EffectivePageSettings | null;
}

/** Reads a pinned published revision only. WorkingData is never exposed to public callers. */
export async function resolvePublishedPuckPage(documentId: string, requestedLocale?: string): Promise<PublishedPuckPage | null> {
  const locale = normalizeSupportedLocale(requestedLocale ?? (await cookies()).get("homyz_locale")?.value ?? DEFAULT_LOCALE);
  const layout = await prisma.informationPageLayout.findFirst({
    where: { documentId, publishedRevisionId: { not: null }, document: { status: "PUBLISHED", approvalStatus: "APPROVED", publishedAt: { lte: new Date() } } },
    select: { id: true, publishedRevisionId: true },
  });
  if (!layout?.publishedRevisionId) return null;
  const revision = await prisma.informationPageRevision.findFirst({ where: { id: layout.publishedRevisionId, layoutId: layout.id }, select: { data: true, translationsSnapshot: true } });
  if (!revision) return null;
  const defaultData = revision.data as PageBuilderData;
  const snapshots = (Array.isArray(revision.translationsSnapshot) ? revision.translationsSnapshot : []) as unknown[];
  const translationSnapshot = snapshots.find((value) => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    return (value as Record<string, unknown>).locale === locale;
  }) as Record<string, unknown> | undefined;
  const translationMetadata = translationSnapshot?.metadata && typeof translationSnapshot.metadata === "object" && !Array.isArray(translationSnapshot.metadata)
    ? translationSnapshot.metadata as Record<string, unknown>
    : {};
  const currentTranslation = locale === DEFAULT_LOCALE ? null : await prisma.informationDocumentTranslation.findUnique({ where: { documentId_locale: { documentId, locale } }, select: { metadata: true } });
  const currentMetadata = currentTranslation?.metadata && typeof currentTranslation.metadata === "object" && !Array.isArray(currentTranslation.metadata)
    ? currentTranslation.metadata as Record<string, unknown>
    : {};
  const status = currentMetadata.translationStatus ?? translationMetadata.translationStatus;
  const localizedDraft = translationMetadata.puckDraft;
  const { data } = selectLocalizedPuckData({ defaultData, localizedData: localizedDraft, locale, translationStatus: status });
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

  return {
    data,
    resolution: { mode: "public" as const, sources: Object.fromEntries(entries.map(([key], index) => [key, resolved[index]?.items ?? []])) },
    globalSections,
    pageSettings,
  };
}
