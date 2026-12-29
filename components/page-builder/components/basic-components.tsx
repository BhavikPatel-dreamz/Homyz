import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import type { PageBuilderRootProps } from "../types/schema";
import {
  BORDER_MAP,
  FONT_FAMILY_MAP,
  FONT_SIZE_MAP,
  LINE_HEIGHT_MAP,
  RADIUS_MAP,
  SHADOW_MAP,
  SPACING_MAP,
  WIDTH_MAP,
  isSafeCssColor,
  isSafeMediaUrl,
  normalizeTextAlign,
  type AspectRatioToken,
  type BorderToken,
  type ButtonVariantToken,
  type FontFamilyToken,
  type FontSizeToken,
  type FontWeightToken,
  type LineHeightToken,
  type ObjectFitToken,
  type RadiusToken,
  type ResponsiveVisibility,
  type ShadowToken,
  type SpacingToken,
  type TextAlignToken,
  type WidthToken,
} from "../types/style-tokens";
import { resolveObjectPosition, type ImagePositionToken } from "../types/media";
import { BlockShell, SafeButtonLink, safeLinkHref, type SlotContent } from "./block-helpers";
import { BlockIcon } from "./icons";
import { useCmsSource } from "./use-cms-source";
import { RichText } from "@/components/information/rich-text";
import type { InformationBlock } from "@/lib/information/content";

const ink = "#182b24";
const muted = "#5f6d65";

export function HeadingBlock({
  text,
  level,
  align,
  color,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  margin,
  visibility,
}: {
  text: string;
  level: "h1" | "h2" | "h3";
  align: "left" | "center" | "right";
  color: string;
  fontFamily?: FontFamilyToken;
  fontSize?: FontSizeToken;
  fontWeight?: FontWeightToken;
  lineHeight?: LineHeightToken;
  margin?: SpacingToken;
  visibility?: ResponsiveVisibility;
}) {
  const Tag = level;
  const safeColor = isSafeCssColor(color) ? color : ink;
  return (
    <BlockShell visibility={visibility}>
      <Tag
        className="hpb-heading"
        style={{
          color: safeColor,
          textAlign: normalizeTextAlign(align),
          fontFamily: fontFamily ? FONT_FAMILY_MAP[fontFamily] : undefined,
          fontSize: fontSize ? FONT_SIZE_MAP[fontSize] : undefined,
          fontWeight: fontWeight ? Number(fontWeight) : undefined,
          lineHeight: lineHeight ? LINE_HEIGHT_MAP[lineHeight] : 1.15,
          marginBlock: margin ? SPACING_MAP[margin] : "0 14px",
        }}
      >
        {text}
      </Tag>
    </BlockShell>
  );
}

export function TextBlock({ text, align }: { text: string; align: "left" | "center" | "right" }) {
  return (
    <p style={{ color: "var(--hpb-muted, #5f6d65)", textAlign: normalizeTextAlign(align), lineHeight: 1.75, margin: "0 0 16px" }}>
      {text}
    </p>
  );
}

export function ParagraphBlock({
  text,
  align,
  fontFamily,
  fontSize,
  fontWeight,
  lineHeight,
  textColor,
  maxWidth,
  margin,
  visibility,
}: {
  text: string;
  align?: TextAlignToken;
  fontFamily?: FontFamilyToken;
  fontSize?: FontSizeToken;
  fontWeight?: FontWeightToken;
  lineHeight?: LineHeightToken;
  textColor?: string;
  maxWidth?: WidthToken;
  margin?: SpacingToken;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <p
        className="hpb-paragraph"
        style={{
          color: textColor && isSafeCssColor(textColor) ? textColor : "var(--hpb-muted, #5f6d65)",
          textAlign: normalizeTextAlign(align),
          fontFamily: fontFamily ? FONT_FAMILY_MAP[fontFamily] : undefined,
          fontSize: fontSize ? FONT_SIZE_MAP[fontSize] : undefined,
          fontWeight: fontWeight ? Number(fontWeight) : undefined,
          lineHeight: lineHeight ? LINE_HEIGHT_MAP[lineHeight] : 1.7,
          maxWidth: maxWidth && maxWidth !== "auto" ? WIDTH_MAP[maxWidth] : undefined,
          marginInline: align === "center" ? "auto" : undefined,
          marginBlock: margin ? SPACING_MAP[margin] : "0 16px",
        }}
      >
        {text}
      </p>
    </BlockShell>
  );
}

