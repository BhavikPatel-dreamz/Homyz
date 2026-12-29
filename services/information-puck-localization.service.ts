import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { DEFAULT_LOCALE, normalizeSupportedLocale, type SupportedLocale } from "@/lib/i18n/config";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { selectLocalizedPuckData } from "@/lib/page-builder/localized-puck-data";

type TranslationMetadata = Record<string, unknown> & { puckDraft?: unknown };
function metadataObject(value: unknown): TranslationMetadata {
  return value && typeof value === "object" && !Array.isArray(value) ? value as TranslationMetadata : {};
}

export const informationPuckLocalizationService = {
  async getDraft(documentId: string, requestedLocale: string) {
    const locale = normalizeSupportedLocale(requestedLocale);
    const document = await prisma.informationDocument.findUnique({
      where: { id: documentId },
      include: { translations: true, pageLayout: { select: { workingData: true } }, pageSettings: { select: { availableLocales: true, defaultLocale: true } } },
    });
    if (!document?.pageLayout) {
      const { informationPageLayoutService } = await import("@/services/information-page-layout.service");
      const fallback = await informationPageLayoutService.get(documentId).catch(() => null);
      if (!fallback) return null;
      return {
        locale,
        data: fallback.data,
        isFallback: locale !== DEFAULT_LOCALE,
        version: Date.now(),
        hasTranslation: Boolean(document?.translations?.some((row) => row.locale === locale)),
        translationStatus: locale === DEFAULT_LOCALE ? "APPROVED" : "DRAFT",
        status: fallback.status,
        updatedAt: fallback.updatedAt,
      };
    }
    const defaultData = document.pageLayout.workingData as PageBuilderData;
    const translation = document.translations.find(row => row.locale === locale);
    const metadata = metadataObject(translation?.metadata);
    const translationStatus = typeof metadata.translationStatus === "string" ? metadata.translationStatus : locale === DEFAULT_LOCALE ? "APPROVED" : "DRAFT";
    const localizedValid = locale !== DEFAULT_LOCALE && isValidPageBuilderData(metadata.puckDraft);
    const selected = localizedValid
      ? { data: metadata.puckDraft as PageBuilderData, isFallback: false }
      : selectLocalizedPuckData({ defaultData, localizedData: metadata.puckDraft, locale, translationStatus });
    return { locale, ...selected, version: document.updatedAt.getTime(), hasTranslation: Boolean(translation), translationStatus };
  },

  async saveDraft(documentId: string, requestedLocale: string, data: unknown) {
    const locale: SupportedLocale = normalizeSupportedLocale(requestedLocale);
    if (!isValidPageBuilderData(data)) throw new Error("Invalid Puck page data");
    if (locale === DEFAULT_LOCALE) throw new Error("English content uses the primary Puck draft workflow");
    const current = await prisma.informationDocument.findUnique({ where: { id: documentId }, include: { translations: true } });
    if (!current) return null;
    const translation = current.translations.find(row => row.locale === locale);
    if (!translation) throw new Error(`Add the ${locale} translation before editing its Puck content`);
    const metadata = metadataObject(translation.metadata);
    const nextMetadata = { ...metadata, puckDraft: JSON.parse(JSON.stringify(data)), translationStatus: metadata.translationStatus ?? "DRAFT" } as Prisma.InputJsonValue;
    await prisma.informationDocumentTranslation.update({ where: { id: translation.id }, data: { metadata: nextMetadata } });
    return { locale, data, version: current.updatedAt.getTime(), translationStatus: metadata.translationStatus ?? "DRAFT" };
  },
};
