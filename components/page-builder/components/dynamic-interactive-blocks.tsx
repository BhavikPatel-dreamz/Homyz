"use client";

import { useId, useState } from "react";
import type { CmsRefItem } from "../types/schema";
import type { CmsSource } from "../types/cms-source";
import { useCmsSource } from "./use-cms-source";
import {
  RADIUS_MAP,
  normalizeTextAlign,
  type ButtonVariantToken,
  type RadiusToken,
  type ResponsiveVisibility,
  type TextAlignToken,
} from "../types/style-tokens";
import {
  BlockShell,
  SafeButtonLink,
  cardHref,
  safeLinkHref,
  useInformationDiscoveryData,
  useInformationSearchData,
} from "./block-helpers";
import { BlockIcon } from "./icons";
import { RichText } from "@/components/information/information-pages";
import type { InformationBlock } from "@/lib/information/content";

// ── Dynamic CMS Content Blocks ───────────────────────────────────────────────

export function ArticlesBlock({
  cmsSource,
  heading,
  audience = "ALL",
  categorySlug,
  limit = 6,
  columns = 3,
  showDescription = true,
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  categorySlug: string;
  limit: number;
  columns: 2 | 3;
  showDescription: boolean;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const discovery = useInformationDiscoveryData({ audience, rootOnly: false, includeArticles: true, enabled: !cmsSource || cmsSource.mode === "static" });
  const { loading, error } = cmsSource && cmsSource.mode !== "static" ? dynamic : discovery;
  const articles = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ id: item.id, href: item.href, slug: item.slug ?? "", title: item.title, description: item.description ?? null, audience: item.audience ?? "PUBLIC", kind: item.kind, categorySlug: "" })) : discovery.articles;
  const filtered = articles
    .filter((a) => !categorySlug || a.categorySlug === categorySlug)
    .slice(0, Math.max(1, Math.min(12, limit)));

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        <div className="hpb-section-header-row">
          {heading ? <h2 className="hpb-section-title">{heading}</h2> : <span />}
          <span className="hpb-cms-badge">Live CMS · {audience}</span>
        </div>
        {loading ? (
          <div className="hpb-cms-empty">Loading published articles…</div>
        ) : error ? (
          <div className="hpb-cms-empty">Preview unavailable ({error}). Published articles render here when live CMS records exist.</div>
        ) : filtered.length === 0 ? (
          <div className="hpb-cms-empty">
            No published articles matched this filter yet. Authoritative CMS records are referenced dynamically — nothing is duplicated inside Puck JSON.
          </div>
        ) : (
          <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
            {filtered.map((article) => (
              <a key={article.slug} href={cardHref(article)} className="hpb-simple-card">
                <span className="homyz-puck-eyebrow">{article.audience}</span>
                <h3>{article.title}</h3>
                {showDescription && article.description ? <p>{article.description}</p> : null}
                <span className="hpb-inline-link">Read article →</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </BlockShell>
  );
}

export function FeaturedArticlesBlock({
  cmsSource,
  heading,
  audience = "ALL",
  limit = 3,
  layout = "grid",
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  limit: number;
  layout: "hero" | "grid";
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const discovery = useInformationDiscoveryData({ audience, rootOnly: false, includeArticles: true, enabled: !cmsSource || cmsSource.mode === "static" });
  const loading = cmsSource && cmsSource.mode !== "static" ? dynamic.loading : discovery.loading;
  const articles = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ id: item.id, href: item.href, slug: item.slug ?? "", title: item.title, description: item.description ?? null, audience: item.audience ?? "PUBLIC", kind: item.kind })) : discovery.articles;
  const visible = articles.slice(0, Math.max(1, Math.min(6, limit)));

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        <div className="hpb-section-header-row">
          {heading ? <h2 className="hpb-section-title">{heading}</h2> : <span />}
          <span className="hpb-cms-badge">Dynamic Featured</span>
        </div>
        {loading ? (
          <div className="hpb-cms-empty">Loading featured articles…</div>
        ) : visible.length === 0 ? (
          <div className="hpb-cms-empty">
            No published featured articles available in this database environment yet. Mark articles as featured in Information Management to populate this block automatically.
          </div>
        ) : layout === "hero" ? (
          <div className="hpb-featured-hero">
            <a href={cardHref(visible[0])} className="hpb-simple-card hpb-simple-card--prominent">
              <span className="homyz-puck-eyebrow">Featured · {visible[0].audience}</span>
              <h3>{visible[0].title}</h3>
              {visible[0].description ? <p>{visible[0].description}</p> : null}
              <span className="hpb-inline-link">Read featured guide →</span>
            </a>
            {visible.length > 1 ? (
              <div className="hpb-featured-hero__side">
                {visible.slice(1).map((article) => (
                  <a key={article.slug} href={cardHref(article)} className="hpb-simple-card">
                    <h3>{article.title}</h3>
                    <span className="hpb-inline-link">Open →</span>
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="hpb-auto-grid hpb-auto-grid--3">
            {visible.map((article) => (
              <a key={article.slug} href={cardHref(article)} className="hpb-simple-card">
                <span className="homyz-puck-eyebrow">Featured</span>
                <h3>{article.title}</h3>
                {article.description ? <p>{article.description}</p> : null}
                <span className="hpb-inline-link">Read →</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </BlockShell>
  );
}

export function RelatedArticlesBlock({
  cmsSource,
  heading,
  audience = "ALL",
  categorySlug,
  selectedRefs = [],
  limit = 4,
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  categorySlug: string;
  selectedRefs: Array<{ item: CmsRefItem | null }>;
  limit: number;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const manual = selectedRefs
    .map((entry) => entry?.item)
    .filter((item): item is CmsRefItem => Boolean(item && item.title && item.href));

  const { loading, articles } = useInformationDiscoveryData({
    audience,
    rootOnly: false,
    includeArticles: true,
    enabled: manual.length === 0 && (!cmsSource || cmsSource.mode === "static"),
  });

  const display = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ title: item.title, description: item.description ?? "", href: item.href ?? "#" })) : manual.length > 0
    ? manual.slice(0, limit).map((item) => ({
        title: item.title,
        description: item.description ?? "",
        href: safeLinkHref(item.href),
      }))
    : articles
        .filter((article) => !categorySlug || article.categorySlug === categorySlug)
        .slice(0, limit)
        .map((article) => ({
          title: article.title,
          description: article.description ?? "",
          href: cardHref(article),
        }));

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        <div className="hpb-section-header-row">
          {heading ? <h2 className="hpb-section-title">{heading}</h2> : <span />}
          <span className="hpb-cms-badge">{manual.length > 0 ? "Typed Refs" : "Dynamic Related"}</span>
        </div>
        {loading ? (
          <div className="hpb-cms-empty">Loading related articles…</div>
        ) : display.length === 0 ? (
          <div className="hpb-cms-empty">
            Select CMS references in block settings or connect a category slug with published articles.
          </div>
        ) : (
          <div className="hpb-auto-grid hpb-auto-grid--2">
            {display.map((item, idx) => (
              <a key={`${item.href}-${idx}`} href={item.href} className="hpb-simple-card">
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
                <span className="hpb-inline-link">Read more →</span>
              </a>
            ))}
          </div>
        )}
      </section>
    </BlockShell>
  );
}

export function CategoriesBlock({
  cmsSource,
  heading,
  audience = "ALL",
  rootOnly = true,
  columns = 3,
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  rootOnly: boolean;
  columns: 2 | 3 | 4;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const discovery = useInformationDiscoveryData({ audience, rootOnly, includeArticles: false, enabled: !cmsSource || cmsSource.mode === "static" });
  const loading = cmsSource && cmsSource.mode !== "static" ? dynamic.loading : discovery.loading;
  const categories = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ id: item.id, href: item.href, slug: item.slug ?? "", title: item.title, description: item.description ?? null, audience: item.audience ?? "PUBLIC", count: item.count })) : discovery.categories;

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        <div className="hpb-section-header-row">
          {heading ? <h2 className="hpb-section-title">{heading}</h2> : <span />}
          <span className="hpb-cms-badge">Live Categories</span>
        </div>
        {loading ? (
          <div className="hpb-cms-empty">Loading published categories…</div>
        ) : categories.length === 0 ? (
          <div className="hpb-cms-empty">
            No published categories exist in this database environment yet. Published categories render dynamically from Information Management.
          </div>
        ) : (
          <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
            {categories.map((cat) => (
              <a
                key={cat.slug}
                href={cat.href ?? `${cat.audience === "HOST" ? "/hosting-resources" : "/help"}/${cat.slug}`}
                className="hpb-category-card hpb-category-card--white"
              >
                <h3>{cat.title}</h3>
                {cat.description ? <p>{cat.description}</p> : null}
              </a>
            ))}
          </div>
        )}
      </section>
    </BlockShell>
  );
}

export function SearchResultsBlock({
  heading,
  placeholder,
  audience = "ALL",
  initialQuery = "",
  emptyMessage,
  visibility,
}: {
  heading: string;
  placeholder: string;
  audience: "ALL" | "GUEST" | "HOST";
  initialQuery: string;
  emptyMessage: string;
  visibility?: ResponsiveVisibility;
}) {
  const [query, setQuery] = useState(initialQuery);
  const { loading, results, error } = useInformationSearchData({ query, audience });

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className="hpb-search-bar hpb-search-bar--inline">
          <span className="hpb-search-bar__icon" aria-hidden="true">
            <BlockIcon name="search" size={18} />
          </span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder || "Search published guidance…"}
            aria-label={placeholder || "Search published guidance"}
          />
        </div>
        {loading ? (
          <div className="hpb-cms-empty">Searching published CMS documents…</div>
        ) : error ? (
          <div className="hpb-cms-empty">Search endpoint unavailable ({error}).</div>
        ) : query.trim().length < 2 ? (
          <div className="hpb-cms-empty">Enter at least 2 characters to search published articles and policies.</div>
        ) : results.length === 0 ? (
          <div className="hpb-cms-empty">{emptyMessage || "No published results matched your search."}</div>
        ) : (
          <div className="hpb-auto-grid hpb-auto-grid--2" style={{ marginTop: 16 }}>
            {results.map((item) => (
              <a key={item.slug} href={cardHref(item)} className="hpb-simple-card">
                <span className="homyz-puck-eyebrow">{item.kind || "ARTICLE"} · {item.audience}</span>
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
              </a>
            ))}
          </div>
        )}
      </section>
    </BlockShell>
  );
}

// ── Interactive Blocks ───────────────────────────────────────────────────────

export function AccordionBlock({
  cmsSource,
  heading,
  allowMultiple = true,
  items = [],
  variant = "bordered",
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  allowMultiple: boolean;
  items: Array<{ title: string; content: string; defaultOpen?: boolean }>;
  variant: "bordered" | "divided" | "filled";
  visibility?: ResponsiveVisibility;
}) {
  const groupId = useId();
  const dynamic = useCmsSource(cmsSource);
  const live = cmsSource && cmsSource.mode !== "static";
  return (
    <BlockShell visibility={visibility}>
      <section className={`hpb-accordion hpb-accordion--${variant}`}>
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className="hpb-accordion__list">
          {(live ? dynamic.items : items).map((item, idx) => (
            <details
              key={`${item.title}-${idx}`}
              name={allowMultiple ? undefined : `hpb-acc-${groupId}`}
              open={"defaultOpen" in item ? Boolean(item.defaultOpen) : false}
            >
              <summary>
                <span>{item.title}</span>
                <span aria-hidden="true" className="hpb-accordion__plus">+</span>
              </summary>
              <div className="hpb-accordion__panel">{"content" in item ? item.content : <RichText blocks={item.answer as InformationBlock[] ?? []} locale={item.locale} />}</div>
            </details>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function TabsBlock({
  heading,
  tabs = [],
  variant = "underline",
  visibility,
}: {
  heading: string;
  tabs: Array<{ label: string; heading?: string; body: string; ctaLabel?: string; ctaHref?: string }>;
  variant: "underline" | "pills";
  visibility?: ResponsiveVisibility;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = tabs.length > 0 ? Math.min(activeIndex, tabs.length - 1) : 0;
  const activeTab = tabs[safeIndex];

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-tabs-block">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className={`hpb-tablist hpb-tablist--${variant}`} role="tablist" aria-label={heading || "Content tabs"}>
          {tabs.map((tab, idx) => {
            const selected = idx === safeIndex;
            return (
              <button
                key={`${tab.label}-${idx}`}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveIndex(idx)}
                className={selected ? "is-active" : undefined}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {activeTab ? (
          <div role="tabpanel" className="hpb-tabpanel">
            {activeTab.heading ? <h3>{activeTab.heading}</h3> : null}
            <p>{activeTab.body}</p>
            {activeTab.ctaLabel ? (
              <SafeButtonLink label={activeTab.ctaLabel} href={activeTab.ctaHref || "#"} variant="outline" />
            ) : null}
          </div>
        ) : null}
      </section>
    </BlockShell>
  );
}

export function ButtonGroupBlock({
  align = "start",
  gap = 12,
  buttons = [],
  visibility,
}: {
  align: "start" | "center" | "end";
  gap: number;
  buttons: Array<{ label: string; href: string; variant: ButtonVariantToken; openInNewTab?: boolean }>;
  visibility?: ResponsiveVisibility;
}) {
  const justify = align === "center" ? "center" : align === "end" ? "flex-end" : "flex-start";
  return (
    <BlockShell visibility={visibility}>
      <div className="hpb-btn-group" style={{ justifyContent: justify, gap }}>
        {buttons.map((btn, idx) => (
          <SafeButtonLink
            key={`${btn.label}-${idx}`}
            label={btn.label}
            href={btn.href}
            variant={btn.variant}
            openInNewTab={btn.openInNewTab}
          />
        ))}
      </div>
    </BlockShell>
  );
}

export function CtaBlock({
  eyebrow,
  heading,
  description,
  primaryLabel,
  primaryHref,
  secondaryLabel,
  secondaryHref,
  variant = "sage",
  align = "center",
  radius = "xl",
  visibility,
}: {
  eyebrow: string;
  heading: string;
  description: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  variant: "sage" | "forest" | "accent" | "white";
  align?: TextAlignToken;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const justify =
    align === "center" ? "center" : align === "end" || align === "right" ? "flex-end" : "flex-start";
  return (
    <BlockShell visibility={visibility}>
      <section
        className={`hpb-cta hpb-cta--${variant}`}
        style={{
          borderRadius: RADIUS_MAP[radius],
          textAlign: normalizeTextAlign(align),
        }}
      >
        {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
        <h2>{heading}</h2>
        {description ? (
          <p className="hpb-cta__desc" style={{ marginInline: align === "center" ? "auto" : undefined }}>
            {description}
          </p>
        ) : null}
        <div className="hpb-btn-group" style={{ justifyContent: justify, marginTop: 22 }}>
          {primaryLabel ? (
            <SafeButtonLink
              label={primaryLabel}
              href={primaryHref}
              variant={variant === "forest" ? "accent" : "primary"}
            />
          ) : null}
          {secondaryLabel ? (
            <SafeButtonLink
              label={secondaryLabel}
              href={secondaryHref}
              variant={variant === "forest" ? "secondary" : "outline"}
            />
          ) : null}
        </div>
      </section>
    </BlockShell>
  );
}

