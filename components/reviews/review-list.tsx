"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import type { PublicReviewDTO } from "@/services/mappers";
import type { ReviewCategoryRatings, ReviewMention } from "@/services/review.service";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { ReviewCard } from "./review-card";
import { GuestReviewsSkeleton } from "./guest-reviews-skeleton";
import { ReviewBreakdown } from "./review-breakdown";
import { ReviewMentionChips } from "./review-mention-chips";
import { ReviewIcon } from "./review-icon";
import { trackListingEvent } from "@/lib/analytics/listing-analytics";
import { useLanguage } from "@/lib/i18n/language-context";

const ReviewModal = dynamic(
  () => import("./review-modal").then((module) => module.ReviewModal),
  { ssr: false },
);

interface ReviewListProps {
  listingId: string;
  isGuestFavorite?: boolean;
  initialSummary: { averageRating: number | null; totalCount: number };
  initialReviews?: PublicReviewDTO[];
  initialTotalCount?: number;
  initialStats?: StatsResponse["data"];
  onStatsChange?: (stats: { rating: number | null; count: number }) => void;
}

interface ReviewsResponse {
  success: true;
  data: PublicReviewDTO[];
  pagination: { page: number; totalPages: number; total: number; limit: number };
}

interface StatsResponse {
  success: true;
  data: {
    averageRating: number | null;
    totalCount: number;
    ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
    categoryRatings: ReviewCategoryRatings;
    mentions: ReviewMention[];
  };
}

