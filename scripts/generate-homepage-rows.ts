#!/usr/bin/env tsx
/**
 * Homepage Row Generator
 * Analyzes database inventory and generates CMS-managed homepage property rows
 * based on actual available property data.
 */

import { ListingStatus } from "@/generated/prisma/enums";
import type { AuthUser } from "@/lib/auth/types";
import { prisma } from "@/lib/db/prisma";
import { homepageSectionsService } from "@/services/homepage-sections.service";
import { listSectionTemplates, getSectionTypeConfig, type SectionTemplateId } from "@/lib/cms/section-registry";
import { validateHomepageSectionsConfiguration } from "@/lib/cms/section-registry";
import { nanoid } from "nanoid";

// Eligibility criteria matching DISCOVERY_ELIGIBILITY_WHERE
const ELIGIBLE_WHERE = {
  published: true,
  status: ListingStatus.ACTIVE as any,
  isPaused: false,
  deletedAt: null,
  photos: { isEmpty: false },
} as const;

interface InventoryStats {
  totalEligible: number;
  byCountry: Map<string, { count: number; cities: Map<string, number> }>;
  byPropertyType: Map<string, number>;
  byCategory: Map<string, number>;
  byAmenity: Map<string, number>;
  featuredCount: number;
  guestFavoriteCount: number;
  superhostCount: number;
  avgPrice: number;
  medianPrice: number;
  priceDistribution: number[];
  recentCount: number;
  byBedrooms: Map<string, number>;
  byGuests: Map<string, number>;
  withPool: number;
  withWifi: number;
  withKitchen: number;
  withParking: number;
  withAC: number;
  withHeating: number;
}

async function analyzeInventory(): Promise<InventoryStats> {
  console.log("🔍 Analyzing database inventory...");

  const listings = await prisma.listing.findMany({
    where: ELIGIBLE_WHERE,
    select: {
      id: true,
      title: true,
      city: true,
      country: true,
      propertyType: true,
      placeCategory: true,
      price: true,
      weekdayBasePrice: true,
      guests: true,
      bedrooms: true,
      bathrooms: true,
      amenities: true,
      isFeatured: true,
      isGuestFavorite: true,
      createdAt: true,
      host: { select: { isSuperhost: true } },
    },
  });

  console.log(`  Found ${listings.length} eligible listings`);

  const stats: InventoryStats = {
    totalEligible: listings.length,
    byCountry: new Map(),
    byPropertyType: new Map(),
    byCategory: new Map(),
    byAmenity: new Map(),
    featuredCount: 0,
    guestFavoriteCount: 0,
    superhostCount: 0,
    avgPrice: 0,
    medianPrice: 0,
    priceDistribution: [],
    recentCount: 0,
    byBedrooms: new Map(),
    byGuests: new Map(),
    withPool: 0,
    withWifi: 0,
    withKitchen: 0,
    withParking: 0,
    withAC: 0,
    withHeating: 0,
  };

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  for (const l of listings) {
    const price = l.weekdayBasePrice ?? l.price;
    stats.priceDistribution.push(price);
    stats.avgPrice += price;

    if (l.isFeatured) stats.featuredCount++;
    if (l.isGuestFavorite) stats.guestFavoriteCount++;
    if (l.host?.isSuperhost) stats.superhostCount++;
    if (l.createdAt >= thirtyDaysAgo) stats.recentCount++;

    // By country
    const country = l.country || "Unknown";
    const countryEntry = stats.byCountry.get(country) || { count: 0, cities: new Map() };
    countryEntry.count++;
    if (l.city) {
      const cityEntry = countryEntry.cities.get(l.city) || 0;
      countryEntry.cities.set(l.city, cityEntry + 1);
    }
    stats.byCountry.set(country, countryEntry);

    // By property type
    const propType = l.propertyType || "Unknown";
    stats.byPropertyType.set(propType, (stats.byPropertyType.get(propType) || 0) + 1);

    // By category
    const category = l.placeCategory || "Unknown";
    stats.byCategory.set(category, (stats.byCategory.get(category) || 0) + 1);

    // By bedrooms
    const bedrooms = l.bedrooms?.toString() || "Unknown";
    stats.byBedrooms.set(bedrooms, (stats.byBedrooms.get(bedrooms) || 0) + 1);

    // By guests
    const guests = l.guests?.toString() || "Unknown";
    stats.byGuests.set(guests, (stats.byGuests.get(guests) || 0) + 1);

    // Amenities
    for (const amenity of l.amenities || []) {
      stats.byAmenity.set(amenity, (stats.byAmenity.get(amenity) || 0) + 1);
      if (amenity === "pool" || amenity === "private_pool") stats.withPool++;
      if (amenity === "wifi") stats.withWifi++;
      if (amenity === "kitchen") stats.withKitchen++;
      if (amenity === "parking") stats.withParking++;
      if (amenity === "air_conditioning") stats.withAC++;
      if (amenity === "heating") stats.withHeating++;
    }
  }

  stats.avgPrice = stats.totalEligible > 0 ? Math.round(stats.avgPrice / stats.totalEligible) : 0;
  stats.priceDistribution.sort((a, b) => a - b);
  stats.medianPrice = stats.priceDistribution[Math.floor(stats.priceDistribution.length / 2)] || 0;

  return stats;
}

