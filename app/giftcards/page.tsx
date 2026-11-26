import type { Metadata } from "next";
import { seoService } from "@/services/seo.service";
import { GiftCardsClient } from "./gift-cards-client";

export async function generateMetadata(): Promise<Metadata> {
  return seoService.resolveStaticPublicRouteMetadata("/giftcards");
}

export default function GiftCardsPage() {
  return <GiftCardsClient />;
}
