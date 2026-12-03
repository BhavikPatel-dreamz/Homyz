import { Suspense, type ReactNode } from "react";
import { forbidden, notFound, redirect } from "next/navigation";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { Role } from "@/generated/prisma/enums";
import { serializeListingForEditor } from "./section-helpers";
import { ListingEditorRouteWorkspace } from "./listing-editor-route-workspace";
import HostListingLoading from "./loading";

type HostListingLayoutProps = {
  children: ReactNode;
  params: Promise<{ id: string }>;
};

/**
 * This is deliberately the only data owner for all `/host/listings/[id]/*`
 * routes. A layout is retained while moving between child route segments, so
 * the sidebar and already-loaded listing data do not remount or refetch.
 */
export default function HostListingLayout({ children, params }: HostListingLayoutProps) {
  return (
    <>
      <Suspense fallback={<HostListingLoading />}>
        <ListingEditorData params={params} />
      </Suspense>
      {children}
    </>
  );
}

async function ListingEditorData({ params }: Pick<HostListingLayoutProps, "params">) {
  const [{ id: listingId }, actor] = await Promise.all([
    params,
    requirePageRole([Role.USER, Role.HOST, Role.ADMIN]),
  ]);

  // This service pulls the entire editor data graph. Load it only after the
  // access check, so an expired session redirects to login without compiling
  // or evaluating the workspace's server dependencies.
  const { listingService } = await import("@/services/listing.service");
  const listing = await listingService.getEditorWorkspaceListing(listingId);

  if (!listing) {
    notFound();
  }

  if (listing.deletedAt) {
    redirect("/host/listings");
  }

  const isAcceptedCoHost = listing.coHosts.some(
    (coHost: typeof listing.coHosts[number]) => coHost.status === "ACCEPTED" && coHost.userId === actor.id,
  );

  if (actor.role !== Role.ADMIN && listing.hostId !== actor.id && !isAcceptedCoHost) {
    forbidden();
  }

  const nonRefundableEntry = listing.discounts && typeof listing.discounts === "object"
    ? (listing.discounts as Record<string, unknown>).non_refundable
    : null;
  const listingNonRefundablePercentage = typeof nonRefundableEntry === "object" && nonRefundableEntry !== null
    && typeof (nonRefundableEntry as Record<string, unknown>).percentage === "number"
      ? (nonRefundableEntry as Record<string, number>).percentage
      : null;

  // The discount participates in initial pricing, so it remains part of the
  // critical editor payload. Guidebooks and the host review profile are only
  // needed in their respective sections and load on demand in the client.
  // Keeping them out of this request lets every editor route render as soon
  // as its listing record is available.
  const fallbackNonRefundableDiscountPercentage = listingNonRefundablePercentage === null
    ? await import("@/services/app-settings.service").then(({ getNonRefundableDiscountPercentage }) =>
        getNonRefundableDiscountPercentage(),
      )
    : listingNonRefundablePercentage;

  const serializedListing = serializeListingForEditor(listing, {
    nonRefundableDiscountPercentage: listingNonRefundablePercentage ?? fallbackNonRefundableDiscountPercentage,
  });

  return <ListingEditorRouteWorkspace listing={serializedListing} />;
}
