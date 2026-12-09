"use client";

import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  DEFAULT_FOOTER_CONFIG,
  applyFooterLocale,
  type FooterConfigPayload,
} from "@/lib/cms/footer-config";
import { useLanguage } from "@/lib/i18n/language-context";

interface FooterContextValue {
  footerConfig: FooterConfigPayload;
  loading: boolean;
  setLiveFooterConfig: (next: FooterConfigPayload, locale?: string) => void;
  refreshFooter: (locale?: string) => Promise<void>;
}

const FooterContext = createContext<FooterContextValue | undefined>(undefined);

export function FooterProvider({
  initialFooter,
  children,
}: {
  initialFooter?: FooterConfigPayload | null;
  children: ReactNode;
}) {
  const { language } = useLanguage();
  const normalizedLocale = (language || "en").toLowerCase();
  const seeded = initialFooter ?? DEFAULT_FOOTER_CONFIG;

  const [localeConfigs, setLocaleConfigs] = useState<Record<string, FooterConfigPayload>>(() => {
    const initialMap: Record<string, FooterConfigPayload> = {};
    if (initialFooter) initialMap.en = initialFooter;
    return initialMap;
  });
  const [loading, setLoading] = useState(false);

  const footerConfig =
    localeConfigs[normalizedLocale] ??
    applyFooterLocale(localeConfigs.en ?? seeded, normalizedLocale);

  const setLiveFooterConfig = (next: FooterConfigPayload, targetLocale = "en") => {
    const norm = targetLocale.toLowerCase();
    setLocaleConfigs((prev) => ({ ...prev, [norm]: next }));
  };

  const refreshFooter = async (targetLocale?: string) => {
    const loc = (targetLocale || normalizedLocale || "en").toLowerCase();
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/cms/footer?locale=${encodeURIComponent(loc)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const data = (json.data || json) as FooterConfigPayload;
        if (data && Array.isArray(data.columns)) {
          setLocaleConfigs((prev) => ({ ...prev, [loc]: data }));
        }
      }
    } catch (err) {
      console.warn("[FooterProvider] Failed to refresh footer config:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (localeConfigs[normalizedLocale]) {
      return;
    }

    let cancelled = false;
    async function loadLocale() {
      try {
        const res = await fetch(`/api/v1/cms/footer?locale=${encodeURIComponent(normalizedLocale)}`);
        if (!res.ok) return;
        const json = await res.json();
        const data = (json.data || json) as FooterConfigPayload;
        if (!cancelled && data && Array.isArray(data.columns)) {
          setLocaleConfigs((prev) => ({ ...prev, [normalizedLocale]: data }));
        }
      } catch (err) {
        console.warn("[FooterProvider] Falling back to last valid footer config:", err);
      }
    }

    loadLocale();
    return () => {
      cancelled = true;
    };
  }, [normalizedLocale, localeConfigs]);

  return (
    <FooterContext.Provider
      value={{
        footerConfig,
        loading,
        setLiveFooterConfig,
        refreshFooter,
      }}
    >
      {children}
    </FooterContext.Provider>
  );
}

export function useFooter(): FooterContextValue {
  const ctx = useContext(FooterContext);
  if (!ctx) {
    return {
      footerConfig: DEFAULT_FOOTER_CONFIG,
      loading: false,
      setLiveFooterConfig: () => {},
      refreshFooter: async () => {},
    };
  }
  return ctx;
}
