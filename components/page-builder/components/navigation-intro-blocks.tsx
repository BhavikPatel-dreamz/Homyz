import {
  BORDER_MAP,
  RADIUS_MAP,
  SPACING_MAP,
  isSafeCssColor,
  isSafeMediaUrl,
  normalizeTextAlign,
  type BorderToken,
  type RadiusToken,
  type ResponsiveVisibility,
  type SpacingToken,
  type TextAlignToken,
} from "../types/style-tokens";
import type { NavLinkItem } from "../types/schema";
import { BlockShell, SafeButtonLink, safeLinkHref } from "./block-helpers";
import { BlockIcon } from "./icons";
import { useCmsSource } from "./use-cms-source";
import type { CmsSource } from "../types/cms-source";

export function HeaderBlock({
  cmsSource,
  brandLabel,
  logoUrl,
  logoHref,
  useSharedHomyzNav,
  links = [],
  ctaLabel,
  ctaHref,
  sticky,
  backgroundColor,
  textColor,
  border,
  visibility,
}: {
  cmsSource?: CmsSource;
  brandLabel: string;
  logoUrl?: string;
  logoHref: string;
  useSharedHomyzNav: boolean;
  links: NavLinkItem[];
  ctaLabel: string;
  ctaHref: string;
  sticky: boolean;
  backgroundColor?: string;
  textColor?: string;
  border?: BorderToken;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const visibleLinks = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => item.href && !item.missing).map((item) => ({ label: item.title, href: item.href! })) : links;
  const safeLogo = logoUrl && isSafeMediaUrl(logoUrl) ? logoUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <header
        className={`hpb-header${sticky ? " is-sticky" : ""}`}
        style={{
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
          color: textColor && isSafeCssColor(textColor) ? textColor : undefined,
          border: border ? BORDER_MAP[border] : undefined,
        }}
      >
        <div className="hpb-header__inner">
          <a href={safeLinkHref(logoHref)} className="hpb-header__brand">
            {safeLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element -- dynamic media library logo URL */
              <img src={safeLogo} alt={brandLabel || "Homyz"} className="hpb-header__logo-img" />
            ) : (
              <>
                <span className="hpb-header__mark" aria-hidden="true">H</span>
                <span>{brandLabel || "Homyz"}</span>
              </>
            )}
          </a>
          <nav aria-label="Page header navigation" className="hpb-header__nav">
            {visibleLinks.map((link, idx) => (
              <a key={`${link.label}-${idx}`} href={safeLinkHref(link.href)}>
                {link.label}
              </a>
            ))}
          </nav>
          {ctaLabel ? (
            <SafeButtonLink label={ctaLabel} href={ctaHref} variant="primary" />
          ) : null}
        </div>
        {useSharedHomyzNav ? (
          <p className="hpb-shared-note">
            Shared Homyz navigation reference enabled — public pages reuse the global Homyz header rather than duplicating it.
          </p>
        ) : null}
      </header>
    </BlockShell>
  );
}

