"use client";

/**
 * Shared loading fallback for `/host/listings/[id]`.
 *
 * This is also rendered while the client-only editor bundle hydrates, keeping
 * the loading experience consistent from the server response to first paint.
 */
export default function HostListingLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading listing editor"
      className="flex min-h-screen min-w-0 flex-col overflow-x-clip bg-white pb-12 font-sans text-[#1F1F1F] lg:h-dvh lg:min-h-0 lg:overflow-hidden lg:pb-0"
    >
      {/* Mobile drawer trigger spacing */}
      <div className="flex justify-end px-8 pt-5 sm:pt-10 lg:hidden">
        <div className="size-7 animate-pulse rounded-full bg-zinc-200/80 motion-reduce:animate-none" />
      </div>

      {/* Main 2-column split matching host-listing-editor-client.tsx */}
      <div className="mx-auto box-border w-full max-w-[1600px] px-6 lg:-mt-3 lg:flex-1 lg:min-h-0 lg:overflow-hidden">
        <div className="grid flex-1 grid-cols-1 gap-8 py-6 sm:py-10 lg:h-full lg:min-h-0 lg:grid-cols-[340px_minmax(0,1fr)] lg:grid-rows-1 lg:gap-8 lg:overflow-hidden lg:py-0 xl:grid-cols-[440px_minmax(0,1fr)] xl:gap-10">
          {/* LEFT COLUMN: LISTING EDITOR SIDEBAR SKELETON */}
          <div className="hidden lg:order-1 lg:block lg:h-full lg:min-h-0 lg:min-w-0 lg:overflow-hidden lg:bg-[rgba(241,241,241,0.5)]">
            <aside className="flex h-full w-full flex-col space-y-3 overflow-hidden pt-10 pr-4 pl-8">
              {/* Header Title & Back Button */}
              <div className="flex shrink-0 items-center gap-2.5 pb-5 lg:pb-8">
                <div className="size-9 shrink-0 animate-pulse rounded-full bg-zinc-200/90 motion-reduce:animate-none" />
                <div className="h-6 w-36 animate-pulse rounded-md bg-zinc-200/90 motion-reduce:animate-none" />
              </div>

              {/* Sub-Pills: [Your space] [Arrival guide] + Settings gear */}
              <div className="mb-6 flex shrink-0 items-center justify-between gap-2 lg:mb-9 lg:max-w-[calc(100%-70px)]">
                <div className="flex w-full max-w-[272px] items-center rounded-full border border-zinc-200 bg-white p-1.5">
                  <div className="flex min-h-[46px] flex-1 items-center justify-center rounded-full bg-[#FCDF9C]/75 px-3 py-1.5">
                    <div className="h-3.5 w-20 animate-pulse rounded bg-amber-900/20 motion-reduce:animate-none" />
                  </div>
                  <div className="flex min-h-[46px] flex-1 items-center justify-center rounded-full px-3 py-1.5">
                    <div className="h-3.5 w-20 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                </div>
                <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white">
                  <div className="size-5 animate-pulse rounded-full bg-zinc-200/90 motion-reduce:animate-none" />
                </div>
              </div>

              {/* Sidebar Cards Stack */}
              <div className="space-y-3 pb-8">
                {/* 1. Photo tour card with 4 overlapping image stack */}
                <div className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
                  <div className="space-y-1.5">
                    <div className="h-4 w-24 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                    <div className="h-3 w-40 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                  </div>
                  <div className="relative my-1 h-32 w-full overflow-hidden rounded-xl">
                    <div className="absolute top-0 bottom-0 left-0 z-0 w-[44%] rounded-xl border border-zinc-200 bg-zinc-100" />
                    <div className="absolute top-0 bottom-0 left-[14%] z-10 w-[44%] rounded-xl border border-zinc-200 bg-zinc-100" />
                    <div className="absolute top-0 bottom-0 left-[28%] z-20 w-[44%] rounded-xl border border-zinc-200 bg-zinc-100" />
                    <div className="absolute top-0 bottom-0 left-[42%] z-30 flex w-[48%] items-center justify-center rounded-xl border border-zinc-200 bg-zinc-200/70">
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 shadow-xs">
                        <div className="h-3.5 w-5 animate-pulse rounded bg-zinc-200 motion-reduce:animate-none" />
                        <div className="h-2.5 w-10 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Title card */}
                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
                  <div className="h-4 w-14 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                </div>

                {/* 3. Active Property type card */}
                <div className="space-y-2 rounded-2xl border border-indigo-200/70 bg-indigo-50/75 p-4 shadow-2xs">
                  <div className="h-4 w-28 animate-pulse rounded bg-indigo-200/80 motion-reduce:animate-none" />
                  <div className="h-3.5 w-24 animate-pulse rounded bg-indigo-200/55 motion-reduce:animate-none" />
                </div>

                {/* 4. Pricing card */}
                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
                  <div className="h-4 w-16 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                  <div className="h-3 w-36 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                </div>

                {/* 5. Availability card */}
                <div className="space-y-2 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
                  <div className="h-4 w-24 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                </div>
              </div>
            </aside>
          </div>

          {/* RIGHT COLUMN: MAIN SECTION EDITOR SKELETON */}
          <main className="flex min-w-0 flex-col space-y-6 pb-12 lg:order-2 lg:col-span-1 lg:h-full lg:max-h-full lg:overflow-hidden lg:pt-10 lg:pl-4">
            <div className="space-y-6 pb-10 pr-0 lg:pr-6">
              {/* Back button & Section Heading */}
              <div className="flex items-center gap-5">
                <div className="size-10 shrink-0 animate-pulse rounded-full bg-zinc-200/90 motion-reduce:animate-none" />
                <div className="h-8 w-44 animate-pulse rounded-lg bg-zinc-200/90 motion-reduce:animate-none" />
              </div>

              {/* Form Fields Stack matching PropertyDetailsViews */}
              <div className="max-w-none space-y-5 pt-1 lg:max-w-[491px]">
                {/* Select 1 */}
                <div className="space-y-2.5">
                  <div className="h-3.5 w-44 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex h-[52px] w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4">
                    <div className="h-4 w-24 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    <div className="size-4 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                </div>

                {/* Select 2 + helper description */}
                <div className="space-y-2.5">
                  <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex h-[52px] w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4">
                    <div className="h-4 w-20 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    <div className="size-4 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                  <div className="h-3 w-72 max-w-full animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                </div>

                {/* Select 3 + helper description */}
                <div className="space-y-2.5">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex h-[52px] w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4">
                    <div className="h-4 w-24 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    <div className="size-4 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                  <div className="h-3 w-80 max-w-full animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                </div>

                {/* Numeric stepper row */}
                <div className="flex items-center justify-between py-1">
                  <div className="h-4 w-52 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex items-center gap-3">
                    <div className="size-8 animate-pulse rounded-full bg-zinc-200/80 motion-reduce:animate-none" />
                    <div className="h-4 w-5 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    <div className="size-8 animate-pulse rounded-full bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                </div>

                {/* Binary toggle row */}
                <div className="flex items-center justify-between gap-4 py-1">
                  <div className="h-4 w-64 max-w-full animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex items-center gap-2.5">
                    <div className="size-8 animate-pulse rounded-full bg-[#FCDF9C]/75 motion-reduce:animate-none" />
                    <div className="size-8 animate-pulse rounded-full bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                </div>

                {/* Year built select */}
                <div className="space-y-2.5">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                  <div className="flex h-[52px] w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4">
                    <div className="h-4 w-16 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    <div className="size-4 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                  </div>
                </div>

                {/* Property size & Unit 2-column row */}
                <div className="grid max-w-md grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-4">
                  <div className="space-y-2">
                    <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                    <div className="flex h-12 w-full items-center rounded-xl border border-zinc-200 bg-white px-4">
                      <div className="h-4 w-14 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="h-3.5 w-16 animate-pulse rounded bg-zinc-200/90 motion-reduce:animate-none" />
                    <div className="flex h-12 w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-4">
                      <div className="h-4 w-28 animate-pulse rounded bg-zinc-100 motion-reduce:animate-none" />
                      <div className="size-4 animate-pulse rounded bg-zinc-200/80 motion-reduce:animate-none" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
