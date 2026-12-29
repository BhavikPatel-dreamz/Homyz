import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { DEFAULT_LOCALE, normalizeSupportedLocale } from "@/lib/i18n/config";

export function selectLocalizedPuckData(input: { defaultData: PageBuilderData; localizedData: unknown; locale: string; translationStatus?: unknown }) {
  const locale = normalizeSupportedLocale(input.locale);
  const approved = input.translationStatus === "APPROVED" || input.translationStatus === "PUBLISHED";
  const data = locale !== DEFAULT_LOCALE && approved && isValidPageBuilderData(input.localizedData)
    ? input.localizedData as PageBuilderData
    : input.defaultData;
  return { data, isFallback: locale !== DEFAULT_LOCALE && data === input.defaultData };
}
