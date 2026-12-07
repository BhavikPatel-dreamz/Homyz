export default function HostOnboardingLoading() {
  return (
    <div
      className="min-h-dvh bg-white text-[#1F1F1F]"
      aria-busy="true"
      aria-label="Loading host onboarding"
    >
      <header className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:h-[72px] sm:px-6 lg:px-8">
          <div className="h-8 w-28 animate-pulse rounded-lg bg-zinc-200" />
          <div className="flex items-center gap-3">
            <div className="h-9 w-20 animate-pulse rounded-full bg-zinc-100" />
            <div className="h-9 w-28 animate-pulse rounded-full bg-zinc-200" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[680px] px-4 py-12 sm:px-6">
        <div className="h-4 w-32 animate-pulse rounded bg-zinc-100" />
        <div className="mt-3 h-9 w-72 animate-pulse rounded-lg bg-zinc-200" />
        <div className="mt-3 h-4 w-full max-w-md animate-pulse rounded bg-zinc-100" />

        <div className="mt-10 space-y-6">
          <div className="h-14 w-full animate-pulse rounded-xl bg-zinc-100" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-zinc-100" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-zinc-100" />
        </div>
      </main>
    </div>
  );
}

