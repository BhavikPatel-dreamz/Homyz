"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";
import type { InformationDocumentView } from "@/services/information-public.service";
import type { InformationCard } from "@/services/information-public.service";
import type { InformationAudience } from "@/generated/prisma/enums";

/** Public reads return approved translations or the published English fallback. */
export function useLocalizedInformationDocument(initial: InformationDocumentView, reviewMode: boolean, previewLocale?: string) {
  const { language } = useLanguage();
  const locale = previewLocale || language;
  const [localized, setLocalized] = useState<{ locale: string; document: InformationDocumentView } | null>(null);

  useEffect(() => {
    if (reviewMode || locale === DEFAULT_LOCALE) return;
    const controller = new AbortController();
    void fetch(`/api/v1/information/documents/${encodeURIComponent(initial.slug)}?locale=${encodeURIComponent(locale)}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).data as InformationDocumentView : null)
      .then((item) => { if (item && !controller.signal.aborted) setLocalized({ locale, document: item }); })
      .catch(() => {});
    return () => controller.abort();
  }, [initial.slug, locale, reviewMode]);

  return reviewMode || locale === DEFAULT_LOCALE || localized?.locale !== locale ? initial : localized.document;
}

/** Refresh published landing cards after a global language change. */
export function useLocalizedInformationDiscovery(
  initialCategories: InformationCard[],
  initialArticles: InformationCard[],
  audience: InformationAudience | undefined,
  rootOnly: boolean,
  includeArticles: boolean,
  reviewMode: boolean,
  previewLocale?: string,
) {
  const { language } = useLanguage();
  const locale = previewLocale || language;
  const [localized, setLocalized] = useState<{ locale: string; categories: InformationCard[]; articles: InformationCard[] } | null>(null);

  useEffect(() => {
    if (reviewMode || locale === DEFAULT_LOCALE) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ locale, rootOnly: String(rootOnly), includeArticles: String(includeArticles) });
    if (audience) params.set("audience", audience);
    void fetch(`/api/v1/information/discovery?${params}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).data as { categories: InformationCard[]; articles: InformationCard[] } : null)
      .then((value) => { if (value && !controller.signal.aborted) setLocalized({ locale, ...value }); })
      .catch(() => {});
    return () => controller.abort();
  }, [audience, includeArticles, locale, reviewMode, rootOnly]);

  return reviewMode || locale === DEFAULT_LOCALE || localized?.locale !== locale
    ? { categories: initialCategories, articles: initialArticles }
    : { categories: localized.categories, articles: localized.articles };
}
