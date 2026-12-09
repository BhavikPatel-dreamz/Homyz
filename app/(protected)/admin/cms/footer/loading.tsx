export function FooterManagementSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6 animate-pulse">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 pb-6">
        <div className="space-y-2">
          <div className="h-3 w-36 bg-zinc-200 rounded" />
          <div className="h-7 w-72 bg-zinc-200 rounded-lg" />
          <div className="h-4 w-96 bg-zinc-100 rounded" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-28 bg-zinc-200 rounded-xl" />
          <div className="h-9 w-28 bg-zinc-200 rounded-xl" />
          <div className="h-9 w-36 bg-zinc-300 rounded-xl" />
        </div>
      </div>

      <div className="flex gap-2 border-b border-zinc-200 pb-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="h-9 w-32 bg-zinc-100 rounded-lg" />
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 bg-white border border-zinc-200 rounded-2xl p-5 space-y-3">
            <div className="h-3 w-24 bg-zinc-200 rounded" />
            <div className="h-6 w-16 bg-zinc-200 rounded" />
            <div className="h-3 w-32 bg-zinc-100 rounded" />
          </div>
        ))}
      </div>

      <div className="h-80 bg-white border border-zinc-200 rounded-2xl p-6 space-y-4">
        <div className="h-5 w-48 bg-zinc-200 rounded" />
        <div className="h-20 w-full bg-zinc-100 rounded-xl" />
        <div className="h-20 w-full bg-zinc-100 rounded-xl" />
      </div>
    </div>
  );
}

export default function AdminFooterManagementLoading() {
  return <FooterManagementSkeleton />;
}

