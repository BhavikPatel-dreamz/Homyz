"use client";

/* eslint-disable @next/next/no-img-element -- Admin media picker assets may come from uploaded media paths or external CDNs */

import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import {
  createDefaultMarketingConfig,
  getDefaultMarketingAppearance,
  isAllowedInternalRoute,
  isSafeLinkUrl,
  isSafeMediaUrl,
  isValidHttpUrl,
  isValidHttpsUrl,
  type FeatureIconId,
  type MarketingConfig,
  type MarketingReviewItem,
  type MarketingSectionTemplateId,
} from "@/lib/cms/marketing-sections";

export interface MarketingRenderedReview extends MarketingReviewItem {
  authorAvatar?: string | null;
}

export interface MarketingSectionRenderModel {
  templateId: MarketingSectionTemplateId;
  title?: string;
  subtitle?: string;
  description?: string;
  marketingConfig?: MarketingConfig;
  resolvedCtaHref?: string | null;
  resolvedReviews?: MarketingRenderedReview[];
}

function FeatureIconSvg({ icon }: { icon: FeatureIconId }) {
  const common = "size-5";
  switch (icon) {
    case "check-badge":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    case "headphones":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 13a8 8 0 0116 0v4a2 2 0 01-2 2h-1a1 1 0 01-1-1v-4a1 1 0 011-1h3M4 13v4a2 2 0 002 2h1a1 1 0 001-1v-4a1 1 0 00-1-1H4z" />
        </svg>
      );
    case "calendar":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
        </svg>
      );
    case "sparkles":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
        </svg>
      );
    case "home":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75" />
        </svg>
      );
    case "globe":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582" />
        </svg>
      );
    case "award":
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 01-.982-3.172M9.497 14.25a7.454 7.454 0 00.981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 007.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M18.75 4.236c.982.143 1.954.317 2.916.52A6.003 6.003 0 0116.27 9.728M18.75 4.236V4.5c0 2.108-.966 3.99-2.48 5.228" />
        </svg>
      );
    case "shield":
    default:
      return (
        <svg className={common} fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
        </svg>
      );
  }
}

function resolveMarketingCtaHref(
  cta: MarketingConfig["cta"],
  serverResolvedHref?: string | null,
): string | null {
  if (typeof serverResolvedHref === "string" && serverResolvedHref.trim()) {
    return serverResolvedHref;
  }
  const ref = cta.targetReference.trim();
  if (!ref) return null;
  if (cta.targetType === "INTERNAL_PAGE") return isAllowedInternalRoute(ref) ? ref : null;
  if (cta.targetType === "PROPERTY") return `/listings/${encodeURIComponent(ref)}`;
  if (cta.targetType === "DESTINATION") {
    return `/listings?destination=${encodeURIComponent(cta.targetLabel.trim() || ref)}`;
  }
  if (cta.targetType === "EXTERNAL_URL" && isValidHttpsUrl(ref)) return ref;
  return null;
}

function MarketingCtaButton({
  cta,
  appearance,
  interactiveLinks,
  resolvedHref,
}: {
  cta: MarketingConfig["cta"];
  appearance: NonNullable<MarketingConfig["appearance"]>;
  interactiveLinks: boolean;
  resolvedHref?: string | null;
}) {
  const { t } = useLanguage();
  if (!cta.enabled || !cta.label.trim()) return null;
  const href = interactiveLinks
    ? (resolvedHref ?? null)
    : resolveMarketingCtaHref(cta, resolvedHref);
  if (interactiveLinks && !href) return null;

  const className = "inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-medium shadow-xs transition-opacity hover:opacity-90";
  const style = {
    backgroundColor: appearance.ctaBackgroundColor,
    color: appearance.ctaTextColor,
  };

  if (!interactiveLinks || !href) {
    return (
      <span
        className={className}
        style={style}
        title={
          href
            ? t("cms_marketing_cta_dest", { href }, `CTA destination: ${href}`)
            : t("cms_marketing_cta_select_dest", "Select a valid CTA destination")
        }
      >
        {cta.label}
      </span>
    );
  }

  if (cta.targetType === "EXTERNAL_URL") {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className} style={style}>
        {cta.label}
      </a>
    );
  }

  return (
    <Link href={href} className={className} style={style}>
      {cta.label}
    </Link>
  );
}

