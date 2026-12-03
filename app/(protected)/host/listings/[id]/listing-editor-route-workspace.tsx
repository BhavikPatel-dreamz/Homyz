"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useSelectedLayoutSegments } from "next/navigation";
import { slugToSection, type HostListingData } from "./section-helpers";

// Keep the sizeable interactive editor out of the route's initial bundle.
// The route workspace renders its own server-safe shell below, so this cannot
// produce an empty document while the editor is compiled or hydrated.
const HostListingEditorClient = dynamic(
  () => import("./host-listing-editor-client").then((module) => module.HostListingEditorClient),
  { ssr: false, loading: () => null },
);

function ListingEditorLoadingShell() {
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

/**
 * The editor belongs to the `[id]` layout, not an individual settings page.
 * Reading the active catch-all segment here keeps the route URL and the
 * persistent client workspace in sync without remounting its sidebar.
 */
export function ListingEditorRouteWorkspace({
  listing,
  initialGuidebooks,
}: {
  listing: HostListingData;
  initialGuidebooks?: unknown[];
}) {
  const segments = useSelectedLayoutSegments();
  const [isEditorReady, setIsEditorReady] = useState(false);
  const activeRouteSegment = segments.at(-1)?.split("/")[0];
  const markEditorReady = useCallback(() => setIsEditorReady(true), []);

  return (
    <>
      {!isEditorReady && <ListingEditorLoadingShell />}
      <div hidden={!isEditorReady}>
        <HostListingEditorClient
          listing={listing}
          initialSection={activeRouteSegment ? slugToSection(activeRouteSegment) : undefined}
          initialGuidebooks={initialGuidebooks}
          onReady={markEditorReady}
        />
      </div>
    </>
  );
}
