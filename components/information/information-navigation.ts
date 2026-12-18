"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";

export type InformationNavigationPlacementKey =
  | "FOOTER"
  | "GUEST_NAVIGATION"
  | "HOST_NAVIGATION"
  | "HELP_CENTER"
  | "HOSTING_RESOURCES"
  | "POLICY_CENTER"
  | "SUPPORT";

export type InformationNavigationLink = {
  id: string;
  label: string;
  href: string;
  audience: "PUBLIC" | "GUEST" | "HOST";
  /** Locale of the stored label; useful when an Arabic request falls back to English. */
  locale?: string;
};

/**
 * Navigation is read from the public published-only endpoint. The endpoint
 * verifies both the assignment and its target, so draft/admin-review records
 * can never appear in a public header, footer, or host drawer.
 */
export function useInformationNavigation(
  placement: InformationNavigationPlacementKey,
  audience?: "GUEST" | "HOST",
  localeOverride?: string,
  preview = false,
) {
  const { language } = useLanguage();
  const activeLocale = localeOverride || language;
  const [items, setItems] = useState<InformationNavigationLink[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ placement, locale: activeLocale });
    if (audience) params.set("audience", audience);
    const endpoint = preview ? `/api/v1/admin/information/navigation-preview?${params.toString()}` : `/api/v1/information/navigation?${params.toString()}`;
    void fetch(endpoint, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return [];
        const json = await response.json();
        return Array.isArray(json?.data) ? json.data : [];
      })
      .then((data: InformationNavigationLink[]) => setItems(data))
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setItems([]);
      });
    return () => controller.abort();
  }, [audience, activeLocale, placement, preview]);

  return items;
}
