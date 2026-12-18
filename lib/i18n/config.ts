/**
 * The single locale registry used by the application and information tools.
 * Adding a locale here makes it available to the language selector, admin
 * translation editor, direction handling, and locale-aware content APIs.
 */
export const SUPPORTED_LOCALES = [
  { code: "en", label: "English (US)", nativeLabel: "English", direction: "ltr" },
  { code: "es", label: "Español", nativeLabel: "Español", direction: "ltr" },
  { code: "fr", label: "Français", nativeLabel: "Français", direction: "ltr" },
  { code: "de", label: "Deutsch", nativeLabel: "Deutsch", direction: "ltr" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", direction: "ltr" },
  { code: "ar", label: "العربية", nativeLabel: "العربية", direction: "rtl" },
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]["code"];
export const DEFAULT_LOCALE: SupportedLocale = "en";

export function normalizeSupportedLocale(value: string | null | undefined): SupportedLocale {
  const normalized = (value ?? "").trim().toLowerCase().split("-")[0];
  return SUPPORTED_LOCALES.some((locale) => locale.code === normalized)
    ? normalized as SupportedLocale
    : DEFAULT_LOCALE;
}

export function localeDirection(locale: string | null | undefined): "ltr" | "rtl" {
  const match = SUPPORTED_LOCALES.find((entry) => entry.code === normalizeSupportedLocale(locale));
  return match?.direction ?? "ltr";
}

export function localeLabel(locale: string): string {
  return SUPPORTED_LOCALES.find((entry) => entry.code === normalizeSupportedLocale(locale))?.label ?? locale;
}
