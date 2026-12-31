"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";

import enMessages from "@/messages/en.json";
import esMessages from "@/messages/es.json";
import frMessages from "@/messages/fr.json";
import deMessages from "@/messages/de.json";
import hiMessages from "@/messages/hi.json";
import arMessages from "@/messages/ar.json";
import { DEFAULT_LOCALE, localeDirection, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";

export type SupportedLanguage = SupportedLocale;
export type TranslationKey = (keyof typeof enMessages) | (string & {});

export const MESSAGES: Record<SupportedLanguage, Record<string, string>> = {
  en: enMessages,
  es: esMessages,
  fr: frMessages,
  de: deMessages,
  hi: hiMessages,
  ar: arMessages,
};

interface LanguageContextType {
  language: SupportedLanguage;
  selectedLangLabel: string;
  setLanguage: (lang: SupportedLanguage | string) => void;
  t: (key: TranslationKey, valuesOrFallback?: Record<string, string | number | boolean> | string, fallback?: string) => string;
  dir: "ltr" | "rtl";
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children, initialLocale = "en" }: { children: ReactNode; initialLocale?: SupportedLocale }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(initialLocale);
  const [selectedLangLabel, setSelectedLangLabel] = useState<string>(SUPPORTED_LOCALES.find((item) => item.code === initialLocale)?.nativeLabel ?? "English");

  const applyLanguage = useCallback((langInput: SupportedLanguage | string) => {
    const normalized = langInput.trim().toLowerCase();
    const match = SUPPORTED_LOCALES.find((entry) =>
      entry.code === normalized || entry.label.toLowerCase() === normalized || entry.nativeLabel.toLowerCase() === normalized,
    );
    const code: SupportedLanguage = match?.code ?? DEFAULT_LOCALE;
    const label = match?.nativeLabel ?? "English";

    setLanguageState(code);
    setSelectedLangLabel(label);
    if (typeof window !== "undefined") {
      localStorage.setItem("homyz_selected_language", label);
      document.cookie = `homyz_locale=${code}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = code;
      document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
      const currentPath = window.location.pathname;
      const localePrefix = new RegExp(`^/(${SUPPORTED_LOCALES.map((item) => item.code).join("|")})(?=/|$)`);
      const withoutLocale = currentPath.replace(localePrefix, "") || "/";
      const targetPath = code === "en" ? withoutLocale : `/${code}${withoutLocale === "/" ? "" : withoutLocale}`;
      if (targetPath !== currentPath) {
        void fetch(`/api/v1/cms/locale-path?locale=${code}&path=${encodeURIComponent(currentPath)}`)
          .then((response) => response.ok ? response.json() : null)
          .then((payload) => {
            const href = payload?.data?.href;
            window.location.assign(`${typeof href === "string" && href.startsWith("/") ? href : targetPath}${window.location.search}${window.location.hash}`);
          })
          .catch(() => window.location.assign(`${targetPath}${window.location.search}${window.location.hash}`));
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      document.documentElement.lang = initialLocale;
      document.documentElement.dir = initialLocale === "ar" ? "rtl" : "ltr";
    }
  }, [initialLocale]);

  const messages = MESSAGES[language] || MESSAGES.en;

  const t = (
    key: TranslationKey,
    valuesOrFallback?: Record<string, string | number | boolean> | string,
    fallback?: string
  ): string => {
    let text =
      messages[key] ||
      MESSAGES.en[key] ||
      (typeof valuesOrFallback === "string" ? valuesOrFallback : fallback) ||
      key;
    if (typeof valuesOrFallback === "object" && valuesOrFallback !== null) {
      Object.entries(valuesOrFallback).forEach(([k, v]) => {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      });
    }
    return text;
  };

  const dir = localeDirection(language);

  return (
    <NextIntlClientProvider locale={language} messages={messages}>
      <LanguageContext.Provider value={{ language, selectedLangLabel, setLanguage: applyLanguage, t, dir }}>
        {children}
      </LanguageContext.Provider>
    </NextIntlClientProvider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    return {
      language: DEFAULT_LOCALE,
      selectedLangLabel: "English",
      setLanguage: () => {},
      t: (
        key: TranslationKey,
        valuesOrFallback?: Record<string, string | number | boolean> | string,
        fallback?: string
      ) => {
        let text = MESSAGES.en[key] || (typeof valuesOrFallback === "string" ? valuesOrFallback : fallback) || key;
        if (typeof valuesOrFallback === "object" && valuesOrFallback !== null) {
          Object.entries(valuesOrFallback).forEach(([k, v]) => {
            text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
          });
        }
        return text;
      },
      dir: "ltr" as const,
    };
  }
  return context;
}
