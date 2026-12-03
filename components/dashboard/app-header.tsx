"use client";

import { ModalOverlay } from "@/components/ui/modal-overlay";
import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { primaryButtonInteractionClass } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import dynamic from "next/dynamic";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import { DISPLAY_CURRENCIES, useCurrency } from "@/lib/currency-context";
import { ListingHeaderSearch } from "@/components/listings/listing-header-search";
import {
  invalidateUnreadNotificationCount,
  resetUnreadNotificationCount,
  refreshUnreadNotificationCount,
  useUnreadNotificationCount,
} from "@/lib/notifications/unread-count-store";
import { HostNavigationDrawer } from "@/components/host/navigation/host-navigation-drawer";
import { UnifiedGuestHeader } from "@/components/header/unified-guest-header";
import { BrandLogo } from "@/components/branding/brand-logo";
import { useBranding } from "@/components/branding/branding-provider";

const BecomeHostModal = dynamic(
  () => import("@/components/host/become-host-modal").then((mod) => mod.BecomeHostModal),
  { ssr: false }
);

type AppHeaderProps = {
  showBottomBorder?: boolean;
  showSearchBar?: boolean;
  user?: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
    role?: string | null;
  } | null;
};

export function AppHeader({ showBottomBorder, showSearchBar, user: initialUser }: AppHeaderProps = {}) {
  const branding = useBranding();
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status: sessionStatus, update } = useSession();
  const user = session?.user ?? initialUser ?? null;
  const hasUser = Boolean(user);
  const notificationAccountKey = user?.email || null;
  const sessionLoading = sessionStatus === "loading" && !initialUser;
  const role = user?.role;
  const [isConvertingRole, setIsConvertingRole] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const { selectedLangLabel, setLanguage, t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [becomeHostModalOpen, setBecomeHostModalOpen] = useState(false);
  const unreadCount = useUnreadNotificationCount();
  const { currency: selectedCurrency, setCurrency: setSelectedCurrency } = useCurrency();
  const menuRef = useRef<HTMLDivElement>(null);
  const [hoveredNavIndex, setHoveredNavIndex] = useState<number | null>(null);
  const [indicatorReady, setIndicatorReady] = useState(false);
  const [indicatorStyle, setIndicatorStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 0,
    width: 0,
    opacity: 0,
  });
  const navTabsRef = useRef<(HTMLAnchorElement | null)[]>([]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if ((event.target as Element)?.closest?.("[data-host-navigation-drawer-root], [data-host-mobile-nav]")) {
        return;
      }
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setLangModalOpen(false);
      }
    }
    function handleToggleMenu() {
      setMenuOpen((prev) => !prev);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("homyz:toggle-menu", handleToggleMenu);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("homyz:toggle-menu", handleToggleMenu);
    };
  }, []);

  useEffect(() => {
    resetUnreadNotificationCount();
    if (!hasUser) return;

    void refreshUnreadNotificationCount();

    const handleNotificationsUpdated = () => {
      invalidateUnreadNotificationCount();
      void refreshUnreadNotificationCount({ force: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshUnreadNotificationCount();
    };
    // No socket/SSE transport is configured for notifications. A single
    // visibility-aware interval keeps the header badge current across devices
    // without creating a request loop while the tab is hidden.
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshUnreadNotificationCount({ force: true });
    }, 30_000);

    window.addEventListener("homyz:notifications-updated", handleNotificationsUpdated);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("homyz:notifications-updated", handleNotificationsUpdated);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.clearInterval(poll);
    };
  }, [hasUser, notificationAccountKey]);

  const isHostRoute = pathname?.startsWith("/host") ?? false;
  useEffect(() => {
    if (!isHostRoute) return;
    window.dispatchEvent(
      new CustomEvent("homyz:host-menu-state", { detail: { open: menuOpen } }),
    );
  }, [isHostRoute, menuOpen]);

  const logoHref = isHostRoute ? "/host/today" : "/";
  const logoAriaLabel = t("header_homyz_home_aria", "Homyz home");
  const isListingRoute = showSearchBar === true;
  const routeHasHeaderDivider = !["/", "/dashboard"].some(
    (route) => pathname === route || pathname?.startsWith(`${route}/`),
  );
  const hasHeaderDivider = showBottomBorder ?? routeHasHeaderDivider;

  const hostNavTabs: Array<{
    id: string;
    label: string;
    href: string;
    isActive: boolean;
    disabled?: boolean;
  }> = useMemo(
    () => [
      {
        id: "today",
        label: t("host_nav_today") || "Today",
        href: "/host/today",
        isActive: pathname === "/host/today" || pathname?.startsWith("/host/today/"),
      },
      {
        id: "calendar",
        label: t("host_nav_calendar") || "Calendar",
        href: "/host/calendar",
        isActive: pathname === "/host/calendar" || pathname?.startsWith("/host/calendar/"),
      },
      {
        id: "listing",
        label: t("host_nav_listing") || "Listing",
        href: "/host/listings",
        isActive: pathname === "/host/listings" || pathname?.startsWith("/host/listings/"),
      },
      {
        id: "messages",
        label: t("host_nav_messages") || "Messages",
        href: "/host/messages",
        isActive: pathname === "/host/messages" || pathname?.startsWith("/host/messages/"),
      },
    ],
    [pathname, t],
  );

  const activeNavIndex = hostNavTabs.findIndex((tab) => tab.isActive);
  const isActiveHovered = hoveredNavIndex !== null && hoveredNavIndex === activeNavIndex;

  useEffect(() => {
    if (!isHostRoute) return;

    const updateIndicator = () => {
      const activeIndex = hostNavTabs.findIndex((tab) => tab.isActive);
      if (activeIndex !== -1 && navTabsRef.current[activeIndex]) {
        const el = navTabsRef.current[activeIndex];
        if (el) {
          setIndicatorStyle({
            left: el.offsetLeft,
            width: el.offsetWidth,
            opacity: 1,
          });
        }
      } else {
        setIndicatorStyle((prev) => ({ ...prev, opacity: 0 }));
      }
    };

    updateIndicator();

    if (!indicatorReady) {
      const timer = requestAnimationFrame(() => setIndicatorReady(true));
      return () => cancelAnimationFrame(timer);
    }

    window.addEventListener("resize", updateIndicator);
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(updateIndicator);
    }
    return () => {
      window.removeEventListener("resize", updateIndicator);
    };
  }, [isHostRoute, indicatorReady, hostNavTabs]);

  const handleBecomeHost = async () => {
    if (isConvertingRole) return;
    setIsConvertingRole(true);
    try {
      const res = await fetch("/api/v1/host/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "convert" }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        console.error("Failed to convert to host:", data);
      }

      await update?.();
      router.push("/host/listings");
      router.refresh();
    } catch (err) {
      console.error("Error becoming a host:", err);
      router.push("/host/listings");
    } finally {
      setIsConvertingRole(false);
    }
  };

  const isHost = role === "HOST" || role === "ADMIN";
  const isHosting = isHost && isHostRoute;

  // Use the Unified Guest Header for all guest/traveler routes
  if (!isHostRoute) {
    // Reset the home-header scroll state when client navigation changes route.
    // Without a remount, a compact search that was visible on a previous page
    // can flash in the centre while the home loading skeleton is displayed.
    return <UnifiedGuestHeader key={pathname ?? "guest"} showBottomBorder={hasHeaderDivider} />;
  }

  return (
    <header className="hidden header sticky top-0 lg:z-99 z-40 w-full bg-white text-[#1F1F1F] md:block" suppressHydrationWarning>
      <Container>
        <div
          className={`header-wrapper relative flex min-h-[80px] w-full items-center justify-between border-b-0 py-0 md:h-[88px] md:min-h-0 md:py-0 lg:h-[96px] ${hasHeaderDivider ? "md:border-b md:border-[#727272]/20" : ""
            }`}
        >
          <Link
            href={logoHref}
            className="absolute left-0 top-1/2 flex h-[56px] w-[56px] -translate-y-1/2 items-center justify-start shrink-0 transition-opacity hover:opacity-80 md:hidden"
            aria-label={logoAriaLabel}
          >
            <BrandLogo
              src={branding.mobileLogoUrl}
              fallbackSrc="/images/brand/homyz-mobile-logo-dark-v1.svg"
              alt=""
              width={199}
              height={72}
                  className="h-[32px] w-[37px] max-w-none"
                  priority
            />
          </Link>

          {isHostRoute ? (
            <div className="hidden md:flex flex-1 items-center justify-start">
              <Link
                href={logoHref}
                className="shrink-0 transition-opacity hover:opacity-80 focus-visible:outline-none"
                aria-label={logoAriaLabel}
              >
                <span className="relative block aspect-[199/72] w-[125px] md:w-[135px] lg:w-[145px]">
                  <BrandLogo
                    src={branding.hostHeaderLogoUrl}
                    fallbackSrc="/images/brand/homyz-logo-dark-v1.svg"
                    alt="Homyz"
                    width={199}
                    height={72}
                    className="h-full w-full object-contain"
                    priority
                  />
                </span>
              </Link>
            </div>
          ) : (
            <Link href={logoHref} className="hidden shrink-0 transition-opacity hover:opacity-80 md:block focus-visible:outline-none" aria-label={logoAriaLabel}>
              <BrandLogo src={branding.guestHeaderLogoUrl} fallbackSrc="/images/brand/homyz-logo-dark-v2.svg" alt="Homyz" width={200} height={53} className="h-auto w-[145px] md:w-[150px] lg:w-[160px] xl:w-[185px] 2xl:w-[200px]" priority />
            </Link>
          )}

          {isListingRoute ? (
            <>
              {/* Mobile Listing Header Search */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 block md:hidden w-full max-w-[240px] xs:max-w-[280px]">
                <ListingHeaderSearch />
              </div>

              {/* Desktop Listing Header Search */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 hidden md:block">
                <ListingHeaderSearch />
              </div>
            </>
          ) : isHostRoute ? (
            <>
              {/* Primary Host Navigation Tabs (Today, Calendar, Listing, Messages) with sliding indicator */}
              <nav
                aria-label={t("header_aria_host_navigation" as TranslationKey, "Host primary navigation")}
                onMouseLeave={() => setHoveredNavIndex(null)}
                className="relative hidden md:flex shrink-0 items-center gap-0.5 sm:gap-1 lg:gap-1 py-1"
              >
                {hostNavTabs.map((tab, index) => {
                  const isActive = tab.isActive;
                  if (tab.disabled) {
                    return (
                      <span
                        key={tab.id}
                        title={t("host_nav_insights_soon" as TranslationKey) || "Coming soon in next phase"}
                        className="relative z-10 mx-1.5 py-1.5 md:mx-2 md:py-2 lg:mx-2 text-xs md:text-sm font-medium text-[#A0A0A0] cursor-not-allowed select-none rounded-lg inline-flex items-center gap-1 opacity-70"
                      >
                        {tab.label}
                        <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[9px] font-medium text-zinc-500 uppercase tracking-wide">
                          {t("header_badge_soon", "Soon")}
                        </span>
                      </span>
                    );
                  }
                  return (
                    <Link
                      key={tab.id}
                      ref={(el) => {
                        navTabsRef.current[index] = el;
                      }}
                      href={tab.href}
                      aria-current={isActive ? "page" : undefined}
                      onMouseEnter={() => setHoveredNavIndex(index)}
                      onFocus={() => setHoveredNavIndex(index)}
                      onBlur={() => setHoveredNavIndex(null)}
                      onClick={() => {
                        const el = navTabsRef.current[index];
                        if (el) {
                          setIndicatorStyle({
                            left: el.offsetLeft,
                            width: el.offsetWidth,
                            opacity: 1,
                          });
                        }
                      }}
                      className={`relative z-10 mx-1.5 py-1.5 md:mx-2 md:py-2 lg:mx-2 text-[15px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 rounded-lg ${isActive
                          ? "font-medium text-[#1F1F1F] dark:text-zinc-100"
                          : "text-[#717171] hover:text-[#1F1F1F] dark:text-zinc-400 dark:hover:text-zinc-100"
                        }`}
                    >
                      {tab.label}
                    </Link>
                  );
                })}

                {/* Animated sliding bottom border: 1px on active, 2px on active hover */}
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute bottom-0 left-0 rounded-full bg-[#1F1F1F] dark:bg-white ${isActiveHovered ? "h-[2px]" : "h-[1px]"
                    } ${indicatorReady
                      ? "transition-all duration-300 ease-[cubic-bezier(0.2,0,0,1)]"
                      : "transition-none"
                    }`}
                  style={{
                    transform: `translateX(${indicatorStyle.left}px)`,
                    width: `${indicatorStyle.width}px`,
                    opacity: indicatorStyle.opacity,
                  }}
                />
              </nav>
            </>
          ) : (
            <>
              <Link href={logoHref} className="group absolute left-[53%] top-1/2 block -translate-x-1/2 -translate-y-1/2 md:hidden outline-0" aria-label={logoAriaLabel}>
                <BrandLogo
                  src={branding.mobileLogoUrl}
                  fallbackSrc="/images/brand/homyz-logo-dark-v2.svg"
                  alt="Homyz"
                  width={200}
                  height={53}
                  className="h-auto w-[149px] transition-transform"
                  priority
                />
              </Link>

              <Link href={logoHref} className="group absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 md:block" aria-label={logoAriaLabel}>
                <span className="relative block aspect-[199/72] w-[125px] md:w-[135px] lg:w-[145px] xl:w-[170px] 2xl:w-[198px]">
                  <BrandLogo src={branding.guestHeaderLogoUrl} fallbackSrc="/images/brand/homyz-logo-dark-v1.svg" alt="Homyz" width={199} height={72} sizes="(min-width: 1536px) 198px, (min-width: 1280px) 170px, (min-width: 1024px) 145px, (min-width: 768px) 135px, 125px" className="h-full w-full object-contain" priority />
                </span>
              </Link>
            </>
          )}

          <div className={`${isHostRoute ? "flex-1 justify-end" : "ml-auto"} flex min-w-0 items-center gap-2 sm:gap-2.5 xl:gap-3`} ref={menuRef}>
            {sessionLoading ? (
              <div
                aria-label={t("header_loading_account_aria", "Loading account")}
                className="hidden h-12 w-[168px] shrink-0 animate-pulse rounded-full bg-zinc-100 min-[992px]:block"
              />
            ) : isHost ? (
              isHostRoute ? (
                <Link
                  href="/"
                  className={`hidden shrink-0 whitespace-nowrap rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:text-white transition-colors duration-300 min-[992px]:inline-flex ${primaryButtonInteractionClass}`}
                >
                  {t("header_switch_traveling") || "Switch to traveling"}
                </Link>
              ) : (
                <Link
                  href="/host/today"
                  className={`hidden shrink-0 whitespace-nowrap rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:text-white transition-colors duration-300 min-[992px]:inline-flex ${primaryButtonInteractionClass}`}
                >
                  {t("header_switch_hosting") || "Switch to hosting"}
                </Link>
              )
            ) : user ? (
              <button
                type="button"
                onClick={handleBecomeHost}
                disabled={isConvertingRole}
                className={`hidden shrink-0 whitespace-nowrap rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:text-white transition-colors duration-300 min-[992px]:inline-flex ${primaryButtonInteractionClass}`}
              >
                {isConvertingRole ? (t("host_loading") || "Loading...") : (t("header_become_a_host") || "Become a host")}
              </button>
            ) : (
              <Link
                href="/login?callbackUrl=/host/onboarding"
                className={`hidden shrink-0 whitespace-nowrap rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-3.5 py-1.5 text-xs font-medium text-[#1F1F1F] hover:text-white transition-colors duration-300 min-[992px]:inline-flex ${primaryButtonInteractionClass}`}
              >
                {t("header_become_a_host") || "Become a host"}
              </Link>
            )}

            {sessionLoading ? (
              <div className="hidden h-9 w-9 shrink-0 animate-pulse rounded-full bg-zinc-100 min-[992px]:block" aria-hidden="true" />
            ) : user?.image && user.image !== failedAvatarUrl ? (
              isHosting ? (
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="relative hidden h-9 w-9 shrink-0 overflow-hidden rounded-full transition-opacity hover:opacity-80 min-[992px]:block cursor-pointer"
                  title={t("header_host_menu_aria", "Host menu")}
                  aria-label={t("header_host_menu_aria", "Host menu")}
                >
                  <Image src={user.image} alt={user.name || t("header_user_avatar_alt", "User avatar")} fill className="object-cover" sizes="36px" priority onError={() => setFailedAvatarUrl(user.image ?? null)} />
                </button>
              ) : (
                <Link href="/profile" className="relative hidden h-9 w-9 shrink-0 overflow-hidden rounded-full transition-opacity hover:opacity-80 min-[992px]:block" title={t("header_profile", "Profile")}>
                  <Image src={user.image} alt={user.name || t("header_user_avatar_alt", "User avatar")} fill className="object-cover" sizes="36px" priority onError={() => setFailedAvatarUrl(user.image ?? null)} />
                </Link>
              )
            ) : user ? (
              isHosting ? (
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F4F5] text-[#727272] transition-colors hover:bg-zinc-200 min-[992px]:flex cursor-pointer"
                  title={t("header_host_menu_aria", "Host menu")}
                  aria-label={t("header_host_menu_aria", "Host menu")}
                >
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                  </svg>
                </button>
              ) : (
                <Link href="/profile" className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F4F5] text-[#727272] transition-colors hover:bg-zinc-200 min-[992px]:flex" title={t("header_profile") || "Profile"}>
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                  </svg>
                </Link>
              )
            ) : (
              <button type="button" onClick={() => setMenuOpen(!menuOpen)} className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F4F5] text-[#727272] transition-colors hover:bg-zinc-200 min-[992px]:flex" title={t("header_account_settings") || "Account"}>
                <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                </svg>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen(!menuOpen)}
              disabled={sessionLoading}
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F4F5] transition-colors hover:bg-zinc-200 disabled:cursor-wait md:h-9 md:w-9"
              aria-label={sessionLoading ? t("header_loading_account_aria", "Loading account") : t("header_open_menu", "Open menu")}
              aria-expanded={menuOpen}
            >
              <Image src="/images/icons/menu-icon.svg" alt="" width={18} height={16} className="h-4 w-[18px] md:h-[14px] md:w-4" />
              {unreadCount !== null && unreadCount > 0 && (
                <span
                  aria-label={t("header_unread_notifications_aria", { count: unreadCount }, "{count} unread notifications")}
                  className="absolute -top-1 -right-1 flex h-4 min-w-4 min-h-5 items-center justify-center leading-tight rounded-full bg-rose-500 text-[10px] font-medium text-white shadow-xs px-1 pt-1"
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            {/* Host-Side Airbnb-Style Right Sliding Navigation Drawer */}
            {isHosting ? (
              <HostNavigationDrawer
                isOpen={menuOpen}
                onClose={() => setMenuOpen(false)}
                user={user}
                unreadCount={unreadCount}
                onOpenLanguagesCurrency={() => {
                  setMenuOpen(false);
                  setLangModalOpen(true);
                }}
              />
            ) : (
              /* Client / Guest / Traveling Dropdown Menu */
              menuOpen && !sessionLoading && (
                <div className={`absolute right-0 top-full z-50 max-h-[calc(100dvh-2rem)] w-72 max-w-[calc(100vw-2rem)] rounded-[16px] border-2 border-white bg-[#F3F4F5] p-3.5 pr-2.5 text-[#1F1F1F] shadow-2xl animate-in fade-in zoom-in-95 sm:w-80 lg:max-h-[620px] ${user ? "flex h-[calc(100dvh-11.25rem-env(safe-area-inset-bottom))] max-h-[calc(100dvh-11.25rem-env(safe-area-inset-bottom))] flex-col overflow-hidden sm:h-auto sm:max-h-[calc(100dvh-2rem)]" : "visible-scrollbar overflow-x-hidden overflow-y-auto overscroll-contain"}`}>
                  {!user ? (
                    /* ------------------------------------------------------------- */
                    /* LOGGED OUT DROPDOWN MENU (100% Matches Reference Screenshot 3)*/
                    /* ------------------------------------------------------------- */
                    <div className="space-y-1">
                      {/* Languages & currency */}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setLangModalOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-normal text-[#1f1f1f] hover:bg-white rounded-xl transition-colors duration-200 text-left cursor-pointer group"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] transition-colors duration-200">
                          <Image src="/images/icons/translate-icon.svg" alt="" width={20} height={20} className="size-5 object-contain" />
                        </span>
                        <span>{t("header_languages_currency")}</span>
                      </button>

                      {/* Help Centre */}
                      <Link
                        href="/help"
                        onClick={() => setMenuOpen(false)}
                        className="w-full flex items-center gap-3 px-3.5 py-2 text-sm font-normal text-[#1f1f1f] hover:bg-white rounded-xl transition-colors duration-200 text-left group"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] transition-colors duration-200">
                          <svg className="w-5 h-5 text-zinc-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </span>
                        <span>{t("header_help_centre")}</span>
                      </Link>

                      <div className="my-2 border-t border-zinc-200/80" />

                      {/* Become a host Card Banner with Host Illustration */}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setBecomeHostModalOpen(true);
                        }}
                        className="w-full flex items-center justify-between p-3.5 rounded-xl bg-white border border-zinc-300 transition-colors duration-200 group cursor-pointer text-left"
                      >
                        <div className="pr-2">
                          <p className="text-sm font-normal text-[#1F1F1F] group-hover:text-[#727272] transition-colors">{t("header_become_a_host")}</p>
                          <p className="text-xs text-[#727272] mt-0.5 leading-relaxed">{t("header_become_a_host_subtitle") || "It's easy to start hosting and earn extra income."}</p>
                        </div>
                        {/* Host Illustration matching Screenshot 3 */}
                        <div className="w-12 h-14 flex items-center justify-center shrink-0">
                          <svg className="w-10 h-12 shrink-0" viewBox="0 0 40 48" fill="none">
                            <circle cx="20" cy="10" r="5" fill="#8D5B4C" />
                            <circle cx="20" cy="9" r="4" fill="#FFCDB2" />
                            <path d="M14 17C14 15.5 16.5 15 20 15C23.5 15 26 15.5 26 17L27 28H13L14 17Z" fill="#C84B31" />
                            <path d="M26 18L32 14C33 13.5 34 14.5 33.5 15.5L30 22L27 20Z" fill="#C84B31" />
                            <path d="M14 28H19V44H15V28Z" fill="#3D405B" />
                            <path d="M21 28H26V44H22V28Z" fill="#3D405B" />
                            <rect x="14" y="44" width="5" height="3" rx="1.5" fill="#2B2D42" />
                            <rect x="21" y="44" width="5" height="3" rx="1.5" fill="#2B2D42" />
                          </svg>
                        </div>
                      </button>

                      <div className="my-2 border-t border-zinc-200/80" />

                      {/* Refer a host */}
                      <Link
                        href="/host/refer"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3.5 py-2 text-sm font-normal text-[#1f1f1f] hover:bg-white rounded-xl transition-colors"
                      >
                        {t("header_refer_a_host")}
                      </Link>

                      {/* Find a co-host */}
                      <Link
                        href="/host/co-host"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3.5 py-2 text-sm font-normal text-[#1f1f1f] hover:bg-white rounded-xl transition-colors"
                      >
                        {t("header_find_cohost")}
                      </Link>

                      <div className="my-2 border-t border-zinc-200/80" />

                      {/* Log in or sign up */}
                      <Link
                        href="/login"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3.5 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors"
                      >
                        {t("header_login_signup")}
                      </Link>
                    </div>
                  ) : (
                  /* ------------------------------------------------------------- */
                  /* TRAVELING MENU (For Guests & Hosts Browsing / Traveling)      */
                  /* ------------------------------------------------------------- */
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="mb-1 shrink-0 border-b border-[#727272]/30 px-3.5 py-3">
                      <p className="text-sm font-medium text-[#1F1F1F] truncate">{user.name || user.email}</p>
                      <div className="flex items-center justify-between gap-5">
                        <p className="text-sm text-[#727272] truncate mt-0.5">{user.email}</p>
                        <span className="mt-2 inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-medium text-amber-800">
                          {isHost ? t("header_role_traveler", "TRAVELER") : (role || t("header_role_user", "USER"))}
                        </span>
                      </div>
                    </div>

                    <div className="visible-scrollbar min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain pr-1">
                      <div className="space-y-1">
                        {/* Switch to hosting (only if user is host/admin) */}
                        {isHost && (
                          <div className="pt-0.5 pb-1">
                            <Link
                              href="/host/today"
                              onClick={() => setMenuOpen(false)}
                              className="flex items-center gap-3.5 px-3 py-2 text-sm font-medium text-[#1F1F1F] bg-[#FCDF9C]/50 hover:bg-[#FCDF9C] rounded-xl transition-colors"
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                                <Image src="/images/icons/streamline-freehand/home-chimney-2--Streamline-Freehand.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                              </span>
                              <span>{t("header_switch_hosting") || "Switch to hosting"}</span>
                            </Link>
                          </div>
                        )}

                        {isHost && <div className="my-1 border-t border-zinc-200/80" />}

                        {/* Group 1: Traveler Navigation */}
                        <div className="py-0.5 space-y-1">
                          {/* Wishlist */}
                          <Link
                            href="/profile/tab/saved"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname === "/profile/tab/saved" ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/wishlist.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_wishlist") || "Wishlist"}</span>
                          </Link>

                          {/* Trips */}
                          <Link
                            href="/profile/tab/upcoming"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname?.startsWith("/profile/tab/upcoming") || pathname === "/bookings" ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/trip.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_trips") || "Trips"}</span>
                          </Link>

                          {/* Messages */}
                          <Link
                            href="/messages"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname === "/messages" || pathname?.startsWith("/messages") ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/messages.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_messages") || "Messages"}</span>
                          </Link>

                          {/* Profile */}
                          <Link
                            href="/profile"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname === "/profile" ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/profile.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_profile") || "Profile"}</span>
                          </Link>

                          {/* Travel Profile */}
                          <Link
                            href="/travel-profile"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm sm:text-[15px] font-normal rounded-2xl transition-colors ${
                              pathname === "/travel-profile" ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                            }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/trip.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span className="flex flex-1 items-center justify-between">
                              <span>{t("header_travel_profile", "Travel Profile")}</span>
                            </span>
                          </Link>
                        </div>

                        <div className="my-1 border-t border-zinc-200/80" />

                        {/* Group 2: Account settings & Help */}
                        <div className="py-0.5 space-y-1">
                          <Link
                            href="/profile/tab/notifications"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname?.startsWith("/profile/tab/notifications") ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/Notifications.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_notifications") || "Notifications"}</span>
                            {unreadCount !== null && unreadCount > 0 && (
                              <span
                                aria-label={t("header_unread_notifications_aria", { count: unreadCount }, "{count} unread notifications")}
                                className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-medium text-white shadow-xs"
                              >
                                {unreadCount > 99 ? "99+" : unreadCount}
                              </span>
                            )}
                          </Link>

                          {isHosting ? (
                            <Link
                              href="/host/account-settings"
                              prefetch={false}
                              onClick={() => setMenuOpen(false)}
                              className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname?.startsWith("/host/account-settings") ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                                }`}
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                                <Image src="/images/icons/setting.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                              </span>
                              <span>{t("header_account_settings") || "Account settings"}</span>
                            </Link>
                          ) : (
                            <Link
                              href="/profile/tab/account_settings"
                              prefetch={false}
                              onClick={() => setMenuOpen(false)}
                              className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${((pathname?.includes("account_settings") && !pathname?.startsWith("/host/account-settings")) || pathname === "/account-settings" || pathname === "/profile-management") ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                                }`}
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                                <Image src="/images/icons/setting.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                              </span>
                              <span>{t("header_account_settings") || "Account settings"}</span>
                            </Link>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setMenuOpen(false);
                              setLangModalOpen(true);
                            }}
                            className="flex w-full items-center gap-3.5 px-3 py-2 text-left text-sm font-normal text-[#1F1F1F] transition-colors hover:bg-white rounded-xl cursor-pointer"
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/translate-icon.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_languages_currency") || "Languages & currency"}</span>
                          </button>

                          <Link
                            href="/help"
                            onClick={() => setMenuOpen(false)}
                            className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname === "/help" ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                              }`}
                          >
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                              <Image src="/images/icons/help.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                            </span>
                            <span>{t("header_help_centre") || "Help Centre"}</span>
                          </Link>

                          {role === "ADMIN" && (
                            <Link
                              href="/admin"
                              onClick={() => setMenuOpen(false)}
                              className={`flex items-center gap-3.5 px-3 py-2 text-sm font-normal rounded-xl transition-colors group duration-300 ${pathname?.startsWith("/admin") ? "bg-amber-100 text-[#1F1F1F] font-medium" : "text-[#1F1F1F] hover:bg-white"
                                }`}
                            >
                              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white group-hover:bg-[#F3F4F5] border border-zinc-200/60 shadow-2xs">
                                <Image src="/images/icons/grid-Icon.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                              </span>
                              <span>{t("header_admin") || "Admin"}</span>
                            </Link>
                          )}
                        </div>

                        {/* Group 3: Shown ONLY for regular non-host users */}
                        {!isHost && (
                          <>
                            <div className="my-1 border-t border-zinc-200/80" />
                            <div className="py-0.5 space-y-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setMenuOpen(false);
                                  setBecomeHostModalOpen(true);
                                }}
                                className="block w-full px-3.5 py-2 text-left text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors cursor-pointer"
                              >
                                {t("header_become_a_host") || "Become a host"}
                              </button>
                              <Link
                                href="/host/refer"
                                onClick={() => setMenuOpen(false)}
                                className="block px-3.5 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors"
                              >
                                {t("header_refer_a_host") || "Refer a host"}
                              </Link>
                              <Link
                                href="/host/co-host"
                                onClick={() => setMenuOpen(false)}
                                className="block px-3.5 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors"
                              >
                                {t("header_find_cohost") || "Find a co-host"}
                              </Link>
                              <Link
                                href="/giftcards"
                                onClick={() => setMenuOpen(false)}
                                className="block px-3.5 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors"
                              >
                                {t("header_gift_cards") || "Gift Cards"}
                              </Link>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Traveling Menu Footer */}
                    <div className="shrink-0 border-t border-zinc-200/80 pt-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          signOut({ callbackUrl: "/login?logged_out=true" });
                        }}
                        className="w-full text-left px-3.5 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-white rounded-xl transition-colors underline underline-offset-4 cursor-pointer"
                      >
                        {t("header_sign_out") || "Sign out"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </Container>

      {/* ------------------------------------------------------------- */}
      {/* LANGUAGES & CURRENCY MODAL (Screen Centered Overlay)          */}
      {/* ------------------------------------------------------------- */}
      {langModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-zinc-200 text-[#1F1F1F] relative animate-in zoom-in-95 my-auto mx-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4 mb-5">
              <h3 className="text-lg font-medium text-[#1F1F1F]">{t("header_languages_currency")}</h3>
              <button
                type="button"
                aria-label={t("booking_details_close_dialog_aria", "Close dialog")}
                onClick={() => setLangModalOpen(false)}
                className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6">
              {/* Language Selection */}
              <div>
                <label className="block text-xs font-medium text-zinc-700 uppercase tracking-wider mb-2">{t("header_language")}</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {["English (US)", "English (UK)", "Español", "Français", "Deutsch", "Hindi", "العربية"].map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`p-3 rounded-2xl border text-xs font-medium text-left transition-all cursor-pointer ${selectedLangLabel === lang
                        ? "border-amber-400 bg-amber-50 text-amber-950 font-medium"
                        : "border-zinc-200 bg-white text-[#1f1f1f] hover:bg-white"
                        }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              {/* Currency Selection */}
              <div>
                <label className="block text-xs font-medium text-zinc-700 uppercase tracking-wider mb-2">{t("header_currency")}</label>
                <div className="grid grid-cols-3 gap-2">
                  {DISPLAY_CURRENCIES.map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setSelectedCurrency(curr)}
                      className={`p-3 rounded-2xl border text-xs font-medium text-center transition-all cursor-pointer ${selectedCurrency === curr
                        ? "border-amber-400 bg-amber-50 text-amber-950 font-medium"
                        : "border-zinc-200 bg-white text-[#1f1f1f] hover:bg-white"
                        }`}
                    >
                      {curr}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-zinc-100 pt-4 flex justify-end">
              <button
                type="button"
                aria-label={t("booking_details_close_dialog_aria", "Close dialog")}
                onClick={() => setLangModalOpen(false)}
                className="rounded-full bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs px-6 py-2.5 transition-all cursor-pointer"
              >
                {t("header_done")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Become A Host Modal ("What would you like to host?") */}
      <BecomeHostModal
        isOpen={becomeHostModalOpen}
        onClose={() => setBecomeHostModalOpen(false)}
      />
    </header>
  );
}
