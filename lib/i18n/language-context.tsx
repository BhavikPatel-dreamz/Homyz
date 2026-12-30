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

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>(DEFAULT_LOCALE);
  const [selectedLangLabel, setSelectedLangLabel] = useState<string>("English (US)");

  const applyLanguage = useCallback((langInput: SupportedLanguage | string) => {
    const normalized = langInput.trim().toLowerCase();
    const match = SUPPORTED_LOCALES.find((entry) =>
      entry.code === normalized || entry.label.toLowerCase() === normalized || entry.nativeLabel.toLowerCase() === normalized,
    );
    const code: SupportedLanguage = match?.code ?? DEFAULT_LOCALE;
    const label = langInput === "English (UK)" ? "English (UK)" : match?.label ?? "English (US)";

    setLanguageState(code);
    setSelectedLangLabel(label);
    if (typeof window !== "undefined") {
      const currentCookieLocale = document.cookie.match(/(?:^|; )homyz_locale=([^;]*)/)?.[1];
      localStorage.setItem("homyz_selected_language", label);
      document.cookie = `homyz_locale=${code}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = code;
      // Keep website layout LTR to prevent full site flipping on RTL languages
      document.documentElement.dir = "ltr";
      if (currentCookieLocale !== code) window.location.reload();
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      document.documentElement.dir = "ltr";
      const saved = localStorage.getItem("homyz_selected_language");
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        applyLanguage(saved);
      }
    }
  }, [applyLanguage]);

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
      selectedLangLabel: "English (US)",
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
