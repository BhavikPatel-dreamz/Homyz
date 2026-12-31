"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useLanguage } from "@/lib/i18n/language-context";
import { DISPLAY_CURRENCIES, useCurrency } from "@/lib/currency-context";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { primaryButtonInteractionClass } from "@/components/ui/button";
import dynamic from "next/dynamic";
import {
  useUnreadNotificationCount,
  refreshUnreadNotificationCount,
  invalidateUnreadNotificationCount,
  resetUnreadNotificationCount,
} from "@/lib/notifications/unread-count-store";
import { useHeaderSearch } from "./header-search-context";
import { CategoryNav } from "./category-nav";
import { CompactSearchBar } from "./compact-search-bar";
import { ExpandedSearchBar } from "./expanded-search-bar";
import { SearchBackdrop } from "./search-backdrop";
import { MobileSearchDialog } from "./mobile-search-dialog";
import { BrandLogo } from "@/components/branding/brand-logo";
import { useBranding } from "@/components/branding/branding-provider";

const BecomeHostModal = dynamic(
  () => import("@/components/host/become-host-modal").then((mod) => mod.BecomeHostModal),
  { ssr: false }
);

interface UnifiedGuestHeaderProps {
  showBottomBorder?: boolean;
}

export function UnifiedGuestHeader({ showBottomBorder }: UnifiedGuestHeaderProps) {
  const branding = useBranding();
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, status: sessionStatus, update } = useSession();
  const user = session?.user;
  const sessionLoading = sessionStatus === "loading";
  const role = (user as { role?: string } | undefined)?.role;
  const isHost = role === "HOST" || role === "ADMIN";

  const { t, selectedLangLabel, setLanguage } = useLanguage();
  const { currency: selectedCurrency, setCurrency: setSelectedCurrency } = useCurrency();
  const unreadCount = useUnreadNotificationCount();

  const {
    isExpanded,
    setIsExpanded,
    setActiveField,
    destination,
    compactDestination,
    compactDates,
    compactGuests,
    setIsMobileSearchOpen,
  } = useHeaderSearch();

  // Scroll detection for homepage
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [isHomeSearchReady, setIsHomeSearchReady] = useState<boolean>(false);
  const isHomePage = pathname === "/" || pathname === "" || pathname === null;
  const isListingsPage = pathname === "/listings" || pathname === "/listings/";
  const isListingDetailPage = Boolean(
    (pathname?.startsWith("/listings/") &&
      pathname !== "/listings/" &&
      !pathname?.endsWith("/book") &&
      !pathname?.endsWith("/photos")) ||
      pathname?.startsWith("/stay/"),
  );
  const usesCompactHomeHeader = isHomePage && !isListingsPage;
  const supportsHeaderSearch = isHomePage || isListingsPage || isListingDetailPage;
  const isSearchExpanded = supportsHeaderSearch && isExpanded;

  // The compact search belongs on the search results page, on details pages (desktop),
  // and on the home page after scrolling past the hero search.
  const showCompactSearch = isListingsPage || isListingDetailPage || (isHomePage && isHomeSearchReady && isScrolled);

  // Profile menu & modals
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [langModalOpen, setLangModalOpen] = useState<boolean>(false);
  const [becomeHostModalOpen, setBecomeHostModalOpen] = useState<boolean>(false);
  const [isConvertingRole, setIsConvertingRole] = useState<boolean>(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const [isListingsFilterDocked, setIsListingsFilterDocked] = useState<boolean>(false);

  useEffect(() => {
    if (!isListingsPage) return;
    const handleDockChange = (event: Event) => {
      const detail = (event as CustomEvent<{ docked?: boolean }>).detail;
      setIsListingsFilterDocked(Boolean(detail?.docked));
    };
    window.addEventListener("homyz:listings-sticky-dock", handleDockChange);
    return () => window.removeEventListener("homyz:listings-sticky-dock", handleDockChange);
  }, [isListingsPage]);

  // Observe the hero boundary and verify it on scroll. The direct measurement
  // keeps the compact search in sync when an intersection callback is delayed.
  useEffect(() => {
    if (!isHomePage) return;
    let observer: IntersectionObserver | null = null;
    let frame: number | null = null;
    let scrollFrame: number | null = null;
    let isListeningForScroll = false;
    let syncCompactSearchVisibility: (() => void) | null = null;
    let handleScroll: (() => void) | null = null;

    const observeHeroSearch = () => {
      if (window.innerWidth < 1024) {
        setIsScrolled(false);
        setIsHomeSearchReady(true);
        return;
      }
      const heroSearchEl = document.getElementById("homepage-hero-search");
      if (!heroSearchEl) {
        frame = requestAnimationFrame(observeHeroSearch);
        return;
      }

      syncCompactSearchVisibility = () => {
        const headerBottom = headerRef.current?.getBoundingClientRect().bottom ?? 96;
        const compactMode = heroSearchEl.getBoundingClientRect().bottom <= headerBottom;
        setIsScrolled((current) => (current === compactMode ? current : compactMode));
        setIsHomeSearchReady(true);
        if (!compactMode) {
          setIsExpanded(false);
          setActiveField(null);
        }
      };

      handleScroll = () => {
        if (scrollFrame !== null) return;
        scrollFrame = requestAnimationFrame(() => {
          scrollFrame = null;
          syncCompactSearchVisibility?.();
        });
      };

      if (typeof IntersectionObserver === "undefined") {
        syncCompactSearchVisibility();
        window.addEventListener("scroll", handleScroll, { passive: true });
        window.addEventListener("resize", syncCompactSearchVisibility);
        isListeningForScroll = true;
        return;
      }

      observer = new IntersectionObserver(syncCompactSearchVisibility, {
        rootMargin: "-96px 0px 0px 0px",
        threshold: [0, 1],
      });
      observer.observe(heroSearchEl);
      syncCompactSearchVisibility();
      window.addEventListener("scroll", handleScroll, { passive: true });
      window.addEventListener("resize", syncCompactSearchVisibility);
      isListeningForScroll = true;
    };

    // Let browser scroll restoration finish before deciding whether the compact
    // search should be visible. This avoids a logo → search → logo flash on refresh.
    frame = requestAnimationFrame(() => {
      setIsHomeSearchReady(false);
      frame = requestAnimationFrame(observeHeroSearch);
    });
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (scrollFrame !== null) cancelAnimationFrame(scrollFrame);
      observer?.disconnect();
      if (isListeningForScroll) {
        if (handleScroll) window.removeEventListener("scroll", handleScroll);
        if (syncCompactSearchVisibility) window.removeEventListener("resize", syncCompactSearchVisibility);
      }
    };
  }, [isHomePage, setActiveField, setIsExpanded]);

  const showHomepageMasthead = usesCompactHomeHeader && !showCompactSearch && !isSearchExpanded;

  // Click outside to close user menu & expanded search
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node) &&
        !(event.target as Element)?.closest?.("[role='dialog']") &&
        !(event.target as Element)?.closest?.("[role='listbox']")
      ) {
        if (isExpanded) {
          setIsExpanded(false);
          setActiveField(null);
        }
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setLangModalOpen(false);
        if (isExpanded) {
          setIsExpanded(false);
          setActiveField(null);
        }
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isExpanded, setIsExpanded, setActiveField]);

  // Notifications sync
  useEffect(() => {
    resetUnreadNotificationCount();
    if (!user) return;

    void refreshUnreadNotificationCount();
    const handleNotificationsUpdated = () => {
      invalidateUnreadNotificationCount();
      void refreshUnreadNotificationCount({ force: true });
    };

    window.addEventListener("homyz:notifications-updated", handleNotificationsUpdated);
    return () => window.removeEventListener("homyz:notifications-updated", handleNotificationsUpdated);
  }, [user]);

  // Role conversion to host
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

  return (
    <>
      <header
        ref={headerRef}
        data-guest-header="true"
        data-search-expanded={isSearchExpanded ? "true" : undefined}
        className={`sticky top-0 ${isSearchExpanded ? "z-[90]" : "z-40"} w-full bg-white text-[#1F1F1F] transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
          isSearchExpanded
            ? "h-[200px] shadow-[0_4px_24px_rgba(0,0,0,0.08)]"
            : isListingsPage
            ? isListingsFilterDocked
              ? "h-[68px] sm:h-[74px] lg:h-[80px] border-b border-zinc-200/60 shadow-none"
              : "h-[68px] sm:h-[74px] lg:h-[80px] border-b border-zinc-200/80 shadow-[0_1px_6px_rgba(0,0,0,0.04)]"
            : usesCompactHomeHeader
            ? "min-h-[78px] pt-[env(safe-area-inset-top)] lg:h-[96px] lg:min-h-0 lg:pt-0 shadow-[0_1px_8px_rgba(0,0,0,0.08)]"
            : "min-h-[80px] shadow-[0_1px_8px_rgba(0,0,0,0.08)]"
        } ${
          !isSearchExpanded && !isListingsPage && showCompactSearch
            ? "shadow-[0_3px_14px_rgba(0,0,0,0.08)]"
            : ""
        }`}
      >
        {usesCompactHomeHeader && (
          <div className="lg:hidden">
            <div className="px-4 pt-3 pb-5">
              <button
                id="homepage-mobile-search"
                type="button"
                onClick={() => setIsMobileSearchOpen(true)}
                className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-5 text-[14px] font-medium text-[#1F1F1F] shadow-[0_4px_12px_rgba(0,0,0,0.10)] transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-4 shrink-0" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
                <span className="truncate">{destination ? compactDestination : t("home_start_search", "Start your search")}</span>
              </button>
            </div>
          </div>
        )}

        {isListingsPage && (
          /* Mobile / Tablet Compact Search Header (screens < lg) on /listings */
          <div className="flex lg:hidden w-full h-full items-center justify-between gap-2 px-3 sm:px-4 min-w-0 max-w-full overflow-hidden">
            {/* Left: Back button */}
            <button
              type="button"
              aria-label={t("book_back_button", "Back")}
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/");
                }
              }}
              className="size-10 rounded-full flex items-center justify-center text-zinc-800 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-5 text-[#1F1F1F]">
                <line x1="19" y1="12" x2="5" y2="12" />
                <polyline points="12 19 5 12 12 5" />
              </svg>
            </button>

            {/* Center: Search Summary Pill (Truncates gracefully with ellipsis) */}
            <button
              type="button"
              aria-label={t("header_edit_search_aria", "Edit search")}
              onClick={() => setIsMobileSearchOpen(true)}
              className="flex-1 min-w-0 h-[54px] sm:h-[58px] rounded-full border border-zinc-200/90 bg-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] hover:shadow-md transition-all px-3 sm:px-4 flex flex-col justify-center items-center text-center cursor-pointer select-none active:scale-[0.99] overflow-hidden"
            >
              <span className="w-full block truncate text-[13px] sm:text-[14px] font-medium text-[#1F1F1F]">
                {compactDestination}
              </span>
              <span className="w-full block truncate text-[11px] sm:text-[12px] text-zinc-500 mt-0.5">
                {`${compactDates} · ${compactGuests}`}
              </span>
            </button>

            {/* Right: Filter / Sliders Button */}
            <button
              type="button"
              aria-label={t("host_nav_filters", "Filters")}
              onClick={() => {
                window.dispatchEvent(new CustomEvent("homyz:open-filters"));
              }}
              className="size-10 rounded-full border border-zinc-200/90 bg-white shadow-2xs flex items-center justify-center text-zinc-700 hover:bg-zinc-50 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="size-4.5 text-[#1F1F1F]">
                <line x1="4" y1="21" x2="4" y2="14" />
                <line x1="4" y1="10" x2="4" y2="3" />
                <line x1="12" y1="21" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12" y2="3" />
                <line x1="20" y1="21" x2="20" y2="16" />
                <line x1="20" y1="12" x2="20" y2="3" />
                <line x1="1" y1="14" x2="7" y2="14" />
                <line x1="9" y1="8" x2="15" y2="8" />
                <line x1="17" y1="16" x2="23" y2="16" />
              </svg>
            </button>
          </div>
        )}

        {/* Standard / Desktop Header Row */}
        <div
          className={`mx-auto box-border w-full max-w-[1600px] items-center justify-between px-6 ${
            isListingsPage || usesCompactHomeHeader ? "hidden lg:flex" : "flex"
          } ${
            isListingsPage
              ? isSearchExpanded
                ? "h-[84px]"
                : "h-full"
              : usesCompactHomeHeader
              ? "h-[88px] lg:h-[96px]"
              : "h-[80px] md:h-[88px] md:min-h-0 md:py-0 lg:h-[96px]"
          }`}
        >
          {/* ── Left: brand at compact widths, tagline at the home masthead ── */}
          <div className={`flex items-center ${showHomepageMasthead ? "basis-1/3" : "min-w-[140px] lg:min-w-[180px]"}`}>
            {showHomepageMasthead ? (
              <span className="tagline-cursive select-none whitespace-nowrap text-[15px] font-medium tracking-wide text-[#1F1F1F] lg:text-base">
                {t("header_tagline", "Stay like a homie.")}
              </span>
            ) : (
              <Link
                href="/"
                className="flex items-center gap-2.5 transition-opacity hover:opacity-85 focus-visible:outline-none"
                aria-label={t("header_homyz_home_aria", "Homyz home")}
              >
                <BrandLogo
                  src={branding.mobileLogoUrl}
                  fallbackSrc="/images/brand/homyz-mobile-logo-dark-v1.svg"
                  alt=""
                  width={199}
                  height={72}
                  className="h-[32px] w-[37px] max-w-none md:hidden"
                  priority
                />
                <span className="relative hidden aspect-[199/72] w-[125px] md:block md:w-[135px] lg:w-[145px]">
                  <BrandLogo
                    src={branding.guestHeaderLogoUrl}
                    fallbackSrc="/images/brand/homyz-logo-dark-v1.svg"
                    alt="Homyz"
                    width={199}
                    height={72}
                    className="h-full w-full object-contain"
                    priority
                  />
                </span>
              </Link>
            )}
          </div>

          {/* The absolute center prevents unequal account controls from moving the logo. */}
          {showHomepageMasthead && (
            <Link
              href="/"
              className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 transition-opacity hover:opacity-85 focus-visible:outline-none"
              aria-label={t("header_homyz_home_aria", "Homyz home")}
            >
              <BrandLogo
                src={branding.guestHeaderLogoUrl}
                fallbackSrc="/images/brand/homyz-logo-dark-v1.svg"
                alt="Homyz"
                width={199}
                height={72}
                className="h-[42px] w-[116px] object-contain lg:h-[46px] lg:w-[128px]"
                priority
              />
            </Link>
          )}

          {/* ── Center: Homepage/listings search only ── */}
          <div className="flex-1 flex items-center justify-center px-2 min-w-0">
            {showHomepageMasthead ? null : isSearchExpanded ? (
              /* When search is expanded, top center shows Category tabs */
              <div className="animate-in fade-in duration-200">
                <CategoryNav />
              </div>
            ) : showCompactSearch ? (
              /* When compact search is active (listings page or scrolled on home) */
              <div className="animate-in fade-in zoom-in-95 duration-200 w-full flex justify-center">
                <CompactSearchBar />
              </div>
            ) : null}
          </div>

          {/* ── Right: User Actions & Profile Menu ── */}
          <div
            className={`relative flex items-center justify-end gap-2 sm:gap-3 ${showHomepageMasthead ? "basis-1/3" : "min-w-[140px] lg:min-w-[180px]"}`}
            ref={menuRef}
          >
            {sessionLoading ? (
              <div className="h-8 w-28 animate-pulse rounded-full bg-zinc-100 hidden sm:block" />
            ) : isHost ? (
              <Link
                href="/host/today"
                className={`hidden sm:inline-flex shrink-0 whitespace-nowrap min-h-9 items-center justify-center rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-4 text-sm font-medium text-[#1F1F1F] hover:text-white transition-colors duration-200 ${primaryButtonInteractionClass}`}
              >
                {t("header_switch_hosting", "Switch to hosting")}
              </Link>
            ) : user ? (
              <button
                type="button"
                onClick={handleBecomeHost}
                disabled={isConvertingRole}
                className={`hidden sm:inline-flex shrink-0 whitespace-nowrap min-h-9 items-center justify-center rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-4 text-sm font-medium text-[#1F1F1F] hover:text-white transition-colors duration-200 cursor-pointer ${primaryButtonInteractionClass}`}
              >
                {isConvertingRole ? t("host_loading", "Loading...") : t("header_become_a_host", "Become a host")}
              </button>
            ) : (
              <Link
                href="/become-a-host"
                className={`hidden sm:inline-flex shrink-0 whitespace-nowrap min-h-9 items-center justify-center rounded-full bg-[#FCDF9C] hover:bg-[#1F1F1F] px-4 text-sm font-medium text-[#1F1F1F] hover:text-white transition-colors duration-200 ${primaryButtonInteractionClass}`}
              >
                {t("header_become_a_host", "Become a host")}
              </Link>
            )}

            {/* User Avatar Circle Button (Airbnb Style) */}
            <button
              type="button"
              aria-label={t("header_user_profile_aria", "User profile")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="motion-press size-9 rounded-full overflow-hidden shrink-0 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F] focus-visible:ring-offset-2 cursor-pointer"
            >
              {user?.image && user.image !== failedAvatarUrl ? (
                <div className="relative size-full">
                  <Image
                    src={user.image}
                    alt={user.name || t("header_user_avatar_alt", "User avatar")}
                    fill
                    sizes="36px"
                    className="object-cover"
                    onError={() => setFailedAvatarUrl(user.image ?? null)}
                  />
                </div>
              ) : user ? (
                <div className="size-full flex items-center justify-center bg-[#EDE9FE] text-[#6D28D9] text-sm font-medium">
                  {user.name ? user.name.charAt(0).toUpperCase() : user.email ? user.email.charAt(0).toUpperCase() : "U"}
                </div>
              ) : (
                <div className="size-full flex items-center justify-center bg-zinc-100 hover:bg-zinc-200 text-zinc-600 transition-colors">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4.5">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                </div>
              )}
            </button>

            {/* Circular Hamburger Menu Button with Notification Dot (Airbnb Style) */}
            <button
              type="button"
              aria-label={t("header_user_menu_aria", "User menu")}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="motion-press relative size-10 rounded-full bg-zinc-100 hover:bg-zinc-200/90 flex items-center justify-center text-zinc-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F] focus-visible:ring-offset-2"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="size-[18px] text-zinc-700">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>

              {unreadCount !== null && unreadCount > 0 && (
                <span
                  aria-label={t("header_unread_notifications_aria", { count: unreadCount }, "{count} unread notifications")}
                  className="absolute top-1 right-1 size-2.5 rounded-full bg-[#E51D52] ring-2 ring-white"
                />
              )}
            </button>

            {/* ── User Dropdown Menu (Airbnb Style) ── */}
            {menuOpen && !sessionLoading && (
              <div
                role="menu"
                aria-label={t("header_user_menu_aria", "User menu")}
                className="motion-popover absolute right-0 rtl:right-auto rtl:left-0 top-full mt-3 w-72 rounded-2xl border border-zinc-200/80 bg-white py-2 shadow-[0_6px_24px_rgba(0,0,0,0.12)] z-50 text-[#1F1F1F]"
              >
                {user ? (
                  <div>
                    {/* Primary travel links */}
                    <div className="px-2 pb-1.5 space-y-0.5">
                      <Link
                        role="menuitem"
                        href="/profile/tab/saved"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/wishlist.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_wishlists", "Wishlists")}</span>
                      </Link>
                      <Link
                        role="menuitem"
                        href="/profile/tab/upcoming"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/trip.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_trips", "Trips")}</span>
                      </Link>
                      <Link
                        role="menuitem"
                        href="/messages"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/messages.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_messages", "Messages")}</span>
                      </Link>
                      <Link
                        role="menuitem"
                        href="/profile"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/profile.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_profile", "Profile")}</span>
                      </Link>
                    </div>

                    <div role="separator" className="my-1 border-t border-zinc-200/80" />

                    {/* Settings & Help */}
                    <div className="px-2 py-1.5 space-y-0.5">
                      <Link
                        role="menuitem"
                        href="/profile/tab/notifications"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center justify-between px-3 py-2.5 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <div className="flex items-center gap-3">
                          <Image src="/images/icons/Notifications.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                          <span>{t("header_notifications", "Notifications")}</span>
                        </div>
                        {unreadCount !== null && unreadCount > 0 && (
                          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E51D52] px-1.5 text-[10px] font-medium text-white">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                      </Link>
                      <Link
                        role="menuitem"
                        href="/profile/tab/account_settings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/setting.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_account_settings", "Account settings")}</span>
                      </Link>
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setLangModalOpen(true);
                        }}
                        className="flex w-full items-center gap-3 px-3 py-2.5 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/translate-icon.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_languages_currency", "Languages & currency")}</span>
                      </button>
                      <Link
                        role="menuitem"
                        href="/help"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        <Image src="/images/icons/help.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                        <span>{t("header_help_centre", "Help Centre")}</span>
                      </Link>
                    </div>

                    <div role="separator" className="my-1 border-t border-zinc-200/80" />

                    {/* Host conversion or switch */}
                    <div className="px-2 py-1.5">
                      {isHost ? (
                        <Link
                          role="menuitem"
                          href="/host/today"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium bg-[#FCDF9C]/60 hover:bg-[#FCDF9C] rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                        >
                          <Image src="/images/icons/streamline-freehand/home-chimney-2--Streamline-Freehand.svg" alt="" width={18} height={18} className="size-[18px] object-contain" />
                          <span>{t("header_switch_hosting", "Switch to hosting")}</span>
                        </Link>
                      ) : (
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setBecomeHostModalOpen(true);
                          }}
                          className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-start hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-[#1F1F1F]">
                              {t("header_become_a_host", "Become a host")}
                            </span>
                            <span className="mt-0.5 block text-xs leading-4 text-zinc-500">
                              {t("header_become_a_host_subtitle", "It's easy to start hosting and earn extra income.")}
                            </span>
                          </span>
                          <Image
                            src="/images/icons/streamline-freehand/home-chimney-2--Streamline-Freehand.svg"
                            alt=""
                            width={32}
                            height={32}
                            className="size-8 shrink-0 object-contain"
                          />
                        </button>
                      )}
                    </div>

                    <div role="separator" className="my-1 border-t border-zinc-200/80" />

                    {/* Refer & Co-host */}
                    <div className="px-2 py-1.5 space-y-0.5">
                      <Link
                        role="menuitem"
                        href="/host/refer"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3 py-2 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        {t("header_refer_a_host", "Refer a host")}
                      </Link>
                      <Link
                        role="menuitem"
                        href="/find-a-co-host"
                        onClick={() => setMenuOpen(false)}
                        className="block px-3 py-2 text-sm font-normal hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        {t("header_find_cohost", "Find a co-host")}
                      </Link>
                    </div>

                    <div role="separator" className="my-1 border-t border-zinc-200/80" />

                    {/* Log out */}
                    <div className="px-2 pt-1">
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOut({ callbackUrl: "/login?logged_out=true" });
                        }}
                        className="w-full text-start px-3 py-2 text-sm font-normal text-[#1F1F1F] hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                      >
                        {t("header_log_out", "Log out")}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Logged out menu */
                  <div className="space-y-1">
                    <Link
                      role="menuitem"
                      href="/login"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2.5 text-sm font-medium text-[#1F1F1F] hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                    >
                      {t("header_log_in", "Log in")}
                    </Link>
                    <Link
                      role="menuitem"
                      href="/login?mode=signup"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                    >
                      {t("header_sign_up", "Sign up")}
                    </Link>
                    <div role="separator" className="my-1 border-t border-zinc-100" />
                    <Link
                      role="menuitem"
                      href="/become-a-host"
                      onClick={() => setMenuOpen(false)}
                      className="block w-full px-3.5 py-2 text-start text-sm font-medium text-zinc-700 hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                    >
                      {t("header_become_a_host", "Become a host")}
                    </Link>
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setLangModalOpen(true);
                      }}
                      className="flex w-full items-center gap-3 px-3.5 py-2 text-start text-sm font-medium text-zinc-700 hover:bg-zinc-50 rounded-xl transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                    >
                      <span>{t("header_languages_currency", "Languages & currency")}</span>
                    </button>
                    <Link
                      role="menuitem"
                      href="/help"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
                    >
                      {t("header_help_centre", "Help Center")}
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Expanded Search Row (shown when expanded) ── */}
        {isSearchExpanded && (
          <div className="w-full px-4 sm:px-6 lg:px-12 pb-10 animate-in fade-in slide-in-from-top-2 duration-250">
            <ExpandedSearchBar />
          </div>
        )}
      </header>

      {/* ── Background Dimming Backdrop ── */}
      <SearchBackdrop enabled={supportsHeaderSearch} />

      {/* ── Mobile Search Sheet/Dialog ── */}
      <MobileSearchDialog />

      {/* ── Languages & Currency Modal ── */}
      {langModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl border border-zinc-200 text-[#1F1F1F] relative animate-in zoom-in-95 my-auto mx-auto">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4 mb-5">
              <h3 className="text-base font-medium text-[#1F1F1F]">{t("header_languages_currency", "Language & Currency")}</h3>
              <button
                type="button"
                aria-label={t("booking_details_close_dialog_aria", "Close dialog")}
                onClick={() => setLangModalOpen(false)}
                className="size-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6">
              {/* Language Selection */}
              <div>
                <label className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  {t("header_language", "Select Language")}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {["English (US)", "English (UK)", "Español", "Français", "Deutsch", "Hindi", "العربية"].map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`p-3 rounded-2xl border text-xs font-medium text-left transition-all cursor-pointer ${
                        selectedLangLabel === lang
                          ? "border-amber-400 bg-amber-50 text-amber-950 font-medium"
                          : "border-zinc-200 bg-white text-[#1F1F1F] hover:bg-zinc-50"
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              {/* Currency Selection */}
              <div>
                <label className="block text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                  {t("header_currency", "Select Currency")}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {DISPLAY_CURRENCIES.map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setSelectedCurrency(curr)}
                      className={`p-3 rounded-2xl border text-xs font-medium text-center transition-all cursor-pointer ${
                        selectedCurrency === curr
                          ? "border-amber-400 bg-amber-50 text-amber-950 font-medium"
                          : "border-zinc-200 bg-white text-[#1F1F1F] hover:bg-zinc-50"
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
                {t("header_done", "Done")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Become A Host Modal */}
      <BecomeHostModal
        isOpen={becomeHostModalOpen}
        onClose={() => setBecomeHostModalOpen(false)}
      />
    </>
  );
}
