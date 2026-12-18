"use client";

import React from "react";

const RESPONSIVE_VISIBILITY = [
  "block",
  "block",
  "block",
  "hidden md:block",
  "hidden lg:block",
  "hidden xl:block",
  "hidden 2xl:block",
];

export function HomeSectionSkeleton({
  count = 7,
  title,
}: {
  count?: number;
  title?: string;
}) {
  const safeCount = Math.max(1, Math.min(7, count));

  return (
    <div className="space-y-3 sm:space-y-5" aria-hidden="true">
      {/* Header matching HomePropertySection exact vertical rhythm */}
      <div className="flex items-center justify-between">
        {title ? (
          <h2 className="max-w-[calc(100vw-7rem)] truncate text-[18px] font-medium leading-6 tracking-[-.25px] text-[#1f1f1f]/80 sm:max-w-none sm:text-[22px] sm:leading-8">
            {title}
          </h2>
        ) : (
          <div className="skeleton-shimmer h-6 w-48 rounded-lg sm:h-8 sm:w-64" />
        )}
        <div className="hidden gap-2 sm:flex">
          <div className="skeleton-shimmer size-9 rounded-full" />
          <div className="skeleton-shimmer size-9 rounded-full" />
        </div>
      </div>

      {/* Cards track matching CategoryCarousel grid columns, gap, aspect ratio & line heights */}
      <div className="no-scrollbar grid grid-flow-col gap-3 overflow-hidden auto-cols-[calc((100%-0.75rem)/2.16)] sm:gap-3 sm:auto-cols-[calc((100%-2rem)/3)] md:gap-4 md:auto-cols-[calc((100%-3rem)/4)] lg:auto-cols-[calc((100%-4rem)/5)] xl:auto-cols-[calc((100%-5rem)/6)] 2xl:auto-cols-[calc((100%-6rem)/7)]">
        {Array.from({ length: safeCount }).map((_, i) => (
          <div key={i} className={`overflow-hidden ${RESPONSIVE_VISIBILITY[i] ?? "block"}`}>
            <div className="skeleton-shimmer aspect-square w-full rounded-[16px] sm:rounded-[20px]" />
            <div className="space-y-1.5 px-0.5 pt-2 sm:px-1 sm:pt-2.5">
              <div className="skeleton-shimmer h-4 w-3/4 rounded sm:h-4.5" />
              <div className="skeleton-shimmer h-3.5 w-1/2 rounded sm:h-4" />
              <div className="skeleton-shimmer h-3.5 w-2/5 rounded sm:h-4" />
              <div className="skeleton-shimmer h-3.5 w-1/4 rounded sm:h-4" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HomepageLoadingState() {
  return (
    <div className="mt-8 space-y-8 sm:mt-10 sm:space-y-10 lg:mt-12">
      <HomeSectionSkeleton />
      <HomeSectionSkeleton />
    </div>
  );
}
