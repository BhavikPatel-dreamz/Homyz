"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";
import { useFooter } from "@/components/footer/footer-provider";
import { useInformationNavigation } from "@/components/information/information-navigation";
import type { InformationNavigationLink } from "@/components/information/information-navigation";
import {
  DEFAULT_FOOTER_APPEARANCE,
  DEFAULT_FOOTER_DISPLAY_SETTINGS,
  applyFooterLocale,
  isSafeFooterDestination,
  isSafeSocialUrl,
  normalizeFooterDestination,
  resolveEffectiveCopyrightText,
  resolveEffectiveLicensingParts,
  resolveFooterDisplaySlices,
  shouldRenderFooterForContext,
  type FooterActionKey,
  type FooterBottomLinkPayload,
  type FooterConfigPayload,
  type FooterLinkPayload,
} from "@/lib/cms/footer-config";

export function FooterSocialIcon({
  platform,
  className = "w-6 h-6 fill-current transition-all duration-300 ease-in-out",
}: {
  platform: string;
  className?: string;
}) {
  const p = platform.toLowerCase();
  switch (p) {
    case "facebook":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
        </svg>
      );
    case "twitter":
    case "x":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "instagram":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z" />
        </svg>
      );
    case "youtube":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
      );
    case "tiktok":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.34 0 .66.06.96.16V9.01a6.27 6.27 0 0 0-.96-.08 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.69a8.18 8.18 0 0 0 4.79 1.53V6.77a4.8 4.8 0 0 1-1.03-.08z" />
        </svg>
      );
    case "whatsapp":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5L2 22l5.125-1.344c1.469.797 3.125 1.219 4.906 1.219 5.516 0 9.969-4.453 9.969-9.969C22 6.453 17.547 2 12.031 2zm5.797 14.125c-.25.703-1.453 1.344-2 1.422-.5.078-1.156.109-1.859-.109-.438-.141-.984-.328-1.688-.625-2.969-1.281-4.906-4.266-5.063-4.469-.141-.203-1.203-1.594-1.203-3.047 0-1.453.766-2.172 1.031-2.469.266-.297.594-.375.797-.375.203 0 .391 0 .563.016.188 0 .438-.078.672.516.25.609.844 2.094.922 2.25.078.156.125.344.031.547-.109.203-.156.344-.313.531-.156.188-.328.406-.469.547-.156.156-.328.328-.141.641.188.313.844 1.391 1.813 2.25 1.25 1.109 2.297 1.453 2.609 1.609.313.156.5.125.688-.078.188-.219.797-.938 1.016-1.25.219-.313.422-.266.719-.156.297.109 1.875.891 2.203 1.047.328.156.531.234.609.375.078.141.078.813-.172 1.516z" />
        </svg>
      );
    case "snapchat":
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12.166 2c2.596.021 4.651 1.718 5.059 4.24.101.622.078 1.304.041 2.044-.017.345-.035.698-.033 1.048.248.132.573.175.875.175.34 0 .74-.112 1.063-.112.487 0 .849.261.849.687 0 .506-.585.816-1.213 1.046-.376.138-.788.257-.997.434-.148.125-.185.26-.076.473.68 1.337 1.883 2.502 3.165 3.124.222.108.353.268.353.473 0 .447-.638.803-1.464.991-.41.093-.883.149-1.08.332-.126.117-.124.365-.225.588-.138.305-.426.434-.822.434-.393 0-.82-.125-1.36-.125-.671 0-1.24.287-1.911.751-.648.448-1.418.928-2.299.928-.893 0-1.662-.482-2.313-.93-.667-.461-1.237-.749-1.91-.749-.544 0-.968.126-1.363.126-.411 0-.695-.148-.829-.441-.1-.219-.098-.467-.223-.583-.197-.182-.67-.239-1.08-.332-.826-.187-1.464-.544-1.464-.991 0-.206.13-.365.352-.473 1.281-.622 2.484-1.787 3.164-3.124.109-.214.072-.348-.076-.474-.209-.177-.62-.296-.996-.433-.629-.23-1.214-.54-1.214-1.046 0-.426.361-.688.85-.688.321 0 .722.113 1.062.113.302 0 .627-.043.875-.175.002-.35-.016-.703-.033-1.048-.037-.74-.06-1.422.04-2.044C7.515 3.718 9.57 2.021 12.166 2z" />
        </svg>
      );
    default:
      return (
        <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
        </svg>
      );
  }
}

