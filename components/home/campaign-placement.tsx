"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { HomePropertySection } from "@/components/home/category-carousel";
import type { PropertyCardData } from "@/components/home/property-card";
import type { CampaignHomepagePlacement } from "@/services/homepage.service";
import { trackCampaignEvent } from "@/lib/analytics/campaign-analytics";

function cardsFor(placement: CampaignHomepagePlacement): PropertyCardData[] {
  return placement.properties.map((property) => ({
    id: property.id,
    slug: property.slug,
    href: `/listings/${property.slug || property.id}?campaign=${encodeURIComponent(placement.campaignId)}`,
    name: property.name || property.title,
    image: property.image || property.mainImage,
    imageUrl: property.imageUrl || property.mainImage,
    subtitle: [property.area, property.city].filter(Boolean).join(", ") || property.country || undefined,
    pricePerNight: property.pricePerNight ?? property.price,
    price: property.price,
    currency: property.currency,
    badge: property.badge,
    campaignOffer: placement.offerDescription,
    isGuestFavorite: property.isGuestFavorite,
    isSuperhost: property.isSuperhost,
    city: property.city,
    country: property.country,
    guests: property.maxGuests,
    propertyType: property.propertyType,
    averageRating: property.averageRating ?? property.rating ?? null,
    rating: property.rating ?? null,
    reviewCount: property.reviewCount ?? null,
    pricing: property.pricing,
    isFavorite: property.isFavorite,
    initialFavorite: property.favoriteStatus,
  }));
}

function CampaignHero({ placement }: { placement: CampaignHomepagePlacement }) {
  const ref = useRef<HTMLElement>(null);
  const tracked = useRef(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || tracked.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !tracked.current) {
        tracked.current = true;
        trackCampaignEvent({ campaignId: placement.campaignId, eventType: "IMPRESSION" });
        observer.disconnect();
      }
    }, { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [placement.campaignId]);
  return (
    <section ref={ref} className="overflow-hidden rounded-3xl bg-zinc-950 text-white shadow-sm">
      <div className="relative min-h-[260px] overflow-hidden px-6 py-8 sm:min-h-[330px] sm:px-10 sm:py-12">
        <img src={placement.coverImageUrl} alt={placement.coverImageAlt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0" style={{ backgroundColor: placement.appearance.overlayColor, opacity: placement.appearance.overlayOpacity / 100 }} />
        <div className="relative z-10 flex min-h-[196px] max-w-xl flex-col justify-end">
          {placement.promotionalLabel && <span className="mb-3 w-fit rounded-full px-3 py-1 text-xs font-semibold tracking-wide backdrop-blur" style={{ backgroundColor: placement.appearance.badgeBackgroundColor, color: placement.appearance.badgeTextColor }}>{placement.promotionalLabel}</span>}
          <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl" style={{ color: placement.appearance.headlineColor }}>{placement.title}</h2>
          {placement.subtitle && <p className="mt-3 max-w-lg text-sm leading-6 sm:text-base" style={{ color: placement.appearance.subtitleColor }}>{placement.subtitle}</p>}
          {placement.description && <p className="mt-2 max-w-lg text-sm leading-6 sm:text-base" style={{ color: placement.appearance.descriptionColor }}>{placement.description}</p>}
          {placement.cta?.href && <Link href={placement.cta.href} onClick={() => trackCampaignEvent({ campaignId: placement.campaignId, eventType: "CTA_CLICK" })} className="mt-5 w-fit rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:opacity-90" style={{ backgroundColor: placement.appearance.ctaBackgroundColor, color: placement.appearance.ctaTextColor }}>{placement.cta.label}</Link>}
        </div>
      </div>
    </section>
  );
}