function orderReviews(
  reviews: MarketingReviewItem[],
  order: MarketingConfig["reviewOrder"],
  maxReviews: number,
): MarketingReviewItem[] {
  const copy = [...reviews];
  if (order === "HIGHEST_RATING") {
    copy.sort((a, b) => b.rating - a.rating);
  } else if (order === "MOST_RECENT") {
    copy.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime;
    });
  }
  return copy.slice(0, Math.max(1, maxReviews));
}

export function MarketingSectionRenderer({
  section,
  viewport = "desktop",
  interactiveLinks = false,
}: {
  section: MarketingSectionRenderModel;
  viewport?: "desktop" | "mobile";
  interactiveLinks?: boolean;
}) {
  const { t } = useLanguage();
  const config = section.marketingConfig ?? createDefaultMarketingConfig(section.templateId);
  const defaults = getDefaultMarketingAppearance(section.templateId);
  const appearance = { ...defaults, ...(config.appearance || {}) };
  const heading = section.title?.trim() || (interactiveLinks ? "" : t("cms_marketing_untitled_section", "Untitled Marketing Section"));
  const subtitle = section.subtitle?.trim() || "";
  const description = section.description?.trim() || "";
  const badgeLabel = config.promotionalLabel?.trim() || "";
  const mainImageUrl = isSafeMediaUrl(config.image.url) ? config.image.url.trim() : "";
  const qrImageUrl = isSafeMediaUrl(config.qrImage.url) ? config.qrImage.url.trim() : "";
  const isMobile = viewport === "mobile";

  if (section.templateId === "MARKETING_BANNER") {
    const isCompact = config.layout.bannerHeight === "COMPACT";
    const isCentered = config.layout.textAlignment === "CENTER";
    return (
      <section
        className={`relative w-full overflow-hidden rounded-3xl border border-zinc-200/80 ${
          isCompact ? (isMobile ? "min-h-[210px]" : "min-h-[240px]") : isMobile ? "min-h-[280px]" : "min-h-[340px]"
        }`}
        style={{ backgroundColor: appearance.backgroundColor }}
      >
        {mainImageUrl && (
          <img
            src={mainImageUrl}
            alt={config.image.altText || heading}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        )}
        <div
          className="absolute inset-0"
          style={{ backgroundColor: appearance.overlayColor, opacity: appearance.overlayOpacity / 100 }}
        />
        <div
          className={`relative z-10 flex h-full flex-col justify-center ${
            isCompact ? "p-6 sm:p-8" : "p-7 sm:p-12"
          } ${isCentered ? "mx-auto max-w-2xl items-center text-center" : "max-w-2xl items-start text-left"}`}
        >
          {badgeLabel && (
            <span
              className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-medium uppercase tracking-wide"
              style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}
            >
              {badgeLabel}
            </span>
          )}
          {heading && (
            <h2
              className={`${isMobile ? "text-xl" : "text-2xl sm:text-3xl"} font-medium tracking-tight`}
              style={{ color: appearance.headingColor }}
            >
              {heading}
            </h2>
          )}
          {subtitle && (
            <p className="mt-2 text-sm sm:text-base font-normal" style={{ color: appearance.subtitleColor }}>
              {subtitle}
            </p>
          )}
          {description && (
            <p className="mt-2.5 text-sm font-normal leading-relaxed" style={{ color: appearance.descriptionColor }}>
              {description}
            </p>
          )}
          {config.cta.enabled && config.cta.label.trim() && (
            <div className="mt-5">
              <MarketingCtaButton
                cta={config.cta}
                appearance={appearance}
                interactiveLinks={interactiveLinks}
                resolvedHref={section.resolvedCtaHref}
              />
            </div>
          )}
        </div>
      </section>
    );
  }

  if (section.templateId === "MARKETING_IMAGE_TEXT") {
    const isImageRight = config.layout.imagePosition === "RIGHT";
    const isCentered = config.layout.contentAlignment === "CENTER";
    const mediaBlock = mainImageUrl ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[16/10] max-h-[340px]">
        <img
          src={mainImageUrl}
          alt={config.image.altText || heading}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
    ) : !interactiveLinks ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[16/10] max-h-[340px] flex items-center justify-center text-xs text-zinc-400">
        {t("cms_marketing_select_image", "Select an image from the Media Library")}
      </div>
    ) : null;
    const contentBlock = (
      <div className={`flex flex-col justify-center ${isCentered ? "items-center text-center" : "items-start text-left"}`}>
        {badgeLabel && (
          <span
            className="mb-3 inline-block rounded-full px-3 py-1 text-xs font-medium"
            style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}
          >
            {badgeLabel}
          </span>
        )}
        {heading && (
          <h2
            className={`${isMobile ? "text-xl" : "text-2xl sm:text-3xl"} font-medium tracking-tight`}
            style={{ color: appearance.headingColor }}
          >
            {heading}
          </h2>
        )}
        {subtitle && (
          <p className="mt-2 text-sm sm:text-base font-normal" style={{ color: appearance.subtitleColor }}>
            {subtitle}
          </p>
        )}
        {description && (
          <p className="mt-3 text-sm font-normal leading-relaxed" style={{ color: appearance.descriptionColor }}>
            {description}
          </p>
        )}
        {config.cta.enabled && config.cta.label.trim() && (
          <div className="mt-5">
            <MarketingCtaButton
              cta={config.cta}
              appearance={appearance}
              interactiveLinks={interactiveLinks}
              resolvedHref={section.resolvedCtaHref}
            />
          </div>
        )}
      </div>
    );
    return (
      <section
        className="w-full overflow-hidden rounded-3xl border border-zinc-200 p-6 sm:p-8"
        style={{ backgroundColor: appearance.backgroundColor }}
      >
        <div
          className={`grid items-center gap-6 ${
            !mediaBlock || isMobile ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:gap-10"
          }`}
        >
          {!mediaBlock ? (
            contentBlock
          ) : isMobile || !isImageRight ? (
            <>
              {mediaBlock}
              {contentBlock}
            </>
          ) : (
            <>
              {contentBlock}
              {mediaBlock}
            </>
          )}
        </div>
      </section>
    );
  }

  if (section.templateId === "MARKETING_FEATURES_BENEFITS") {
    const validFeatures = interactiveLinks
      ? config.features.filter((feat) => feat.title.trim().length > 0)
      : config.features;
    const colClass = isMobile
      ? "grid-cols-1"
      : config.layout.gridColumns === 2
      ? "grid-cols-1 sm:grid-cols-2"
      : config.layout.gridColumns === 3
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
    return (
      <section
        className="w-full rounded-3xl border border-zinc-200 p-6 sm:p-8"
        style={{ backgroundColor: appearance.backgroundColor }}
      >
        <div className="max-w-2xl">
          {heading && (
            <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: appearance.headingColor }}>
              {heading}
            </h2>
          )}
          {subtitle && (
            <p className="mt-1.5 text-sm font-normal" style={{ color: appearance.subtitleColor }}>
              {subtitle}
            </p>
          )}
          {description && (
            <p className="mt-2 text-sm font-normal" style={{ color: appearance.descriptionColor }}>
              {description}
            </p>
          )}
        </div>

        {validFeatures.length === 0 ? (
          !interactiveLinks ? (
            <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-6 text-center text-xs text-zinc-500">
              {t("cms_marketing_add_features_hint", "Add up to 6 feature or benefit cards in Content & Media.")}
            </div>
          ) : null
        ) : (
          <div className={`mt-6 grid gap-4 ${colClass}`}>
            {validFeatures.map((feat) => {
              const safeFeatureImg = feat.imageUrl && isSafeMediaUrl(feat.imageUrl) ? feat.imageUrl.trim() : "";
              const safeFeatureHref = feat.linkUrl && isSafeLinkUrl(feat.linkUrl) ? feat.linkUrl.trim() : "";
              return (
                <div
                  key={feat.id}
                  className="flex flex-col rounded-2xl border border-zinc-200/80 bg-white/90 p-5 shadow-2xs"
                >
                  <div className="mb-3 flex size-10 items-center justify-center overflow-hidden rounded-lg bg-zinc-100 text-zinc-800">
                    {safeFeatureImg ? (
                      <img src={safeFeatureImg} alt={feat.imageAlt || feat.title} className="size-full object-cover" loading="lazy" />
                    ) : (
                      <FeatureIconSvg icon={feat.icon} />
                    )}
                  </div>
                  <h3 className="text-sm font-medium text-zinc-900">
                    {feat.title || t("cms_marketing_untitled_feature", "Untitled Feature")}
                  </h3>
                  {feat.description && (
                    <p className="mt-1.5 flex-1 text-xs font-normal leading-relaxed text-zinc-600">{feat.description}</p>
                  )}
                  {feat.linkLabel && safeFeatureHref && (
                    interactiveLinks ? (
                      safeFeatureHref.startsWith("/") ? (
                        <Link href={safeFeatureHref} className="mt-3 text-xs font-medium text-zinc-900 underline">
                          {feat.linkLabel}
                        </Link>
                      ) : (
                        <a href={safeFeatureHref} target="_blank" rel="noopener noreferrer" className="mt-3 text-xs font-medium text-zinc-900 underline">
                          {feat.linkLabel}
                        </a>
                      )
                    ) : (
                      <span className="mt-3 text-xs font-medium text-zinc-900 underline">{feat.linkLabel}</span>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  if (section.templateId === "MARKETING_APP_DOWNLOAD") {
    const hasApple = isValidHttpUrl(config.appleAppStoreUrl);
    const hasGoogle = isValidHttpUrl(config.googlePlayStoreUrl);
    const isImageRight = config.layout.imagePosition === "RIGHT";

    const imageArea = mainImageUrl ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[4/3] max-h-[320px]">
        <img
          src={mainImageUrl}
          alt={config.image.altText || heading}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
    ) : !interactiveLinks ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[4/3] max-h-[320px] flex items-center justify-center text-xs text-zinc-400">
        {t("cms_marketing_select_app_image", "Select app promotional image from Media Library")}
      </div>
    ) : null;

    const buttonClass = "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium shadow-xs transition-opacity hover:opacity-90";
    const buttonStyle = { backgroundColor: appearance.ctaBackgroundColor, color: appearance.ctaTextColor };

    const textArea = (
      <div className="flex flex-col justify-center">
        {heading && (
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: appearance.headingColor }}>
            {heading}
          </h2>
        )}
        {subtitle && (
          <p className="mt-1.5 text-sm font-normal" style={{ color: appearance.subtitleColor }}>
            {subtitle}
          </p>
        )}
        {description && (
          <p className="mt-2.5 text-sm font-normal leading-relaxed" style={{ color: appearance.descriptionColor }}>
            {description}
          </p>
        )}

        {(hasApple || hasGoogle || !interactiveLinks) && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {hasApple && (
              interactiveLinks ? (
                <a
                  href={config.appleAppStoreUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass}
                  style={buttonStyle}
                >
                  App Store
                </a>
              ) : (
                <span className={buttonClass} style={buttonStyle}>
                  App Store
                </span>
              )
            )}
            {hasGoogle && (
              interactiveLinks ? (
                <a
                  href={config.googlePlayStoreUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass}
                  style={buttonStyle}
                >
                  Google Play
                </a>
              ) : (
                <span className={buttonClass} style={buttonStyle}>
                  Google Play
                </span>
              )
            )}
            {!interactiveLinks && !hasApple && !hasGoogle && (
              <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
                {t("cms_marketing_no_store_links", "No verified store links configured yet — keep unpublished/hidden until mobile app URLs are ready.")}
              </span>
            )}
          </div>
        )}

        {qrImageUrl && (
          <div className="mt-5 flex items-center gap-3">
            <img
              src={qrImageUrl}
              alt={config.qrImage.altText || t("cms_marketing_qr_alt", "App download QR code")}
              className="size-20 rounded-xl border border-zinc-200 bg-white object-contain p-1"
              loading="lazy"
            />
            <span className="text-xs text-zinc-500">{t("cms_marketing_scan_to_download", "Scan to download")}</span>
          </div>
        )}
      </div>
    );

    return (
      <section
        className="w-full overflow-hidden rounded-3xl border border-zinc-200 p-6 sm:p-8"
        style={{ backgroundColor: appearance.backgroundColor }}
      >
        <div
          className={`grid items-center gap-6 ${
            !imageArea || isMobile ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:gap-10"
          }`}
        >
          {!imageArea ? (
            textArea
          ) : isMobile || !isImageRight ? (
            <>
              {imageArea}
              {textArea}
            </>
          ) : (
            <>
              {textArea}
              {imageArea}
            </>
          )}
        </div>
      </section>
    );
  }

  if (section.templateId === "MARKETING_LOYALTY_REFERRAL") {
    const isCompactBanner = config.layout.loyaltyStyle === "COMPACT_BANNER";
    const isImageRight = config.layout.imagePosition === "RIGHT";

    if (isCompactBanner) {
      return (
        <section
          className="relative w-full overflow-hidden rounded-3xl border border-zinc-200 p-6 sm:p-8"
          style={{ backgroundColor: appearance.backgroundColor }}
        >
          <div className={`flex flex-col gap-5 ${isMobile ? "" : "md:flex-row md:items-center md:justify-between"}`}>
            <div className="max-w-xl">
              {badgeLabel && (
                <span
                  className="mb-2.5 inline-block rounded-full px-3 py-1 text-xs font-medium"
                  style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}
                >
                  {badgeLabel}
                </span>
              )}
              {heading && (
                <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: appearance.headingColor }}>
                  {heading}
                </h2>
              )}
              {description && (
                <p className="mt-2 text-sm font-normal leading-relaxed" style={{ color: appearance.descriptionColor }}>
                  {description}
                </p>
              )}
              {config.cta.enabled && config.cta.label.trim() && (
                <div className="mt-4">
                  <MarketingCtaButton
                    cta={config.cta}
                    appearance={appearance}
                    interactiveLinks={interactiveLinks}
                    resolvedHref={section.resolvedCtaHref}
                  />
                </div>
              )}
            </div>
            {mainImageUrl && (
              <div className={`shrink-0 overflow-hidden rounded-2xl bg-zinc-100 ${isMobile ? "aspect-[16/9] w-full" : "h-40 w-64"}`}>
                <img
                  src={mainImageUrl}
                  alt={config.image.altText || heading}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </div>
            )}
          </div>
        </section>
      );
    }

    const media = mainImageUrl ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[16/10] max-h-[320px]">
        <img src={mainImageUrl} alt={config.image.altText || heading} className="h-full w-full object-cover" loading="lazy" />
      </div>
    ) : !interactiveLinks ? (
      <div className="w-full overflow-hidden rounded-2xl bg-zinc-100 aspect-[16/10] max-h-[320px] flex items-center justify-center text-xs text-zinc-400">
        {t("cms_marketing_select_promo_image", "Select promotional image from Media Library")}
      </div>
    ) : null;
    const body = (
      <div className="flex flex-col justify-center">
        {badgeLabel && (
          <span
            className="mb-2.5 w-fit rounded-full px-3 py-1 text-xs font-medium"
            style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}
          >
            {badgeLabel}
          </span>
        )}
        {heading && (
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: appearance.headingColor }}>
            {heading}
          </h2>
        )}
        {subtitle && (
          <p className="mt-1.5 text-sm font-normal" style={{ color: appearance.subtitleColor }}>
            {subtitle}
          </p>
        )}
        {description && (
          <p className="mt-2.5 text-sm font-normal leading-relaxed" style={{ color: appearance.descriptionColor }}>
            {description}
          </p>
        )}
        {config.cta.enabled && config.cta.label.trim() && (
          <div className="mt-5">
            <MarketingCtaButton
              cta={config.cta}
              appearance={appearance}
              interactiveLinks={interactiveLinks}
              resolvedHref={section.resolvedCtaHref}
            />
          </div>
        )}
      </div>
    );

    return (
      <section
        className="w-full overflow-hidden rounded-3xl border border-zinc-200 p-6 sm:p-8"
        style={{ backgroundColor: appearance.backgroundColor }}
      >
        <div className={`grid items-center gap-6 ${!media || isMobile ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:gap-10"}`}>
          {!media ? (
            body
          ) : isMobile || !isImageRight ? (
            <>
              {media}
              {body}
            </>
          ) : (
            <>
              {body}
              {media}
            </>
          )}
        </div>
      </section>
    );
  }

  // MARKETING_TESTIMONIALS
  const sourceReviews: MarketingRenderedReview[] = section.resolvedReviews ?? config.selectedReviews;
  const reviewsToShow = orderReviews(sourceReviews, config.reviewOrder, config.maxReviews) as MarketingRenderedReview[];
  const isCarousel = config.layout.testimonialsLayout === "CAROUSEL";

  if (interactiveLinks && reviewsToShow.length === 0) {
    return null;
  }

  return (
    <section
      className="w-full rounded-3xl border border-zinc-200 p-6 sm:p-8"
      style={{ backgroundColor: appearance.backgroundColor }}
    >
      <div className="max-w-2xl">
        {heading && (
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: appearance.headingColor }}>
            {heading}
          </h2>
        )}
        {subtitle && (
          <p className="mt-1.5 text-sm font-normal" style={{ color: appearance.subtitleColor }}>
            {subtitle}
          </p>
        )}
        {description && (
          <p className="mt-2 text-sm font-normal" style={{ color: appearance.descriptionColor }}>
            {description}
          </p>
        )}
      </div>

      {reviewsToShow.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-6 text-center text-xs text-zinc-500">
          {t("cms_marketing_select_reviews_hint", "Select approved guest reviews from the Reviews module in Content & Media.")}
        </div>
      ) : (
        <div
          className={`mt-6 ${
            isCarousel
              ? "flex gap-4 overflow-x-auto pb-2 snap-x"
              : isMobile
              ? "grid grid-cols-1 gap-4"
              : "grid grid-cols-1 gap-4 md:grid-cols-3"
          }`}
        >
          {reviewsToShow.map((review) => (
            <article
              key={review.id}
              className={`flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xs ${
                isCarousel ? (isMobile ? "w-[280px] shrink-0 snap-start" : "w-[310px] shrink-0 snap-start") : ""
              }`}
            >
              <div>
                <div className="flex items-center gap-1 text-amber-500 text-xs">
                  <span>{"★".repeat(Math.max(1, Math.min(5, Math.round(review.rating))))}</span>
                  <span className="ml-1 font-medium text-zinc-700">{review.rating.toFixed(1)}</span>
                </div>
                <p className="mt-2.5 line-clamp-4 text-xs font-normal leading-relaxed text-zinc-700">
                  &ldquo;{review.comment || t("cms_marketing_verified_review_fallback", "Verified guest stay review.")}&rdquo;
                </p>
              </div>
              <div className="mt-4 flex items-center gap-2.5 border-t border-zinc-100 pt-3">
                {review.authorAvatar && isSafeMediaUrl(review.authorAvatar) ? (
                  <img
                    src={review.authorAvatar}
                    alt={review.authorName}
                    className="size-7 shrink-0 rounded-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700">
                    {review.authorName.charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-zinc-900">{review.authorName}</p>
                  {review.listingTitle && (
                    <p className="truncate text-[11px] font-normal text-zinc-500">{review.listingTitle}</p>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