export interface FooterProps {
  configOverride?: FooterConfigPayload;
  surface?: "CLIENT" | "HOST";
  previewDevice?: "desktop" | "tablet" | "mobile";
  previewAuthState?: "GUEST" | "AUTHENTICATED";
  disableVisibilityFilter?: boolean;
  informationLinksOverride?: InformationNavigationLink[];
}

export function Footer({
  configOverride,
  surface,
  previewDevice,
  previewAuthState,
  disableVisibilityFilter = false,
  informationLinksOverride,
}: FooterProps = {}) {
  const { t, language } = useLanguage();
  const { footerConfig: contextConfig } = useFooter();
  const pathname = usePathname() || "/";
  const { status: authStatus } = useSession();
  const publicInformationLinks = useInformationNavigation("FOOTER");
  const informationLinks = informationLinksOverride ?? publicInformationLinks;
  const [cookieModalOpen, setCookieModalOpen] = useState(false);

  const resolvedSurface =
    surface ?? (pathname.startsWith("/host") ? "HOST" : "CLIENT");

  const isAuthenticated =
    previewAuthState !== undefined
      ? previewAuthState === "AUTHENTICATED"
      : authStatus === "authenticated";

  const baseConfig = configOverride ?? contextConfig;
  const footerConfig = configOverride
    ? applyFooterLocale(baseConfig, language)
    : baseConfig;

  const isVisible =
    disableVisibilityFilter ||
    shouldRenderFooterForContext(footerConfig, {
      surface: resolvedSurface,
      isAuthenticated,
      pathname,
    });

  if (!isVisible) {
    return null;
  }

  const ds = footerConfig.displaySettings ?? DEFAULT_FOOTER_DISPLAY_SETTINGS;
  const app = { ...DEFAULT_FOOTER_APPEARANCE, ...(footerConfig.appearance || {}) };

  const { visibleColumns, visibleSocialLinks, visibleBottomLinks } =
    resolveFooterDisplaySlices(footerConfig, {
      surface: resolvedSurface,
      isAuthenticated,
      pathname,
    });

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleAction = (actionKey?: FooterActionKey, href?: string) => {
    if (actionKey === "open_cookie_preferences" || href === "#action-open_cookie_preferences") {
      setCookieModalOpen(true);
      return;
    }
    scrollToTop();
  };

  const paddingClass =
    app.footerPadding === "compact"
      ? "pt-6 sm:pt-8 pb-16 lg:pb-4"
      : app.footerPadding === "spacious"
        ? "pt-10 sm:pt-16 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8"
        : "pt-8 sm:pt-12 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6";

  const spacingClass =
    app.sectionSpacing === "compact"
      ? "gap-6"
      : app.sectionSpacing === "relaxed"
        ? "gap-10"
        : "gap-8";

  const resolveGridColumnsClass = () => {
    if (previewDevice === "mobile") return "grid-cols-1";
    if (previewDevice === "tablet") return "grid-cols-2";
    if (previewDevice === "desktop") {
      if (
        app.columnLayout === "4-col" ||
        (app.columnLayout === "auto" && visibleColumns.length >= 4)
      ) {
        return "grid-cols-4";
      }
      return "grid-cols-3";
    }
    if (
      app.columnLayout === "4-col" ||
      (app.columnLayout === "auto" && visibleColumns.length >= 4)
    ) {
      return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4";
    }
    return "grid-cols-1 sm:grid-cols-2 md:grid-cols-3";
  };

  const renderManagedLink = (
    link: FooterLinkPayload | FooterBottomLinkPayload,
    className: string,
    badge?: string,
    linkStyle?: React.CSSProperties
  ) => {
    if (link.linkType === "ACTION" || link.actionKey) {
      return (
        <button
          type="button"
          onClick={() => handleAction(link.actionKey, link.href)}
          className={`${className} text-left cursor-pointer`}
          style={linkStyle}
        >
          <span>{link.label}</span>
          {badge && (
            <span className="text-[10px] uppercase font-medium tracking-wider px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 no-underline">
              {badge}
            </span>
          )}
        </button>
      );
    }

    const normalizedHref = normalizeFooterDestination(link.href, link.linkType);
    if (!isSafeFooterDestination(normalizedHref, link.linkType)) {
      return null;
    }

    const isExternalProtocol =
      link.linkType === "EXTERNAL" ||
      link.linkType === "EMAIL" ||
      link.linkType === "PHONE" ||
      /^https?:\/\//i.test(normalizedHref) ||
      /^mailto:/i.test(normalizedHref) ||
      /^tel:/i.test(normalizedHref);

    if (isExternalProtocol) {
      return (
        <a
          href={normalizedHref}
          target={link.openInNewTab ? "_blank" : undefined}
          rel={link.openInNewTab ? "noopener noreferrer" : undefined}
          className={className}
          style={linkStyle}
        >
          <span>{link.label}</span>
          {badge && (
            <span className="text-[10px] uppercase font-medium tracking-wider px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 no-underline">
              {badge}
            </span>
          )}
        </a>
      );
    }

    return (
      <Link
        href={normalizedHref}
        target={link.openInNewTab ? "_blank" : undefined}
        rel={link.openInNewTab ? "noopener noreferrer" : undefined}
        className={className}
        style={linkStyle}
      >
        <span>{link.label}</span>
        {badge && (
          <span className="text-[10px] uppercase font-medium tracking-wider px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 no-underline">
            {badge}
          </span>
        )}
      </Link>
    );
  };

  const copyrightText = resolveEffectiveCopyrightText(footerConfig);
  const licensingParts =
    ds.showLicensingInfo !== false ? resolveEffectiveLicensingParts(footerConfig) : [];
  const headingStyle =
    app.headingColor && app.headingColor !== DEFAULT_FOOTER_APPEARANCE.headingColor
      ? { color: app.headingColor }
      : undefined;
  const resolvedLinkColor =
    app.linkColor && app.linkColor !== DEFAULT_FOOTER_APPEARANCE.linkColor
      ? app.linkColor
      : app.textColor && app.textColor !== DEFAULT_FOOTER_APPEARANCE.textColor
        ? app.textColor
        : undefined;
  const linkStyle = resolvedLinkColor ? { color: resolvedLinkColor } : undefined;
  const resolvedSocialColor =
    resolvedLinkColor ||
    (app.headingColor && app.headingColor !== DEFAULT_FOOTER_APPEARANCE.headingColor
      ? app.headingColor
      : "#1F1F1F");
  const mutedStyle =
    app.mutedTextColor && app.mutedTextColor !== DEFAULT_FOOTER_APPEARANCE.mutedTextColor
      ? { color: app.mutedTextColor }
      : undefined;

  const mobileBackToTopBtnClass =
    previewDevice === "mobile"
      ? "absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-[#D8B86F] bg-[#FCDF9C] text-[#727272]"
      : previewDevice
        ? "hidden"
        : "absolute right-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-[#D8B86F] bg-[#FCDF9C] text-[#727272] sm:hidden";

  const desktopBackToTopBtnClass =
    previewDevice === "mobile"
      ? "hidden"
      : previewDevice
        ? "absolute top-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[#FCDF9C] hover:bg-[#F3F4F5] border border-transparent hover:border-[#1F1F1F] text-[#291E05] transition-colors"
        : "absolute top-0 right-0 hidden h-8 w-8 items-center justify-center rounded-full bg-[#FCDF9C] hover:bg-[#F3F4F5] border border-transparent hover:border-[#1F1F1F] text-[#291E05] transition-transform sm:flex dark:bg-[#f59e0b] dark:text-[#1F1F1F] transition-colors";

  const safeSocialLinks = visibleSocialLinks.filter((s) => isSafeSocialUrl(s.url));

  const renderSocialStrip = () => {
    if (footerConfig.showSocialIcons === false || safeSocialLinks.length === 0) {
      return null;
    }
    const stripBorderColor =
      app.borderColor && app.borderColor !== DEFAULT_FOOTER_APPEARANCE.borderColor
        ? app.borderColor
        : "#1f1f1f";
    return (
      <div
        className={`inline-flex items-center w-max max-w-full flex-wrap gap-6 mt-9 ${
          ds.showDividers !== false ? "pt-4 border-t-2" : "pt-2"
        }`}
        style={ds.showDividers !== false ? { borderTopColor: stripBorderColor } : undefined}
      >
        {safeSocialLinks.map((social) => (
          <a
            key={social.id || social.platform}
            href={social.url}
            target={social.openInNewTab !== false ? "_blank" : undefined}
            rel={social.openInNewTab !== false ? "noopener noreferrer" : undefined}
            className="hover:opacity-75 transition-opacity"
            style={{ color: resolvedSocialColor }}
            aria-label={social.label || social.platform}
          >
            <FooterSocialIcon platform={social.platform} className="w-6 h-6 fill-current" />
          </a>
        ))}
      </div>
    );
  };

  return (
    <>
      <footer
        dir={language === "ar" ? "rtl" : "ltr"}
        className="footer mt-auto w-full transition-colors"
        style={
          {
            backgroundColor: app.backgroundColor || "#F3F4F5",
            color: app.textColor || "#000000",
            "--footer-hover-color": app.mutedTextColor || "#727272",
          } as React.CSSProperties
        }
      >
        <Container>
          <div
            className={paddingClass}
            style={
              ds.showDividers !== false
                ? {
                    borderTop: `1px solid ${app.borderColor || "rgba(31,31,31,0.9)"}`,
                  }
                : undefined
            }
          >
            {/* Columns Grid */}
            <div className={`relative grid ${spacingClass} ${resolveGridColumnsClass()}`}>
              {footerConfig.showBackToTop !== false && (
                <button
                  type="button"
                  onClick={scrollToTop}
                  aria-label={t("footer_scroll_to_top", "Scroll to top")}
                  className={mobileBackToTopBtnClass}
                  style={
                    app.accentColor && app.accentColor !== "#FCDF9C"
                      ? { backgroundColor: app.accentColor }
                      : undefined
                  }
                >
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 15 6-6 6 6" />
                  </svg>
                </button>
              )}

              {visibleColumns.map((col, idx) => {
                const isLastColumn = idx === visibleColumns.length - 1;
                return (
                  <div key={col.id || `col-${idx}`} className="flex flex-col">
                    <h4
                      className="lg:text-lg text-base font-medium text-[#1F1F1F] lg:mb-6 mb-5"
                      style={headingStyle}
                    >
                      {col.title}
                    </h4>
                    <ul className="flex flex-col space-y-3">
                      {col.links.map((link) => (
                        <li key={link.id || `${link.label}-${link.href}`}>
                          {renderManagedLink(
                            link,
                            "lg:text-base text-sm leading-6 text-[#000000] underline hover:text-[var(--footer-hover-color)] transition underline-offset-3 inline-flex items-center gap-1.5",
                            link.badge,
                            linkStyle
                          )}
                        </li>
                      ))}
                    </ul>

                    {isLastColumn && (
                      <>
                        {renderSocialStrip()}
                        {footerConfig.showBackToTop !== false && (
                          <button
                            type="button"
                            onClick={scrollToTop}
                            title={t("footer_scroll_to_top", "Scroll to top")}
                            aria-label={t("footer_scroll_to_top", "Scroll to top")}
                            className={desktopBackToTopBtnClass}
                            style={
                              app.accentColor && app.accentColor !== "#FCDF9C"
                                ? { backgroundColor: app.accentColor }
                                : undefined
                            }
                          >
                            <svg
                              aria-hidden="true"
                              className="h-4 w-4"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="#1F1F1F"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m18 15-6-6-6 6" />
                            </svg>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}

              {informationLinks.length > 0 && (
                <div className="flex flex-col">
                  <h4
                    className="lg:text-lg text-base font-medium text-[#1F1F1F] lg:mb-6 mb-5"
                    style={headingStyle}
                  >
                    {t("footer_information", "Information")}
                  </h4>
                  <ul className="flex flex-col space-y-3">
                    {informationLinks.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          className="lg:text-base text-sm leading-6 text-[#000000] underline hover:text-[var(--footer-hover-color)] transition underline-offset-3 inline-flex items-center gap-1.5"
                          style={linkStyle}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

                      {visibleColumns.length === 0 && (
                <div className="col-span-full flex items-center justify-between">
                  {renderSocialStrip()}
                  {footerConfig.showBackToTop !== false && (
                    <button
                      type="button"
                      onClick={scrollToTop}
                      title={t("footer_scroll_to_top", "Scroll to top")}
                      aria-label={t("footer_scroll_to_top", "Scroll to top")}
                      className={desktopBackToTopBtnClass}
                      style={
                        app.accentColor && app.accentColor !== "#FCDF9C"
                          ? { backgroundColor: app.accentColor }
                          : undefined
                      }
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#1F1F1F"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="m18 15-6-6-6 6" />
                      </svg>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Copyright, Legal Links, & Business Registration */}
            {((ds.showCopyright !== false) ||
              (ds.showLegalLinks !== false && visibleBottomLinks.length > 0) ||
              licensingParts.length > 0) &&
              (() => {
                const cPlacement = ds.copyrightPlacement || "left";
                const lPlacementRaw = ds.legalLinksPlacement || "inline_with_copyright";
                const licPlacement = ds.licensingPlacement || "right";
                const inlineOrder = ds.bottomLinksOrder || "after_copyright";
                const showDots = ds.showLegalSeparatorDot !== false;

                const isDefaultBottomLayout =
                  cPlacement === "left" &&
                  lPlacementRaw === "inline_with_copyright" &&
                  licPlacement === "right" &&
                  inlineOrder === "after_copyright" &&
                  showDots;

                const bottomTextStyle =
                  app.textColor && app.textColor !== "#000000"
                    ? { color: app.textColor }
                    : undefined;

                const showCopyrightEl = ds.showCopyright !== false;
                const showLegalEl = ds.showLegalLinks !== false && visibleBottomLinks.length > 0;
                const showLicEl = licensingParts.length > 0;

                if (isDefaultBottomLayout) {
                  return (
                    <div
                      className="flex flex-col-reverse items-start justify-between gap-5 pt-6 lg:text-base text-sm sm:flex-row sm:items-center sm:gap-4 sm:pt-6 text-black font-normal"
                      style={bottomTextStyle}
                    >
                      <div className="flex flex-wrap items-center gap-4">
                        {showCopyrightEl && (
                          <span>
                            {copyrightText || t("footer_copyright", "© 2026 Homyz, Inc.")}
                          </span>
                        )}
                        {showLegalEl &&
                          visibleBottomLinks.map((bLink, idx) => (
                            <React.Fragment key={bLink.id || `${bLink.href}-${idx}`}>
                              {(showCopyrightEl || idx > 0) && (
                                <span className="hidden sm:inline">·</span>
                              )}
                              {renderManagedLink(bLink, "hover:underline", undefined, linkStyle)}
                            </React.Fragment>
                          ))}
                      </div>
                      {showLicEl && (
                        <div
                          className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-3 gap-y-1"
                          style={mutedStyle}
                        >
                          {licensingParts.map((part, idx) => (
                            <span key={idx}>{part}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                const copyrightNode = showCopyrightEl ? (
                  <span key="bottom-copyright">
                    {copyrightText || t("footer_copyright", "© 2026 Homyz, Inc.")}
                  </span>
                ) : null;

                const renderLegalLinksNode = (withLeadingSeparator: boolean) =>
                  showLegalEl ? (
                    <div key="bottom-legal-links" className="flex flex-wrap items-center gap-4">
                      {visibleBottomLinks.map((bLink, idx) => (
                        <React.Fragment key={bLink.id || `${bLink.href}-${idx}`}>
                          {showDots && (withLeadingSeparator || idx > 0) && (
                            <span className="hidden sm:inline">·</span>
                          )}
                          {renderManagedLink(bLink, "hover:underline", undefined, linkStyle)}
                        </React.Fragment>
                      ))}
                    </div>
                  ) : null;

                const licensingNode = showLicEl ? (
                  <div
                    key="bottom-licensing"
                    className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-3 gap-y-1"
                    style={mutedStyle}
                  >
                    {licensingParts.map((part, idx) => (
                      <span key={idx}>{part}</span>
                    ))}
                  </div>
                ) : null;

                type BottomSlot = "left" | "center" | "right";
                const slots: Record<BottomSlot, React.ReactNode[]> = {
                  left: [],
                  center: [],
                  right: [],
                };

                const effectiveLegalSlot: BottomSlot =
                  lPlacementRaw === "inline_with_copyright" ? cPlacement : lPlacementRaw;

                if (lPlacementRaw === "inline_with_copyright") {
                  const firstLegal = inlineOrder === "before_copyright";
                  const inlineGroup = (
                    <div key="bottom-inline-group" className="flex flex-wrap items-center gap-4">
                      {firstLegal ? (
                        <>
                          {renderLegalLinksNode(false)}
                          {showDots && showLegalEl && showCopyrightEl && (
                            <span className="hidden sm:inline">·</span>
                          )}
                          {copyrightNode}
                        </>
                      ) : (
                        <>
                          {copyrightNode}
                          {renderLegalLinksNode(showCopyrightEl)}
                        </>
                      )}
                    </div>
                  );
                  if (showCopyrightEl || showLegalEl) {
                    slots[cPlacement].push(inlineGroup);
                  }
                } else {
                  if (copyrightNode && effectiveLegalSlot === cPlacement) {
                    if (inlineOrder === "before_copyright") {
                      if (showLegalEl) slots[effectiveLegalSlot].push(renderLegalLinksNode(false));
                      slots[cPlacement].push(copyrightNode);
                    } else {
                      slots[cPlacement].push(copyrightNode);
                      if (showLegalEl) slots[effectiveLegalSlot].push(renderLegalLinksNode(false));
                    }
                  } else {
                    if (copyrightNode) slots[cPlacement].push(copyrightNode);
                    if (showLegalEl) slots[effectiveLegalSlot].push(renderLegalLinksNode(false));
                  }
                }

                if (licensingNode) {
                  slots[licPlacement].push(licensingNode);
                }

                const hasCenterSlot = slots.center.length > 0;
                const containerClass =
                  previewDevice === "mobile"
                    ? "flex flex-col items-start gap-4 pt-6 text-sm text-black font-normal"
                    : hasCenterSlot
                      ? "grid grid-cols-1 md:grid-cols-3 items-center gap-4 pt-6 lg:text-base text-sm text-black font-normal"
                      : "flex flex-col-reverse items-start justify-between gap-5 pt-6 lg:text-base text-sm sm:flex-row sm:items-center sm:gap-4 sm:pt-6 text-black font-normal";

                return (
                  <div className={containerClass} style={bottomTextStyle}>
                    {(slots.left.length > 0 || hasCenterSlot) && (
                      <div className="flex flex-wrap items-center gap-4 justify-start">
                        {slots.left}
                      </div>
                    )}
                    {hasCenterSlot && (
                      <div className="flex flex-wrap items-center gap-4 md:justify-center">
                        {slots.center}
                      </div>
                    )}
                    {(slots.right.length > 0 || hasCenterSlot) && (
                      <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                        {slots.right}
                      </div>
                    )}
                  </div>
                );
              })()}
          </div>
        </Container>
      </footer>

      {cookieModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cookie Preferences"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-zinc-200 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-medium text-zinc-900">Cookie preferences</h3>
                <p className="text-xs text-zinc-500 mt-1">
                  Manage privacy and cookie consent preferences for Homyz.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCookieModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs text-zinc-600">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <div className="font-medium text-zinc-900">Strictly necessary cookies</div>
                <p className="mt-0.5 text-zinc-500">
                  Always enabled to keep sign-in sessions and booking checkout secure.
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 p-3">
                <div className="font-medium text-zinc-900">Full Cookie Policy</div>
                <p className="mt-0.5 text-zinc-500">
                  View detailed information on cookies and data usage.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Link
                href="/cookies"
                onClick={() => setCookieModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-xl hover:bg-zinc-50"
              >
                Read policy
              </Link>
              <button
                type="button"
                onClick={() => setCookieModalOpen(false)}
                className="px-4 py-1.5 text-xs font-medium text-white bg-zinc-900 rounded-xl hover:bg-zinc-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
