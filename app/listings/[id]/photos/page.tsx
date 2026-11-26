import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listingService } from "@/services/listing.service";
import { seoService } from "@/services/seo.service";
import type { PhotoRoomAssignment } from "@/lib/listing/photo-room-assignments";
import type { RoomItemLike } from "@/lib/listing/photo-tour-view-model";
import { AppHeader } from "@/components/dashboard/app-header";
import { ListingPhotosClient } from "./listing-photos-client";

interface ListingPhotosPageProps {
  params: Promise<{ id: string }>;
}

const resolveListing = cache(async (idOrSlug: string) => {
  const isSlug = idOrSlug.includes("-") && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  if (isSlug) {
    try {
      return await listingService.getPublicListingBySlug(idOrSlug);
    } catch (error: unknown) {
      const status = error && typeof error === "object" && "status" in error
        ? (error as { status?: number }).status
        : undefined;
      if (status !== 404) throw error;
      return await listingService.getPublicListingById(idOrSlug);
    }
  }

  try {
    return await listingService.getPublicListingById(idOrSlug);
  } catch (error: unknown) {
    const status = error && typeof error === "object" && "status" in error
      ? (error as { status?: number }).status
      : undefined;
    if (status !== 404) throw error;
    return await listingService.getPublicListingBySlug(idOrSlug);
  }
});

export async function generateMetadata({ params }: ListingPhotosPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const listing = await resolveListing(id);
    return await seoService.resolveListingMetadata(listing, { isPhotosPage: true });
  } catch {
    return {
      title: "Photo Tour",
      description: "Explore vacation rental photos on Homyz.",
      robots: { index: false, follow: false },
    };
  }
}

export default async function ListingPhotosPage({ params }: ListingPhotosPageProps) {
  const { id } = await params;

  let listing;
  try {
    listing = await resolveListing(id);
  } catch {
    notFound();
  }

  if (!listing) {
    notFound();
  }

  const photos = Array.isArray(listing.photos) ? listing.photos : [];
  const rawListing = listing as unknown as Record<string, unknown>;
  const photoRoomAssignments = Array.isArray(rawListing.photoRoomAssignments)
    ? (rawListing.photoRoomAssignments as PhotoRoomAssignment[])
    : [];
  const rooms = Array.isArray(rawListing.rooms)
    ? (rawListing.rooms as RoomItemLike[])
    : [];
  const amenities = Array.isArray(rawListing.amenities)
    ? (rawListing.amenities as string[])
    : [];

  return (
    <div className="flex min-h-screen flex-col bg-white font-sans text-[#1f1f1f] antialiased">
      <div className="hidden lg:block">
        <AppHeader />
      </div>
      <main className="w-full flex-1">
        <ListingPhotosClient
          photos={photos}
          photoRoomAssignments={photoRoomAssignments}
          rooms={rooms}
          amenities={amenities}
          listingTitle={listing.title}
          listingId={listing.id}
          listingSlug={listing.customSlug || null}
        />
      </main>
    </div>
  );
}
