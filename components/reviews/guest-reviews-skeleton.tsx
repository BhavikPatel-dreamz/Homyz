import React from "react";

interface GuestReviewsSkeletonProps {
  /** Whether to include the section heading, breakdown, and mention chips placeholders. */
  showHeader?: boolean;
  isGuestFavorite?: boolean;
  /** Number of review cards expected so skeleton height matches actual layout. */
  count?: number;
  ariaLabel?: string;
}

export function GuestReviewsSkeleton({
  showHeader = true,
  isGuestFavorite = false,
  count = 4,
  ariaLabel = "Loading guest reviews",
}: GuestReviewsSkeletonProps) {
  if (count === 0) {
    return (
      <section className="border-b border-zinc-200/80 py-8 sm:py-10" aria-labelledby="guest-reviews-heading" aria-busy="true">
        <div className="space-y-2 animate-pulse">
          <div id="guest-reviews-heading" className="h-7 w-36 rounded-lg bg-zinc-200" aria-label={ariaLabel} />
          <div className="h-4 w-72 max-w-full rounded bg-zinc-100" />
        </div>
      </section>
    );
  }

  const cardCount = Math.min(Math.max(count, 1), 4);

  const grid = (
    <div className="animate-pulse" aria-label={ariaLabel} aria-busy="true">
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2">
        {Array.from({ length: cardCount }, (_, index) => (
          <div key={index} className="min-w-0">
            {/* Avatar circle */}
            <div className="size-12 rounded-full bg-zinc-200" />

            {/* 5-star row */}
            <div className="mt-3 flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: 5 }, (_, starIdx) => (
                <div key={starIdx} className="size-3.5 rounded-xs bg-zinc-200" />
              ))}
            </div>

            {/* Review body lines */}
            <div className="mt-3 space-y-2">
              <div className="h-3.5 w-full rounded bg-zinc-100" />
              <div className="h-3.5 w-11/12 rounded bg-zinc-100" />
              <div className="h-3.5 w-2/3 rounded bg-zinc-100" />
            </div>

            {/* Author name */}
            <div className="mt-3 h-4 w-28 rounded bg-zinc-200" />
          </div>
        ))}
      </div>

      {showHeader && (
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <div className="h-10 w-40 rounded-lg border border-zinc-200 bg-zinc-100" />
          <div className="h-4 w-36 rounded bg-zinc-100" />
        </div>
      )}
    </div>
  );

  if (!showHeader) {
    return grid;
  }

  return (
    <section className="border-b border-zinc-200/80 py-10 sm:py-12" aria-labelledby="guest-reviews-heading">
      {isGuestFavorite ? (
        <div className="mx-auto max-w-[360px] animate-pulse space-y-3 text-center">
          <div className="mx-auto h-20 w-44 rounded-2xl bg-zinc-100" />
          <div id="guest-reviews-heading" className="mx-auto h-6 w-36 rounded-lg bg-zinc-200" />
          <div className="mx-auto h-4 w-64 max-w-full rounded bg-zinc-100" />
        </div>
      ) : (
        <div id="guest-reviews-heading" className="h-7 w-44 animate-pulse rounded-lg bg-zinc-200" />
      )}

      {/* 7-column rating breakdown skeleton */}
      <div className="mt-8 hidden animate-pulse border-b border-zinc-200/80 pb-6 lg:grid lg:grid-cols-7 lg:divide-x lg:divide-zinc-200/80">
        <div className="space-y-2 pr-6">
          <div className="h-3.5 w-24 rounded bg-zinc-200" />
          <div className="space-y-1.5 pt-2">
            {Array.from({ length: 5 }, (_, idx) => (
              <div key={idx} className="h-1.5 w-full rounded-full bg-zinc-100" />
            ))}
          </div>
        </div>
        {Array.from({ length: 6 }, (_, idx) => (
          <div key={idx} className="flex flex-col justify-between px-6">
            <div className="space-y-2">
              <div className="h-3.5 w-20 rounded bg-zinc-200" />
              <div className="h-4 w-8 rounded bg-zinc-200" />
            </div>
            <div className="mt-5 size-7 rounded bg-zinc-100" />
          </div>
        ))}
      </div>

      {/* Guests mention chips skeleton */}
      <div className="animate-pulse border-b border-zinc-200/80 py-6">
        <div className="mb-3 h-4 w-32 rounded bg-zinc-200" />
        <div className="flex flex-wrap gap-2.5">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="h-9 w-28 rounded-full border border-zinc-200 bg-zinc-50" />
          ))}
        </div>
      </div>

      <div className="mt-8">{grid}</div>
    </section>
  );
}
