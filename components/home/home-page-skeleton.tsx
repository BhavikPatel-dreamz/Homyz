import { AppHeader } from "@/components/dashboard/app-header";
import { Container } from "@/components/ui";
import { HomepageLoadingState } from "./home-section-skeleton";

/** The root discovery-page loading contract. Keep this scoped to the home route. */
export function HomePageSkeleton() {
  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#1f1f1f] antialiased">
      {/* Render actual AppHeader so header remains solid and doesn't flicker into a skeleton */}
      <AppHeader />

      {/* ── Main Content Skeleton ── */}
      <main className="homepage-main w-full flex-1 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:mt-5 sm:pb-[150px] lg:pb-[150px]">
        <Container>
          {/* Mirrors HeroSection's mobile image-first layout below lg. */}
          <div className="block lg:hidden animate-pulse">
            <div className="relative aspect-[358/512] w-full overflow-hidden rounded-[28px] bg-zinc-200 shadow-xs">
              <div className="absolute inset-x-5 bottom-6 space-y-3">
                <div className="h-8 w-[78%] rounded-lg bg-zinc-300/80" />
                <div className="h-8 w-[58%] rounded-lg bg-zinc-300/80" />
              </div>
            </div>
          </div>

          {/* Mirrors HeroSection's desktop dimensions and content placement. */}
          <div className="relative z-20 hidden min-h-[380px] w-full items-center rounded-[40px] bg-zinc-200/70 lg:flex xl:min-h-[400px] animate-pulse px-7 sm:px-12 lg:px-8 xl:px-8">
            <div className="w-full">
              <div className="mb-7 max-w-[470px] space-y-2.5">
                <div className="h-10 w-full rounded-xl bg-zinc-300/80 lg:h-11" />
                <div className="h-10 w-3/4 rounded-xl bg-zinc-300/80 lg:h-11" />
              </div>

              <div className="flex h-[66px] w-full max-w-[820px] items-center rounded-full border border-zinc-200 bg-white/90 shadow-md px-6 justify-between">
                <div className="flex-1 space-y-1.5 px-3">
                  <div className="h-3.5 w-16 rounded bg-zinc-300" />
                  <div className="h-3 w-28 rounded bg-zinc-200" />
                </div>
                <div className="h-7 w-px bg-zinc-200" />
                <div className="flex-1 space-y-1.5 px-4">
                  <div className="h-3.5 w-16 rounded bg-zinc-300" />
                  <div className="h-3 w-20 rounded bg-zinc-200" />
                </div>
                <div className="h-7 w-px bg-zinc-200" />
                <div className="flex-1 space-y-1.5 px-4">
                  <div className="h-3.5 w-16 rounded bg-zinc-300" />
                  <div className="h-3 w-20 rounded bg-zinc-200" />
                </div>
                <div className="h-7 w-px bg-zinc-200" />
                <div className="flex items-center gap-3 pl-4">
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-12 rounded bg-zinc-300" />
                    <div className="h-3 w-20 rounded bg-zinc-200" />
                  </div>
                  <div className="size-12 rounded-full bg-[#fcdf9c] shrink-0" />
                </div>
              </div>
            </div>
          </div>

          {/* Listing Sections Carousels Skeleton */}
          <HomepageLoadingState />
        </Container>
      </main>
    </div>
  );
}