interface RowCandidate {
  templateId: SectionTemplateId;
  sectionKey: string;
  title: string;
  subtitle: string;
  description: string;
  displayOrder: number;
  isVisible: true;
  placement: "HOMEPAGE_PROPERTY_ROWS";
  propertyQuery: Record<string, unknown>;
}

function generateCandidates(stats: InventoryStats): RowCandidate[] {
  const candidates: RowCandidate[] = [];
  let order = 0;

  // Helper to check if we have enough inventory
  const hasEnough = (count: number, min = 12) => count >= min;

  // 1. Popular Homes (global or top country)
  const topCountry = [...stats.byCountry.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  if (topCountry && hasEnough(topCountry[1].count)) {
    candidates.push({
      templateId: "POPULAR_HOMES",
      sectionKey: `popular-homes-${topCountry[0].toLowerCase().replace(/\s+/g, "-")}`,
      title: `Popular homes in ${topCountry[0]}`,
      subtitle: `Trending stays in ${topCountry[0]}`,
      description: `Most popular properties in ${topCountry[0]} based on guest interest and bookings`,
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        country: topCountry[0],
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 2. Luxury Villas & Private Estates
  const villaTypes = ["VILLA", "ESTATE"];
  const villaCount = villaTypes.reduce((sum, t) => sum + (stats.byPropertyType.get(t) || 0), 0);
  if (hasEnough(villaCount) || stats.withPool >= 12) {
    candidates.push({
      templateId: "LUXURY_VILLAS",
      sectionKey: "luxury-villas-private-estates",
      title: "Luxury villas & private estates",
      subtitle: "Exclusive properties with premium amenities",
      description: "High-end villas and estates with pools and premium features",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        category: "VILLA",
        minPrice: 25000,
        sortBy: "PRICE_DESC",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 3. City Lofts & Modern Apartments
  const aptTypes = ["APARTMENT", "LOFT", "STUDIO", "PENTHOUSE"];
  const aptCount = aptTypes.reduce((sum, t) => sum + (stats.byPropertyType.get(t) || 0), 0);
  if (hasEnough(aptCount)) {
    candidates.push({
      templateId: "CITY_APARTMENTS",
      sectionKey: "city-lofts-modern-apartments",
      title: "City lofts & modern apartments",
      subtitle: "Stylish urban stays in prime locations",
      description: "Modern apartments, lofts, and penthouses in city centers",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        category: "APARTMENT",
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 4. Cozy Cabins & Countryside Retreats
  const cabinTypes = ["CABIN", "COTTAGE", "CHALET"];
  const cabinCount = cabinTypes.reduce((sum, t) => sum + (stats.byPropertyType.get(t) || 0), 0);
  if (hasEnough(cabinCount)) {
    candidates.push({
      templateId: "COZY_CABINS",
      sectionKey: "cozy-cabins-countryside-retreats",
      title: "Cozy cabins & countryside retreats",
      subtitle: "Peaceful getaways in nature",
      description: "Cabins, cottages, and chalets in scenic locations",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        category: "CABIN",
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 5. Spacious Family-Friendly Homes
  const familyCount = Array.from(stats.byGuests.entries())
    .filter(([k]) => parseInt(k) >= 4)
    .reduce((sum, [, v]) => sum + v, 0) + 
    Array.from(stats.byBedrooms.entries())
      .filter(([k]) => parseInt(k) >= 2)
      .reduce((sum, [, v]) => sum + v, 0);
  if (hasEnough(familyCount)) {
    candidates.push({
      templateId: "FAMILY_FRIENDLY_HOMES",
      sectionKey: "spacious-family-friendly-homes",
      title: "Spacious family-friendly homes",
      subtitle: "Room for the whole family",
      description: "Properties with 4+ guest capacity or 2+ bedrooms",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        guests: 4,
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 6. Recommended Stays (personalized)
  if (stats.totalEligible >= 12) {
    candidates.push({
      templateId: "RECOMMENDED_STAYS",
      sectionKey: "recommended-stays",
      title: "Recommended stays",
      subtitle: "Picked for you",
      description: "Personalized recommendations based on your preferences",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 7. Great Value Stays
  const affordableCount = stats.priceDistribution.filter(p => p <= 18000).length;
  if (hasEnough(affordableCount)) {
    candidates.push({
      templateId: "GREAT_VALUE_STAYS",
      sectionKey: "great-value-stays",
      title: "Great value stays",
      subtitle: "Quality stays at affordable prices",
      description: "Well-rated properties under the median price point",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        maxPrice: 18000,
        sortBy: "POPULARITY",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // 8. Newly Added Stays
  if (stats.recentCount >= 12) {
    candidates.push({
      templateId: "NEWLY_PUBLISHED_STAYS",
      sectionKey: "newly-added-stays",
      title: "Newly added stays",
      subtitle: "Fresh on the market",
      description: "Recently published properties ready to book",
      displayOrder: order++,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      propertyQuery: {
        sortBy: "NEWEST",
        limit: 12,
        selectionMethod: "AUTOMATIC",
        activeOnly: true,
      },
    });
  }

  // Additional country-specific Popular Homes rows
  for (const [country, data] of stats.byCountry) {
    if (data.count >= 20 && country !== "Unknown" && country !== topCountry?.[0]) {
      const topCity = [...data.cities.entries()].sort((a, b) => b[1] - a[1])[0];
      if (topCity && topCity[1] >= 12) {
        candidates.push({
          templateId: "POPULAR_HOMES",
          sectionKey: `popular-homes-${topCity[0].toLowerCase().replace(/\s+/g, "-")}`,
          title: `Popular homes in ${topCity[0]}, ${country}`,
          subtitle: `Top stays in ${topCity[0]}`,
          description: `Most popular properties in ${topCity[0]}, ${country}`,
          displayOrder: order++,
          isVisible: true,
          placement: "HOMEPAGE_PROPERTY_ROWS",
          propertyQuery: {
            country,
            city: topCity[0],
            sortBy: "POPULARITY",
            limit: 12,
            selectionMethod: "AUTOMATIC",
            activeOnly: true,
          },
        });
      }
    }
  }

  return candidates;
}

async function validateAndFilterCandidates(candidates: RowCandidate[]): Promise<RowCandidate[]> {
  console.log("\n🔍 Validating candidates against section schemas...");
  const validCandidates: RowCandidate[] = [];

  for (const candidate of candidates) {
    try {
      // Validate using the existing schema
      const testConfig = {
        sections: [{
          ...candidate,
          id: `test-${nanoid(10)}`,
        }]
      };
      validateHomepageSectionsConfiguration(testConfig);
      validCandidates.push(candidate);
      console.log(`  ✅ ${candidate.title} (${candidate.templateId}) - Valid`);
    } catch (error) {
      console.log(`  ❌ ${candidate.title} (${candidate.templateId}) - Invalid: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return validCandidates;
}

async function checkExistingSections(): Promise<Set<string>> {
  const existing = await homepageSectionsService.getPublishedConfiguration();
  const keys = new Set<string>();
  if (existing?.sections) {
    for (const s of existing.sections) {
      keys.add(s.sectionKey);
    }
  }
  return keys;
}

async function getAdminUser(): Promise<AuthUser | null> {
  // Try to find an admin user
  const admin = await prisma.user.findFirst({
    where: { role: { equals: "ADMIN" as any } },
    select: { id: true, email: true, role: true },
  });
  return admin ? { ...admin, role: "ADMIN" } : null;
}

async function main() {
  console.log("🏠 Homyz Homepage Row Generator");
  console.log("================================\n");

  const isDryRun = process.argv.includes("--dry-run");

  // Step 1: Analyze inventory
  const stats = await analyzeInventory();
  
  console.log("\n📊 Inventory Summary:");
  console.log(`  Total eligible: ${stats.totalEligible}`);
  console.log(`  Featured: ${stats.featuredCount}`);
  console.log(`  Guest Favorites: ${stats.guestFavoriteCount}`);
  console.log(`  Superhost: ${stats.superhostCount}`);
  console.log(`  Avg price: ${stats.avgPrice}`);
  console.log(`  Median price: ${stats.medianPrice}`);
  console.log(`  Recent (30d): ${stats.recentCount}`);
  console.log(`  With pool: ${stats.withPool}`);
  console.log(`  Top property types: ${[...stats.byPropertyType.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`${k}(${v})`).join(", ")}`);
  console.log(`  Top countries: ${[...stats.byCountry.entries()].sort((a,b)=>b[1].count-a[1].count).slice(0,3).map(([k,v])=>`${k}(${v.count})`).join(", ")}`);
  console.log(`  Top amenities: ${[...stats.byAmenity.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`${k}(${v})`).join(", ")}`);

  // Step 2: Generate candidates
  console.log("\n🎯 Generating row candidates...");
  const candidates = generateCandidates(stats);
  console.log(`  Generated ${candidates.length} candidates`);

  // Step 3: Validate
  const validCandidates = await validateAndFilterCandidates(candidates);
  console.log(`  Valid: ${validCandidates.length}`);

  // Step 4: Check existing
  const existingKeys = await checkExistingSections();
  console.log(`\n📋 Existing published sections: ${existingKeys.size}`);
  for (const key of existingKeys) {
    console.log(`  - ${key}`);
  }

  // Filter out already existing
  const newCandidates = validCandidates.filter(c => !existingKeys.has(c.sectionKey));
  console.log(`\n🆕 New sections to create: ${newCandidates.length}`);
  for (const c of newCandidates) {
    console.log(`  - ${c.title} (${c.sectionKey})`);
  }

  if (isDryRun) {
    console.log("\n✅ Dry run complete. No changes made.");
    console.log("Run without --dry-run to execute.");
    return;
  }

  if (newCandidates.length === 0) {
    console.log("\n✅ No new sections needed.");
    return;
  }

  // Step 5: Get admin user
  const admin = await getAdminUser();
  if (!admin) {
    console.error("❌ No admin user found. Cannot proceed.");
    return;
  }
  console.log(`\n👤 Using admin: ${admin.id}`);

  // Step 6: Build configuration
  const currentConfig = await homepageSectionsService.getPublishedConfiguration();
  const existingSections = currentConfig?.sections || [];
  
  // Add new sections at the end
  const allSections = [
    ...existingSections,
    ...newCandidates.map(c => ({
      ...c,
      id: `sec-${nanoid(16)}`,
    }))
  ];

  const configuration = { sections: allSections };

  // Step 7: Save draft
  console.log("\n💾 Saving draft...");
  const draftResult = await homepageSectionsService.saveDraft(admin, configuration, {
    changeSummary: "Generated homepage rows from database inventory",
  });
  console.log(`  Draft saved: revision ${draftResult.draftRevisionNumber}`);

  // Step 8: Publish
  console.log("\n🚀 Publishing...");
  const publishResult = await homepageSectionsService.publish(admin, configuration, {
    changeSummary: "Published generated homepage rows from database inventory",
  });
  console.log(`  Published: revision ${publishResult.publishedRevisionNumber}`);
  console.log(`  Status: ${publishResult.status}`);

  console.log("\n✅ Generation complete!");
  console.log(`   Total sections: ${allSections.length}`);
  console.log(`   New sections: ${newCandidates.length}`);
}

main()
  .catch((e) => {
    console.error("❌ Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });