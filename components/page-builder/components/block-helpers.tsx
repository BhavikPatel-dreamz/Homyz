"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useState } from "react";
import {
  isSafeHref,
  type ButtonVariantToken,
  type ResponsiveVisibility,
  visibilityClasses,
} from "../types/style-tokens";

export type SlotContent = () => ReactNode;

export function safeLinkHref(href?: string | null): string {
  if (!href) return "#";
  return isSafeHref(href) ? href.trim() : "#";
}

export function BlockShell({
  visibility,
  className = "",
  style,
  children,
}: {
  visibility?: ResponsiveVisibility;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const classes = [className, visibilityClasses(visibility)].filter(Boolean).join(" ");
  return (
    <div className={classes || undefined} style={style}>
      {children}
    </div>
  );
}

export function buttonStyleFor(variant: ButtonVariantToken = "primary"): CSSProperties {
  switch (variant) {
    case "secondary":
      return {
        background: "var(--hpb-secondary, #1f1f1f)",
        color: "#ffffff",
        borderColor: "var(--hpb-secondary, #1f1f1f)",
      };
    case "outline":
      return {
        background: "transparent",
        color: "var(--hpb-primary, #157a55)",
        borderColor: "var(--hpb-primary, #157a55)",
      };
    case "ghost":
      return {
        background: "transparent",
        color: "var(--hpb-fg, #182b24)",
        borderColor: "transparent",
      };
    case "accent":
      return {
        background: "#fcdf9c",
        color: "#291e05",
        borderColor: "#f0cc75",
      };
    case "primary":
    default:
      return {
        background: "var(--hpb-primary, #157a55)",
        color: "var(--hpb-btn-fg, #ffffff)",
        borderColor: "var(--hpb-primary, #157a55)",
      };
  }
}

export function SafeButtonLink({
  label,
  href,
  variant = "primary",
  openInNewTab = false,
  fullWidth = false,
}: {
  label: string;
  href: string;
  variant?: ButtonVariantToken;
  openInNewTab?: boolean;
  fullWidth?: boolean;
}) {
  const target = openInNewTab ? "_blank" : undefined;
  const rel = openInNewTab ? "noopener noreferrer" : undefined;
  return (
    <a
      className="homyz-puck-button"
      href={safeLinkHref(href)}
      target={target}
      rel={rel}
      style={{
        ...buttonStyleFor(variant),
        width: fullWidth ? "100%" : undefined,
      }}
    >
      {label}
    </a>
  );
}

export type DynamicInfoCard = {
  id?: string;
  href?: string;
  slug: string;
  title: string;
  description: string | null;
  audience: string;
  kind?: string;
  categorySlug?: string;
};

export function cardHref(card: DynamicInfoCard): string {
  if (card.href) return safeLinkHref(card.href);
  if (card.kind === "POLICY") return `/policies/${card.slug}`;
  const base = card.audience === "HOST" ? "/hosting-resources" : "/help";
  return card.categorySlug ? `${base}/${card.categorySlug}/${card.slug}` : `${base}/${card.slug}`;
}

export function useInformationDiscoveryData({
  audience,
  rootOnly = true,
  includeArticles = true,
  enabled = true,
}: {
  audience: "ALL" | "GUEST" | "HOST";
  rootOnly?: boolean;
  includeArticles?: boolean;
  enabled?: boolean;
}) {
  const [state, setState] = useState<{
    loading: boolean;
    categories: DynamicInfoCard[];
    articles: DynamicInfoCard[];
    error: string | null;
  }>({ loading: enabled, categories: [], articles: [], error: null });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      rootOnly: String(rootOnly),
      includeArticles: String(includeArticles),
    });
    if (audience !== "ALL") params.set("audience", audience);

    fetch(`/api/v1/information/discovery?${params.toString()}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Status ${response.status}`);
        const json = await response.json();
        return json?.data as { categories?: DynamicInfoCard[]; articles?: DynamicInfoCard[] };
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          categories: Array.isArray(data?.categories) ? data.categories : [],
          articles: Array.isArray(data?.articles) ? data.articles : [],
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          categories: [],
          articles: [],
          error: error instanceof Error ? error.message : "Could not load CMS data",
        });
      });

    return () => controller.abort();
  }, [audience, rootOnly, includeArticles, enabled]);

  if (!enabled) {
    return { loading: false, categories: [], articles: [], error: null };
  }
  return state;
}

export function useInformationSearchData({
  query,
  audience,
}: {
  query: string;
  audience: "ALL" | "GUEST" | "HOST";
}) {
  const [state, setState] = useState<{
    loading: boolean;
    results: DynamicInfoCard[];
    error: string | null;
  }>({ loading: false, results: [], error: null });

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: trimmed });
      if (audience !== "ALL") params.set("audience", audience);
      setState((prev) => ({ ...prev, loading: true, error: null }));
      fetch(`/api/v1/information/search?${params.toString()}`, { signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error(`Search failed (${response.status})`);
          const json = await response.json();
          return Array.isArray(json?.data) ? (json.data as DynamicInfoCard[]) : [];
        })
        .then((results) => {
          if (!controller.signal.aborted) {
            setState({ loading: false, results, error: null });
          }
        })
        .catch((error: unknown) => {
          if (!controller.signal.aborted) {
            setState({
              loading: false,
              results: [],
              error: error instanceof Error ? error.message : "Search unavailable",
            });
          }
        });
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, audience]);

  if (query.trim().length < 2) {
    return { loading: false, results: [], error: null };
  }
  return state;
}