export function RichTextBlock({
  content,
  maxWidth,
  textColor,
  fontSize,
  lineHeight,
  padding,
  visibility,
}: {
  content: ReactNode;
  maxWidth?: WidthToken;
  textColor?: string;
  fontSize?: FontSizeToken;
  lineHeight?: LineHeightToken;
  padding?: SpacingToken;
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell
      visibility={visibility}
      className="homyz-puck-richtext"
      style={{
        maxWidth: maxWidth && maxWidth !== "auto" ? WIDTH_MAP[maxWidth] : undefined,
        color: textColor && isSafeCssColor(textColor) ? textColor : undefined,
        fontSize: fontSize ? FONT_SIZE_MAP[fontSize] : undefined,
        lineHeight: lineHeight ? LINE_HEIGHT_MAP[lineHeight] : undefined,
        paddingBlock: padding ? SPACING_MAP[padding] : undefined,
      }}
    >
      {content}
    </BlockShell>
  );
}

export function ListBlock({
  heading,
  style = "bullet",
  items = [],
  textColor,
  gap = "xs",
  visibility,
}: {
  heading: string;
  style: "bullet" | "numbered" | "check";
  items: Array<{ text: string; description?: string }>;
  textColor?: string;
  gap?: SpacingToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeColor = textColor && isSafeCssColor(textColor) ? textColor : undefined;
  return (
    <BlockShell visibility={visibility} className="hpb-list-block">
      {heading ? <h3 className="hpb-subheading">{heading}</h3> : null}
      {style === "numbered" ? (
        <ol className="hpb-list hpb-list--ordered" style={{ gap: SPACING_MAP[gap], color: safeColor }}>
          {items.map((item, idx) => (
            <li key={`${item.text}-${idx}`}>
              <span className="hpb-list__title">{item.text}</span>
              {item.description ? <p className="hpb-list__desc">{item.description}</p> : null}
            </li>
          ))}
        </ol>
      ) : (
        <ul
          className={`hpb-list ${style === "check" ? "hpb-list--check" : "hpb-list--bullet"}`}
          style={{ gap: SPACING_MAP[gap], color: safeColor }}
        >
          {items.map((item, idx) => (
            <li key={`${item.text}-${idx}`}>
              {style === "check" ? (
                <span className="hpb-list__check-icon">
                  <BlockIcon name="check" size={16} />
                </span>
              ) : null}
              <div>
                <span className="hpb-list__title">{item.text}</span>
                {item.description ? <p className="hpb-list__desc">{item.description}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </BlockShell>
  );
}

export function QuoteBlock({
  quote,
  author,
  role,
  variant = "bordered",
  accentColor,
  backgroundColor,
  visibility,
}: {
  quote: string;
  author: string;
  role: string;
  variant: "bordered" | "card" | "centered";
  accentColor?: string;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const accent = accentColor && isSafeCssColor(accentColor) ? accentColor : "var(--hpb-primary, #157a55)";
  const bg = backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined;
  return (
    <BlockShell visibility={visibility}>
      <figure
        className={`hpb-quote hpb-quote--${variant}`}
        style={{
          borderInlineStartColor: variant === "bordered" ? accent : undefined,
          backgroundColor: bg,
        }}
      >
        <blockquote>“{quote}”</blockquote>
        {(author || role) ? (
          <figcaption>
            {author ? <strong>{author}</strong> : null}
            {role ? <span>{author ? ` · ${role}` : role}</span> : null}
          </figcaption>
        ) : null}
      </figure>
    </BlockShell>
  );
}

export function DividerBlock({
  style = "solid",
  color,
  margin = "md",
  maxWidth = "full",
  visibility,
}: {
  style: "solid" | "dashed" | "subtle";
  color?: string;
  margin?: SpacingToken;
  maxWidth?: WidthToken;
  visibility?: ResponsiveVisibility;
}) {
  const borderColor = color && isSafeCssColor(color)
    ? color
    : style === "subtle"
      ? "#eceff1"
      : "#dce5df";
  return (
    <BlockShell visibility={visibility}>
      <hr
        className="hpb-divider"
        style={{
          borderTopStyle: style === "dashed" ? "dashed" : "solid",
          borderTopColor: borderColor,
          marginBlock: SPACING_MAP[margin],
          maxWidth: maxWidth !== "auto" ? WIDTH_MAP[maxWidth] : undefined,
        }}
      />
    </BlockShell>
  );
}

export function ImageBlock({
  src,
  alt,
  caption,
  radius = 18,
  aspectRatio = "16/9",
  objectFit = "cover",
  objectPosition = "center",
  align = "start",
  width,
  height,
  decorative = false,
  lazyLoad = true,
  maxWidth = "full",
  visibility,
}: {
  src: string;
  alt: string;
  caption: string;
  radius: number;
  aspectRatio?: AspectRatioToken;
  objectFit?: ObjectFitToken;
  objectPosition?: ImagePositionToken;
  align?: TextAlignToken;
  width?: number;
  height?: number;
  decorative?: boolean;
  lazyLoad?: boolean;
  maxWidth?: WidthToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeSrc = src && isSafeMediaUrl(src) ? src : "";
  const marginInline =
    align === "center" ? "auto" : align === "end" || align === "right" ? "auto 0" : undefined;
  const resolvedWidth = width && width > 0 ? width : 1200;
  const resolvedHeight = height && height > 0 ? height : 675;
  return (
    <BlockShell visibility={visibility}>
      <figure
        style={{
          margin: 0,
          marginInline,
          maxWidth: width && width > 0 ? width : maxWidth && maxWidth !== "auto" ? WIDTH_MAP[maxWidth] : undefined,
        }}
      >
        {safeSrc ? (
          <Image
            src={safeSrc}
            alt={decorative ? "" : alt || ""}
            aria-hidden={decorative || undefined}
            width={resolvedWidth}
            height={resolvedHeight}
            sizes="(max-width: 760px) 100vw, 60vw"
            loading={lazyLoad ? "lazy" : "eager"}
            unoptimized
            style={{
              width: "100%",
              height: height && height > 0 ? height : "auto",
              aspectRatio: aspectRatio && aspectRatio !== "auto" ? aspectRatio : undefined,
              objectFit,
              objectPosition: resolveObjectPosition(objectPosition),
              borderRadius: radius,
              display: "block",
            }}
          />
        ) : (
          <div className="hpb-media-empty">Select an image from the Media Library to display media.</div>
        )}
        {caption ? (
          <figcaption style={{ color: muted, fontSize: 13, marginTop: 8 }}>{caption}</figcaption>
        ) : null}
      </figure>
    </BlockShell>
  );
}

export function ButtonBlock({
  label,
  href,
  variant = "primary",
  align,
  openInNewTab = false,
  fullWidth = false,
  visibility,
}: {
  label: string;
  href: string;
  variant: ButtonVariantToken;
  align?: TextAlignToken;
  openInNewTab?: boolean;
  fullWidth?: boolean;
  visibility?: ResponsiveVisibility;
}) {
  const justify =
    align === "center" ? "center" : align === "end" || align === "right" ? "flex-end" : "flex-start";
  return (
    <BlockShell
      visibility={visibility}
      style={{ display: "flex", justifyContent: justify }}
    >
      <SafeButtonLink
        label={label}
        href={href}
        variant={variant}
        openInNewTab={openInNewTab}
        fullWidth={fullWidth}
      />
    </BlockShell>
  );
}

export function SectionBlock({
  eyebrow,
  title,
  subtitle,
  background,
  padding,
  border,
  radius,
  maxWidth = "full",
  minHeight,
  visibility,
  content: Content,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  background: string;
  padding: "compact" | "comfortable" | "spacious";
  border?: BorderToken;
  radius?: RadiusToken;
  maxWidth?: WidthToken;
  minHeight?: number;
  visibility?: ResponsiveVisibility;
  content: SlotContent;
}) {
  const verticalPadding = padding === "compact" ? 28 : padding === "spacious" ? 80 : 52;
  const safeBg = background && isSafeCssColor(background) ? background : "#f3f7f4";
  return (
    <BlockShell visibility={visibility}>
      <section
        className="hpb-section"
        style={{
          background: safeBg,
          borderRadius: radius ? RADIUS_MAP[radius] : "24px",
          border: border ? BORDER_MAP[border] : undefined,
          padding: `${verticalPadding}px clamp(20px, 4vw, 56px)`,
          marginBlock: "20px",
          marginInline: "auto",
          maxWidth: maxWidth && maxWidth !== "auto" ? WIDTH_MAP[maxWidth] : undefined,
          minHeight: minHeight && minHeight > 0 ? minHeight : undefined,
        }}
      >
        {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
        {title ? (
          <h2 style={{ color: "var(--hpb-fg, #182b24)", margin: "0 0 12px", fontSize: "clamp(24px, 3vw, 36px)" }}>
            {title}
          </h2>
        ) : null}
        {subtitle ? (
          <p style={{ color: "var(--hpb-muted, #5f6d65)", margin: "0 0 22px", maxWidth: "68ch", lineHeight: 1.65 }}>
            {subtitle}
          </p>
        ) : null}
        <Content />
      </section>
    </BlockShell>
  );
}

export function ContainerBlock({
  maxWidth,
  padding,
  backgroundColor,
  radius,
  border,
  shadow,
  visibility,
  content: Content,
}: {
  maxWidth: "narrow" | "standard" | "wide";
  padding: number;
  backgroundColor?: string;
  radius?: RadiusToken;
  border?: BorderToken;
  shadow?: ShadowToken;
  visibility?: ResponsiveVisibility;
  content: SlotContent;
}) {
  const width = maxWidth === "narrow" ? 720 : maxWidth === "wide" ? 1320 : 1080;
  return (
    <BlockShell visibility={visibility}>
      <div
        style={{
          width: "100%",
          maxWidth: width,
          marginInline: "auto",
          paddingInline: padding,
          paddingBlock: backgroundColor || border ? Math.max(16, Math.round(padding * 0.7)) : undefined,
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
          borderRadius: radius ? RADIUS_MAP[radius] : undefined,
          border: border ? BORDER_MAP[border] : undefined,
          boxShadow: shadow ? SHADOW_MAP[shadow] : undefined,
        }}
      >
        <Content />
      </div>
    </BlockShell>
  );
}

export function ColumnsBlock({
  layout,
  gap,
  left: Left,
  right: Right,
}: {
  layout: "balanced" | "content";
  gap: number;
  left: SlotContent;
  right: SlotContent;
}) {
  return (
    <div className={`homyz-puck-columns homyz-puck-columns--${layout}`} style={{ gap }}>
      <Left />
      <Right />
    </div>
  );
}

export function CardBlock({
  eyebrow,
  title,
  body,
  accent,
  relatedPage,
}: {
  eyebrow: string;
  title: string;
  body: string;
  accent: string;
  relatedPage: { title: string; href: string } | null;
}) {
  const safeAccent = accent && isSafeCssColor(accent) ? accent : "#157a55";
  return (
    <article className="homyz-puck-card" style={{ borderTopColor: safeAccent }}>
      {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
      <h3>{title}</h3>
      <p>{body}</p>
      {relatedPage?.href ? (
        <a href={safeLinkHref(relatedPage.href)}>{relatedPage.title || "Open page"} →</a>
      ) : null}
    </article>
  );
}

export function HeroBlock({
  eyebrow,
  title,
  description,
  variant,
  showBadge,
  badgeText,
  imageUrl,
  imageAlt,
  imageObjectFit = "cover",
  imageObjectPosition = "center",
  decorativeImage = false,
  backgroundColor,
  backgroundImage,
  overlayOpacity = 68,
  padding,
  radius,
  shadow,
  minHeight,
  align,
  visibility,
  content: Content,
}: {
  eyebrow: string;
  title: string;
  description: string;
  variant: "light" | "forest";
  showBadge: boolean;
  badgeText: string;
  imageUrl: string;
  imageAlt?: string;
  imageObjectFit?: ObjectFitToken;
  imageObjectPosition?: ImagePositionToken;
  decorativeImage?: boolean;
  backgroundColor?: string;
  backgroundImage?: string;
  overlayOpacity?: number;
  padding?: SpacingToken;
  radius?: RadiusToken;
  shadow?: ShadowToken;
  minHeight?: number;
  align?: TextAlignToken;
  visibility?: ResponsiveVisibility;
  content: SlotContent;
}) {
  const dark = variant === "forest";
  const safeImage = imageUrl && isSafeMediaUrl(imageUrl) ? imageUrl : "";
  const safeBgImage = backgroundImage && isSafeMediaUrl(backgroundImage) ? backgroundImage : "";
  const alpha = Math.max(0, Math.min(95, Number(overlayOpacity ?? 68))) / 100;
  const style: CSSProperties = {
    backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
    backgroundImage: safeBgImage ? `linear-gradient(rgba(15,28,22,${alpha}), rgba(15,28,22,${alpha})), url(${safeBgImage})` : undefined,
    backgroundSize: safeBgImage ? "cover" : undefined,
    backgroundPosition: safeBgImage ? "center" : undefined,
    padding: padding ? SPACING_MAP[padding] : undefined,
    borderRadius: radius ? RADIUS_MAP[radius] : undefined,
    boxShadow: shadow ? SHADOW_MAP[shadow] : undefined,
    minHeight: minHeight && minHeight > 0 ? minHeight : undefined,
    textAlign: normalizeTextAlign(align),
  };

  return (
    <BlockShell visibility={visibility}>
      <header
        className={`homyz-puck-hero${dark || safeBgImage ? " homyz-puck-hero--forest" : ""}${!safeImage ? " homyz-puck-hero--single" : ""}`}
        style={style}
      >
        <div className="homyz-puck-hero__copy">
          {showBadge && badgeText ? <span className="homyz-puck-badge">{badgeText}</span> : null}
          {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
          <h1>{title}</h1>
          <p className="homyz-puck-hero__description">{description}</p>
          <div
            className="homyz-puck-hero__actions"
            style={{ justifyContent: align === "center" ? "center" : align === "end" || align === "right" ? "flex-end" : undefined }}
          >
            <Content />
          </div>
        </div>
        {safeImage ? (
          <Image
            src={safeImage}
            alt={decorativeImage ? "" : imageAlt || ""}
            aria-hidden={decorativeImage || undefined}
            width={1200}
            height={900}
            sizes="(max-width: 760px) 100vw, 45vw"
            loading="eager"
            unoptimized
            className="homyz-puck-hero__image"
            style={{
              objectFit: imageObjectFit,
              objectPosition: resolveObjectPosition(imageObjectPosition),
            }}
          />
        ) : null}
      </header>
    </BlockShell>
  );
}

export function FaqBlock({
  cmsSource,
  title,
  items = [],
  settings,
  accentColor,
  visibility,
}: {
  cmsSource?: import("../types/cms-source").CmsSource;
  title: string;
  items: Array<{ question: string; answer: string }>;
  settings: { startOpen: boolean; compact: boolean };
  accentColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const live = cmsSource && cmsSource.mode !== "static";
  const safeAccent = accentColor && isSafeCssColor(accentColor) ? accentColor : undefined;
  return (
    <BlockShell visibility={visibility}>
      <section id="questions" className={`homyz-puck-faq${settings?.compact ? " homyz-puck-faq--compact" : ""}`}>
        {title ? <h2 style={{ color: safeAccent }}>{title}</h2> : null}
        {live && dynamic.loading ? <p>Loading FAQs…</p> : null}
        {(live ? dynamic.items : items).map((item, index) => (
          <details key={`${"question" in item ? item.question : item.id}-${index}`} open={settings?.startOpen && index === 0}>
            <summary>{"question" in item ? item.question : item.title}{"status" in item && item.status !== "PUBLISHED" ? <small> · {item.status}</small> : null}</summary>
            {"question" in item ? <p>{item.answer}</p> : <RichText blocks={item.answer as InformationBlock[] ?? []} locale={item.locale} />}
          </details>
        ))}
      </section>
    </BlockShell>
  );
}

export function SpacerBlock({
  height,
  tone,
  visibility,
}: {
  height: number;
  tone: "none" | "line";
  visibility?: ResponsiveVisibility;
}) {
  return (
    <BlockShell visibility={visibility}>
      <div
        aria-hidden="true"
        style={{
          height: Math.max(0, Math.min(320, Number(height) || 0)),
          borderBottom: tone === "line" ? "1px solid #dce5df" : undefined,
        }}
      />
    </BlockShell>
  );
}

export function PageRoot({
  title,
  description,
  background,
  fontFamily = "inter",
  backgroundColor,
  foregroundColor,
  primaryColor = "#157a55",
  secondaryColor = "#1f1f1f",
  buttonTextColor = "#ffffff",
  borderRadius = "lg",
  contentWidth = "wide",
  pageSpacing = "md",
  sectionSpacing = "COMFORTABLE",
  baseFontSize = "base",
  lineHeight = "normal",
  showPageIntro = true,
  direction = "auto",
  backgroundImage,
  backgroundOverlayOpacity = 0,
  children,
}: PageBuilderRootProps & { children: ReactNode }) {
  const bg =
    backgroundColor && isSafeCssColor(backgroundColor)
      ? backgroundColor
      : background === "mist"
        ? "#f5f7f5"
        : "#ffffff";
  const fg = foregroundColor && isSafeCssColor(foregroundColor) ? foregroundColor : "#182b24";
  const primary = isSafeCssColor(primaryColor) ? primaryColor : "#157a55";
  const secondary = isSafeCssColor(secondaryColor) ? secondaryColor : "#1f1f1f";
  const btnFg = isSafeCssColor(buttonTextColor) ? buttonTextColor : "#ffffff";
  const safeBgImg = backgroundImage && isSafeMediaUrl(backgroundImage) ? backgroundImage : "";
  const overlayAlpha = Math.max(0, Math.min(90, Number(backgroundOverlayOpacity ?? 0))) / 100;

  const rootStyle: CSSProperties = {
    background: bg,
    backgroundImage: safeBgImg
      ? `linear-gradient(rgba(255,255,255,${overlayAlpha}), rgba(255,255,255,${overlayAlpha})), url(${safeBgImg})`
      : undefined,
    backgroundSize: safeBgImg ? "cover" : undefined,
    backgroundPosition: safeBgImg ? "center" : undefined,
    color: fg,
    fontFamily: FONT_FAMILY_MAP[fontFamily] ?? FONT_FAMILY_MAP.inter,
    fontSize: FONT_SIZE_MAP[baseFontSize] ?? FONT_SIZE_MAP.base,
    lineHeight: LINE_HEIGHT_MAP[lineHeight] ?? LINE_HEIGHT_MAP.normal,
    padding: SPACING_MAP[pageSpacing] ?? "1.5rem",
    ["--hpb-primary" as string]: primary,
    ["--hpb-secondary" as string]: secondary,
    ["--hpb-btn-fg" as string]: btnFg,
    ["--hpb-fg" as string]: fg,
    ["--hpb-muted" as string]: "#5f6d65",
    ["--hpb-radius" as string]: RADIUS_MAP[borderRadius] ?? "18px",
    ["--hpb-section-gap" as string]: sectionSpacing === "COMPACT" ? "1rem" : sectionSpacing === "SPACIOUS" ? "4rem" : "2rem",
  };

  return (
    <main
      className="homyz-puck-page"
      dir={direction === "auto" ? undefined : direction}
      style={rootStyle}
    >
      {showPageIntro && (title || description) ? (
        <div
          className="homyz-puck-page__intro"
          style={{ maxWidth: WIDTH_MAP[contentWidth] ?? "1320px" }}
        >
          {title ? <h1>{title}</h1> : null}
          {description ? <p>{description}</p> : null}
        </div>
      ) : null}
      <div
        className="homyz-puck-page__content"
        style={{ maxWidth: WIDTH_MAP[contentWidth] ?? "1320px" }}
      >
        {children}
      </div>
    </main>
  );
}
