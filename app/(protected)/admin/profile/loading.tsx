export default function AdminProfileLoading() {
  return (
    <div className="flex flex-col gap-6 max-w-6xl mx-auto animate-pulse" aria-busy="true" aria-label="Loading profile">
      <div className="border-b border-zinc-200/80 pb-5 space-y-2">
        <div className="h-7 w-40 rounded-lg bg-zinc-200/80" />
        <div className="h-4 w-72 max-w-full rounded-lg bg-zinc-100" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <div className="flex flex-col gap-6 lg:col-span-4">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 flex flex-col items-center gap-3">
            <div className="self-start h-4 w-28 rounded bg-zinc-200/80 mb-2" />
            <div className="size-28 rounded-full bg-zinc-200/80" />
            <div className="h-4 w-36 rounded bg-zinc-200/80" />
            <div className="h-3 w-44 rounded bg-zinc-100" />
            <div className="flex gap-2 mt-1">
              <div className="h-6 w-24 rounded-full bg-zinc-100" />
              <div className="h-6 w-20 rounded-full bg-zinc-100" />
            </div>
            <div className="h-9 w-32 rounded-full bg-zinc-200/80 mt-2" />
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 space-y-3">
            <div className="h-4 w-24 rounded bg-zinc-200/80" />
            <div className="h-3 w-full rounded bg-zinc-100" />
            <div className="h-3 w-4/5 rounded bg-zinc-100" />
            <div className="h-9 w-36 rounded-full bg-zinc-100 mt-2" />
          </div>
        </div>

        <div className="flex flex-col gap-6 lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 space-y-5">
            <div className="border-b border-zinc-100 pb-4 space-y-2">
              <div className="h-4 w-36 rounded bg-zinc-200/80" />
              <div className="h-3 w-64 max-w-full rounded bg-zinc-100" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="h-10 rounded-xl bg-zinc-100" />
              <div className="h-10 rounded-xl bg-zinc-100" />
            </div>
            <div className="h-10 rounded-xl bg-zinc-100" />
            <div className="h-10 rounded-xl bg-zinc-100" />
            <div className="h-10 rounded-xl bg-zinc-100" />
            <div className="flex justify-end gap-2.5 pt-4 border-t border-zinc-100">
              <div className="h-10 w-24 rounded-full bg-zinc-100" />
              <div className="h-10 w-32 rounded-full bg-zinc-200/80" />
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 space-y-4">
            <div className="border-b border-zinc-100 pb-4 space-y-2">
              <div className="h-4 w-40 rounded bg-zinc-200/80" />
              <div className="h-3 w-56 max-w-full rounded bg-zinc-100" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="h-16 rounded-xl bg-zinc-100" />
              <div className="h-16 rounded-xl bg-zinc-100" />
              <div className="h-16 rounded-xl bg-zinc-100" />
              <div className="h-16 rounded-xl bg-zinc-100" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

