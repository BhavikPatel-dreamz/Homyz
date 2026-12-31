"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import type { HostInsightsData } from "@/services/host-insights.service";
import type { HostReviewItemDTO } from "@/services/host-reviews-insights.service";
import { useLanguage } from "@/lib/i18n/language-context";
import { ReportingNavigationArrow, withoutNavigationArrow } from "@/components/host/reporting/reporting-ui";

interface InsightsReviewsTabProps {
  data: HostInsightsData["reviews"];
  periodLabel: string;
  selectedListingId?: string | null;
  selectedPeriod?: string;
  startDate?: string;
  endDate?: string;
  initialReviews?: {
    items: HostReviewItemDTO[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  };
  onShowAllReviews?: () => void;
}

type ReviewCategory = "all" | "cleanliness" | "accuracy" | "checkIn" | "communication" | "location" | "value";
type ReviewSort = "recent" | "oldest" | "highest" | "lowest";
type ReviewReplyStatus = "all" | "replied" | "unreplied";

interface ReviewListFilters {
  search: string;
  rating: number | "all";
  repliedStatus: ReviewReplyStatus;
  category: ReviewCategory;
  sort: ReviewSort;
  page: number;
}

function parseReviewFilters(params: URLSearchParams): ReviewListFilters {
  const ratingValue = Number(params.get("reviewRating"));
  const pageValue = Number(params.get("reviewPage"));
  const replyValue = params.get("reviewStatus");
  const categoryValue = params.get("reviewCategory");
  const sortValue = params.get("reviewSort");

  return {
    search: params.get("reviewSearch")?.trim() || "",
    rating: Number.isInteger(ratingValue) && ratingValue >= 1 && ratingValue <= 5 ? ratingValue : "all",
    repliedStatus: replyValue === "replied" || replyValue === "unreplied" ? replyValue : "all",
    category: categoryValue === "cleanliness" || categoryValue === "accuracy" || categoryValue === "checkIn" || categoryValue === "communication" || categoryValue === "location" || categoryValue === "value" ? categoryValue : "all",
    sort: sortValue === "oldest" || sortValue === "highest" || sortValue === "lowest" ? sortValue : "recent",
    page: Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1,
  };
}

export function InsightsReviewsTab({
  data,
  periodLabel,
  selectedListingId,
  selectedPeriod,
  startDate,
  endDate,
  initialReviews,
  onShowAllReviews,
}: InsightsReviewsTabProps) {
  const { t } = useLanguage();
  const routeSearchParams = useSearchParams();
  const { overallRating, totalReviewsCount, ratingDistribution, categoryRatings, qualitySummary, trends, lifetimeSummary } = data;
  const initialFilters = useMemo(() => parseReviewFilters(new URLSearchParams(routeSearchParams.toString())), [routeSearchParams]);

  const [reviewsList, setReviewsList] = useState<HostReviewItemDTO[]>(initialReviews?.items ?? []);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters state
  const [searchInput, setSearchInput] = useState(initialFilters.search);
  const [searchTerm, setSearchTerm] = useState(initialFilters.search);
  const [selectedRating, setSelectedRating] = useState<number | "all">(initialFilters.rating);
  const [selectedRepliedStatus, setSelectedRepliedStatus] = useState<ReviewReplyStatus>(initialFilters.repliedStatus);
  const [selectedCategory, setSelectedCategory] = useState<ReviewCategory>(initialFilters.category);
  const [selectedSort, setSelectedSort] = useState<ReviewSort>(initialFilters.sort);
  const [currentPage, setCurrentPage] = useState(initialFilters.page);
  const [pagination, setPagination] = useState(
    initialReviews?.pagination ?? { page: 1, limit: 10, total: 0, totalPages: 1 },
  );
  const requestRef = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const reviewListRef = useRef<HTMLElement | null>(null);
  const lastSsrKeyRef = useRef<string | null>(
    initialReviews
      ? [
          selectedListingId ?? "",
          selectedPeriod ?? "",
          startDate ?? "",
          endDate ?? "",
          initialFilters.search,
          initialFilters.rating,
          initialFilters.repliedStatus,
          initialFilters.category,
          initialFilters.sort,
          initialFilters.page,
        ].join("|")
      : null,
  );

  const prevInitialReviewsRef = useRef(initialReviews);

  // Sync SSR-hydrated review payloads ONLY when a new SSR payload arrives.
  useEffect(() => {
    if (!initialReviews || prevInitialReviewsRef.current === initialReviews) return;
    prevInitialReviewsRef.current = initialReviews;
    const ssrKey = [
      selectedListingId ?? "",
      selectedPeriod ?? "",
      startDate ?? "",
      endDate ?? "",
      searchTerm,
      selectedRating,
      selectedRepliedStatus,
      selectedCategory,
      selectedSort,
      currentPage,
    ].join("|");
    lastSsrKeyRef.current = ssrKey;
    setReviewsList(initialReviews.items);
    setPagination(initialReviews.pagination);
  }, [
    initialReviews,
    selectedListingId,
    selectedPeriod,
    startDate,
    endDate,
    searchTerm,
    selectedRating,
    selectedRepliedStatus,
    selectedCategory,
    selectedSort,
    currentPage,
  ]);

  const persistReviewFilters = useCallback((filters: Partial<ReviewListFilters>, mode: "push" | "replace" = "push") => {
    const params = new URLSearchParams(window.location.search);
    const next = { search: searchTerm, rating: selectedRating, repliedStatus: selectedRepliedStatus, category: selectedCategory, sort: selectedSort, page: currentPage, ...filters };
    const setOrDelete = (key: string, value: string | null) => {
      if (value) params.set(key, value);
      else params.delete(key);
    };

    setOrDelete("reviewSearch", next.search.trim() || null);
    setOrDelete("reviewRating", next.rating === "all" ? null : String(next.rating));
    setOrDelete("reviewStatus", next.repliedStatus === "all" ? null : next.repliedStatus);
    setOrDelete("reviewCategory", next.category === "all" ? null : next.category);
    setOrDelete("reviewSort", next.sort === "recent" ? null : next.sort);
    setOrDelete("reviewPage", next.page <= 1 ? null : String(next.page));

    const href = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ""}`;
    window.history[mode === "replace" ? "replaceState" : "pushState"](window.history.state, "", href);
  }, [currentPage, searchTerm, selectedCategory, selectedRating, selectedRepliedStatus, selectedSort]);

  useEffect(() => {
    const syncFromHistory = () => {
      const filters = parseReviewFilters(new URLSearchParams(window.location.search));
      setSearchInput(filters.search);
      setSearchTerm(filters.search);
      setSelectedRating(filters.rating);
      setSelectedRepliedStatus(filters.repliedStatus);
      setSelectedCategory(filters.category);
      setSelectedSort(filters.sort);
      setCurrentPage(filters.page);
    };
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, []);

  useEffect(() => {
    if (searchInput === searchTerm) return;
    const timeout = window.setTimeout(() => {
      setSearchTerm(searchInput);
      setCurrentPage(1);
      persistReviewFilters({ search: searchInput, page: 1 });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [persistReviewFilters, searchInput, searchTerm]);

  const reviewReturnTo = useMemo(() => {
    const params = new URLSearchParams(routeSearchParams.toString());
    params.set("tab", "reviews");
    if (selectedListingId) params.set("propertyId", selectedListingId);
    if (selectedPeriod) params.set("period", selectedPeriod);
    if (startDate) params.set("startDate", startDate);
    if (endDate) params.set("endDate", endDate);
    if (searchTerm.trim()) params.set("reviewSearch", searchTerm.trim()); else params.delete("reviewSearch");
    if (selectedRating !== "all") params.set("reviewRating", String(selectedRating)); else params.delete("reviewRating");
    if (selectedRepliedStatus !== "all") params.set("reviewStatus", selectedRepliedStatus); else params.delete("reviewStatus");
    if (selectedCategory !== "all") params.set("reviewCategory", selectedCategory); else params.delete("reviewCategory");
    if (selectedSort !== "recent") params.set("reviewSort", selectedSort); else params.delete("reviewSort");
    if (currentPage > 1) params.set("reviewPage", String(currentPage)); else params.delete("reviewPage");
    return `/host/insights?${params.toString()}`;
  }, [currentPage, endDate, routeSearchParams, searchTerm, selectedCategory, selectedListingId, selectedPeriod, selectedRating, selectedRepliedStatus, selectedSort, startDate]);

  const fetchReviews = useCallback(async () => {
    const requestId = ++requestSequence.current;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedListingId) params.set("propertyId", selectedListingId);
      if (selectedPeriod) params.set("period", selectedPeriod);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (selectedRating !== "all") params.set("rating", String(selectedRating));
      if (selectedRepliedStatus !== "all") params.set("repliedStatus", selectedRepliedStatus);
      if (selectedCategory !== "all") params.set("category", selectedCategory);
      if (selectedSort !== "recent") params.set("sort", selectedSort);
      params.set("includeOverview", "false");
      params.set("page", String(currentPage));
      params.set("limit", "10");

      const res = await fetch(`/api/v1/host/insights/reviews?${params.toString()}`, { signal: controller.signal, cache: "no-store" });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error?.message || t("host_insights_rev_err_load", "Failed to load reviews."));

      if (payload.data?.items && requestId === requestSequence.current) {
        setReviewsList(payload.data.items);
        if (payload.data.pagination) {
          setPagination(payload.data.pagination);
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError") && requestId === requestSequence.current) {
        setError(err instanceof Error ? err.message : t("host_insights_rev_err_load", "Failed to load reviews."));
      }
    } finally {
      if (requestId === requestSequence.current) setIsLoading(false);
    }
  }, [selectedListingId, selectedPeriod, startDate, endDate, searchTerm, selectedRating, selectedRepliedStatus, selectedCategory, selectedSort, currentPage, t]);

  const fetchKey = useMemo(
    () =>
      [
        selectedListingId ?? "",
        selectedPeriod ?? "",
        startDate ?? "",
        endDate ?? "",
        searchTerm,
        selectedRating,
        selectedRepliedStatus,
        selectedCategory,
        selectedSort,
        currentPage,
      ].join("|"),
    [
      selectedListingId,
      selectedPeriod,
      startDate,
      endDate,
      searchTerm,
      selectedRating,
      selectedRepliedStatus,
      selectedCategory,
      selectedSort,
      currentPage,
    ],
  );

  useEffect(() => {
    // Skip redundant client fetch when SSR already provided this exact slice
    // or when the selected scope has zero reviews.
    if (lastSsrKeyRef.current === fetchKey) {
      lastSsrKeyRef.current = null;
      return;
    }
    if (
      totalReviewsCount === 0 &&
      !searchTerm &&
      selectedRating === "all" &&
      selectedRepliedStatus === "all" &&
      selectedCategory === "all"
    ) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchReviews();
  }, [fetchKey, fetchReviews, selectedCategory, selectedRating, selectedRepliedStatus, searchTerm, totalReviewsCount]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const handleClearFilters = () => {
    setSearchTerm("");
    setSearchInput("");
    setSelectedRating("all");
    setSelectedRepliedStatus("all");
    setSelectedCategory("all");
    setSelectedSort("recent");
    setCurrentPage(1);
    persistReviewFilters({ search: "", rating: "all", repliedStatus: "all", category: "all", sort: "recent", page: 1 });
  };

  const hasLifetimeOrTrendReviews =
    (lifetimeSummary?.totalReviewsCount ?? 0) > 0 ||
    Boolean(trends?.some((item) => item.reviewCount > 0));

  if (totalReviewsCount === 0 && !hasLifetimeOrTrendReviews) {
    return (
      <div className="rounded-3xl border border-[#E5E5E5] bg-white p-12 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FEF9EE] border border-[#FCDF9C] text-2xl text-amber-500">
          ★
        </div>
        <h3 className="mt-4 text-xl font-medium text-[#1F1F1F]">{t("host_insights_rev_empty_title", "No reviews yet")}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#727272]">
          {t("host_insights_rev_empty_desc", "No published guest reviews match the selected listing scope yet.")}
        </p>
        <Link
          href="/host/today"
          className="mt-6 inline-flex rounded-full bg-[#1F1F1F] px-6 py-2.5 text-xs font-medium text-white shadow-sm transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F]"
        >
          {t("host_insights_rev_empty_cta", "View upcoming reservations")}
        </Link>
      </div>
    );
  }

  const categoryList = [
    { label: t("host_dash_cat_cleanliness", "Cleanliness"), rating: categoryRatings.cleanliness },
    { label: t("host_dash_cat_accuracy", "Accuracy"), rating: categoryRatings.accuracy },
    { label: t("host_dash_cat_check_in", "Check-in"), rating: categoryRatings.checkIn },
    { label: t("host_dash_cat_communication", "Communication"), rating: categoryRatings.communication },
    { label: t("host_dash_cat_location", "Location"), rating: categoryRatings.location },
    { label: t("host_dash_cat_value", "Value"), rating: categoryRatings.value },
  ];

  return (
    <div className="space-y-8">
      {totalReviewsCount === 0 && lifetimeSummary && lifetimeSummary.totalReviewsCount > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#FCDF9C] bg-[#FEF9EE] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-[#1F1F1F]">
              No new reviews in {periodLabel}
            </p>
            <p className="mt-0.5 text-xs text-[#727272]">
              You have {lifetimeSummary.totalReviewsCount} lifetime reviews
              {lifetimeSummary.overallRating !== null ? ` (${lifetimeSummary.overallRating.toFixed(2)} average)` : ""}. Showing 12-month trends below.
            </p>
          </div>
          {onShowAllReviews && (
            <button
              type="button"
              onClick={onShowAllReviews}
              className="shrink-0 rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 cursor-pointer"
            >
              Show last 12 months
            </button>
          )}
        </div>
      )}

      {/* Overview Cards Row */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Left: Overall Rating & Distribution */}
        <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
          <p className="text-sm font-medium  text-[#727272]">{t("host_insights_rev_overall_rating", "Overall Rating")}</p>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="text-5xl font-medium tracking-tight text-[#1F1F1F] sm:text-6xl">
              {overallRating !== null ? overallRating.toFixed(2) : "—"}
            </span>
            <span className="text-2xl text-amber-500">★</span>
            <span className="text-sm font-medium text-[#727272]">
              ({totalReviewsCount} {totalReviewsCount === 1 ? t("host_dash_review_singular", "review") : t("host_dash_review_plural", "reviews")})
            </span>
          </div>

          {/* Rating Distribution Bars */}
          <div className="mt-8 space-y-2.5 border-t border-[#EDEDED] pt-6">
            {([5, 4, 3, 2, 1] as const).map((stars) => {
              const count = ratingDistribution[stars] || 0;
              const pct = totalReviewsCount > 0 ? Math.round((count / totalReviewsCount) * 100) : 0;

              return (
                <button
                  key={stars}
                  type="button"
                  onClick={() => {
                    const rating = selectedRating === stars ? "all" : stars;
                    setSelectedRating(rating);
                    setCurrentPage(1);
                    persistReviewFilters({ rating, page: 1 });
                  }}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 text-xs transition-colors hover:bg-[#F9F9F9] ${
                    selectedRating === stars ? "bg-[#F3F4F5] font-medium text-[#1F1F1F]" : ""
                  }`}
                >
                  <span className="w-12 text-left text-[#727272] font-medium">{t("host_insights_rev_stars_count", { stars }, "{stars} stars")}</span>
                  <div className="h-2 flex-1 rounded-full bg-[#F3F4F5] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FCDF9C] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-[#727272]">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Category Ratings */}
        <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-baseline justify-between border-b border-[#EDEDED] pb-4">
            <div>
              <p className="text-sm font-medium  text-[#727272]">{t("host_insights_rev_cat_eyebrow", "Category ratings")}</p>
              <h2 className="text-xl font-medium text-[#1F1F1F]">{t("host_insights_rev_cat_title", "Guest feedback by category")}</h2>
            </div>
            <span className="text-xs text-[#727272]">{t("host_insights_rev_scale", "Scale 1.0 – 5.0")}</span>
          </div>

          <div className="mt-6 divide-y divide-[#EDEDED]">
            {categoryList.map((cat) => (
              <div key={cat.label} className="flex items-center justify-between py-3">
                <span className="text-sm font-medium text-[#1F1F1F]">{cat.label}</span>
                <div className="flex items-center gap-2.5">
                  <div className="h-2 w-24 rounded-full bg-[#F3F4F5] overflow-hidden sm:w-32">
                    <div
                      className="h-full rounded-full bg-[#1F1F1F]"
                      style={{ width: `${cat.rating ? (cat.rating / 5) * 100 : 0}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-sm font-medium text-[#1F1F1F] ">
                    {cat.rating !== null ? cat.rating.toFixed(1) : "—"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Quality Insights & 12-Month Trends Row */}
      {qualitySummary && (
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Quality Strengths & Improvements */}
          <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-medium text-[#1F1F1F]">{t("host_insights_rev_quality_title", "Review Quality Summary")}</h2>
            <p className="text-sm text-[#727272] mt-0.5">{t("host_insights_rev_quality_desc", "Authoritative guest feedback signals across your listings")}</p>

            <div className="mt-6 space-y-4">
              {qualitySummary.strengths.length > 0 && (
                <div>
                  <p className="text-xs font-medium  text-emerald-800">{t("host_insights_rev_strengths", "Strengths (4.8+ ★)")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {qualitySummary.strengths.map((str) => (
                      <span
                        key={str}
                        className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 border border-emerald-200"
                      >
                        ✓ {str}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {qualitySummary.areasForImprovement.length > 0 && (
                <div>
                  <p className="text-base font-medium  text-[#1f1f1f] mb-3">{t("host_insights_rev_improvements", "Areas for Improvement (<4.5 ★)")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {qualitySummary.areasForImprovement.map((area) => (
                      <span
                        key={area}
                        className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 border border-amber-200"
                      >
                        ! {area}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {qualitySummary.unansweredCount > 0 && (
                <div className="flex items-center justify-between rounded-2xl border border-[#FCDF9C] bg-[#FEF9EE] p-4 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="text-amber-600 font-medium text-sm">💬</span>
                    <span className="font-medium text-[#1F1F1F]">
                      {qualitySummary.unansweredCount === 1
                        ? t("host_insights_rev_waiting_single", { count: qualitySummary.unansweredCount }, "{count} review waiting for your response")
                        : t("host_insights_rev_waiting_plural", { count: qualitySummary.unansweredCount }, "{count} reviews waiting for your response")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRepliedStatus("unreplied");
                      setCurrentPage(1);
                      persistReviewFilters({ repliedStatus: "unreplied", page: 1 });
                      reviewListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className="font-medium text-[#1F1F1F] underline hover:text-[#727272] cursor-pointer"
                  >
                    {t("host_insights_rev_view_btn", "View")}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* 12-Month Trends Chart */}
          {trends && trends.length > 0 && (() => {
            const maxTrendCount = Math.max(1, ...trends.map((item) => item.reviewCount));
            return (
              <section className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8">
                <h2 className="text-xl font-medium text-[#1F1F1F]">{t("host_insights_rev_trends_title", "12-Month Review Trends")}</h2>
                <p className="text-sm text-[#727272] mt-0.5">{t("host_insights_rev_trends_desc", "Rolling 12 months, independent of the selected reporting period")}</p>

                <div className="mt-6 flex h-36 items-end gap-2 border-b border-zinc-200 pb-2 pt-4">
                  {trends.map((tItem) => {
                    const barHeightPct = tItem.reviewCount > 0
                      ? Math.max(12, Math.round((tItem.reviewCount / maxTrendCount) * 100))
                      : 0;
                    return (
                      <div key={tItem.monthKey} className="flex flex-1 flex-col items-center justify-end h-full min-w-0">
                        {tItem.reviewCount > 0 && (
                          <span className="mb-1 text-[10px] font-medium text-[#1F1F1F]">
                            {tItem.averageRating !== null ? `${tItem.averageRating.toFixed(1)}` : tItem.reviewCount}
                          </span>
                        )}
                        <div
                          className={`w-full max-w-[24px] rounded-t transition-all ${tItem.reviewCount > 0 ? "bg-[#D97706]" : "bg-zinc-100 h-[2px]"}`}
                          style={tItem.reviewCount > 0 ? { height: `${barHeightPct}%` } : undefined}
                          title={`${tItem.label}: ${tItem.reviewCount} reviews${tItem.averageRating !== null ? ` (${tItem.averageRating.toFixed(1)} avg)` : ""}`}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between gap-1 text-[11px] text-[#727272]">
                  {trends.map((tItem) => (
                    <span key={`${tItem.monthKey}-lbl`} className="flex-1 truncate text-center">
                      {tItem.label.split(" ")[0]}
                    </span>
                  ))}
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {/* Comprehensive Reviews List Section */}
      <section
        ref={reviewListRef}
        aria-busy={isLoading}
        aria-live="polite"
        className="rounded-3xl border border-[#E5E5E5] bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="flex flex-col gap-4 border-b border-[#EDEDED] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-medium text-[#1F1F1F]">{t("host_insights_rev_all_title", "All Guest Reviews")}</h2>
            <p className="text-sm text-[#727272]">{t("host_insights_rev_all_desc", { periodLabel }, "Filter, search, and respond to verified guest feedback from {periodLabel}")}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#727272]">
              {pagination.total === 1
                ? t("host_insights_rev_found_single", { count: pagination.total }, "{count} review found")
                : t("host_insights_rev_found_plural", { count: pagination.total }, "{count} reviews found")}
            </span>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Search Box */}
          <div className="relative flex items-center w-full">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#727272]">
              <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </div>
            <input
              type="text"
              placeholder={t("host_insights_rev_search_ph", "Search comments or guests...")}
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
              }}
              className="w-full rounded-full border border-[#D7D7D7] bg-[#F9F9F9] pl-10 pr-4 py-2 text-sm font-normal text-[#1F1F1F] placeholder:text-[#A0A0A0] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Category Filter */}
          <div className="group relative inline-flex items-center w-full">
            <select
              aria-label={t("host_insights_rev_cat_filter_aria", "Review category filter")}
              value={selectedCategory}
              onChange={(e) => {
                const category = e.target.value as ReviewCategory;
                setSelectedCategory(category);
                setCurrentPage(1);
                persistReviewFilters({ category, page: 1 });
              }}
              className="w-full appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-2 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="all">{t("host_insights_rev_cat_all", "All Categories")}</option>
              <option value="cleanliness">{t("host_dash_cat_cleanliness", "Cleanliness")}</option>
              <option value="accuracy">{t("host_dash_cat_accuracy", "Accuracy")}</option>
              <option value="checkIn">{t("host_dash_cat_check_in", "Check-in")}</option>
              <option value="communication">{t("host_dash_cat_communication", "Communication")}</option>
              <option value="location">{t("host_dash_cat_location", "Location")}</option>
              <option value="value">{t("host_dash_cat_value", "Value")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Star Rating Filter */}
          <div className="group relative inline-flex items-center w-full">
            <select
              aria-label={t("host_insights_rev_rating_filter_aria", "Filter by star rating")}
              value={selectedRating}
              onChange={(e) => {
                const rating = e.target.value === "all" ? "all" : Number(e.target.value);
                setSelectedRating(rating);
                setCurrentPage(1);
                persistReviewFilters({ rating, page: 1 });
              }}
              className="w-full appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-2 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="all">{t("host_insights_rev_stars_all", "All Star Ratings")}</option>
              <option value="5">{t("host_insights_rev_stars_5", "5 Stars only")}</option>
              <option value="4">{t("host_insights_rev_stars_4", "4 Stars only")}</option>
              <option value="3">{t("host_insights_rev_stars_3", "3 Stars only")}</option>
              <option value="2">{t("host_insights_rev_stars_2", "2 Stars only")}</option>
              <option value="1">{t("host_insights_rev_stars_1", "1 Star only")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Response Status Filter */}
          <div className="group relative inline-flex items-center w-full">
            <select
              aria-label={t("host_insights_rev_status_filter_aria", "Filter by response status")}
              value={selectedRepliedStatus}
              onChange={(e) => {
                const repliedStatus = e.target.value as ReviewReplyStatus;
                setSelectedRepliedStatus(repliedStatus);
                setCurrentPage(1);
                persistReviewFilters({ repliedStatus, page: 1 });
              }}
              className="w-full appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-2 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="all">{t("host_insights_rev_status_all", "All Response Statuses")}</option>
              <option value="unreplied">{t("host_insights_rev_status_unreplied", "Needs response (Unreplied)")}</option>
              <option value="replied">{t("host_insights_rev_status_replied", "Responded")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>

          {/* Sort Control */}
          <div className="group relative inline-flex items-center w-full">
            <select
              aria-label={t("host_insights_rev_sort_aria", "Sort reviews")}
              value={selectedSort}
              onChange={(e) => {
                const sort = e.target.value as ReviewSort;
                setSelectedSort(sort);
                setCurrentPage(1);
                persistReviewFilters({ sort, page: 1 });
              }}
              className="w-full appearance-none cursor-pointer rounded-full border border-[#D7D7D7] bg-white pl-3.5 pr-8.5 py-2 text-sm font-normal text-[#1F1F1F] transition hover:border-[#1F1F1F] focus:border-[#1F1F1F] focus:outline-none"
            >
              <option value="recent">{t("host_insights_rev_sort_recent", "Most recent")}</option>
              <option value="oldest">{t("host_insights_rev_sort_oldest", "Oldest first")}</option>
              <option value="highest">{t("host_insights_rev_sort_highest", "Highest rating")}</option>
              <option value="lowest">{t("host_insights_rev_sort_lowest", "Lowest rating")}</option>
            </select>
            <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#727272] transition-colors group-hover:text-[#1F1F1F]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
        </div>

        {/* Active Filters Pill Bar */}
        {(searchTerm || selectedRating !== "all" || selectedRepliedStatus !== "all" || selectedCategory !== "all" || selectedSort !== "recent") && (
          <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F3F4F5] px-4 py-2.5 text-xs text-[#1F1F1F]">
            <span className="text-[#1F1F1F] font-medium">{t("host_insights_rev_filters_active", "Filters active")}</span>
            <button
              type="button"
              onClick={handleClearFilters}
              className="font-medium text-[#1F1F1F] underline hover:text-[#727272] cursor-pointer"
            >
              {t("host_insights_rev_reset_all_filters", "Reset all filters")}
            </button>
          </div>
        )}

        {/* Error Notification */}
        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
            {error}
          </div>
        )}

        {/* Review Cards List */}
        <div className={`mt-6 divide-y divide-[#EDEDED] transition-opacity ${isLoading ? "opacity-50" : "opacity-100"}`}>
          {isLoading && reviewsList.length === 0 ? (
            <ReviewCardsSkeleton />
          ) : reviewsList.length > 0 ? (
            reviewsList.map((rev) => {
              const reviewDate = new Date(rev.createdAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              });

              return (
                <article key={rev.id} className="py-6 first:pt-0 last:pb-0">
                  {/* Top card row: Author, Rating, Date */}
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-3">
                      {rev.author.image ? (
                        <Image
                          src={rev.author.image}
                          alt={rev.author.name}
                          width={40}
                          height={40}
                          className="h-10 w-10 rounded-full object-cover ring-1 ring-[#EDEDED]"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1F1F1F] font-medium text-white text-base">
                          {rev.author.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-medium text-[#1F1F1F]">{rev.author.name}</p>
                        <p className="text-xs text-[#727272]">
                          {rev.listingTitle} · {reviewDate}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 rounded-full bg-[#FEF9EE] border border-[#FCDF9C] px-3 py-1 text-sm font-medium text-[#1F1F1F]">
                        <span>{rev.rating}</span>
                        <span className="text-amber-500">★</span>
                      </div>
                      <Link
                        href={`/host/insights/reviews/${rev.id}?returnTo=${encodeURIComponent(reviewReturnTo)}`}
                        aria-label={withoutNavigationArrow(t("host_insights_rev_view_details_aria", "View Details"))}
                        className="group inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7] bg-white hover:bg-[#1f1f1f] px-3.5 py-1.5 text-sm font-medium text-[#1F1F1F] hover:text-white hover:border-[#1F1F1F] transition-all duration-200"
                      >
                        <span>{t("host_insights_rev_view_details", "View Details")}</span>
                        <ReportingNavigationArrow className="transition-transform duration-200 group-hover:translate-x-0.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Comment */}
                  <p className="mt-3 text-sm leading-relaxed text-[#1F1F1F] whitespace-pre-line">
                    {rev.comment}
                  </p>

                  {/* Subrating chips */}
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#727272]">
                    {rev.cleanlinessRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_cleanliness", "Cleanliness")}: {rev.cleanlinessRating} ★
                      </span>
                    )}
                    {rev.accuracyRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_accuracy", "Accuracy")}: {rev.accuracyRating} ★
                      </span>
                    )}
                    {rev.checkInRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_check_in", "Check-in")}: {rev.checkInRating} ★
                      </span>
                    )}
                    {rev.communicationRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_communication", "Communication")}: {rev.communicationRating} ★
                      </span>
                    )}
                    {rev.locationRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_location", "Location")}: {rev.locationRating} ★
                      </span>
                    )}
                    {rev.valueRating && (
                      <span className="rounded-full bg-[#F3F4F5] border border-[#EDEDED] px-2.5 py-0.5 font-medium">
                        {t("host_dash_cat_value", "Value")}: {rev.valueRating} ★
                      </span>
                    )}
                  </div>

                  {/* Host Response Preview or CTA */}
                  <div className="mt-4">
                    {rev.response ? (
                      <div className="rounded-2xl border border-[#E5E5E5] bg-[#F9F9F9] p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-[#1F1F1F] text-sm">{t("host_insights_rev_your_response", "Your response")}</span>
                          <span className="text-xs text-[#727272]">
                            {new Date(rev.response.createdAt).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                              year: "numeric",
                            })}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[#1F1F1F] leading-relaxed line-clamp-2">{rev.response.comment}</p>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-2xl border border-dashed border-[#D7D7D7] bg-[#FAFAFA] p-3.5 text-sm">
                        <span className="text-[#727272]">{t("host_insights_rev_no_response", "No response posted yet")}</span>
                        <Link
                          href={`/host/insights/reviews/${rev.id}?returnTo=${encodeURIComponent(reviewReturnTo)}`}
                          className="font-medium text-[#1F1F1F] underline underline-offset-2 hover:text-[#727272] transition-all duration-200"
                        >
                          {t("host_insights_rev_write_response", "Write a response")}
                        </Link>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-[#1F1F1F]">{t("host_insights_rev_no_match_title", "No reviews match your filters")}</p>
              <p className="mt-1 text-xs text-[#727272]">{t("host_insights_rev_no_match_desc", "Try adjusting your search query, star rating, or response status.")}</p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-4 inline-flex rounded-full bg-[#1F1F1F] px-5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-[#FCDF9C] hover:text-[#1F1F1F] cursor-pointer"
              >
                {t("host_insights_rev_reset_filters", "Reset filters")}
              </button>
            </div>
          )}
        </div>

        {/* Pagination Row */}
        {pagination.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between border-t border-[#EDEDED] pt-6 text-xs">
            <button
              type="button"
              disabled={pagination.page <= 1 || isLoading}
              onClick={() => {
                const page = Math.max(1, currentPage - 1);
                setCurrentPage(page);
                persistReviewFilters({ page });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7] bg-white px-4 py-2 font-medium text-[#1F1F1F] shadow-2xs transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <svg
                className="size-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="m12 19-7-7 7-7" />
              </svg>
              <span>{t("host_res_center_btn_prev", "Previous")}</span>
            </button>
            <span className=" text-[#727272]">
              {t("host_listings_page_info", { page: pagination.page, totalPages: pagination.totalPages }, "Page {page} of {totalPages}")}
            </span>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || isLoading}
              onClick={() => {
                const page = Math.min(pagination.totalPages, currentPage + 1);
                setCurrentPage(page);
                persistReviewFilters({ page });
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D7D7D7] bg-white px-4 py-2 font-medium text-[#1F1F1F] shadow-2xs transition hover:border-[#1F1F1F] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>{t("host_res_center_btn_next", "Next")}</span>
              <svg
                className="size-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function ReviewCardsSkeleton() {
  const { t } = useLanguage();
  const loadingText = t("host_insights_rev_loading_aria", "Loading guest reviews");
  return (
    <div aria-label={loadingText} className="animate-pulse" role="status">
      <span className="sr-only">{loadingText}</span>
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="space-y-4 py-6 first:pt-0 last:pb-0">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-zinc-200" />
              <div className="space-y-2">
                <div className="h-3.5 w-28 rounded bg-zinc-200" />
                <div className="h-3 w-48 rounded bg-zinc-100" />
              </div>
            </div>
            <div className="h-7 w-24 rounded-full bg-zinc-100" />
          </div>
          <div className="space-y-2">
            <div className="h-3 w-full rounded bg-zinc-100" />
            <div className="h-3 w-4/5 rounded bg-zinc-100" />
          </div>
          <div className="flex gap-2">
            <div className="h-5 w-20 rounded-md bg-zinc-100" />
            <div className="h-5 w-16 rounded-md bg-zinc-100" />
            <div className="h-5 w-24 rounded-md bg-zinc-100" />
          </div>
          <div className="h-10 rounded-2xl bg-zinc-100" />
        </div>
      ))}
    </div>
  );
}
