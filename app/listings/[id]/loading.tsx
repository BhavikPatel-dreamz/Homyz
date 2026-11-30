export default function ListingDetailLoading() {
  return (
    <div className="min-h-screen bg-white text-[#1f1f1f] antialiased">
      {/* Header bar placeholder (desktop) */}
      <div className="hidden border-b border-zinc-200/70 md:block">
        <div className="mx-auto flex h-[88px] max-w-[1160px] items-center justify-between px-4 sm:px-6 lg:h-[96px] lg:px-8">
          <div className="h-7 w-28 animate-pulse rounded-lg bg-zinc-200" />
          <div className="h-10 w-64 animate-pulse rounded-full bg-zinc-100" />
          <div className="flex items-center gap-3">
            <div className="h-9 w-28 animate-pulse rounded-full bg-zinc-100" />
            <div className="size-9 animate-pulse rounded-full bg-zinc-100" />
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-[1160px] px-4 pb-24 pt-4 sm:px-6 lg:px-8 lg:pb-16 lg:pt-7">
        {/* Desktop Title + Share/Save row */}
        <div className="hidden items-start justify-between gap-4 pb-5 lg:flex">
          <div className="h-8 w-2/3 max-w-xl animate-pulse rounded-lg bg-zinc-200" />
          <div className="flex items-center gap-4">
            <div className="h-8 w-16 animate-pulse rounded-lg bg-zinc-100" />
            <div className="h-8 w-16 animate-pulse rounded-lg bg-zinc-100" />
          </div>
        </div>

        {/* Hero Gallery Skeleton */}
        <div className="mb-6 lg:mb-8">
          {/* Mobile 4:3 */}
          <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-zinc-200 md:hidden" />
          {/* Desktop 5-image collage */}
          <div className="hidden h-[320px] w-full grid-cols-4 gap-1.5 overflow-hidden rounded-xl md:grid lg:h-[420px]">
            <div className="col-span-2 h-full animate-pulse bg-zinc-200" />
            <div className="col-span-2 grid grid-cols-2 grid-rows-2 gap-1.5">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-full animate-pulse bg-zinc-200" />
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Title Skeleton */}
        <div className="mb-4 space-y-2 lg:hidden">
          <div className="h-7 w-4/5 animate-pulse rounded-lg bg-zinc-200" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-100" />
        </div>

        {/* Main 2-column content + sticky reservation card skeleton */}
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-12 xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-16">
          <div className="min-w-0">
            {/* Property overview */}
            <div className="space-y-2 border-b border-zinc-200/80 pb-6">
              <div className="h-6 w-2/3 animate-pulse rounded-lg bg-zinc-200" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-100" />
            </div>

            {/* Host summary row */}
            <div className="flex items-center gap-4 border-b border-zinc-200/80 py-6">
              <div className="size-11 shrink-0 animate-pulse rounded-full bg-zinc-200" />
              <div className="space-y-2">
                <div className="h-4 w-44 animate-pulse rounded bg-zinc-200" />
                <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-100" />
              </div>
            </div>

            {/* Highlights */}
            <div className="space-y-5 border-b border-zinc-200/80 py-6">
              {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="flex items-start gap-4">
                  <div className="size-6 shrink-0 animate-pulse rounded bg-zinc-200" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-4 w-48 animate-pulse rounded bg-zinc-200" />
                    <div className="h-3.5 w-64 animate-pulse rounded bg-zinc-100" />
                  </div>
                </div>
              ))}
            </div>

            {/* Description */}
            <div className="space-y-2.5 border-b border-zinc-200/80 py-7">
              <div className="h-5 w-40 animate-pulse rounded bg-zinc-200" />
              <div className="h-4 w-full animate-pulse rounded bg-zinc-100" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-zinc-100" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-zinc-100" />
            </div>

            {/* Amenities 2-col */}
            <div className="space-y-4 border-b border-zinc-200/80 py-7">
              <div className="h-5 w-48 animate-pulse rounded bg-zinc-200" />
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {Array.from({ length: 8 }, (_, index) => (
                  <div key={index} className="flex items-center gap-3">
                    <div className="size-5 shrink-0 animate-pulse rounded bg-zinc-200" />
                    <div className="h-4 w-36 animate-pulse rounded bg-zinc-100" />
                  </div>
                ))}
              </div>
            </div>

            {/* Calendar */}
            <div className="space-y-4 py-7">
              <div className="h-5 w-52 animate-pulse rounded bg-zinc-200" />
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div className="h-64 animate-pulse rounded-xl bg-zinc-100" />
                <div className="hidden h-64 animate-pulse rounded-xl bg-zinc-100 sm:block" />
              </div>
            </div>
          </div>

          {/* Right Reservation Card Skeleton */}
          <div className="hidden lg:block">
            <div className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="h-7 w-32 animate-pulse rounded-lg bg-zinc-200" />
                <div className="h-6 w-24 animate-pulse rounded-full bg-zinc-100" />
              </div>
              <div className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
              <div className="h-12 animate-pulse rounded-xl bg-zinc-200" />
              <div className="mx-auto h-3.5 w-36 animate-pulse rounded bg-zinc-100" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
