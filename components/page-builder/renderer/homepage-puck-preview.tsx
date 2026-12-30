import { HomeView } from "@/components/home/home-view";
import { getSessionUser } from "@/lib/auth/session";
import { readHomepagePuckComposition, HOMEPAGE_PUCK_DOCUMENT_ID } from "@/lib/page-builder/homepage-puck";
import { homepageService } from "@/services/homepage.service";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

/** Authorized, live-data preview for the homepage's Puck composition draft. */
export async function HomepagePuckDraftPreview() {
  const [draft, homepage, user] = await Promise.all([
    informationPageLayoutService.get(HOMEPAGE_PUCK_DOCUMENT_ID),
    homepageService.getHomepageData({ deferOffscreenProperties: true, initialLoadedSectionsCount: 2 }),
    getSessionUser(),
  ]);
  return <HomeView
    sections={homepage.sections}
    trendingLocations={homepage.trendingLocations}
    featuredDestinations={homepage.featuredDestinations}
    campaignPlacements={homepage.campaignPlacements}
    marketingSections={homepage.marketingSections ?? []}
    puckComposition={readHomepagePuckComposition(draft.data)}
    canFavorite={Boolean(user)}
    viewerId={user?.id ?? null}
    mode="DEFAULT"
  />;
}
