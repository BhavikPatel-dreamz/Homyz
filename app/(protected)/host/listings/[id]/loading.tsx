/**
 * Keep this fallback server-rendered. The editor is a large client workspace;
 * a client-only loading component can leave a blank document while its bundle
 * compiles or hydrates. This shell is deliberately dependency-free so it can
 * stream immediately for every editor section.
 */
export default function HostListingLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading listing editor"
      className="min-h-screen bg-white px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="space-y-6 rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-8">
          <div className="h-7 w-56 animate-pulse rounded-md bg-zinc-200" />
          <div className="space-y-4">
            <div className="h-4 w-36 animate-pulse rounded bg-zinc-200" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-zinc-100" />
            <div className="h-4 w-44 animate-pulse rounded bg-zinc-200" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-zinc-100" />
          </div>
        </section>
        <aside className="hidden min-h-96 animate-pulse rounded-2xl bg-zinc-100 lg:block" />
      </div>
    </main>
  );
}