export function ReviewList({
  listingId,
  isGuestFavorite = false,
  initialSummary,
  initialReviews,
  initialTotalCount,
  initialStats,
  onStatsChange,
}: ReviewListProps) {
  const { t } = useLanguage();
  const { status: sessionStatus } = useSession();
  const isAuthenticated = sessionStatus === "authenticated";
  const callbackRef = useRef(onStatsChange);
  const resolvedInitialTotal = initialTotalCount ?? initialSummary.totalCount;
  const [reviews, setReviews] = useState<PublicReviewDTO[]>(() => initialReviews ?? []);
  const [summary, setSummary] = useState(() => ({
    averageRating: initialStats?.averageRating ?? initialSummary.averageRating,
    totalCount: initialStats?.totalCount ?? resolvedInitialTotal,
  }));
  const [fullStats, setFullStats] = useState<StatsResponse["data"] | null>(() => initialStats ?? null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(() =>
    initialReviews ? Math.ceil(resolvedInitialTotal / 4) : 0,
  );
  const [loading, setLoading] = useState(() => !initialReviews && resolvedInitialTotal > 0);
  const [isStatsLoading, setIsStatsLoading] = useState(false);
  const [error, setError] = useState<{ key: string; fallback: string } | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [isReviewsModalOpen, setIsReviewsModalOpen] = useState(false);
  const [modalInitialMention, setModalInitialMention] = useState<string | null>(null);
  const [modalTargetReviewId, setModalTargetReviewId] = useState<string | null>(null);
  const [isReviewInfoOpen, setIsReviewInfoOpen] = useState(false);
  const reviewInfoCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    callbackRef.current = onStatsChange;
  }, [onStatsChange]);

  useEffect(() => {
    if (!isReviewInfoOpen) return;

    reviewInfoCloseRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsReviewInfoOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isReviewInfoOpen]);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchReviewsAndStats() {
      const nextTotal = initialStats?.totalCount ?? initialTotalCount ?? initialSummary.totalCount;
      const nextAverage = initialStats?.averageRating ?? initialSummary.averageRating;
      setSummary({ averageRating: nextAverage, totalCount: nextTotal });
      callbackRef.current?.({ rating: nextAverage, count: nextTotal });
      setFullStats(initialStats ?? null);
      setIsReviewsModalOpen(false);

      if (nextTotal === 0) {
        setReviews([]);
        setCurrentPage(1);
        setTotalPages(0);
        setLoading(false);
        setError(null);
        return;
      }

      const needsReviewsFetch = retryVersion > 0 || !initialReviews;
      const needsStatsFetch = retryVersion > 0 || !initialStats;

      if (!needsReviewsFetch) {
        setReviews(initialReviews ?? []);
        setCurrentPage(1);
        setTotalPages(Math.ceil(nextTotal / 4));
        setLoading(false);
        setError(null);
      } else {
        setReviews([]);
        setCurrentPage(1);
        setTotalPages(0);
        setLoading(true);
        setError(null);
      }

      if (!needsReviewsFetch && !needsStatsFetch) {
        return;
      }

      try {
        const [reviewsRes, statsRes] = await Promise.all([
          needsReviewsFetch
            ? fetch(`/api/v1/listings/${listingId}/reviews?page=1&limit=4`, { signal: controller.signal })
            : Promise.resolve(null),
          needsStatsFetch
            ? fetch(`/api/v1/listings/${listingId}/reviews/stats`, { signal: controller.signal })
            : Promise.resolve(null),
        ]);

        if (reviewsRes) {
          if (!reviewsRes.ok) throw new Error("Unable to load reviews");
          const payload = (await reviewsRes.json()) as ReviewsResponse;
          setReviews(payload.data);
          setCurrentPage(payload.pagination.page);
          setTotalPages(payload.pagination.totalPages);
          setSummary((current) => ({ ...current, totalCount: payload.pagination.total }));
        }

        if (statsRes && statsRes.ok) {
          const statsPayload = (await statsRes.json()) as StatsResponse;
          setFullStats(statsPayload.data);
          setSummary({
            averageRating: statsPayload.data.averageRating,
            totalCount: statsPayload.data.totalCount,
          });
          callbackRef.current?.({
            rating: statsPayload.data.averageRating,
            count: statsPayload.data.totalCount,
          });
        }
      } catch (fetchError: unknown) {
        if (fetchError instanceof Error && fetchError.name === "AbortError") return;
        if (needsReviewsFetch) {
          setError({ key: "reviews_err_load", fallback: "Unable to load reviews right now." });
        }
      } finally {
        if (!controller.signal.aborted && needsReviewsFetch) {
          setLoading(false);
        }
      }
    }
    fetchReviewsAndStats();
    return () => {
      controller.abort();
    };
  }, [listingId, initialSummary.averageRating, initialSummary.totalCount, initialReviews, initialTotalCount, initialStats, retryVersion]);

  async function handleOpenFullModal(mention: string | null = null, reviewId: string | null = null) {
    trackListingEvent({
      eventType: "reviews_opened",
      propertyId: listingId,
      metadata: {
        action: mention ? "mention_chip" : reviewId ? "review_read_more" : "show_all_reviews",
        mention,
        totalReviews: summary.totalCount,
      },
    });
    setModalInitialMention(mention);
    setModalTargetReviewId(reviewId);
    if (fullStats) {
      setIsReviewsModalOpen(true);
      return;
    }
    setIsStatsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/listings/${listingId}/reviews/stats`);
      if (!response.ok) throw new Error("Unable to load review summary");
      const payload = (await response.json()) as StatsResponse;
      setFullStats(payload.data);
      setSummary({ averageRating: payload.data.averageRating, totalCount: payload.data.totalCount });
      callbackRef.current?.({ rating: payload.data.averageRating, count: payload.data.totalCount });
      setIsReviewsModalOpen(true);
    } catch {
      setError({ key: "reviews_err_load_details", fallback: "Unable to load review details right now. Please try again." });
    } finally {
      setIsStatsLoading(false);
    }
  }

  if (summary.totalCount === 0) {
    return (
      <section className="border-b border-zinc-200/80 py-8 sm:py-10" aria-labelledby="guest-reviews-heading">
        <h2 id="guest-reviews-heading" className="text-[22px] font-medium leading-7 text-[#1f1f1f]">
          {t("reviews_guest_reviews", "Guest reviews")}
        </h2>
        <p className="mt-1.5 text-sm font-normal text-[#727272]">
          {t("reviews_no_reviews_yet", "No reviews yet. This property hasn't received any guest reviews yet.")}
        </p>
      </section>
    );
  }

  return (
    <section className="border-b border-zinc-200/80 py-10 sm:py-12" aria-labelledby="guest-reviews-heading">
      {isGuestFavorite ? (
        <div className="mx-auto max-w-[360px] text-center">
          <div className="flex items-center justify-center gap-4" aria-hidden="true">
            <Image
              src="/images/icons/filled-leaves-left.svg"
              alt=""
              width={64}
              height={112}
              className="h-[80px] w-[46px] sm:h-[104px] sm:w-[60px]"
            />
            <span className="text-5xl font-medium leading-none tracking-tight text-[#1f1f1f] sm:text-6xl tabular-nums">
              {summary.averageRating !== null
                ? Number.isInteger(summary.averageRating)
                  ? summary.averageRating.toFixed(1)
                  : summary.averageRating.toFixed(2)
                : "—"}
            </span>
            <Image
              src="/images/icons/filled-leaves-right.svg"
              alt=""
              width={64}
              height={112}
              className="h-[80px] w-[46px] sm:h-[104px] sm:w-[60px]"
            />
          </div>
          <h2 id="guest-reviews-heading" className="mt-3 text-[20px] font-medium leading-7 text-[#1f1f1f]">
            {t("listing_detail_guest_favourite", "Guest favourite")}
          </h2>
          <p className="mt-1 text-sm font-normal leading-5 text-[#727272]">
            {t("listing_detail_loved_home", "One of the most loved homes on Homyz, according to guests.")}
          </p>
        </div>
      ) : (
        <h2 id="guest-reviews-heading" className="flex items-baseline gap-1.5 text-[22px] font-medium leading-7 text-[#1f1f1f]">
          <ReviewIcon name="star" className="size-5 fill-current" aria-hidden="true" />
          <span className="tabular-nums">
            {summary.averageRating !== null ? summary.averageRating.toFixed(2) : "—"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {summary.totalCount} {summary.totalCount === 1 ? t("listing_detail_review_one", "review") : t("listing_detail_review_many", "reviews")}
          </span>
        </h2>
      )}

      {/* 7-Column Overall & Category Rating Breakdown */}
      {fullStats && fullStats.totalCount > 0 && (
        <div className={`${isGuestFavorite ? "mt-8" : "mt-5"} border-b border-zinc-200/80 pb-6`}>
          <ReviewBreakdown
            totalCount={fullStats.totalCount}
            ratingDistribution={fullStats.ratingDistribution}
            categoryRatings={fullStats.categoryRatings}
            averageRating={fullStats.averageRating}
          />
        </div>
      )}

      {/* Guests Mention Topic Chips */}
      {fullStats && fullStats.mentions.length > 0 && (
        <div className="border-b border-zinc-200/80 py-6">
          <h3 className="mb-3 text-base font-medium text-[#1f1f1f]">
            {t("reviews_guests_mention", "Guests mention")}
          </h3>
          <ReviewMentionChips
            mentions={fullStats.mentions}
            onSelectMention={(topic) => {
              if (topic) handleOpenFullModal(topic);
            }}
          />
        </div>
      )}

      <div className="mt-8">
        {loading ? (
          <GuestReviewsSkeleton
            showHeader={false}
            count={summary.totalCount}
            ariaLabel={t("reviews_loading_aria", "Loading guest reviews")}
          />
        ) : error && reviews.length === 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            {t(error.key, error.fallback)}
            <button type="button" onClick={() => setRetryVersion((version) => version + 1)} className="ml-2 font-medium underline underline-offset-2">
              {t("reviews_try_again", "Try again")}
            </button>
          </p>
        ) : null}
        {!loading && <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
          {reviews.map((review) => (
            <ReviewCard
              key={review.id}
              {...review}
              canReport={isAuthenticated}
              onShowMore={(id) => handleOpenFullModal(null, id)}
            />
          ))}
        </div>}
        <div className="mt-8 flex flex-wrap items-center gap-5">
          {summary.totalCount > 0 ? (
            <button
              type="button"
              disabled={isStatsLoading}
              onClick={() => handleOpenFullModal(null)}
              className="rounded-lg border border-[#1f1f1f] bg-white px-5 py-2.5 text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {isStatsLoading
                ? t("host_loading", "Loading...")
                : t("reviews_show_all", "Show all {count} reviews").replace(
                    "{count}",
                    String(summary.totalCount),
                  )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setIsReviewInfoOpen(true);
              trackListingEvent({
                eventType: "reviews_opened",
                propertyId: listingId,
                metadata: { action: "how_reviews_work", totalReviews: summary.totalCount },
              });
            }}
            className="text-sm font-normal text-[#727272] underline underline-offset-4 transition-colors hover:text-[#1f1f1f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-zinc-900 cursor-pointer"
          >
            {t("reviews_learn_how_work", "Learn how reviews work")}
          </button>
        </div>
        {error && reviews.length > 0 ? (
          <p className="mt-4 text-sm text-amber-800">{t(error.key, error.fallback)}</p>
        ) : null}
      </div>

      {isReviewsModalOpen && fullStats ? (
        <ReviewModal
          isOpen={isReviewsModalOpen}
          onClose={() => {
            setIsReviewsModalOpen(false);
            setModalInitialMention(null);
            setModalTargetReviewId(null);
          }}
          listingId={listingId}
          isGuestFavorite={isGuestFavorite}
          stats={fullStats}
          initialReviews={reviews}
          initialPagination={{ page: currentPage, totalPages, total: summary.totalCount, limit: 4 }}
          initialMention={modalInitialMention}
          targetReviewId={modalTargetReviewId}
        />
      ) : null}

      {isReviewInfoOpen && (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-info-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/35 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsReviewInfoOpen(false);
          }}
        >
          <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-[360px] flex-col rounded-2xl bg-white px-4 py-5 shadow-2xl sm:max-w-[430px] sm:px-6 sm:py-7">
            <div className="flex items-start justify-between gap-4">
              <h3 id="review-info-modal-title" className="pt-0.5 text-xl font-medium text-[#1f1f1f]">
                {t("reviews_how_reviews_work", "How reviews work")}
              </h3>
              <button
                ref={reviewInfoCloseRef}
                type="button"
                onClick={() => setIsReviewInfoOpen(false)}
                aria-label={t("reviews_close_info_aria", "Close review information")}
                className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded-full text-2xl font-medium leading-none text-[#1f1f1f] hover:text-[#727272] transition-colors hover:bg-zinc-100 duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="mt-4 space-y-4 overflow-y-auto pr-1 leading-[1.45] text-[#727272] text-sm font-normal">
              <p>
                {t(
                  "reviews_explainer_1",
                  "Reviews from past guests help our community learn more about each home. By default, reviews are sorted by relevance. Relevance is based on recency, length and information that you provided to us, such as your booking search, your country and your language preferences.",
                )}
              </p>
              <p>
                {t(
                  "reviews_explainer_2",
                  "Only the guest who made the reservation can leave a review, and Homyz only moderates reviews flagged for not following our policies.",
                )}
              </p>
              <p>
                {t(
                  "reviews_explainer_3",
                  "To be eligible for a percentile ranking or guest favourite label, listings need at least 5 reviews in the last 4 years. Criteria are subject to change.",
                )}
              </p>
              <Link
                href="/help"
                className="inline-block font-medium underline underline-offset-2 hover:text-zinc-950"
              >
                {t("reviews_help_centre_link", "Learn more in our Help Centre")}
              </Link>
            </div>
          </div>
        </ModalOverlay>
      )}
    </section>
  );
}
