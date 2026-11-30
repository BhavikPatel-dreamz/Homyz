import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { extractSleepingRooms } from "../components/listings/detail/property-overview-section";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("extractSleepingRooms derives accurate bedroom cards only from stored rooms JSON", () => {
  assert.deepEqual(extractSleepingRooms(null), []);
  assert.deepEqual(extractSleepingRooms([]), []);
  assert.deepEqual(
    extractSleepingRooms([
      { id: "r1", type: "KITCHEN" },
      { id: "r2", type: "BEDROOM", beds: [] },
    ]),
    [],
  );

  const cards = extractSleepingRooms([
    {
      id: "bed-1",
      type: "PRIMARY_BEDROOM",
      name: "Master Suite",
      beds: [{ type: "KING_BED", count: 1 }],
    },
    {
      id: "bed-2",
      type: "BEDROOM",
      beds: [
        { type: "QUEEN_BED", count: 1 },
        { type: "SINGLE_BED", count: 2 },
      ],
    },
  ]);

  assert.deepEqual(cards, [
    { id: "bed-1", title: "Master Suite", bedSummary: "1 king bed" },
    { id: "bed-2", title: "Bedroom 2", bedSummary: "1 queen bed, 2 single beds" },
  ]);
});

test("property details layout uses unified container, native sticky card, compact gallery, and 2-col reviews", () => {
  const detailClient = read("app/listings/[id]/public-listing-detail-client.tsx");
  const loadingSkeleton = read("app/listings/[id]/loading.tsx");
  const heroGallery = read("components/listings/photo-tour/hero-cover-gallery.tsx");
  const reviewList = read("components/reviews/review-list.tsx");
  const overview = read("components/listings/detail/property-overview-section.tsx");
  const hostSection = read("components/listings/detail/meet-your-host-section.tsx");
  const thingsSection = read("components/listings/detail/things-to-know-section.tsx");
  const reviewsSkeleton = read("components/reviews/guest-reviews-skeleton.tsx");

  assert.match(detailClient, /<GuestReviewsSkeleton/, "reviews fallback uses structured 2-column skeleton");
  assert.match(reviewList, /<GuestReviewsSkeleton/, "ReviewList loading state uses structured 2-column skeleton");
  assert.match(reviewsSkeleton, /md:grid-cols-2/, "GuestReviewsSkeleton matches 2-column review card layout");

  assert.match(detailClient, /max-w-\[1160px\]/, "detail page uses unified centered 1160px container");
  assert.match(loadingSkeleton, /max-w-\[1160px\]/, "loading skeleton mirrors 1160px container");
  assert.match(detailClient, /lg:sticky lg:top-\[112px\] lg:self-start/, "reservation card uses native CSS sticky");
  assert.doesNotMatch(detailClient, /window\.addEventListener\("scroll", updateBookingPanelPosition/, "scroll-event JS sticky polling removed");
  assert.match(detailClient, /fetchedAvailabilityWindowsRef/, "booked-dates fetches avoid duplicate window requests");
  assert.doesNotMatch(detailClient, /Prices include all fees/, "contradictory fee banner removed");
  assert.match(detailClient, /lg:h-\[420px\]/, "location map uses compact desktop height");

  assert.match(heroGallery, /gap-1\.5/, "gallery collage uses compact 6px gaps");
  assert.match(heroGallery, /lg:h-\[420px\]/, "gallery desktop height stays compact");

  assert.match(reviewList, /grid-cols-1 gap-x-12 gap-y-8 md:grid-cols-2/, "reviews use clean 2-column desktop layout");
  assert.doesNotMatch(reviewList, /xl:grid-cols-4/, "cramped 4-column desktop review layout removed");

  // Font weight project guideline check (no font-bold, font-semibold, <b>, <strong>)
  for (const [name, src] of [
    ["public-listing-detail-client.tsx", detailClient],
    ["loading.tsx", loadingSkeleton],
    ["hero-cover-gallery.tsx", heroGallery],
    ["review-list.tsx", reviewList],
    ["property-overview-section.tsx", overview],
    ["meet-your-host-section.tsx", hostSection],
    ["things-to-know-section.tsx", thingsSection],
  ] as const) {
    assert.doesNotMatch(src, /\b(font-bold|font-semibold)\b|<b\b|<strong\b/i, `${name} obeys font-medium/font-normal typography guideline`);
  }
});

