import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { listingService } from "@/services/listing.service";
import { seoService } from "@/services/seo.service";
import { JsonLdScript } from "@/components/seo/json-ld";
import { buildListingJsonLd } from "@/lib/seo/structured-data";
import { PublicListingDetailClient } from "@/app/listings/[id]/public-listing-detail-client";

import { cookies } from "next/headers";
import { LAST_SEARCH_COOKIE, parseServerLastSearch } from "@/lib/storage/client-history";

export const dynamic = "force-dynamic";

interface StaySlugPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    checkin?: string;
    checkIn?: string;
    startDate?: string;
    checkout?: string;
    checkOut?: string;
    endDate?: string;
    guests?: string;
    adults?: string;
    children?: string;
    infants?: string;
    pets?: string;
    specialOfferId?: string;
  }>;
}

export async function generateMetadata({ params }: StaySlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const listing = await listingService.getPublicListingBySlug(slug);
    return await seoService.resolveListingMetadata(listing);
  } catch {
    return {
      title: "Listing Details",
      description: "Explore vacation rentals on Homyz.",
      robots: { index: false, follow: false },
    };
  }
}

export default async function StaySlugPage({ params, searchParams }: StaySlugPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const cookieStore = await cookies();
  const serverLastSearch = parseServerLastSearch(cookieStore.get(LAST_SEARCH_COOKIE)?.value);

  const searchCheckIn = sp.checkIn || sp.checkin || sp.startDate || serverLastSearch?.checkIn || undefined;
  const searchCheckOut = sp.checkOut || sp.checkout || sp.endDate || serverLastSearch?.checkOut || undefined;
  const searchGuests = sp.guests
    ? parseInt(sp.guests, 10)
    : serverLastSearch?.guests || undefined;
  const searchAdults = sp.adults ? parseInt(sp.adults, 10) : serverLastSearch?.adults || undefined;
  const searchChildren = sp.children ? parseInt(sp.children, 10) : serverLastSearch?.children || undefined;
  const searchInfants = sp.infants ? parseInt(sp.infants, 10) : serverLastSearch?.infants || undefined;
  const searchPets = sp.pets ? parseInt(sp.pets, 10) : serverLastSearch?.pets || undefined;
  const specialOfferId = sp.specialOfferId || undefined;

  let listing: Awaited<ReturnType<typeof listingService.getPublicListingBySlug>> | null = null;

  try {
    listing = await listingService.getPublicListingBySlug(slug);
  } catch (err: unknown) {
    const error = err as { statusCode?: number; status?: number; message?: string } | null;
    if (error?.statusCode === 404 || error?.status === 404 || error?.message?.includes("not available")) {
      notFound();
    }
    console.error("Failed to load listing by slug:", err);
    notFound();
  }

  if (!listing) {
    notFound();
  }

  const seoBundle = await seoService.getPublishedBundle();
  const jsonLd = buildListingJsonLd({ bundle: seoBundle, listing });

  return (
    <>
      <JsonLdScript data={jsonLd} />
      <PublicListingDetailClient
        listing={listing}
        searchCheckIn={searchCheckIn}
        searchCheckOut={searchCheckOut}
        searchGuests={searchGuests}
        searchAdults={searchAdults}
        searchChildren={searchChildren}
        searchInfants={searchInfants}
        searchPets={searchPets}
        initialSpecialOfferId={specialOfferId}
      />
    </>
  );
}
