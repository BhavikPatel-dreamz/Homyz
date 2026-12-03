"use client";

import { useLanguage } from "@/lib/i18n/language-context";
import { ReviewIcon } from "./review-icon";

interface ReviewStatsProps {
  averageRating: number | null;
  totalReviews: number;
  className?: string;
  layout?: "horizontal" | "vertical";
}

/** A compact, consistent summary for the listing title area. */
export function ReviewStats({ averageRating, totalReviews, className = "", layout = "horizontal" }: ReviewStatsProps) {
  const { t } = useLanguage();
  if (averageRating === null || totalReviews === 0) {
    return <span className={`${className} text-sm text-zinc-600`}>{t("reviews_stats_no_reviews", "No reviews yet")}</span>;
  }

  const summary = (
    <>
      <ReviewIcon name="star" className="h-4 w-4 fill-zinc-900 text-[#1F1F1F]" />
      <span>{averageRating.toFixed(1)}</span>
      <span aria-hidden="true">·</span>
      <span>{totalReviews} {totalReviews === 1 ? t("reviews_count_singular", "review") : t("reviews_count_plural", "reviews")}</span>
    </>
  );

  return layout === "vertical" ? (
    <div className={`${className} flex flex-col items-center gap-1 text-sm font-medium text-[#1F1F1F]`}>
      <div className="flex items-center gap-1.5">{summary}</div>
    </div>
  ) : (
    <span className={`${className} inline-flex items-center gap-1.5 text-sm font-medium text-[#1F1F1F]`}>{summary}</span>
  );
}
