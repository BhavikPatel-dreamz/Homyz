"use client";

import React, { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { PropertyCard, PropertyCardData } from "./property-card";
import { SeeAllCard, SeeAllCard as ShowMoreCard } from "./see-all-card";
import { useLanguage } from "@/lib/i18n/language-context";

interface HomePropertySectionProps {
  title: string;
  cards: PropertyCardData[];
  seeAllHref?: string;
  previewImages?: string[];
  totalCount?: number;
  showMoreCard?: boolean;
  showSeeAllCard?: boolean;
  onLoadMore?: () => void | Promise<void>;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  loadMoreError?: string | null;
  onRetryLoadMore?: () => void | Promise<void>;
  titleStyle?: CSSProperties;
}

export function getTranslatedSectionTitle(
  title: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  t: (key: any, ...args: any[]) => string,
): string {
  if (!title) return title;
  const lower = title.trim().toLowerCase();

  try {
    if (lower === "featured stays") {
      return t("home_section_featured_stays");
    }
    if (lower === "available this weekend") {
      return t("home_section_available_weekend");
    }
    if (lower === "available this month") {
      return t("home_section_available_this_month");
    }
    if (lower.startsWith("available this month in ")) {
      const city = title.trim().substring("available this month in ".length).trim();
      return t("home_section_available_this_month_in", { city });
    }
    if (lower === "available next month") {
      return t("home_section_available_next_month");
    }
    if (lower.startsWith("available next month in ")) {
      const city = title.trim().substring("available next month in ".length).trim();
      return t("home_section_available_next_month_in", { city });
    }
    if (lower.startsWith("explore stays in ")) {
      const city = title.trim().substring("explore stays in ".length).trim();
      return t("home_section_explore_stays_in", { city });
    }
    if (lower === "trending stays" || lower === "trending properties") {
      return t("home_section_trending_stays");
    }
    if (lower === "recommended stays") {
      return t("home_section_recommended_stays");
    }
    if (lower === "guest favourites" || lower === "guest favorites") {
      return t("home_section_guest_favourites");
    }
    if (lower === "popular homes" || lower === "most popular stays") {
      return t("home_section_popular_homes");
    }
    if (lower.startsWith("popular homes in ")) {
      const location = title.trim().substring("popular homes in ".length).trim();
      return t("home_section_popular_homes_in", { location });
    }
    if (lower === "luxury villas & private estates" || lower === "luxury villas") {
      return t("home_section_luxury_villas");
    }
    if (lower === "top-rated 5-star stays" || lower === "top-rated stays") {
      return t("home_section_top_rated");
    }
    if (lower === "city lofts & modern apartments" || lower === "city apartments") {
      return t("home_section_city_apartments");
    }
    if (lower === "cozy cabins & countryside retreats" || lower === "cozy cabins") {
      return t("home_section_cozy_cabins");
    }
    if (lower === "spacious family-friendly homes" || lower === "family-friendly stays") {
      return t("home_section_family_homes");
    }
    if (lower === "stays hosted by superhosts" || lower === "superhost stays") {
      return t("home_section_superhost_stays");
    }
    if (lower === "great value stays" || lower === "budget-friendly stays") {
      return t("home_section_great_value");
    }
    if (lower === "newly added stays" || lower === "new on homyz") {
      return t("home_section_newly_added");
    }
    if (lower.startsWith("homes in ")) {
      const location = title.trim().substring("homes in ".length).trim();
      return t("home_section_homes_in", { location });
    }
    if (lower.startsWith("homes near ")) {
      const location = title.trim().substring("homes near ".length).trim();
      return t("home_section_homes_near", { location });
    }
    if (lower.startsWith("stays in ")) {
      const location = title.trim().substring("stays in ".length).trim();
      return t("home_section_stays_in", { location });
    }
    if (lower.startsWith("stays near ")) {
      const location = title.trim().substring("stays near ".length).trim();
      return t("home_section_stays_near", { location });
    }
  } catch {
    return title;
  }

  return title;
}

function HomePropertySectionComponent({
  title,
  cards,
  seeAllHref,
  previewImages,
  totalCount,
  showMoreCard,
  showSeeAllCard,
  onLoadMore,
  hasMore = false,
  isLoadingMore = false,
  loadMoreError = null,
  onRetryLoadMore,
  titleStyle,
}: HomePropertySectionProps) {
  const { t } = useLanguage();
  const displayTitle = getTranslatedSectionTitle(title, t);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pageCount, setPageCount] = useState(4);
  const [canScroll, setCanScroll] = useState(false);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const slideStepRef = useRef<number>(260);
  const scrollRafRef = useRef<number | null>(null);

  // Each listing is shown once. Repeating cards makes a short discovery
  // section look like it contains duplicate properties.
  const displayCards = cards;
  const isRecentlyViewed =
    title === "Recently viewed" ||
    title === t("home_recently_viewed", "Recently viewed");
  // View All is useful only when this row has more eligible listings than the
  // ten-card threshold. `totalCount` comes from the section resolver, rather
  // than the number of cards currently loaded into this carousel.
  const canViewAll = Boolean(seeAllHref) && (totalCount ?? 0) > 10;
  const isSeeAllCardVisible =
    canViewAll &&
    (showMoreCard !== undefined
      ? showMoreCard
      : showSeeAllCard !== undefined
        ? showSeeAllCard
        : isRecentlyViewed && totalCount !== undefined
          ? totalCount > 10
          : true);
  const hasSeeAll = isSeeAllCardVisible;

  const measureSlideStep = useCallback(() => {
    const track = containerRef.current;
    const firstCard = track?.firstElementChild as HTMLElement | null;

    if (!track || !firstCard) return 260;

    const styles = window.getComputedStyle(track);
    const measured = firstCard.offsetWidth + Number.parseFloat(styles.columnGap || "16");
    slideStepRef.current = measured > 0 ? measured : 260;
    return slideStepRef.current;
  }, []);

  const updateCarouselState = useCallback(() => {
    const track = containerRef.current;
    if (!track) return;
    const slideStep = measureSlideStep();
    if (!slideStep) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const isScrollable = maxScroll > 2;
    const isAtStart = track.scrollLeft <= 2;
    const isAtEnd = track.scrollLeft >= maxScroll - 2;
    const count = Math.max(1, Math.round(maxScroll / slideStep) + 1);
    const nextIndex = Math.min(
      count - 1,
      Math.max(0, Math.round(track.scrollLeft / slideStep)),
    );

    const visibleDots = Math.min(count, 6);
    setCanScroll((current) => current === isScrollable ? current : isScrollable);
    setAtStart((current) => current === isAtStart ? current : isAtStart);
    setAtEnd((current) => current === isAtEnd ? current : isAtEnd);
    setPageCount((prev) => (prev !== visibleDots ? visibleDots : prev));
    setActiveIndex((prev) => {
      const bounded = Math.min(nextIndex, visibleDots - 1);
      return prev !== bounded ? bounded : prev;
    });
  }, [measureSlideStep]);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current != null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const track = containerRef.current;
      const slideStep = slideStepRef.current;
      if (!track || !slideStep) return;

      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      const isScrollable = maxScroll > 2;
      const isAtStart = track.scrollLeft <= 2;
      const isAtEnd = track.scrollLeft >= maxScroll - 2;
      const count = Math.max(1, Math.round(maxScroll / slideStep) + 1);
      const nextIndex = Math.min(
        count - 1,
        Math.max(0, Math.round(track.scrollLeft / slideStep)),
      );

      // Check if user is scrolling near the end to prefetch next batch
      if (track.scrollLeft >= maxScroll - slideStep * 1.5 && hasMore && !isLoadingMore && onLoadMore) {
        void onLoadMore();
      }

      const visibleDots = Math.min(count, 6);
      setCanScroll((current) => current === isScrollable ? current : isScrollable);
      setAtStart((current) => current === isAtStart ? current : isAtStart);
      setAtEnd((current) => current === isAtEnd ? current : isAtEnd);
      setPageCount((prev) => (prev !== visibleDots ? visibleDots : prev));
      setActiveIndex((prev) => {
        const bounded = Math.min(nextIndex, visibleDots - 1);
        return prev !== bounded ? bounded : prev;
      });
    });
  }, [hasMore, isLoadingMore, onLoadMore]);

  useEffect(() => {
    const track = containerRef.current;
    if (!track) return;

    updateCarouselState();
    const resizeObserver = new ResizeObserver(updateCarouselState);
    resizeObserver.observe(track);

    return () => {
      resizeObserver.disconnect();
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, [displayCards.length, hasSeeAll, updateCarouselState]);

  const goToPage = (index: number) => {
    const track = containerRef.current;
    const slideStep = slideStepRef.current;
    if (!track || !slideStep) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    track.scrollTo({
      left: Math.min(index * slideStep, maxScroll),
      behavior: "smooth",
    });
    setActiveIndex(index);
  };

  const handlePrev = () => {
    const track = containerRef.current;
    const slideStep = slideStepRef.current;
    if (!track || !slideStep) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    if (maxScroll <= 0) return;

    track.scrollBy({ left: -slideStep, behavior: "smooth" });
  };

  const handleNext = () => {
    const track = containerRef.current;
    const slideStep = slideStepRef.current;
    if (!track || !slideStep) return;

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    if (maxScroll <= 0) {
      if (hasMore && !isLoadingMore && onLoadMore) {
        void onLoadMore();
      }
      return;
    }

    if (track.scrollLeft >= maxScroll - slideStep * 1.5 && hasMore && !isLoadingMore && onLoadMore) {
      void onLoadMore();
    }

    if (track.scrollLeft >= maxScroll - 15) {
      if (hasMore && !isLoadingMore && onLoadMore) {
        void onLoadMore();
      }
    } else {
      track.scrollBy({ left: slideStep, behavior: "smooth" });
    }
  };

  return (
    <section data-purpose="category-carousel">
      <div className="mb-3 flex items-center justify-between sm:mb-5">
        <div className="flex items-center gap-3">
          <h2 style={titleStyle} className="max-w-[calc(100vw-7rem)] truncate text-[18px] font-medium leading-6 tracking-[-.25px] text-[#1f1f1f] sm:max-w-none sm:text-[22px] sm:leading-8 sm:font-medium">
            {displayTitle}
          </h2>
          {canViewAll && seeAllHref && (
            <Link
              href={seeAllHref}
              className="flex size-7 items-center justify-center rounded-full bg-[#F3F4F5] text-[#1f1f1f] transition-colors hover:bg-[#FCDF9C] sm:ml-1 sm:size-8"
            >
              {/* <span>{t("home_see_all")}</span> */}
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          )}
        </div>
        {(canScroll || hasMore) && (
        <div className="hidden sm:flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            aria-label={t("home_prev_items_aria", "Previous items")}
            onClick={handlePrev}
            disabled={atStart}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-[#1f1f1f] shadow-sm transition-colors duration-150 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f1f1f] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
            >
              <path
                d="m15 18-6-6 6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            aria-label={t("home_next_items_aria", "Next items")}
            onClick={handleNext}
            disabled={atEnd && !hasMore}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-[#1f1f1f] shadow-sm transition-colors duration-150 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1f1f1f] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              className="h-5 w-5"
            >
              <path
                d="m9 18 6-6-6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
        )}
      </div>

      {/* Horizontally scrollable, snap-aligned card track */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="no-scrollbar grid snap-x snap-mandatory grid-flow-col gap-3 overflow-x-auto overscroll-x-contain auto-cols-[calc((100%-0.75rem)/2.16)] sm:gap-3 sm:auto-cols-[calc((100%-2rem)/3)] md:gap-4 md:auto-cols-[calc((100%-3rem)/4)] lg:auto-cols-[calc((100%-4rem)/5)] xl:auto-cols-[calc((100%-5rem)/6)] 2xl:auto-cols-[calc((100%-6rem)/7)]"
      >
        {displayCards.map((card) => (
          <div key={card.id} className="min-w-0 snap-start">
            <PropertyCard {...card} />
          </div>
        ))}
        {isLoadingMore && (
          <div className="min-w-0 snap-start overflow-hidden" aria-hidden="true">
            <div className="skeleton-shimmer aspect-square w-full rounded-[16px] sm:rounded-[20px]" />
            <div className="space-y-1.5 px-0.5 pt-2 sm:px-1 sm:pt-2.5">
              <div className="skeleton-shimmer h-4 w-3/4 rounded sm:h-4.5" />
              <div className="skeleton-shimmer h-3.5 w-1/2 rounded sm:h-4" />
              <div className="skeleton-shimmer h-3.5 w-2/5 rounded sm:h-4" />
              <div className="skeleton-shimmer h-3.5 w-1/4 rounded sm:h-4" />
            </div>
          </div>
        )}
        {isSeeAllCardVisible && seeAllHref && (
          <div className="min-w-0 snap-start">
            <ShowMoreCard
              href={seeAllHref}
              previewImages={previewImages}
              title={title}
              totalCount={totalCount}
            />
          </div>
        )}
      </div>

      {loadMoreError && (
        <div className="mt-3 flex items-center justify-center gap-3 text-xs text-zinc-600" role="status">
          <span>{loadMoreError}</span>
          {onRetryLoadMore && (
            <button
              type="button"
              onClick={() => void onRetryLoadMore()}
              className="rounded-full border border-zinc-300 px-3 py-1 font-medium text-zinc-900 transition-colors hover:bg-zinc-100"
            >
              {t("listing_detail_try_again", "Try again")}
            </button>
          )}
        </div>
      )}

      {/* Carousel Pagination Indicator */}
      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-center gap-1.5 sm:mt-7 sm:gap-2">
          {Array.from({ length: pageCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={t("home_goto_page_aria", { page: idx + 1 }, "Go to page {page}")}
              aria-current={idx === activeIndex ? "true" : undefined}
              onClick={() => goToPage(idx)}
              className={`cursor-pointer transition-all duration-300 ${idx === activeIndex
                  ? "h-5 w-1.5 rounded-full bg-[#EBA900] sm:h-7 sm:w-2"
                : "h-3.5 w-1.5 rounded-full bg-[#ddddde] hover:bg-[#EBA900] sm:h-5 sm:w-2"
                }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}

// Kept as an alias for existing imports while homepage sections use the
// domain-oriented name above.
export const HomePropertySection = React.memo(HomePropertySectionComponent);
export const CategoryCarousel = HomePropertySection;
export { SeeAllCard, ShowMoreCard };
