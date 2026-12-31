export default function AdminSecurityAccessLoading() {
  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto animate-pulse" aria-busy="true" aria-label="Loading security settings">
      <div className="border-b border-zinc-200/80 pb-5 space-y-2">
        <div className="h-7 w-56 rounded-lg bg-zinc-200/80" />
        <div className="h-4 w-80 max-w-full rounded-lg bg-zinc-100" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-zinc-200/80 bg-white p-5 space-y-3">
            <div className="h-3 w-24 rounded bg-zinc-100" />
            <div className="h-5 w-20 rounded bg-zinc-200/80" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 h-80" />
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 h-80" />
      </div>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 h-64" />
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 h-72" />
    </div>
  );
}

