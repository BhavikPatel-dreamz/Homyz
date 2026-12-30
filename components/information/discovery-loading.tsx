export function DiscoveryLoading() {
  return <main aria-busy="true" className="mx-auto max-w-6xl space-y-8 px-5 py-16"><p role="status" className="text-neutral-600">Loading guidance…</p><div aria-hidden="true" className="h-20 rounded-2xl bg-neutral-100" /><div aria-hidden="true" className="grid gap-4 sm:grid-cols-3">{[1, 2, 3].map(key => <div key={key} className="h-40 rounded-2xl bg-neutral-100" />)}</div></main>;
}