export function FooterBlock({
  cmsSource,
  brandLabel,
  logoUrl,
  description,
  useSharedHomyzFooter,
  columns = [],
  copyright,
  backgroundColor,
  textColor,
  visibility,
}: {
  cmsSource?: CmsSource;
  brandLabel: string;
  logoUrl?: string;
  description: string;
  useSharedHomyzFooter: boolean;
  columns: Array<{ heading: string; links: NavLinkItem[] }>;
  copyright: string;
  backgroundColor?: string;
  textColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const visibleColumns = cmsSource && cmsSource.mode !== "static" ? [{ heading: "Explore", links: dynamic.items.filter((item) => item.href && !item.missing).map((item) => ({ label: item.title, href: item.href! })) }] : columns;
  const safeLogo = logoUrl && isSafeMediaUrl(logoUrl) ? logoUrl : "";
  return (
    <BlockShell visibility={visibility}>
      <footer
        className="hpb-footer"
        style={{
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
          color: textColor && isSafeCssColor(textColor) ? textColor : undefined,
        }}
      >
        {useSharedHomyzFooter ? (
          <p className="hpb-shared-note">
            Shared Homyz footer reference enabled — public pages reuse the versioned CMS footer configuration.
          </p>
        ) : null}
        <div className="hpb-footer__grid">
          <div className="hpb-footer__brand-col">
            {safeLogo ? (
              /* eslint-disable-next-line @next/next/no-img-element -- dynamic media library logo URL */
              <img src={safeLogo} alt={brandLabel || "Homyz"} className="hpb-footer__logo-img" />
            ) : (
              <strong className="hpb-footer__brand">{brandLabel || "Homyz"}</strong>
            )}
            {description ? <p>{description}</p> : null}
          </div>
          {visibleColumns.map((column, colIdx) => (
            <div key={`${column.heading}-${colIdx}`} className="hpb-footer__col">
              <h4>{column.heading}</h4>
              <ul>
                {(column.links ?? []).map((link, linkIdx) => (
                  <li key={`${link.label}-${linkIdx}`}>
                    <a href={safeLinkHref(link.href)}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {copyright ? <div className="hpb-footer__bottom">{copyright}</div> : null}
      </footer>
    </BlockShell>
  );
}

export function BreadcrumbBlock({
  cmsSource,
  items = [],
  separator = "/",
  align = "start",
  textColor,
  visibility,
}: {
  cmsSource?: CmsSource;
  items: NavLinkItem[];
  separator: "/" | "›" | "•";
  align?: TextAlignToken;
  textColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const visibleItems = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => item.href && !item.missing).map((item) => ({ label: item.title, href: item.href! })) : items;
  const justify =
    align === "center" ? "center" : align === "end" || align === "right" ? "flex-end" : "flex-start";
  return (
    <BlockShell visibility={visibility}>
      <nav
        aria-label="Breadcrumb"
        className="hpb-breadcrumb"
        style={{
          justifyContent: justify,
          color: textColor && isSafeCssColor(textColor) ? textColor : undefined,
        }}
      >
        <ol>
          {visibleItems.map((item, idx) => {
            const isLast = idx === visibleItems.length - 1;
            return (
              <li key={`${item.label}-${idx}`}>
                {isLast ? (
                  <span aria-current="page">{item.label}</span>
                ) : (
                  <a href={safeLinkHref(item.href)}>{item.label}</a>
                )}
                {!isLast ? (
                  <span aria-hidden="true" className="hpb-breadcrumb__sep">
                    {separator}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </nav>
    </BlockShell>
  );
}

export function NavigationMenuBlock({
  cmsSource,
  title,
  orientation = "horizontal",
  links = [],
  variant = "pills",
  align = "start",
  backgroundColor,
  visibility,
}: {
  cmsSource?: CmsSource;
  title: string;
  orientation: "horizontal" | "vertical";
  links: NavLinkItem[];
  variant: "pills" | "underline" | "cards";
  align?: TextAlignToken;
  backgroundColor?: string;
  visibility?: ResponsiveVisibility;
}) {
  const dynamic = useCmsSource(cmsSource);
  const visibleLinks = cmsSource && cmsSource.mode !== "static" ? dynamic.items.filter((item) => item.href && !item.missing).map((item) => ({ label: item.title, href: item.href! })) : links;
  const justify =
    align === "center" ? "center" : align === "end" || align === "right" ? "flex-end" : "flex-start";
  return (
    <BlockShell visibility={visibility}>
      <nav
        aria-label={title || "Section navigation"}
        className={`hpb-nav-menu hpb-nav-menu--${orientation} hpb-nav-menu--${variant}`}
        style={{
          backgroundColor: backgroundColor && isSafeCssColor(backgroundColor) ? backgroundColor : undefined,
        }}
      >
        {title ? <p className="hpb-nav-menu__title">{title}</p> : null}
        <div className="hpb-nav-menu__links" style={{ justifyContent: orientation === "horizontal" ? justify : undefined }}>
          {visibleLinks.map((link, idx) => (
            <a key={`${link.label}-${idx}`} href={safeLinkHref(link.href)}>
              {link.label}
            </a>
          ))}
        </div>
      </nav>
    </BlockShell>
  );
}

export function SearchHeroBlock({
  eyebrow,
  title,
  subtitle,
  placeholder,
  buttonLabel,
  searchTarget,
  popularTags = [],
  variant = "dark",
  backgroundImage,
  overlayOpacity = 74,
  visibility,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  placeholder: string;
  buttonLabel: string;
  searchTarget: "/help/search" | "/hosting-resources/search";
  audience: "PUBLIC" | "GUEST" | "HOST";
  popularTags: Array<{ label: string; query: string }>;
  variant: "dark" | "light" | "sage";
  backgroundImage?: string;
  overlayOpacity?: number;
  visibility?: ResponsiveVisibility;
}) {
  const safeBg = backgroundImage && isSafeMediaUrl(backgroundImage) ? backgroundImage : "";
  const alpha = Math.max(0, Math.min(95, Number(overlayOpacity ?? 74))) / 100;
  return (
    <BlockShell visibility={visibility}>
      <section
        className={`hpb-search-hero hpb-search-hero--${variant}`}
        style={
          safeBg
            ? {
                backgroundImage: `linear-gradient(rgba(18,32,26,${alpha}), rgba(18,32,26,${alpha})), url(${safeBg})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : undefined
        }
      >
        {eyebrow ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {subtitle ? <p className="hpb-search-hero__subtitle">{subtitle}</p> : null}
        <form action={safeLinkHref(searchTarget)} method="get" className="hpb-search-bar" role="search">
          <span className="hpb-search-bar__icon" aria-hidden="true">
            <BlockIcon name="search" size={18} />
          </span>
          <input
            type="search"
            name="q"
            aria-label={placeholder || "Search"}
            placeholder={placeholder || "Search articles, guides, and policies"}
          />
          <button type="submit">{buttonLabel || "Search"}</button>
        </form>
        {popularTags.length > 0 ? (
          <div className="hpb-tag-row">
            {popularTags.map((tag, idx) => (
              <a
                key={`${tag.label}-${idx}`}
                href={`${safeLinkHref(searchTarget)}?q=${encodeURIComponent(tag.query)}`}
              >
                {tag.label}
              </a>
            ))}
          </div>
        ) : null}
      </section>
    </BlockShell>
  );
}

export function PageHeaderBlock({
  eyebrow,
  title,
  subtitle,
  variant = "default",
  breadcrumbs = [],
  actions = [],
  align = "start",
  showDivider = true,
  backgroundColor,
  backgroundImage,
  textColor,
  padding = "md",
  visibility,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  variant?: "default" | "editorial";
  breadcrumbs?: NavLinkItem[];
  actions?: Array<{ label: string; href: string; style?: "primary" | "secondary" }>;
  align?: TextAlignToken;
  showDivider: boolean;
  backgroundColor?: string;
  backgroundImage?: string;
  textColor?: string;
  padding?: SpacingToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeBgImg = backgroundImage && isSafeMediaUrl(backgroundImage) ? backgroundImage : "";
  const isEditorial = variant === "editorial";
  const resolvedBg = backgroundColor && isSafeCssColor(backgroundColor)
    ? backgroundColor
    : isEditorial
      ? "#f5f3ef"
      : undefined;
  const safeActions = (actions ?? []).filter((a) => a && a.label && a.href);
  return (
    <BlockShell visibility={visibility}>
      <header
        className={`hpb-page-header${isEditorial ? " hpb-page-header--editorial" : ""}${showDivider && !isEditorial ? " has-divider" : ""}${safeBgImg ? " has-bg-image" : ""}`}
        style={{
          textAlign: normalizeTextAlign(align),
          backgroundColor: resolvedBg,
          backgroundImage: safeBgImg ? `linear-gradient(rgba(20,38,30,.66), rgba(20,38,30,.66)), url(${safeBgImg})` : undefined,
          backgroundSize: safeBgImg ? "cover" : undefined,
          backgroundPosition: safeBgImg ? "center" : undefined,
          color: textColor && isSafeCssColor(textColor) ? textColor : safeBgImg ? "#ffffff" : undefined,
          paddingBlock: isEditorial ? undefined : SPACING_MAP[padding],
          paddingInline: safeBgImg ? "1.75rem" : undefined,
          borderRadius: safeBgImg ? "18px" : undefined,
        }}
      >
        <div className={isEditorial ? "hpb-page-header__inner" : undefined}>
          {breadcrumbs.length > 0 ? (
            <nav aria-label="Breadcrumb" className="hpb-page-header__crumbs">
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <span key={`${crumb.label}-${idx}`}>
                    {isLast ? (
                      <span>{crumb.label}</span>
                    ) : (
                      <a href={safeLinkHref(crumb.href)}>{crumb.label}</a>
                    )}
                    {!isLast ? <span className="hpb-page-header__sep">/</span> : null}
                  </span>
                );
              })}
            </nav>
          ) : null}
          {eyebrow && !isEditorial ? <p className="homyz-puck-eyebrow">{eyebrow}</p> : null}
          <h1>{title}</h1>
          {subtitle ? (
            <p className="hpb-page-header__subtitle" style={{ marginInline: align === "center" ? "auto" : undefined }}>
              {subtitle}
            </p>
          ) : null}
          {safeActions.length > 0 ? (
            <div className="hpb-page-header__actions">
              {safeActions.map((action, idx) => (
                <a
                  key={`${action.href}-${idx}`}
                  href={safeLinkHref(action.href)}
                  className={`hpb-page-header__action${action.style === "secondary" || (action.style !== "primary" && idx > 0) ? " is-secondary" : " is-primary"}`}
                >
                  {action.label}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </header>
    </BlockShell>
  );
}

export function BannerBlock({
  badge,
  title,
  description,
  ctaLabel,
  ctaHref,
  variant = "accent",
  backgroundImage,
  align = "start",
  radius = "lg",
  visibility,
}: {
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  variant: "accent" | "forest" | "info" | "neutral";
  backgroundImage?: string;
  align?: TextAlignToken;
  radius?: RadiusToken;
  visibility?: ResponsiveVisibility;
}) {
  const safeBgImg = backgroundImage && isSafeMediaUrl(backgroundImage) ? backgroundImage : "";
  return (
    <BlockShell visibility={visibility}>
      <div
        className={`hpb-banner hpb-banner--${variant}`}
        style={{
          borderRadius: RADIUS_MAP[radius],
          textAlign: normalizeTextAlign(align),
          backgroundImage: safeBgImg ? `linear-gradient(rgba(18,34,27,.72), rgba(18,34,27,.72)), url(${safeBgImg})` : undefined,
          backgroundSize: safeBgImg ? "cover" : undefined,
          backgroundPosition: safeBgImg ? "center" : undefined,
          color: safeBgImg ? "#ffffff" : undefined,
        }}
      >
        <div className="hpb-banner__copy">
          {badge ? <span className="hpb-banner__badge">{badge}</span> : null}
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        {ctaLabel ? (
          <SafeButtonLink
            label={ctaLabel}
            href={ctaHref}
            variant={variant === "forest" ? "accent" : "secondary"}
          />
        ) : null}
      </div>
    </BlockShell>
  );
}