function DestinationSpotlight({ placement }: { placement: CampaignHomepagePlacement }) {
  // Banner defaults are white by design. A spotlight's copy panel has no image
  // behind it, so resolve those defaults to contrast-safe ink values there.
  const panelAppearance = {
    ...placement.appearance,
    headlineColor: placement.appearance.headlineColor === "#FFFFFF" ? "#18181B" : placement.appearance.headlineColor,
    subtitleColor: placement.appearance.subtitleColor === "#FFFFFF" ? "#3F3F46" : placement.appearance.subtitleColor,
    descriptionColor: placement.appearance.descriptionColor === "#FFFFFF" ? "#52525B" : placement.appearance.descriptionColor,
  };
  return (
    <section className="overflow-hidden rounded-3xl border border-zinc-200 bg-zinc-50">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <div className="relative h-56 overflow-hidden sm:h-64 md:h-[330px]">
          <img src={placement.coverImageUrl} alt={placement.coverImageAlt} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-center" />
          <div className="absolute inset-0" style={{ backgroundColor: placement.appearance.overlayColor, opacity: placement.appearance.overlayOpacity / 100 }} />
        </div>
        <div className="flex min-h-56 flex-col justify-center p-6 sm:p-8 md:min-h-0 md:p-9">
          {placement.promotionalLabel && <span className="mb-3 w-fit rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em]" style={{ backgroundColor: panelAppearance.badgeBackgroundColor, color: panelAppearance.badgeTextColor }}>{placement.promotionalLabel}</span>}
          <h2 className="text-2xl font-semibold tracking-tight" style={{ color: panelAppearance.headlineColor }}>{placement.title}</h2>
          {placement.subtitle && <p className="mt-3 text-sm leading-6" style={{ color: panelAppearance.subtitleColor }}>{placement.subtitle}</p>}
          {placement.description && <p className="mt-2 text-sm leading-6" style={{ color: panelAppearance.descriptionColor }}>{placement.description}</p>}
          {placement.destinationReference && <p className="mt-4 text-xs font-medium text-zinc-500">Destination: {placement.destinationReference}</p>}
          {placement.cta?.href && <Link href={placement.cta.href} onClick={() => trackCampaignEvent({ campaignId: placement.campaignId, eventType: "CTA_CLICK" })} className="mt-5 w-fit rounded-xl px-4 py-2.5 text-sm font-semibold transition hover:opacity-90" style={{ backgroundColor: panelAppearance.ctaBackgroundColor, color: panelAppearance.ctaTextColor }}>{placement.cta.label}</Link>}
        </div>
      </div>
    </section>
  );
}

function CampaignVisibility({ campaignId, children }: { campaignId: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const tracked = useRef(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || tracked.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !tracked.current) {
        tracked.current = true;
        trackCampaignEvent({ campaignId, eventType: "IMPRESSION" });
        observer.disconnect();
      }
    }, { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [campaignId]);
  return <div ref={ref}>{children}</div>;
}

export function CampaignPlacement({ placement }: { placement: CampaignHomepagePlacement }) {
  const cards = cardsFor(placement);
  if (placement.presentation === "CAMPAIGN_HERO") return <CampaignVisibility campaignId={placement.campaignId}><CampaignHero placement={placement} /></CampaignVisibility>;
  if (placement.presentation === "CAMPAIGN_DESTINATION_SPOTLIGHT") return <CampaignVisibility campaignId={placement.campaignId}><DestinationSpotlight placement={placement} /></CampaignVisibility>;
  if (placement.presentation === "CAMPAIGN_PROPERTY_CAROUSEL") {
    const carouselTitleColor = placement.appearance.headlineColor === "#FFFFFF" ? "#1F1F1F" : placement.appearance.headlineColor;
    return <CampaignVisibility campaignId={placement.campaignId}><div onClickCapture={(event) => {
      const anchor = (event.target as HTMLElement).closest("a[href*='/listings/']") as HTMLAnchorElement | null;
      const match = anchor?.pathname.match(/\/listings\/([^/]+)/);
      if (match) trackCampaignEvent({ campaignId: placement.campaignId, eventType: "PROPERTY_CLICK", listingId: decodeURIComponent(match[1]) });
    }}><HomePropertySection title={placement.title} titleStyle={{ color: carouselTitleColor }} cards={cards} totalCount={placement.propertyCount} seeAllHref={`/listings?campaign=${encodeURIComponent(placement.campaignId)}`} /></div></CampaignVisibility>;
  }
  const combinedCarouselTitleColor = placement.appearance.headlineColor === "#FFFFFF" ? "#1F1F1F" : placement.appearance.headlineColor;
  return <CampaignVisibility campaignId={placement.campaignId}>
    <div className="space-y-6 sm:space-y-8">
      <CampaignHero placement={placement} />
      <div onClickCapture={(event) => {
        const anchor = (event.target as HTMLElement).closest("a[href*='/listings/']") as HTMLAnchorElement | null;
        const match = anchor?.pathname.match(/\/listings\/([^/]+)/);
        if (match) trackCampaignEvent({ campaignId: placement.campaignId, eventType: "PROPERTY_CLICK", listingId: decodeURIComponent(match[1]) });
      }}><HomePropertySection title={placement.title} titleStyle={{ color: combinedCarouselTitleColor }} cards={cards} totalCount={placement.propertyCount} seeAllHref={`/listings?campaign=${encodeURIComponent(placement.campaignId)}`} /></div>
    </div>
  </CampaignVisibility>;
}
