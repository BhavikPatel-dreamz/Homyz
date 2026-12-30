import Image from "next/image";
import type { CmsRefItem } from "../types/schema";
import {
  BORDER_MAP,
  RADIUS_MAP,
  SHADOW_MAP,
  SPACING_MAP,
  isSafeCssColor,
  isSafeMediaUrl,
  normalizeTextAlign,
  type AspectRatioToken,
  type BorderToken,
  type ButtonVariantToken,
  type IconName,
  type ObjectFitToken,
  type RadiusToken,
  type ResponsiveVisibility,
  type ShadowToken,
  type SpacingToken,
  type TextAlignToken,
} from "../types/style-tokens";
import { toSafeVideoEmbedUrl } from "../types/style-tokens";
import { resolveObjectPosition, type ImagePositionToken } from "../types/media";
import { BlockShell, SafeButtonLink, safeLinkHref, type SlotContent } from "./block-helpers";
import { BlockIcon } from "./icons";
import { useCmsSource } from "./use-cms-source";
import type { CmsSource } from "../types/cms-source";

// ── Layout Blocks ────────────────────────────────────────────────────────────

export function TwoColumnBlock({
  ratio = "50-50",
  gap = 24,
  stackOnMobile = true,
  verticalAlign = "start",
  padding = "none",
  backgroundColor,
  visibility,
  left: Left,
  right: Right,
}: {
  ratio: "50-50" | "60-40" | "40-60" | "66-33" | "editorial";
  gap: number;
  stackOnMobile: boolean;
  verticalAlign: "start" | "center" | "stretch";
  padding?: SpacingToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
  left: SlotContent;
  right: SlotContent;
}) {
  const columns =
    ratio === "editorial"
      ? "minmax(0, 1fr) 240px"
      : ratio === "60-40"
        ? "minmax(0, 1.5fr) minmax(0, 1fr)"
        : ratio === "40-60"
          ? "minmax(0, 1fr) minmax(0, 1.5fr)"
          : ratio === "66-33"
            ? "minmax(0, 2fr) minmax(0, 1fr)"
            : "minmax(0, 1fr) minmax(0, 1fr)";
  return (
    <BlockShell visibility={visibility}>
      <div
        className={`hpb-two-col${ratio === "editorial" ? " hpb-two-col--editorial" : ""}${stackOnMobile ? " hpb-stack-mobile" : ""}`}
        style={{
          gridTemplateColumns: columns,
          gap: Math.max(0, Math.min(80, gap)),
          alignItems: verticalAlign,
          padding: SPACING_MAP[padding],
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        <div className="hpb-slot-cell"><Left /></div>
        <div className="hpb-slot-cell"><Right /></div>
      </div>
    </BlockShell>
  );
}

export function ThreeColumnBlock({
  gap = 24,
  verticalAlign = "stretch",
  padding = "none",
  backgroundColor,
  visibility,
  col1: Col1,
  col2: Col2,
  col3: Col3,
}: {
  gap: number;
  verticalAlign: "start" | "center" | "stretch";
  padding?: SpacingToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
  col1: SlotContent;
  col2: SlotContent;
  col3: SlotContent;
}) {
  return (
    <BlockShell visibility={visibility}>
      <div
        className="hpb-three-col"
        style={{
          gap: Math.max(0, Math.min(80, gap)),
          alignItems: verticalAlign,
          padding: SPACING_MAP[padding],
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        <div className="hpb-slot-cell"><Col1 /></div>
        <div className="hpb-slot-cell"><Col2 /></div>
        <div className="hpb-slot-cell"><Col3 /></div>
      </div>
    </BlockShell>
  );
}

export function GridBlock({
  columns = 3,
  gap = 20,
  padding = "none",
  backgroundColor,
  visibility,
  items: Items,
}: {
  columns: 2 | 3 | 4;
  gap: number;
  padding?: SpacingToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
  items: SlotContent;
}) {
  return (
    <BlockShell visibility={visibility}>
      <div
        className={`hpb-grid-slot hpb-grid-slot--${columns}`}
        style={{
          gap: Math.max(0, Math.min(80, gap)),
          padding: SPACING_MAP[padding],
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        <Items />
      </div>
    </BlockShell>
  );
}

export function FlexBlock({
  direction = "row",
  wrap = true,
  justify = "start",
  align = "center",
  gap = 16,
  padding = "none",
  backgroundColor,
  visibility,
  items: Items,
}: {
  direction: "row" | "column";
  wrap: boolean;
  justify: "start" | "center" | "end" | "between";
  align: "start" | "center" | "end" | "stretch";
  gap: number;
  padding?: SpacingToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
  items: SlotContent;
}) {
  const justifyMap = {
    start: "flex-start",
    center: "center",
    end: "flex-end",
    between: "space-between",
  } as const;
  return (
    <BlockShell visibility={visibility}>
      <div
        className="hpb-flex-slot"
        style={{
          display: "flex",
          flexDirection: direction,
          flexWrap: wrap ? "wrap" : "nowrap",
          justifyContent: justifyMap[justify],
          alignItems: align,
          gap: Math.max(0, Math.min(80, gap)),
          padding: SPACING_MAP[padding],
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        <Items />
      </div>
    </BlockShell>
  );
}

export function BentoBlock({
  title,
  gap = 16,
  padding = "none",
  backgroundColor,
  visibility,
  primary: Primary,
  secondaryTop: SecondaryTop,
  secondaryBottom: SecondaryBottom,
  wideBottom: WideBottom,
}: {
  title: string;
  gap: number;
  padding?: SpacingToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
  primary: SlotContent;
  secondaryTop: SlotContent;
  secondaryBottom: SlotContent;
  wideBottom: SlotContent;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section
        style={{
          padding: SPACING_MAP[padding],
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        {title ? <h2 className="hpb-section-title">{title}</h2> : null}
        <div className="hpb-bento" style={{ gap: Math.max(0, Math.min(64, gap)) }}>
          <div className="hpb-bento__primary"><Primary /></div>
          <div className="hpb-bento__secondary-top"><SecondaryTop /></div>
          <div className="hpb-bento__secondary-bottom"><SecondaryBottom /></div>
          <div className="hpb-bento__wide"><WideBottom /></div>
        </div>
      </section>
    </BlockShell>
  );
}

// ── Content & Card Blocks ────────────────────────────────────────────────────

export function ArticleCardBlock({
  cmsSource,
  eyebrow,
  title,
  summary,
  href,
  imageUrl,
  imageAlt,
  readTime,
  actionLabel = "Read article",
  relatedPage,
  radius = "lg",
  shadow = "sm",
  visibility,
}: {
  cmsSource?: CmsSource;
  eyebrow: string;
  title: string;
  summary: string;
  href: string;
  imageUrl: string;
  imageAlt: string;
  readTime: string;
  actionLabel: string;
  relatedPage: CmsRefItem | null;
  radius?: RadiusToken;
  shadow?: ShadowToken;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const item = cmsSource && cmsSource.mode !== "static" ? dynamic.items.find((entry) => !entry.missing) : undefined;
  const finalHref = safeLinkHref(item?.href ?? relatedPage?.href ?? href);
  const finalTitle = item?.title ?? title ?? relatedPage?.title ?? "Article";
  const finalSummary = item?.description ?? summary ?? relatedPage?.description ?? "";
  const selectedImage = item?.imageUrl ?? imageUrl;
  const safeImg = selectedImage && isSafeMediaUrl(selectedImage) ? selectedImage : "";

  return (
    <BlockShell visibility={visibility}>
      <article
        className="hpb-article-card"
        style={{ borderRadius: RADIUS_MAP[radius], boxShadow: SHADOW_MAP[shadow] }}
      >
        {safeImg ? (
          <div className="hpb-article-card__media">
            <Image src={safeImg} alt={imageAlt || finalTitle} width={800} height={500} unoptimized loading="eager" />
          </div>
        ) : null}
        <div className="hpb-article-card__body">
          <div className="hpb-article-card__meta">
            {eyebrow ? <span className="homyz-puck-eyebrow">{eyebrow}</span> : null}
            {readTime ? <span className="hpb-muted-meta">{readTime}</span> : null}
          </div>
          <h3>{finalTitle}</h3>
          {finalSummary ? <p>{finalSummary}</p> : null}
          <a href={finalHref} className="hpb-inline-link">
            {actionLabel} <span aria-hidden="true">→</span>
          </a>
        </div>
      </article>
    </BlockShell>
  );
}

export function FeatureCardsBlock({
  heading,
  description,
  columns = 3,
  items = [],
  variant = "bordered",
  accentColor,
  visibility,
}: {
  heading: string;
  description: string;
  columns: 2 | 3 | 4;
  items: Array<{ icon: IconName; title: string; description: string; href?: string; actionLabel?: string; imageUrl?: string }>;
  variant: "bordered" | "soft" | "elevated";
  accentColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const safeAccent = accentColor && isSafeCssColor(accentColor) ? accentColor : "var(--hpb-primary, #157a55)";
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        {description ? <p className="hpb-section-desc">{description}</p> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`}>
          {items.map((item, idx) => {
            const safeItemImg = item.imageUrl && isSafeMediaUrl(item.imageUrl) ? item.imageUrl : "";
            return (
              <article key={`${item.title}-${idx}`} className={`hpb-feature-card hpb-feature-card--${variant}`}>
                {safeItemImg ? (
                  <div className="hpb-card-thumb">
                    <Image src={safeItemImg} alt={item.title} width={640} height={360} unoptimized loading="lazy" />
                  </div>
                ) : (
                  <span className="hpb-icon-badge" style={{ color: safeAccent }}>
                    <BlockIcon name={item.icon || "sparkles"} size={20} />
                  </span>
                )}
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                {item.href ? (
                  <a href={safeLinkHref(item.href)} className="hpb-inline-link">
                    {item.actionLabel || "Learn more"} <span aria-hidden="true">→</span>
                  </a>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function CardGridBlock({
  heading,
  columns = 3,
  gap = 20,
  items = [],
  visibility,
}: {
  heading: string;
  columns: 2 | 3 | 4;
  gap: number;
  items: Array<{ eyebrow?: string; title: string; description: string; href: string; actionLabel?: string; badge?: string; imageUrl?: string }>;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`} style={{ gap }}>
          {items.map((item, idx) => {
            const safeItemImg = item.imageUrl && isSafeMediaUrl(item.imageUrl) ? item.imageUrl : "";
            return (
              <a key={`${item.title}-${idx}`} href={safeLinkHref(item.href)} className="hpb-simple-card">
                {safeItemImg ? (
                  <div className="hpb-card-thumb">
                    <Image src={safeItemImg} alt={item.title} width={640} height={360} unoptimized loading="lazy" />
                  </div>
                ) : null}
                <div className="hpb-simple-card__top">
                  {item.eyebrow ? <span className="homyz-puck-eyebrow">{item.eyebrow}</span> : <span />}
                  {item.badge ? <span className="hpb-pill">{item.badge}</span> : null}
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <span className="hpb-inline-link">
                  {item.actionLabel || "Explore"} <span aria-hidden="true">→</span>
                </span>
              </a>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function ImageCardBlock({
  imageUrl,
  imageAlt,
  aspectRatio = "4/3",
  objectFit = "cover",
  objectPosition = "center",
  decorative = false,
  lazyLoad = true,
  eyebrow,
  title,
  description,
  href,
  actionLabel = "View details",
  radius = "lg",
  visibility,
}: {
  imageUrl: string;
  imageAlt: string;
  aspectRatio: AspectRatioToken;
  objectFit: ObjectFitToken;
  objectPosition?: ImagePositionToken;
  decorative?: boolean;
  lazyLoad?: boolean;
  eyebrow: string;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeImg = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <a
        href={safeLinkHref(href)}
        className="hpb-image-card"
        style={{ borderRadius: RADIUS_MAP[radius] }}
      >
        <div className="hpb-image-card__media" style={{ aspectRatio: aspectRatio !== "auto" ? aspectRatio : "4/3" }}>
          {safeImg ? (
            <Image
              src={safeImg}
              alt={decorative ? "" : imageAlt || title}
              aria-hidden={decorative || undefined}
              width={800}
              height={600}
              unoptimized
              loading={lazyLoad ? "lazy" : "eager"}
              style={{ objectFit, objectPosition: resolveObjectPosition(objectPosition) }}
            />
          ) : (
            <div className="hpb-media-empty">Image placeholder</div>
          )}
        </div>
        <div className="hpb-image-card__body">
          {eyebrow ? <span className="homyz-puck-eyebrow">{eyebrow}</span> : null}
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
          {actionLabel ? <span className="hpb-inline-link">{actionLabel} →</span> : null}
        </div>
      </a>
    </BlockShell>
  );
}

export function CategoryCardBlock({
  cmsSource,
  icon = "book",
  title,
  description,
  articleCount,
  href,
  imageUrl,
  tone = "white",
  visibility,
}: {
  cmsSource?: CmsSource;
  icon: IconName;
  title: string;
  description: string;
  articleCount: string;
  href: string;
  imageUrl?: string;
  tone: "white" | "warm" | "sage" | "dark";
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const item = cmsSource && cmsSource.mode !== "static" ? dynamic.items.find((entry) => !entry.missing) : undefined;
  const safeImg = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <a href={safeLinkHref(item?.href ?? href)} className={`hpb-category-card hpb-category-card--${tone}`}>
        {safeImg ? (
          <div className="hpb-card-thumb">
            <Image src={safeImg} alt={item?.title ?? title} width={640} height={360} unoptimized loading="lazy" />
          </div>
        ) : null}
        <div className="hpb-category-card__top">
          <span className="hpb-icon-badge">
            <BlockIcon name={icon} size={20} />
          </span>
          {(item?.count !== undefined || articleCount) ? <span className="hpb-pill">{item?.count ?? articleCount}</span> : null}
        </div>
        <h3>{item?.title ?? title}</h3>
        {(item?.description ?? description) ? <p>{item?.description ?? description}</p> : null}
      </a>
    </BlockShell>
  );
}

export function IconCardBlock({
  icon = "shield",
  title,
  description,
  accentColor,
  align = "start",
  border = "default",
  radius = "lg",
  visibility,
}: {
  icon: IconName;
  title: string;
  description: string;
  accentColor?: string;
  align?: TextAlignToken;
  border?: BorderToken;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeAccent = accentColor && isSafeCssColor(accentColor) ? accentColor : "var(--hpb-primary, #157a55)";
  return (
    <BlockShell visibility={visibility}>
      <article
        className="hpb-icon-card"
        style={{
          textAlign: normalizeTextAlign(align),
          border: BORDER_MAP[border],
          borderRadius: RADIUS_MAP[radius],
        }}
      >
        <span
          className="hpb-icon-badge"
          style={{
            color: safeAccent,
            marginInline: align === "center" ? "auto" : undefined,
          }}
        >
          <BlockIcon name={icon} size={22} />
        </span>
        <h3>{title}</h3>
        <p>{description}</p>
      </article>
    </BlockShell>
  );
}

export function ImageWithTextBlock({
  eyebrow,
  title,
  description,
  imageUrl,
  imageAlt,
  imagePosition = "end",
  aspectRatio = "4/3",
  objectFit = "cover",
  objectPosition = "center",
  decorative = false,
  lazyLoad = true,
  ctaLabel,
  ctaHref,
  ctaVariant = "primary",
  backgroundColor,
  radius = "lg",
  visibility,
}: {
  eyebrow: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  imagePosition: "start" | "end";
  aspectRatio: AspectRatioToken;
  objectFit: ObjectFitToken;
  objectPosition?: ImagePositionToken;
  decorative?: boolean;
  lazyLoad?: boolean;
  ctaLabel: string;
  ctaHref: string;
  ctaVariant?: ButtonVariantToken;
  backgroundColor?: string;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeImg = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <section
        className={`hpb-image-text${imagePosition === "start" ? " is-image-start" : ""}`}
        style={{
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
          borderRadius: RADIUS_MAP[radius],
        }}
      >
        <div className="hpb-image-text__copy">
          {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
          <h2>{title}</h2>
          <p className="hpb-section-desc">{description}</p>
          {ctaLabel ? <SafeButtonLink label={ctaLabel} href={ctaHref} variant={ctaVariant} /> : null}
        </div>
        <div className="hpb-image-text__media" style={{ aspectRatio: aspectRatio !== "auto" ? aspectRatio : "4/3" }}>
          {safeImg ? (
            <Image
              src={safeImg}
              alt={decorative ? "" : imageAlt || title}
              aria-hidden={decorative || undefined}
              width={1000}
              height={750}
              unoptimized
              loading={lazyLoad ? "lazy" : "eager"}
              style={{ objectFit, objectPosition: resolveObjectPosition(objectPosition), borderRadius: RADIUS_MAP[radius] }}
            />
          ) : (
            <div className="hpb-media-empty">Select an image from the Media Library</div>
          )}
        </div>
      </section>
    </BlockShell>
  );
}

// ── Media Blocks ─────────────────────────────────────────────────────────────

export function GalleryBlock({
  heading,
  columns = 3,
  aspectRatio = "4/3",
  gap = 14,
  images = [],
  radius = "md",
  visibility,
}: {
  heading: string;
  columns: 2 | 3 | 4;
  aspectRatio: AspectRatioToken;
  gap: number;
  images: Array<{ src: string; alt: string; caption?: string }>;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <section className="hpb-block-wrap">
        {heading ? <h2 className="hpb-section-title">{heading}</h2> : null}
        <div className={`hpb-auto-grid hpb-auto-grid--${columns}`} style={{ gap }}>
          {images.map((image, idx) => {
            const safeSrc = image.src && isSafeMediaUrl(image.src) ? image.src : "";
            return (
              <figure key={`${image.src}-${idx}`} className="hpb-gallery-item">
                <div
                  className="hpb-gallery-item__frame"
                  style={{
                    borderRadius: RADIUS_MAP[radius],
                    aspectRatio: aspectRatio !== "auto" ? aspectRatio : "4/3",
                  }}
                >
                  {safeSrc ? (
                    <Image src={safeSrc} alt={image.alt || ""} width={800} height={600} unoptimized loading="eager" />
                  ) : (
                    <div className="hpb-media-empty">Missing image</div>
                  )}
                </div>
                {image.caption ? <figcaption>{image.caption}</figcaption> : null}
              </figure>
            );
          })}
        </div>
      </section>
    </BlockShell>
  );
}

export function VideoBlock({
  title,
  url,
  posterUrl,
  caption,
  aspectRatio = "16/9",
  radius = "lg",
  visibility,
}: {
  title: string;
  url: string;
  posterUrl: string;
  caption: string;
  aspectRatio: AspectRatioToken;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const embed = toSafeVideoEmbedUrl(url || "");
  const safePoster = posterUrl && isSafeMediaUrl(posterUrl) ? posterUrl : undefined;

  return (
    <BlockShell visibility={visibility}>
      <figure className="hpb-video">
        {title ? <h3 className="hpb-subheading">{title}</h3> : null}
        <div
          className="hpb-video__frame"
          style={{
            aspectRatio: aspectRatio !== "auto" ? aspectRatio : "16/9",
            borderRadius: RADIUS_MAP[radius],
          }}
        >
          {embed.kind === "iframe" ? (
            <iframe
              src={embed.src}
              title={title || "Embedded video"}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          ) : embed.kind === "video" ? (
            <video src={embed.src} poster={safePoster} controls preload="metadata" />
          ) : (
            <div className="hpb-media-empty">
              Enter a valid HTTPS YouTube, Vimeo, or MP4/WebM URL to preview video safely.
            </div>
          )}
        </div>
        {caption ? <figcaption>{caption}</figcaption> : null}
      </figure>
    </BlockShell>
  );
}

