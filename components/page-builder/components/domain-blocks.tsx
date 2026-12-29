"use client";

import Image from "next/image";
import type { CmsRefItem } from "../types/schema";
import {
  isSafeMediaUrl,
  type IconName,
  type ResponsiveVisibility,
} from "../types/style-tokens";
import {
  BlockShell,
  SafeButtonLink,
  cardHref,
  safeLinkHref,
  useInformationDiscoveryData,
  type SlotContent,
} from "./block-helpers";
import { BlockIcon } from "./icons";
import { useCmsSource } from "./use-cms-source";
import type { CmsSource } from "../types/cms-source";
import { RichText } from "@/components/information/rich-text";
import { stripDuplicateLeadingHeading, type InformationBlock } from "@/lib/information/content";

// ── Help Center Blocks ───────────────────────────────────────────────────────

export function HelpSearchBlock({
  heading,
  subtitle,
  placeholder,
  buttonLabel,
  audience = "PUBLIC",
  suggestions = [],
  visibility,
}: {
  heading: string;
  subtitle: string;
  placeholder: string;
  buttonLabel: string;
  audience: "PUBLIC" | "GUEST" | "HOST";
  suggestions: Array<{ label: string; query: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-help-search">
        <h1>{heading}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
        <form action="/help/search" method="get" className="hpb-search-bar" role="search">
          <span className="hpb-search-bar__icon" aria-hidden="true">
            <BlockIcon name="search" size={18} />
          </span>
          <input type="hidden" name="audience" value={audience.toLowerCase()} />
          <input type="search" name="q" required minLength={2} maxLength={100} placeholder={placeholder} aria-label={placeholder} />
          <button type="submit">{buttonLabel || "Search"}</button>
        </form>
        {suggestions.length > 0 ? (
          <div className="hpb-tag-row">
            {suggestions.map((item, idx) => (
              <a key={`${item.label}-${idx}`} href={`/help/search?q=${encodeURIComponent(item.query)}&audience=${audience.toLowerCase()}`}>
                {item.label}
              </a>
            ))}
          </div>
        ) : null}
      </section>
    </BlockShell>
  );
}

export function HelpTopicGridBlock({
  cmsSource,
  heading,
  audience = "ALL",
  columns = 3,
  useLiveCategories = true,
  fallbackTopics = [],
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  columns: 2 | 3 | 4;
  useLiveCategories: boolean;
  fallbackTopics: Array<{ icon: IconName; title: string; description: string; href: string }>;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const { categories } = useInformationDiscoveryData({
    audience,
    rootOnly: true,
    includeArticles: false,
    enabled: useLiveCategories && (!cmsSource || cmsSource.mode === "static"),
  });

  const resolvedCategories = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => item.href && !item.missing).map((item) => ({ slug: item.slug ?? "", title: item.title, description: item.description ?? "", href: item.href ?? "#", audience: item.audience ?? "GUEST" })) : categories;
  const showLive = (cmsSource && cmsSource.mode !== "static" || useLiveCategories) && resolvedCategories.length > 0;
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        <div className="hpb-section-header-row">
          {heading ? <h2 className="hpb-section-title">{heading}</h2> : <span />}

        </div>
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {showLive
            ? resolvedCategories.map((cat) => (
                <a key={cat.slug} href={"href" in cat ? cat.href : `${cat.audience === "HOST" ? "/hosting-resources" : "/help"}/${cat.slug}`} className="hpb-category-card hpb-category-card--white">
                  <span className="hpb-icon-badge"><BlockIcon name="help" size={20} /></span>
                  <h3>{cat.title}</h3>
                  {cat.description ? <p>{cat.description}</p> : null}
                </a>
              ))
            : fallbackTopics.map((topic, idx) => (
                <a key={`${topic.title}-${idx}`} href={safeLinkHref(topic.href)} className="hpb-category-card hpb-category-card--white">
                  <span className="hpb-icon-badge"><BlockIcon name={topic.icon || "help"} size={20} /></span>
                  <h3>{topic.title}</h3>
                  <p>{topic.description}</p>
                </a>
              ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function PopularArticlesBlock({
  cmsSource,
  heading,
  audience = "ALL",
  limit = 6,
  useLiveArticles = true,
  fallbackArticles = [],
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  audience: "ALL" | "GUEST" | "HOST";
  limit: number;
  useLiveArticles: boolean;
  fallbackArticles: Array<{ title: string; description: string; href: string }>;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const { articles } = useInformationDiscoveryData({
    audience,
    rootOnly: false,
    includeArticles: true,
    enabled: useLiveArticles && (!cmsSource || cmsSource.mode === "static"),
  });

  const items = cmsSource && cmsSource.mode !== "static"
    ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ title: item.title, description: item.description ?? "", href: item.href ?? "#" }))
    : useLiveArticles && articles.length > 0
    ? articles.slice(0, limit).map((a) => ({ title: a.title, description: a.description ?? "", href: cardHref(a) }))
    : fallbackArticles.slice(0, limit).map((a) => ({ ...a, href: safeLinkHref(a.href) }));

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className="hpb-auto-grid hpb-auto-grid--3">
          {items.map((item, idx) => (
            <a key={`${item.title}-${idx}`} href={item.href} className="hpb-simple-card">
              <h3>{item.title}</h3>
              {item.description ? <p>{item.description}</p> : null}
              <span className="hpb-inline-link">Read article →</span>
            </a>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

export function SupportOptionsBlock({
  heading,
  description,
  options = [],
  visibility,
}: {
  heading: string;
  description: string;
  options: Array<{ icon: IconName; title: string; description: string; ctaLabel: string; ctaHref: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${options.length >= 3 ? 3 : 2}`}>
          {options.map((opt, idx) => (
            <article key={`${opt.title}-${idx}`} className="hpb-feature-card hpb-feature-card--soft">
              <span className="hpb-icon-badge"><BlockIcon name={opt.icon || "message"} size={20} /></span>
              <h3>{opt.title}</h3>
              <p>{opt.description}</p>
              {opt.ctaLabel ? <SafeButtonLink label={opt.ctaLabel} href={opt.ctaHref} variant="secondary" /> : null}
            </article>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

// ── Hosting Resources Blocks ─────────────────────────────────────────────────

export function ResourceHeroBlock({
  eyebrow,
  title,
  description,
  imageUrl,
  imageAlt,
  primaryLabel,
  primaryHref,
  searchPlaceholder,
  visibility,
}: {
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  primaryLabel: string;
  primaryHref: string;
  searchPlaceholder: string;
  visibility?: ResponsiveVisibility;
}) {
  const safeImg = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-resource-hero">
        <div className="hpb-resource-hero__copy">
          {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
          <h1>{title}</h1>
          <p>{description}</p>
          <form action="/hosting-resources/search" method="get" className="hpb-search-bar" role="search">
            <span className="hpb-search-bar__icon" aria-hidden="true">
              <BlockIcon name="search" size={18} />
            </span>
            <input
              type="search"
              name="q"
              required minLength={2} maxLength={100}
              placeholder={searchPlaceholder || "Search guides…"}
              aria-label={searchPlaceholder || "Search hosting guides"}
            />
            <button type="submit">Search</button>
          </form>
          {primaryLabel ? (
            <div style={{ marginTop: 16 }}>
              <SafeButtonLink label={primaryLabel} href={primaryHref} variant="accent" />
            </div>
          ) : null}
        </div>
        {safeImg ? (
          <div className="hpb-resource-hero__media">
            <Image src={safeImg} alt={imageAlt || title} width={1100} height={820} unoptimized loading="eager" />
          </div>
        ) : null}
      </section>
    </BlockShell>
  );
}

export function ResourceTopicsBlock({
  cmsSource,
  heading,
  columns = 3,
  useLiveCategories = true,
  fallbackTopics = [],
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  columns: 2 | 3;
  useLiveCategories: boolean;
  fallbackTopics: Array<{ title: string; description: string; href: string; imageUrl?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const { categories } = useInformationDiscoveryData({
    audience: "HOST",
    rootOnly: false,
    includeArticles: false,
    enabled: useLiveCategories && (!cmsSource || cmsSource.mode === "static"),
  });

  const items = cmsSource && cmsSource.mode !== "static"
    ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ title: item.title, description: item.description ?? "", href: item.href ?? "#", imageUrl: item.imageUrl ?? "" }))
    : useLiveCategories && categories.length > 0
    ? categories.slice(0, 9).map((c) => ({
        title: c.title,
        description: c.description ?? "",
        href: `/hosting-resources/${c.slug}`,
        imageUrl: "",
      }))
    : fallbackTopics;

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {items.map((topic, idx) => {
            const safeImg = topic.imageUrl && isSafeMediaUrl(topic.imageUrl) ? topic.imageUrl : "";
            return (
              <a key={`${topic.title}-${idx}`} href={safeLinkHref(topic.href)} className={`hpb-topic-tile${safeImg ? " has-image" : ""}`}>
                {safeImg ? <Image src={safeImg} alt={topic.title} width={800} height={500} unoptimized loading="eager" /> : null}
                <div className="hpb-topic-tile__overlay" />
                <div className="hpb-topic-tile__content">
                  <h3>{topic.title}</h3>
                  {topic.description ? <p>{topic.description}</p> : null}
                  <span>Explore topic →</span>
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function FeaturedGuideBlock({
  cmsSource,
  eyebrow,
  title,
  description,
  imageUrl,
  imageAlt,
  readTime,
  ctaLabel,
  ctaHref,
  reference,
  visibility,
}: {
  cmsSource?: CmsSource;
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  readTime: string;
  ctaLabel: string;
  ctaHref: string;
  reference: CmsRefItem | null;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const live = cmsSource && cmsSource.mode !== "static";
  const guide = live ? dynamic.items.find((item) => !item.missing) : undefined;
  const selectedImage = guide?.imageUrl ?? imageUrl;
  const safeImg = selectedImage && isSafeMediaUrl(selectedImage) ? selectedImage : "";
  const finalTitle = guide?.title ?? reference?.title ?? title;
  const finalDesc = guide?.description ?? reference?.description ?? description;
  const finalHref = safeLinkHref(guide?.href ?? reference?.href ?? ctaHref);
  return (
    <BlockShell visibility={visibility}>
      <article className="hpb-featured-guide">
        <div className="hpb-featured-guide__copy">
          <div className="hpb-article-card__meta">
            {eyebrow ? <span className="homyz-puck-eyebrow">{eyebrow}</span> : null}
            {readTime ? <span className="hpb-muted-meta">{readTime}</span> : null}
          </div>
          <h2>{finalTitle}</h2>
          <p>{finalDesc}</p>
          <SafeButtonLink label={ctaLabel || "Read guide"} href={finalHref} variant="primary" />
        </div>
        {safeImg ? (
          <div className="hpb-featured-guide__media">
            <Image src={safeImg} alt={imageAlt || finalTitle} width={900} height={620} unoptimized loading="eager" />
          </div>
        ) : null}
      </article>
    </BlockShell>
  );
}

export function ResourceArticlesBlock({
  cmsSource,
  heading,
  description,
  categorySlug,
  limit = 3,
  useLiveArticles = true,
  fallbackArticles = [],
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  description: string;
  categorySlug: string;
  limit: number;
  useLiveArticles: boolean;
  fallbackArticles: Array<{ title: string; description: string; href: string; imageUrl?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const { articles } = useInformationDiscoveryData({
    audience: "HOST",
    rootOnly: false,
    includeArticles: true,
    enabled: useLiveArticles && (!cmsSource || cmsSource.mode === "static"),
  });

  const liveFiltered = articles.filter((a) => !categorySlug || a.categorySlug === categorySlug);
  const items = cmsSource && cmsSource.mode !== "static"
    ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ title: item.title, description: item.description ?? "", href: item.href ?? "#", imageUrl: item.imageUrl ?? "" }))
    : useLiveArticles && liveFiltered.length > 0
    ? liveFiltered.slice(0, limit).map((a) => ({ title: a.title, description: a.description ?? "", href: cardHref(a), imageUrl: "" }))
    : fallbackArticles.slice(0, limit);

  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className="hpb-auto-grid hpb-auto-grid--3">
          {items.map((item, idx) => {
            const safeImg = item.imageUrl && isSafeMediaUrl(item.imageUrl) ? item.imageUrl : "";
            return (
              <a key={`${item.title}-${idx}`} href={safeLinkHref(item.href)} className="hpb-article-card">
                {safeImg ? (
                  <div className="hpb-article-card__media">
                    <Image src={safeImg} alt={item.title} width={800} height={500} unoptimized loading="eager" />
                  </div>
                ) : null}
                <div className="hpb-article-card__body">
                  <span className="homyz-puck-eyebrow">Host resource</span>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                  <span className="hpb-inline-link">Read resource →</span>
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

// ── Policy Blocks ────────────────────────────────────────────────────────────

export function PolicyContentBlock({
  cmsSource,
  policyTitle,
  summary,
  sections = [],
  contentSlot: ContentSlot,
  visibility,
}: {
  cmsSource?: CmsSource;
  policyTitle: string;
  summary: string;
  sections: Array<{ id: string; heading: string; body: string }>;
  contentSlot: SlotContent;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const live = cmsSource && cmsSource.mode !== "static";
  const policy = live ? dynamic.items.find((item) => !item.missing && item.kind === "POLICY") : undefined;
  return (
    <BlockShell visibility={visibility}>
      <article className="hpb-policy-doc">
        {(policy?.title ?? policyTitle) ? <h2>{policy?.title ?? policyTitle}</h2> : null}
        {(policy?.description ?? summary) ? <p className="hpb-policy-doc__summary">{policy?.description ?? summary}</p> : null}
        {live && dynamic.loading ? <p>Loading policy…</p> : null}
        {live && !dynamic.loading && !policy ? <p>Policy unavailable.</p> : null}
        {policy?.sections?.map((section) => <section key={section.id} id={section.id} className="hpb-policy-section"><h3>{section.heading}</h3><RichText blocks={stripDuplicateLeadingHeading(section.heading, section.content as InformationBlock[])} locale={policy.locale} /></section>)}
        {!live && sections.map((section, idx) => (
          <section key={`${section.id}-${idx}`} id={section.id || `section-${idx + 1}`} className="hpb-policy-section">
            <h3>{section.heading}</h3>
            <p>{section.body}</p>
          </section>
        ))}
        <div className="hpb-policy-slot">
          <ContentSlot />
        </div>
      </article>
    </BlockShell>
  );
}

export function TableOfContentsBlock({
  cmsSource,
  heading,
  items = [],
  sticky = true,
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  items: Array<{ label: string; anchorId: string }>;
  sticky: boolean;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const policy = cmsSource && cmsSource.mode !== "static" ? dynamic.items.find((item) => item.kind === "POLICY") : undefined;
  const toc = cmsSource && cmsSource.mode !== "static" ? policy?.sections?.map((section) => ({ label: section.heading, anchorId: section.id })) ?? [] : items;
  return (
    <BlockShell visibility={visibility}>
      <nav aria-label={heading || "Table of contents"} className={`hpb-toc${sticky ? " is-sticky" : ""}`}>
        <p className="hpb-toc__title">{heading || "On this page"}</p>
        <ul>
          {toc.map((item, idx) => (
            <li key={`${item.anchorId}-${idx}`}>
              <a href={`#${(item.anchorId || "").replace(/^#/, "")}`}>{item.label}</a>
            </li>
          ))}
        </ul>
      </nav>
    </BlockShell>
  );
}

export function PolicyNoticeBlock({
  label,
  message,
  tone = "legal",
  visibility,
}: {
  label: string;
  message: string;
  tone: "legal" | "info" | "warning";
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <aside className={`hpb-policy-notice hpb-policy-notice--${tone}`}>
        <BlockIcon name={tone === "warning" ? "alert" : tone === "info" ? "info" : "lock"} size={18} />
        <div>
          {label ? <strong>{label}</strong> : null}
          <p>{message}</p>
        </div>
      </aside>
    </BlockShell>
  );
}

export function EffectiveDateBlock({
  cmsSource,
  effectiveDate,
  lastUpdated,
  version,
  jurisdiction,
  sourceNumber,
  visibility,
}: {
  cmsSource?: CmsSource;
  effectiveDate: string;
  lastUpdated: string;
  version: string;
  jurisdiction: string;
  sourceNumber: string;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const policy = cmsSource && cmsSource.mode !== "static" ? dynamic.items.find((item) => item.kind === "POLICY") : undefined;
  const entries = [
    ["Effective", policy?.effectiveAt ?? effectiveDate],
    ["Last updated", lastUpdated],
    ["Version", version],
    ["Jurisdiction", jurisdiction],
    ["Source reference", sourceNumber],
  ].filter(([, val]) => Boolean(val));

  return (
    <BlockShell visibility={visibility}>
      <dl className="hpb-meta-strip">
        {entries.map(([key, val]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{val}</dd>
          </div>
        ))}
      </dl>
    </BlockShell>
  );
}

export function RelatedPoliciesBlock({
  cmsSource,
  heading,
  policies = [],
  visibility,
}: {
  cmsSource?: CmsSource;
  heading: string;
  policies: Array<{ title: string; description: string; href: string }>;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const display = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => !item.missing && item.href).map((item) => ({ title: item.title, description: item.description ?? "", href: item.href ?? "#" })) : policies;
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className="hpb-auto-grid hpb-auto-grid--2">
          {display.map((policy, idx) => (
            <a key={`${policy.title}-${idx}`} href={safeLinkHref(policy.href)} className="hpb-simple-card">
              <span className="homyz-puck-eyebrow">Policy</span>
              <h3>{policy.title}</h3>
              {policy.description ? <p>{policy.description}</p> : null}
              <span className="hpb-inline-link">View policy →</span>
            </a>
          ))}
        </div>
      </section>
    </BlockShell>
  );
}

// ── Support Blocks ───────────────────────────────────────────────────────────

export function AlertBlock({
  title,
  message,
  tone = "info",
  ctaLabel,
  ctaHref,
  visibility,
}: {
  title: string;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
  ctaLabel?: string;
  ctaHref?: string;
  visibility?: ResponsiveVisibility;
}) {
  const iconMap: Record<typeof tone, IconName> = {
    info: "info",
    success: "check",
    warning: "alert",
    danger: "alert",
  };
  return (
    <BlockShell visibility={visibility}>
      <div className={`hpb-alert hpb-alert--${tone}`} role={tone === "danger" || tone === "warning" ? "alert" : "status"}>
        <BlockIcon name={iconMap[tone]} size={20} />
        <div className="hpb-alert__copy">
          {title ? <strong>{title}</strong> : null}
          <p>{message}</p>
        </div>
        {ctaLabel && ctaHref ? <SafeButtonLink label={ctaLabel} href={ctaHref} variant="outline" /> : null}
      </div>
    </BlockShell>
  );
}

export function InformationBoxBlock({
  icon = "info",
  title,
  body,
  imageUrl,
  tone = "neutral",
  visibility,
}: {
  icon: IconName;
  title: string;
  body: string;
  imageUrl?: string;
  tone: "neutral" | "sage" | "warm" | "blue";
  visibility?: ResponsiveVisibility;
}) {
  const safeImg = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <aside className={`hpb-info-box hpb-info-box--${tone}`}>
        <BlockIcon name={icon} size={20} />
        <div className="hpb-info-box__body">
          {title ? <h3>{title}</h3> : null}
          <p>{body}</p>
          {safeImg ? (
            <Image
              src={safeImg}
              alt={title || "Reference illustration"}
              width={640}
              height={360}
              unoptimized
              loading="lazy"
              className="hpb-info-box__img"
            />
          ) : null}
        </div>
      </aside>
    </BlockShell>
  );
}

export function SafetyNoticeBlock({
  heading,
  emergencyMessage,
  description,
  actionLabel,
  actionHref,
  visibility,
}: {
  heading: string;
  emergencyMessage: string;
  description: string;
  actionLabel: string;
  actionHref: string;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-safety-notice">
        <div className="hpb-safety-notice__icon">
          <BlockIcon name="shield" size={24} />
        </div>
        <div>
          <h2>{heading}</h2>
          {emergencyMessage ? <p className="hpb-safety-notice__urgent">{emergencyMessage}</p> : null}
          <p>{description}</p>
          {actionLabel ? (
            <div style={{ marginTop: 14 }}>
              <SafeButtonLink label={actionLabel} href={actionHref} variant="secondary" />
            </div>
          ) : null}
        </div>
      </section>
    </BlockShell>
  );
}

export function ReportFormBlock({
  heading,
  description,
  categories = [],
  submitLabel,
  disclaimer,
  visibility,
}: {
  heading: string;
  description: string;
  categories: Array<{ label: string }>;
  submitLabel: string;
  disclaimer: string;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-form-card">
        {heading ? <h2>{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <p className="hpb-preview-notice" role="note">
          {disclaimer || "Preview-only report layout: live report submission must use the authenticated Homyz Support or Neighborhood Reporting flow."}
        </p>
        <div className="hpb-form-grid">
          <label>
            <span>Issue category</span>
            <select disabled>
              {categories.map((cat, idx) => (
                <option key={`${cat.label}-${idx}`}>{cat.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Booking or listing reference</span>
            <input type="text" placeholder="Optional reference ID" disabled />
          </label>
          <label className="hpb-form-full">
            <span>Details</span>
            <textarea rows={4} placeholder="Describe what happened, location, and approximate time…" disabled />
          </label>
        </div>
        <button type="button" disabled className="homyz-puck-button hpb-btn-disabled">
          {submitLabel || "Submit report"} (Preview only)
        </button>
      </section>
    </BlockShell>
  );
}

export function ContactSupportBlock({
  heading,
  description,
  primaryLabel,
  primaryHref,
  secondaryLabel,
  secondaryHref,
  hoursNote,
  visibility,
}: {
  heading: string;
  description: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  hoursNote: string;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-support-banner">
        <div>
          <h2>{heading}</h2>
          <p>{description}</p>
          {hoursNote ? <p className="hpb-muted-meta">{hoursNote}</p> : null}
        </div>
        <div className="hpb-btn-group">
          {primaryLabel ? <SafeButtonLink label={primaryLabel} href={primaryHref} variant="primary" /> : null}
          {secondaryLabel ? <SafeButtonLink label={secondaryLabel} href={secondaryHref} variant="outline" /> : null}
        </div>
      </section>
    </BlockShell>
  );
}

