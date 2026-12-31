import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { DEFAULT_LOCALE, normalizeSupportedLocale, type SupportedLocale } from "@/lib/i18n/config";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { selectLocalizedPuckData } from "@/lib/page-builder/localized-puck-data";
import { generateLocalizedPuckDraft } from "@/services/puck-translation-generation.service";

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
        hasTranslation: false,
        translationStatus: locale === DEFAULT_LOCALE ? fallback.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT" : "MISSING",
        status: fallback.status,
        updatedAt: fallback.updatedAt,
      };
    }
    const defaultData = document.pageLayout.workingData as PageBuilderData;
    const translation = document.translations.find(row => row.locale === locale);
    const metadata = metadataObject(translation?.metadata);
    const translationStatus = locale === DEFAULT_LOCALE ? document.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT" : translation?.puckStatus ?? "MISSING";
    const localized = translation?.puckDraft ?? metadata.puckDraft;
    const localizedValid = locale !== DEFAULT_LOCALE && isValidPageBuilderData(localized);
    const selected = localizedValid
      ? { data: localized as PageBuilderData, isFallback: false }
      : selectLocalizedPuckData({ defaultData, localizedData: localized, locale, translationStatus });
    return { locale, ...selected, version: translation?.puckDraftUpdatedAt?.getTime() ?? document.updatedAt.getTime(), hasTranslation: localizedValid, translationStatus, status: document.status };
  },

  async saveDraft(documentId: string, requestedLocale: string, data: unknown, actorId: string) {
    const locale: SupportedLocale = normalizeSupportedLocale(requestedLocale);
    if (!isValidPageBuilderData(data)) throw new Error("Invalid Puck page data");
    if (locale === DEFAULT_LOCALE) throw new Error("English content uses the primary Puck draft workflow");
    await this.ensureLayout(documentId, actorId);
    const current = await prisma.informationDocument.findUnique({ where: { id: documentId }, include: { translations: true, pageLayout: { select: { workingData: true } } } });
    if (!current) return null;
    const translation = current.translations.find(row => row.locale === locale);
    if (!translation?.puckDraft && JSON.stringify(current.pageLayout?.workingData) === JSON.stringify(data)) {
      throw new Error(`${locale} draft still matches the English source. Translate or edit it before saving.`);
    }
    const title = data.root.props?.title?.trim() || translation?.title || current.slug;
    const update = {
      title,
      metaTitle: typeof data.root.props?.seoTitle === "string" ? data.root.props.seoTitle : translation?.metaTitle,
      metaDescription: data.root.props?.description ?? translation?.metaDescription,
      puckDraft: data as Prisma.InputJsonValue,
      puckDraftUpdatedAt: new Date(),
      puckStatus: translation?.puckPublished ? "PUBLISHED" : "DRAFT",
    };
    const saved = await prisma.informationDocumentTranslation.upsert({
      where: { documentId_locale: { documentId, locale } },
      create: { documentId, locale, ...update },
      update,
    });
    return { locale, data, version: saved.puckDraftUpdatedAt?.getTime(), translationStatus: saved.puckStatus };
  },

  async ensureLayout(documentId: string, actorId: string) {
    const { informationPageLayoutService } = await import("@/services/information-page-layout.service");
    const source = await informationPageLayoutService.get(documentId);
    if (source.version === 0) {
      await informationPageLayoutService.save(actorId, documentId, { version: 0, data: source.data, checkpoint: true });
    }
    return informationPageLayoutService.get(documentId);
  },

  async generateTranslation(documentId: string, requestedLocale: string, actorId: string) {
    const locale = normalizeSupportedLocale(requestedLocale);
    if (locale === DEFAULT_LOCALE) throw new Error("English is the source language");
    const layout = await this.ensureLayout(documentId, actorId);
    const existing = await prisma.informationDocumentTranslation.findUnique({ where: { documentId_locale: { documentId, locale } } });
    if (existing?.puckDraft || isValidPageBuilderData(metadataObject(existing?.metadata).puckDraft)) {
      throw new Error(`A ${locale} draft already exists. Edit or discard it before generating another translation.`);
    }
    const data = await generateLocalizedPuckDraft(layout.data, locale);
    const saved = await this.saveDraft(documentId, locale, data, actorId);
    return { ...saved, translationStatus: "DRAFT" };
  },

  async transitionTranslation(documentId: string, requestedLocale: string, action: "submit_review" | "request_changes" | "publish" | "unpublish") {
    const locale = normalizeSupportedLocale(requestedLocale);
    if (locale === DEFAULT_LOCALE) throw new Error("English uses the primary page workflow");
    const row = await prisma.informationDocumentTranslation.findUnique({ where: { documentId_locale: { documentId, locale } } });
    if (!row) throw new Error(`${locale} translation is missing`);
    if (action === "submit_review") {
      if (!isValidPageBuilderData(row.puckDraft)) throw new Error(`Save a complete ${locale} draft first`);
      if (row.puckStatus !== "DRAFT" && row.puckStatus !== "PUBLISHED") throw new Error(`${locale} draft is not ready for review`);
      return prisma.informationDocumentTranslation.update({ where: { id: row.id }, data: { puckStatus: "NEEDS_REVIEW" } });
    }
    if (action === "request_changes") {
      if (row.puckStatus !== "NEEDS_REVIEW") throw new Error(`${locale} translation is not in review`);
      return prisma.informationDocumentTranslation.update({ where: { id: row.id }, data: { puckStatus: "DRAFT" } });
    }
    if (action === "publish") {
      if (row.puckStatus !== "NEEDS_REVIEW" || !isValidPageBuilderData(row.puckDraft)) throw new Error(`Review a complete ${locale} draft before publishing`);
      return prisma.informationDocumentTranslation.update({ where: { id: row.id }, data: { puckPublished: row.puckDraft as Prisma.InputJsonValue, puckPublishedAt: new Date(), puckStatus: "PUBLISHED" } });
    }
    if (!row.puckPublished) throw new Error(`${locale} translation is not published`);
    return prisma.informationDocumentTranslation.update({ where: { id: row.id }, data: { puckPublished: Prisma.DbNull, puckPublishedAt: null, puckStatus: row.puckDraft ? "DRAFT" : "MISSING" } });
  },
};
