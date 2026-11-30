import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("property details reviews strictly filter to client (USER role) reviews and exclude hosts, admins, and host responses", () => {
  const reviewService = read("services/review.service.ts");
  const listingService = read("services/listing.service.ts");
  const cacheKeys = read("lib/redis/keys.ts");
  const reviewCard = read("components/reviews/review-card.tsx");

  assert.match(reviewService, /reviewer\."role" = 'USER'/);
  assert.match(listingService, /author:\s*\{\s*role:\s*Role\.USER\s*\}/);

  // Public listing review API query must not join ReviewResponse or emit hostResponse
  const getListingReviewsBlock = reviewService.match(/async getListingReviews[\s\S]*?return getOrSetCache<PublicListingReviewPage>[\s\S]*?revivePublicListingReviewPage\s*\},?\s*\);/);
  assert.ok(getListingReviewsBlock, "getListingReviews block exists");
  assert.doesNotMatch(getListingReviewsBlock[0], /ReviewResponse/);
  assert.doesNotMatch(reviewCard, /reviews_response_from_host|Response from/);

  // Cache keys versioned to prevent serving stale pre-filter review entries
  assert.match(cacheKeys, /reviews:stats:v2:v/);
  assert.match(cacheKeys, /reviews:page:v3:v/);
  assert.match(listingService, /homyz:listings:detail:v2:v/);
});

test("property details SSR parallelizes data fetches and preloads availability + client reviews to avoid client waterfalls", () => {
  const pageSrc = read("app/listings/[id]/page.tsx");
  const detailClient = read("app/listings/[id]/public-listing-detail-client.tsx");
  const reviewList = read("components/reviews/review-list.tsx");
  const bookedDatesQuery = read("lib/booking/booked-dates-query.ts");

  // Stage 1 and Stage 2 parallel SSR loading
  assert.match(pageSrc, /Promise\.all\(\[\s*cookies\(\)/);
  assert.match(pageSrc, /getPublicListingBookedDateRanges/);
  assert.match(pageSrc, /reviewService\.getListingReviews/);
  assert.match(pageSrc, /reviewService\.getReviewStats/);
  assert.match(pageSrc, /initialBookedDateRanges/);
  assert.match(pageSrc, /initialReviews=/);
  assert.match(pageSrc, /initialReviewStats=/);

  // Client seeds availability windows + initial reviews + breakdown + mention chips
  assert.match(detailClient, /initialAvailabilityWindow \? \[initialAvailabilityWindow\] : \[\]/);
  assert.match(detailClient, /dynamic\(\s*\(\) => import\("@\/components\/moderation\/report-content-modal"\)/);
  assert.match(reviewList, /!needsReviewsFetch && !needsStatsFetch/);
  assert.match(reviewList, /<ReviewBreakdown/);
  assert.match(reviewList, /<ReviewMentionChips/);
  assert.match(bookedDatesQuery, /status:\s*"CONFIRMED"/);
  assert.match(bookedDatesQuery, /status:\s*"PENDING"/);
});

