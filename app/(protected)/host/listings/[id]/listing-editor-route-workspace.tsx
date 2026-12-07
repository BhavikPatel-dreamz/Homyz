"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { useSelectedLayoutSegments } from "next/navigation";
import { slugToSection, type HostListingData } from "./section-helpers";
import HostListingLoading from "./loading";

// Keep the sizeable interactive editor out of the route's initial bundle.
// The route workspace renders its own server-safe shell below, so this cannot
// produce an empty document while the editor is compiled or hydrated.
const HostListingEditorClient = dynamic(
  () => import("./host-listing-editor-client").then((module) => module.HostListingEditorClient),
  { ssr: false, loading: () => null },
);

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
      {!isEditorReady && <HostListingLoading />}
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
