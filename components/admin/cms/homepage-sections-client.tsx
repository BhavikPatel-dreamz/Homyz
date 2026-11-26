"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "@/components/ui/toast";
import { CountrySelect } from "@/components/admin/cms/country-select";
import { CitySelect } from "@/components/admin/cms/city-select";
import { PropertyCategorySelect } from "@/components/admin/cms/property-category-select";
import {
  getSectionTypeConfig as getRegistrySectionTypeConfig,
  isCampaignPresentationTemplate,
  resolveHomepageSectionDisplayName,
  type CampaignDisplayMetadata,
  type SectionTemplateId,
} from "@/lib/cms/section-registry";
import {
  MARKETING_SECTION_META,
  createDefaultMarketingConfig,
  getMarketingSectionValidationErrors,
  isMarketingSectionTemplate,
  type MarketingConfig,
} from "@/lib/cms/marketing-sections";
import { MarketingSectionModal } from "@/components/admin/cms/marketing-section-modal";
import type { SectionTypeConfig, SectionEditorTab, RequiredField, FilterField, SectionResolverType } from "@/lib/cms/section-registry";
import {
  AdminPageSkeleton,
  AdminSectionRowSkeleton,
  AdminSectionsPanelSkeleton,
  EditorModalSkeleton,
  ModalFieldSkeleton,
  PreviewListingsSkeleton,
} from "@/components/admin/cms/homepage-sections-skeleton";

type SortBy = "POPULARITY" | "NEWEST" | "RATING" | "PRICE_ASC" | "PRICE_DESC";
type SelectionMethod = "AUTOMATIC" | "MANUAL" | "HYBRID";
type ListingChoice = { id: string; title: string; city: string | null; country: string | null; imageUrl: string };

type RuleCondition = {
  field: string;
  operator: string;
  value: string | number | boolean | string[] | number[];
};

type RuleGroup = {
  operator: "AND" | "OR";
  conditions: RuleCondition[];
  groups?: RuleGroup[];
};

type AudienceTargeting = {
  allVisitors: boolean;
  anonymousOnly: boolean;
  signedInOnly: boolean;
  countries: string[];
  cities: string[];
};

type PropertyQuery = {
  city?: string;
  country?: string;
  category?: string;
  featuredOnly: boolean;
  manualListingIds: string[];
  selectionMethod: SelectionMethod;
  limit: number;
  sortBy: SortBy;
  activeOnly: boolean;
  // Advanced filters
  amenities?: string[];
  bedrooms?: number;
  bathrooms?: number;
  guests?: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  minReviewsCount?: number;
  instantBook?: boolean;
  isGuestFavorite?: boolean;
  // Rule builder
  rules?: RuleGroup;
  // Audience targeting
  audience?: AudienceTargeting;
  // Scheduling
  scheduledAt?: string;
  scheduledUntil?: string;
};
type Section = {
  id: string;
  templateId: SectionTemplateId;
  sectionKey: string;
  title?: string;
  subtitle?: string;
  description?: string;
  displayOrder: number;
  isVisible: boolean;
  placement: "HOMEPAGE_PROPERTY_ROWS";
  campaignId?: string;
  maxProperties?: number;
  marketingConfig?: MarketingConfig;
  /** Campaign placements inherit their query from the published campaign. */
  propertyQuery?: PropertyQuery;
};
type Configuration = { sections: Section[] };
type Template = {
  id: string;
  name: string;
  description: string;
  supportsPropertyQuery: boolean;
  defaultConfig?: Record<string, unknown>;
  isAvailable?: boolean;
  unavailableReason?: string;
};
type PreviewListing = {
  id: string;
  title: string;
  city: string | null;
  district: string | null;
  country: string | null;
  price: number;
  weekdayBasePrice: number | null;
  currency: string;
  photos: string[];
  isFeatured: boolean;
  isGuestFavorite: boolean;
  host: { name: string | null; isSuperhost: boolean } | null;
  rating: number | null;
  reviewsCount: number;
  propertyType: string | null;
};
type CountryAwarePreview = {
  status: "ready" | "unavailable" | "error";
  countryCode: string | null;
  count?: number;
};
type CampaignPlacementAvailability = {
  status: "VISIBLE" | "MANUALLY_HIDDEN" | "CAMPAIGN_PAUSED" | "CAMPAIGN_UNPUBLISHED" | "CAMPAIGN_EXPIRED" | "CAMPAIGN_SCHEDULED" | "AWAITING_ELIGIBILITY" | "AUDIENCE_RESTRICTED";
  message?: string;
};

const COUNTRY_AWARE_PROPERTY_TEMPLATES = new Set<SectionTemplateId>([
  "POPULAR_HOMES_IN_COUNTRY",
  "NEWLY_ADDED_IN_COUNTRY",
  "RECOMMENDED_IN_COUNTRY",
]);

const emptyConfiguration: Configuration = { sections: [] };
const normalize = (config: Configuration): Configuration => ({
  sections: config.sections.map((section, index) => ({ ...section, displayOrder: index })),
});

function defaultPropertyQuery(templateId: SectionTemplateId): PropertyQuery {
  const typeConfig = getTemplateTypeConfig(templateId);

  return {
    selectionMethod: typeConfig.defaultSelectionMethod,
    manualListingIds: [],
    featuredOnly: false,
    activeOnly: true,
    limit: 12,
    sortBy: "POPULARITY",
    amenities: [],
    instantBook: false,
    isGuestFavorite: false,
    audience: {
      allVisitors: true,
      anonymousOnly: false,
      signedInOnly: false,
      countries: [],
      cities: [],
    },
    ...getTemplateDefaultQuery(templateId),
  };
}

function newSection(index: number, templateId: SectionTemplateId = "LISTING_CARD_CAROUSEL"): Section {
  const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `section-${Date.now()}-${index}`;
  if (isMarketingSectionTemplate(templateId)) {
    return {
      id,
      templateId,
      sectionKey: `${templateId.toLowerCase()}-${Date.now()}-${index + 1}`,
      title: "",
      subtitle: "",
      description: "",
      displayOrder: index,
      isVisible: true,
      placement: "HOMEPAGE_PROPERTY_ROWS",
      marketingConfig: createDefaultMarketingConfig(templateId),
    };
  }

  return {
    id,
    templateId,
    sectionKey: `${templateId.toLowerCase()}-${Date.now()}-${index + 1}`,
    title: "New property collection",
    subtitle: "",
    description: "",
    displayOrder: index,
    isVisible: true,
    placement: "HOMEPAGE_PROPERTY_ROWS",
    propertyQuery: defaultPropertyQuery(templateId),
  };
}

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: "POPULARITY", label: "Popularity" },
  { value: "NEWEST", label: "Newest" },
  { value: "RATING", label: "Rating" },
  { value: "PRICE_ASC", label: "Price: Low to High" },
  { value: "PRICE_DESC", label: "Price: High to Low" },
];

const SELECTION_METHOD_OPTIONS: { value: SelectionMethod; label: string; description: string }[] = [
  { value: "AUTOMATIC", label: "Automatic", description: "Auto-resolve eligible properties using location, filters, and sort order" },
  { value: "MANUAL", label: "Manual", description: "Hand-pick and order specific properties" },
  { value: "HYBRID", label: "Hybrid", description: "Pin properties first, then auto-fill remaining slots" },
];

const ROW_TYPE_LABELS: Record<string, { label: string; color: string; icon: string }> = {
  LISTING_CARD_CAROUSEL: { label: "Custom Collection", color: "bg-blue-100 text-blue-800", icon: "📦" },
  FEATURED_PROPERTIES: { label: "Featured Properties", color: "bg-amber-100 text-amber-800", icon: "⭐" },
  LUXURY_PREMIUM_STAYS: { label: "Luxury & Premium", color: "bg-purple-100 text-purple-800", icon: "💎" },
  BUDGET_FRIENDLY_PROPERTIES: { label: "Budget-Friendly", color: "bg-green-100 text-green-800", icon: "💰" },
  NEWLY_PUBLISHED_STAYS: { label: "Newly Published", color: "bg-indigo-100 text-indigo-800", icon: "🆕" },
  CATEGORY_BASED_STAYS: { label: "Category-Based", color: "bg-pink-100 text-pink-800", icon: "🏷️" },
  AMENITY_BASED_STAYS: { label: "Amenity-Based", color: "bg-teal-100 text-teal-800", icon: "🏊" },
  DESTINATION_SPECIFIC_PROPERTIES: { label: "Destination-Specific", color: "bg-orange-100 text-orange-800", icon: "📍" },
  // SEASONAL_PROMOTIONAL_COLLECTIONS: { label: "Seasonal/Promo", color: "bg-rose-100 text-rose-800", icon: "🎄" },
  RECOMMENDED_FOR_YOU: { label: "Recommended for You", color: "bg-cyan-100 text-cyan-800", icon: "🎯" },
  RECENTLY_VIEWED: { label: "Recently Viewed", color: "bg-sky-100 text-sky-800", icon: "👁️" },
  POPULAR_NEAR_YOU: { label: "Popular Near You", color: "bg-lime-100 text-lime-800", icon: "📍" },
  TRENDING_PROPERTIES: { label: "Trending Properties", color: "bg-red-100 text-red-800", icon: "📈" },
  TOP_RATED_STAYS: { label: "Top-Rated Stays", color: "bg-yellow-100 text-yellow-800", icon: "⭐" },
  // NEARBY_PROPERTIES: { label: "Nearby Properties", color: "bg-violet-100 text-violet-800", icon: "🗺️" },
  // Discovery row types
  GUEST_FAVOURITES: { label: "Guest Favourites", color: "bg-emerald-100 text-emerald-800", icon: "🏆" },
  POPULAR_HOMES: { label: "Popular Homes", color: "bg-blue-100 text-blue-800", icon: "🏘️" },
  LUXURY_VILLAS: { label: "Luxury Villas & Private Estates", color: "bg-purple-100 text-purple-800", icon: "🏰" },
  TOP_RATED_5_STAR_STAYS: { label: "Top-Rated 5-Star Stays", color: "bg-yellow-100 text-yellow-800", icon: "⭐" },
  CITY_APARTMENTS: { label: "City Lofts & Modern Apartments", color: "bg-sky-100 text-sky-800", icon: "🏙️" },
  COZY_CABINS: { label: "Cozy Cabins & Countryside Retreats", color: "bg-amber-100 text-amber-800", icon: "🏠" },
  FAMILY_FRIENDLY_HOMES: { label: "Spacious Family-Friendly Homes", color: "bg-green-100 text-green-800", icon: "👨‍👩‍👧‍👦" },
  RECOMMENDED_STAYS: { label: "Recommended Stays", color: "bg-cyan-100 text-cyan-800", icon: "🎯" },
  SUPERHOST_STAYS: { label: "Stays Hosted by Superhosts", color: "bg-amber-100 text-amber-800", icon: "🌟" },
  GREAT_VALUE_STAYS: { label: "Great Value Stays", color: "bg-green-100 text-green-800", icon: "💎" },
  TRENDING_STAYS: { label: "Trending Stays", color: "bg-red-100 text-red-800", icon: "📈" },
  // Country-aware discovery row types
  NEARBY_DESTINATIONS: { label: "Nearby Destinations", color: "bg-teal-100 text-teal-800", icon: "🗺️" },
  MOST_BOOKED_CITIES: { label: "Most Booked Cities", color: "bg-purple-100 text-purple-800", icon: "📊" },
  TOURIST_DESTINATIONS: { label: "Tourist Destinations", color: "bg-amber-100 text-amber-800", icon: "🏛️" },
  POPULAR_HOMES_IN_COUNTRY: { label: "Popular Homes in Your Country", color: "bg-blue-100 text-blue-800", icon: "🏘️" },
  NEWLY_ADDED_IN_COUNTRY: { label: "Newly Added in Your Country", color: "bg-indigo-100 text-indigo-800", icon: "🆕" },
  RECOMMENDED_IN_COUNTRY: { label: "Recommended in Your Country", color: "bg-cyan-100 text-cyan-800", icon: "🎯" },
  CAMPAIGN_HERO: { label: "Hero Banner", color: "bg-indigo-100 text-indigo-800", icon: "✨" },
  CAMPAIGN_PROPERTY_CAROUSEL: { label: "Property Carousel", color: "bg-indigo-100 text-indigo-800", icon: "🏡" },
  CAMPAIGN_DESTINATION_SPOTLIGHT: { label: "Destination Spotlight", color: "bg-indigo-100 text-indigo-800", icon: "📍" },
  CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL: { label: "Hero + Property Carousel", color: "bg-indigo-100 text-indigo-800", icon: "✨" },
  MARKETING_BANNER: { label: MARKETING_SECTION_META.MARKETING_BANNER.name, color: MARKETING_SECTION_META.MARKETING_BANNER.badgeColor, icon: MARKETING_SECTION_META.MARKETING_BANNER.icon },
  MARKETING_IMAGE_TEXT: { label: MARKETING_SECTION_META.MARKETING_IMAGE_TEXT.name, color: MARKETING_SECTION_META.MARKETING_IMAGE_TEXT.badgeColor, icon: MARKETING_SECTION_META.MARKETING_IMAGE_TEXT.icon },
  MARKETING_FEATURES_BENEFITS: { label: MARKETING_SECTION_META.MARKETING_FEATURES_BENEFITS.name, color: MARKETING_SECTION_META.MARKETING_FEATURES_BENEFITS.badgeColor, icon: MARKETING_SECTION_META.MARKETING_FEATURES_BENEFITS.icon },
  MARKETING_APP_DOWNLOAD: { label: MARKETING_SECTION_META.MARKETING_APP_DOWNLOAD.name, color: MARKETING_SECTION_META.MARKETING_APP_DOWNLOAD.badgeColor, icon: MARKETING_SECTION_META.MARKETING_APP_DOWNLOAD.icon },
  MARKETING_LOYALTY_REFERRAL: { label: MARKETING_SECTION_META.MARKETING_LOYALTY_REFERRAL.name, color: MARKETING_SECTION_META.MARKETING_LOYALTY_REFERRAL.badgeColor, icon: MARKETING_SECTION_META.MARKETING_LOYALTY_REFERRAL.icon },
  MARKETING_TESTIMONIALS: { label: MARKETING_SECTION_META.MARKETING_TESTIMONIALS.name, color: MARKETING_SECTION_META.MARKETING_TESTIMONIALS.badgeColor, icon: MARKETING_SECTION_META.MARKETING_TESTIMONIALS.icon },
};

// Type config lookup for templates
const TEMPLATE_TYPE_CONFIGS: Partial<Record<SectionTemplateId, SectionTypeConfig>> = {
  LISTING_CARD_CAROUSEL: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "rules", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "generic",
  },
  FEATURED_PROPERTIES: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { featuredOnly: true, sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "featured",
  },
  LUXURY_PREMIUM_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["minPrice"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { minPrice: 50000, sortBy: "PRICE_DESC" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "luxury",
  },
  BUDGET_FRIENDLY_PROPERTIES: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["maxPrice"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { maxPrice: 15000, sortBy: "PRICE_ASC" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "budget",
  },
  NEWLY_PUBLISHED_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod"],
    defaultFilters: { sortBy: "NEWEST" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "newly_published",
  },
  CATEGORY_BASED_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["category"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "category",
  },
  AMENITY_BASED_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["amenities"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "amenity",
  },
  DESTINATION_SPECIFIC_PROPERTIES: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["city", "country"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: true,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "destination",
  },
  SEASONAL_PROMOTIONAL_COLLECTIONS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds", "rules"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "seasonal",
  },
  TRENDING_PROPERTIES: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "trending",
  },
  TOP_RATED_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: ["minRating", "minReviewsCount"],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit"],
    defaultFilters: { sortBy: "RATING", minRating: 4.5, minReviewsCount: 10 },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "top_rated",
  },
  NEARBY_PROPERTIES: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "propertyType", "amenities", "bedrooms", "bathrooms", "guests", "minPrice", "maxPrice", "minRating", "minReviewsCount", "instantBook", "isGuestFavorite", "featuredOnly", "sortBy", "limit"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "nearby",
  },
  RECOMMENDED_FOR_YOU: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "audience", "preview"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "personalized_recommended",
  },
  RECENTLY_VIEWED: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "audience", "preview"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "personalized_recently_viewed",
  },
  POPULAR_NEAR_YOU: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "audience", "preview"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "personalized_popular_near_you",
  },
  HERO_SEARCH_BANNER: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "hero",
  },
  CITY_GRID_CAROUSEL: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "city_grid",
  },
  PROMOTIONAL_SPLIT_BANNER: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "promotional_banner",
  },
  FAQ_ACCORDION_SECTION: {
    allowedSelectionMethods: [],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic"],
    requiredFields: [],
    allowedFilters: [],
    defaultFilters: {},
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "faq",
  },
  // Discovery row types
  GUEST_FAVOURITES: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "limit", "sortBy"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "guest_favourites",
  },
  POPULAR_HOMES: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "popular_homes",
  },
  LUXURY_VILLAS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "category", "amenities", "minPrice", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "PRICE_DESC", minPrice: 25000 },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "luxury_villas",
  },
  TOP_RATED_5_STAR_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: ["minRating"],
    allowedFilters: ["city", "country", "minRating", "limit", "sortBy"],
    defaultFilters: { sortBy: "RATING", minRating: 4.7 },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "top_rated_5_star",
  },
  CITY_APARTMENTS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["category"],
    allowedFilters: ["city", "country", "category", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY", category: "APARTMENT" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "city_apartments",
  },
  COZY_CABINS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["category"],
    allowedFilters: ["city", "country", "category", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY", category: "CABIN" },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "cozy_cabins",
  },
  FAMILY_FRIENDLY_HOMES: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "guests", "bedrooms", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY", guests: 4 },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "family_friendly_homes",
  },
  RECOMMENDED_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "limit", "sortBy"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "recommended_stays",
  },
  SUPERHOST_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "limit", "sortBy"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "superhost_stays",
  },
  GREAT_VALUE_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: ["maxPrice"],
    allowedFilters: ["city", "country", "maxPrice", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY", maxPrice: 18000 },
    requiresLocation: false,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "great_value_stays",
  },
  TRENDING_STAYS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["city", "country", "limit", "sortBy"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: false,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "trending_stays",
  },
  NEARBY_DESTINATIONS: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "maxDistanceKm", "minListingCount", "maxDestinations"],
    defaultFilters: { maxDistanceKm: 300, minListingCount: 1, maxDestinations: 8 },
    requiresLocation: true,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "nearby_destinations",
  },
  MOST_BOOKED_CITIES: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "minBookingCount", "bookingWindowDays", "maxDestinations"],
    defaultFilters: { minBookingCount: 5, bookingWindowDays: 90, maxDestinations: 8 },
    requiresLocation: true,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "most_booked_cities",
  },
  TOURIST_DESTINATIONS: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "minListingCount", "maxDestinations", "onlyVerified"],
    defaultFilters: { minListingCount: 1, maxDestinations: 8, onlyVerified: true },
    requiresLocation: true,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "tourist_destinations",
  },
  POPULAR_HOMES_IN_COUNTRY: {
    allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "category", "limit", "sortBy", "selectionMethod", "manualListingIds"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: true,
    supportsManualPinning: true,
    supportsHybrid: true,
    resolver: "popular_homes_in_country",
  },
  NEWLY_ADDED_IN_COUNTRY: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "limit"],
    defaultFilters: { sortBy: "NEWEST" },
    requiresLocation: true,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "newly_added_in_country",
  },
  RECOMMENDED_IN_COUNTRY: {
    allowedSelectionMethods: ["AUTOMATIC"],
    defaultSelectionMethod: "AUTOMATIC",
    enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
    requiredFields: [],
    allowedFilters: ["country", "limit", "sortBy"],
    defaultFilters: { sortBy: "POPULARITY" },
    requiresLocation: true,
    supportsManualPinning: false,
    supportsHybrid: false,
    resolver: "recommended_in_country",
  },
};

function getTemplateTypeConfig(templateId: SectionTemplateId): SectionTypeConfig {
  const registryConfig = getRegistrySectionTypeConfig(templateId);
  if (registryConfig) return registryConfig;
  return TEMPLATE_TYPE_CONFIGS[templateId] || TEMPLATE_TYPE_CONFIGS.LISTING_CARD_CAROUSEL!;
}

function getTemplateDefaultQuery(templateId: SectionTemplateId): Partial<PropertyQuery> {
  const config = getTemplateTypeConfig(templateId);
  return config.defaultFilters as Partial<PropertyQuery>;
}

function getFieldLabel(field: string): string {
  const labels: Record<string, string> = {
    city: "City",
    country: "Country",
    category: "Property Category",
    amenities: "Amenities",
    minPrice: "Minimum Price",
    maxPrice: "Maximum Price",
    minRating: "Minimum Rating",
    minReviewsCount: "Minimum Review Count",
    selectionMethod: "Selection Method",
  };
  return labels[field] || field;
}

function getSectionValidationErrors(section: Section): string[] {
  if (isCampaignPresentationTemplate(section.templateId)) {
    return section.campaignId ? [] : ["Select a campaign for this homepage placement."];
  }
  if (isMarketingSectionTemplate(section.templateId)) {
    return getMarketingSectionValidationErrors(section, { strict: false });
  }
  const query = section.propertyQuery ?? defaultPropertyQuery(section.templateId);
  const typeConfig = getTemplateTypeConfig(section.templateId);
  const errors: string[] = [];
  for (const field of typeConfig.requiredFields) {
    const value = query[field as keyof PropertyQuery];
    if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
      errors.push(`${getFieldLabel(field)} is required for ${getTemplateName(section.templateId)}.`);
    }
  }
  return errors;
}

function getTemplateName(templateId: SectionTemplateId): string {
  const names: Partial<Record<SectionTemplateId, string>> = {
    LISTING_CARD_CAROUSEL: "Custom Collection",
    FEATURED_PROPERTIES: "Featured Properties",
    LUXURY_PREMIUM_STAYS: "Luxury & Premium Stays",
    BUDGET_FRIENDLY_PROPERTIES: "Budget-Friendly Properties",
    NEWLY_PUBLISHED_STAYS: "Newly Published Stays",
    CATEGORY_BASED_STAYS: "Category-Based Stays",
    AMENITY_BASED_STAYS: "Amenity-Based Stays",
    DESTINATION_SPECIFIC_PROPERTIES: "Destination-Specific Properties",
    SEASONAL_PROMOTIONAL_COLLECTIONS: "Seasonal/Promotional Collections",
    TRENDING_PROPERTIES: "Trending Properties",
    TOP_RATED_STAYS: "Top-Rated Stays",
    NEARBY_PROPERTIES: "Nearby Properties",
    RECOMMENDED_FOR_YOU: "Recommended for You",
    RECENTLY_VIEWED: "Recently Viewed",
    POPULAR_NEAR_YOU: "Popular Near You",
    // Layout / non-listing templates
    HERO_SEARCH_BANNER: "Hero Search Banner",
    CITY_GRID_CAROUSEL: "City Grid Carousel",
    PROMOTIONAL_SPLIT_BANNER: "Promotional Split Banner",
    FAQ_ACCORDION_SECTION: "FAQ Accordion Section",
    // Discovery row types
    GUEST_FAVOURITES: "Guest Favourites",
    POPULAR_HOMES: "Popular Homes",
    LUXURY_VILLAS: "Luxury Villas & Private Estates",
    TOP_RATED_5_STAR_STAYS: "Top-Rated 5-Star Stays",
    CITY_APARTMENTS: "City Lofts & Modern Apartments",
    COZY_CABINS: "Cozy Cabins & Countryside Retreats",
    FAMILY_FRIENDLY_HOMES: "Spacious Family-Friendly Homes",
    RECOMMENDED_STAYS: "Recommended Stays",
    SUPERHOST_STAYS: "Stays Hosted by Superhosts",
    GREAT_VALUE_STAYS: "Great Value Stays",
    TRENDING_STAYS: "Trending Stays",
    // Country-aware discovery row types
    NEARBY_DESTINATIONS: "Nearby Destinations",
    MOST_BOOKED_CITIES: "Most Booked Cities",
    TOURIST_DESTINATIONS: "Tourist Destinations",
    POPULAR_HOMES_IN_COUNTRY: "Popular Homes in Your Country",
    NEWLY_ADDED_IN_COUNTRY: "Newly Added in Your Country",
    RECOMMENDED_IN_COUNTRY: "Recommended in Your Country",
    MARKETING_BANNER: MARKETING_SECTION_META.MARKETING_BANNER.name,
    MARKETING_IMAGE_TEXT: MARKETING_SECTION_META.MARKETING_IMAGE_TEXT.name,
    MARKETING_FEATURES_BENEFITS: MARKETING_SECTION_META.MARKETING_FEATURES_BENEFITS.name,
    MARKETING_APP_DOWNLOAD: MARKETING_SECTION_META.MARKETING_APP_DOWNLOAD.name,
    MARKETING_LOYALTY_REFERRAL: MARKETING_SECTION_META.MARKETING_LOYALTY_REFERRAL.name,
    MARKETING_TESTIMONIALS: MARKETING_SECTION_META.MARKETING_TESTIMONIALS.name,
  };
  return names[templateId] || templateId;
}

function getAllowedSelectionMethods(typeConfig: SectionTypeConfig): typeof SELECTION_METHOD_OPTIONS {
  return SELECTION_METHOD_OPTIONS.filter((m) => typeConfig.allowedSelectionMethods.includes(m.value as any));
}

function isFilterAllowed(field: FilterField, typeConfig: SectionTypeConfig): boolean {
  return typeConfig.allowedFilters.includes(field);
}

function getEnabledTabs(typeConfig: SectionTypeConfig): { id: SectionEditorTab; label: string }[] {
  const allTabs: { id: SectionEditorTab; label: string }[] = [
    { id: "basic", label: "Basic Information" },
    { id: "selection", label: "Property Selection" },
    { id: "filters", label: "Location & Filters" },
    { id: "advanced", label: "Advanced Filters" },
    { id: "rules", label: "Rule Builder" },
    // { id: "audience", label: "Placement" },
    { id: "preview", label: "Live Preview" },
  ];
  return allTabs.filter((tab) => typeConfig.enabledTabs.includes(tab.id));
}

function renderValidationError(errors: Record<string, string>) {
  if (Object.keys(errors).length === 0) return null;
  return (
    <div className="mb-4 p-3 rounded-xl border border-rose-200 bg-rose-50">
      <div className="flex items-center gap-2 text-sm text-rose-800 mb-2">
        <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
        <span className="font-medium">Configuration incomplete</span>
      </div>
      <ul className="text-xs text-rose-700 space-y-1">
        {Object.entries(errors).map(([field, message]) => (
          <li key={field} className="flex items-center gap-1">
            <span className="font-medium">{getFieldLabel(field)}:</span>
            <span>{message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Modal rendering function extracted to reduce SectionEditorPanel complexity
function renderSectionEditorModal({
  isCreating,
  section,
  activeTab,
  setActiveTab,
  typeConfig,
  getTemplateName,
  getEnabledTabs,
  renderEditorContent,
  onClose,
  handleSave,
  hasUnsavedChanges,
  validationErrors,
}: {
  isCreating: boolean;
  section: Section;
  activeTab: SectionEditorTab;
  setActiveTab: (tab: SectionEditorTab) => void;
  typeConfig: SectionTypeConfig;
  getTemplateName: (templateId: SectionTemplateId) => string;
  getEnabledTabs: (typeConfig: SectionTypeConfig) => { id: SectionEditorTab; label: string }[];
  renderEditorContent: () => React.ReactNode;
  onClose: () => void;
  handleSave: () => void;
  hasUnsavedChanges: boolean;
  validationErrors: Record<string, string>;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <div 
        className="fixed inset-0 bg-black/50 transition-opacity" 
        onClick={onClose} 
        aria-hidden="true" 
      />
      <div className="relative w-full max-w-[950px] max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Sticky Header */}
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-zinc-200 bg-white px-6 py-4 flex-shrink-0">
          <div>
            <h2 id="editor-title" className="text-lg font-medium text-zinc-900">
              {isCreating ? "Create Property Row" : "Edit Property Row"}
            </h2>
            <p className="mt-0.5 text-sm text-zinc-500">
              {isCreating 
                ? "Configure a new property section for the homepage. Changes are saved to draft until published."
                : "Modify the section configuration. Changes are saved to draft until published."}
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Type: <span className="font-medium text-zinc-700">{getTemplateName(section.templateId)}</span>
            </p>
          </div>
          <button 
            type="button" 
            onClick={onClose} 
            className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 transition-colors flex-shrink-0"
            aria-label="Close editor"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </header>

        {/* Tab Navigation */}
        <nav className="z-10 flex-none border-b border-zinc-200 bg-white px-4 py-2 sm:px-6" aria-label="Editor tabs">
          <div className="flex flex-wrap gap-1">
            {getEnabledTabs(typeConfig).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm ${
                  activeTab === tab.id
                    ? "bg-zinc-100 text-zinc-900"
                    : "text-zinc-500 hover:bg-zinc-50 hover:text-zinc-700"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {renderEditorContent()}
        </div>

        {/* Sticky Footer */}
        <footer className="sticky bottom-0 z-10 flex items-center justify-end gap-3 border-t border-zinc-200 bg-white/95 backdrop-blur-sm px-6 py-4 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasUnsavedChanges}
            className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {isCreating ? "Add to Draft" : "Apply Changes"}
          </button>
        </footer>
      </div>
    </div>
  );
}

function SectionRow({
  section,
  index,
  totalCount,
  onEdit,
  onToggleVisibility,
  onRemove,
  onDuplicate,
  onReorder,
  draggedId,
  setDraggedId,
  validationErrors,
  matchingCount = 0,
  countryPreview,
  countsLoading = false,
  campaignAvailability,
  campaignMetadata,
  isInPublishedRevision = false,
}: {
  section: Section;
  index: number;
  totalCount: number;
  onEdit: () => void;
  onToggleVisibility: () => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onReorder: (from: number, to: number) => void;
  draggedId: string | null;
  setDraggedId: (id: string | null) => void;
  validationErrors?: string[];
  matchingCount?: number;
  countryPreview?: CountryAwarePreview;
  countsLoading?: boolean;
  campaignAvailability?: CampaignPlacementAvailability;
  campaignMetadata?: Record<string, CampaignDisplayMetadata>;
  isInPublishedRevision?: boolean;
}) {
  const sectionDisplay = resolveHomepageSectionDisplayName(section, campaignMetadata);
  const isCampaignPlacement = sectionDisplay.isCampaignPlacement;
  const isMarketingSection = isMarketingSectionTemplate(section.templateId);
  const marketingSchedule = isMarketingSection ? section.marketingConfig?.schedule : undefined;
  const marketingScheduleLabel = marketingSchedule && (marketingSchedule.startAt || marketingSchedule.endAt)
    ? `${marketingSchedule.startAt ? new Date(marketingSchedule.startAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Now"} – ${marketingSchedule.endAt ? new Date(marketingSchedule.endAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "No expiry"}`
    : null;
  // Campaign placements deliberately have no propertyQuery. Use a display-only
  // fallback for old/incomplete ordinary rows, never for campaign resolution.
  const query = section.propertyQuery ?? defaultPropertyQuery(section.templateId);
  const method = SELECTION_METHOD_OPTIONS.find((m) => m.value === query.selectionMethod);
  const pinnedCount = query.manualListingIds.length;
  const isDragging = draggedId === section.id;
  const rowTypeInfo = ROW_TYPE_LABELS[section.templateId] || { label: section.templateId, color: "bg-zinc-100 text-zinc-800", icon: "📦" };
  const isSystemManaged = section.templateId === "RECOMMENDED_FOR_YOU" || 
    section.templateId === "RECENTLY_VIEWED" || 
    section.templateId === "POPULAR_NEAR_YOU";
  const isCountryAware = COUNTRY_AWARE_PROPERTY_TEMPLATES.has(section.templateId);
  const campaignStatusLabel: Record<CampaignPlacementAvailability["status"], string> = {
    VISIBLE: "Visible",
    MANUALLY_HIDDEN: "Manually Hidden",
    CAMPAIGN_PAUSED: "Campaign Paused",
    CAMPAIGN_UNPUBLISHED: "Campaign Unpublished",
    CAMPAIGN_EXPIRED: "Campaign Expired",
    CAMPAIGN_SCHEDULED: "Scheduled",
    AWAITING_ELIGIBILITY: "Awaiting Eligibility",
    AUDIENCE_RESTRICTED: "Audience Restricted",
  };
  const campaignStatusClass: Record<CampaignPlacementAvailability["status"], string> = {
    VISIBLE: "bg-emerald-100 text-emerald-800",
    MANUALLY_HIDDEN: "bg-zinc-100 text-zinc-600",
    CAMPAIGN_PAUSED: "bg-amber-100 text-amber-800",
    CAMPAIGN_UNPUBLISHED: "bg-zinc-100 text-zinc-600",
    CAMPAIGN_EXPIRED: "bg-rose-100 text-rose-800",
    CAMPAIGN_SCHEDULED: "bg-blue-100 text-blue-800",
    AWAITING_ELIGIBILITY: "bg-amber-100 text-amber-800",
    AUDIENCE_RESTRICTED: "bg-orange-100 text-orange-800",
  };

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.effectAllowed = "move";
    setDraggedId(section.id);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (draggedId && draggedId !== section.id) {
      const sourceElement = document.querySelector(`[data-section-id="${draggedId}"]`);
      const sourceIndex = sourceElement ? Number(sourceElement.getAttribute("data-index")) : -1;
      if (sourceIndex >= 0) {
        onReorder(sourceIndex, index);
      }
    }
    setDraggedId(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
  };

  return (
    <article
      data-section-id={section.id}
      data-index={index}
      draggable
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onDragEnd={handleDragEnd}
      className={`rounded-xl border transition-all ${
        isDragging ? "border-amber-300 bg-amber-50 opacity-50" : validationErrors?.length ? "border-amber-300 bg-amber-50/50" : "border-zinc-200 hover:border-zinc-300"
      }`}
    >
      <div className="p-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            className="cursor-grab p-1 text-zinc-400 hover:text-zinc-600"
            aria-label={`Drag ${sectionDisplay.displayName}`}
            onClick={(e) => e.stopPropagation()}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path d="M9 4v16M15 4v16" />
            </svg>
          </button>
          <span className="mt-1.5 w-6 text-center text-xs text-zinc-400 font-medium">{index + 1}</span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-medium text-zinc-900 truncate">{sectionDisplay.displayName}</h3>
              {Boolean(validationErrors?.length) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800" title={validationErrors?.join("; ")}>
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
                  Invalid
                </span>
              )}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                  isCampaignPlacement && campaignAvailability
                    ? campaignStatusClass[campaignAvailability.status]
                    : section.isVisible ? "bg-emerald-100 text-emerald-800" : "bg-zinc-100 text-zinc-600"
                }`}
              >
                {isCampaignPlacement && campaignAvailability
                  ? campaignStatusLabel[campaignAvailability.status]
                  : section.isVisible ? "Visible" : "Hidden"}
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${rowTypeInfo.color}`}>
                {rowTypeInfo.icon} {rowTypeInfo.label}
              </span>
              {isMarketingSection && (
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                  isInPublishedRevision ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-800 border border-amber-200"
                }`}>
                  {isInPublishedRevision ? "Published" : "Draft"}
                </span>
              )}
              {isSystemManaged && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-zinc-100 text-zinc-600">
                  🔒 System
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
              {isCampaignPlacement ? (
                <>
                  <span className={`font-medium ${sectionDisplay.isMissingCampaign ? "text-rose-700" : "text-indigo-700"}`}>
                    Campaign: {sectionDisplay.campaignLabel}
                  </span>
                  {(section.templateId === "CAMPAIGN_PROPERTY_CAROUSEL" || section.templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL") && <span>Max: {section.maxProperties ?? 12}</span>}
                  {campaignAvailability?.message && <span className="text-amber-700">{campaignAvailability.message}</span>}
                </>
              ) : isMarketingSection ? (
                <>
                  {section.marketingConfig?.internalName && section.marketingConfig.internalName.trim() !== sectionDisplay.displayName && (
                    <span className="text-zinc-600">Internal: {section.marketingConfig.internalName}</span>
                  )}
                  {marketingScheduleLabel && (
                    <span>Schedule: {marketingScheduleLabel}</span>
                  )}
                  {section.templateId === "MARKETING_FEATURES_BENEFITS" && (
                    <span>{section.marketingConfig?.features?.length || 0} feature{(section.marketingConfig?.features?.length || 0) === 1 ? "" : "s"}</span>
                  )}
                  {section.templateId === "MARKETING_TESTIMONIALS" && (
                    <span>{section.marketingConfig?.selectedReviews?.length || 0} review{(section.marketingConfig?.selectedReviews?.length || 0) === 1 ? "" : "s"}</span>
                  )}
                  {section.marketingConfig?.cta?.enabled && section.marketingConfig.cta.label.trim() && (
                    <span>CTA: {section.marketingConfig.cta.label}</span>
                  )}
                </>
              ) : <>
              <span className="flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-zinc-100 font-medium text-zinc-700">{method?.label || query.selectionMethod}</span>
              </span>
              <span>Max: {query.limit}</span>
              <span>Sort: {SORT_OPTIONS.find((s) => s.value === query.sortBy)?.label || query.sortBy}</span>
              {query.featuredOnly && <span className="flex items-center gap-1 text-amber-700">★ Featured only</span>}
              {(query.city || query.country) && (
                <span className="flex items-center gap-1">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  {query.city && query.country ? `${query.city}, ${query.country}` : query.city || query.country}
                </span>
              )}
              {query.selectionMethod !== "AUTOMATIC" && pinnedCount > 0 && (
                <span className="flex items-center gap-1 text-zinc-700">{pinnedCount} pinned</span>
              )}
              {isCountryAware && countryPreview?.status === "ready" && typeof countryPreview.count === "number" && (
                <span className="flex items-center gap-1 text-emerald-700 font-medium" title="Matching eligible properties using the current visitor-country preview">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {countryPreview.count} matching ({countryPreview.countryCode || "—"} preview)
                </span>
              )}
              {isCountryAware && countryPreview && countryPreview.status !== "ready" && (
                <span className="text-amber-700 font-medium" title="Country preview could not be resolved">
                  Country preview {countryPreview.status}
                </span>
              )}
              {countsLoading && !isCountryAware && (
                <span className="flex items-center gap-1 animate-pulse" aria-hidden="true">
                  <div className="w-3 h-3 bg-zinc-200 rounded" />
                  <div className="h-4 w-24 bg-zinc-200 rounded" />
                </span>
              )}
              {!countsLoading && !isCountryAware && matchingCount > 0 && (
                <span className="flex items-center gap-1 text-emerald-700 font-medium" title="Matching eligible properties from published resolver">
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {matchingCount} matching
                </span>
              )}
              {(query.amenities && query.amenities.length > 0) && (
                <span className="flex items-center gap-1 text-zinc-700">🔧 {query.amenities.length} amenities</span>
              )}
              {(query.minPrice || query.maxPrice) && (
                <span className="flex items-center gap-1 text-zinc-700">💲 Price range</span>
              )}
              {(query.minRating || query.minReviewsCount) && (
                <span className="flex items-center gap-1 text-zinc-700">⭐ Quality filters</span>
              )}
              {query.rules && (
                <span className="flex items-center gap-1 text-zinc-700">🔀 Custom rules</span>
              )}
              </>}
            </div>
            {validationErrors?.length ? (
              <div className="mt-2 flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-800">
                  <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
                  Needs attention
                </span>
                <span className="text-xs text-amber-800">{validationErrors.join("; ")}</span>
              </div>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={index === 0}
              onClick={(e) => { e.stopPropagation(); onReorder(index, index - 1); }}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100 transition disabled:opacity-30"
              aria-label="Move up"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
            </button>
            <button
              type="button"
              disabled={index === totalCount - 1}
              onClick={(e) => { e.stopPropagation(); onReorder(index, index + 1); }}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100 transition disabled:opacity-30"
              aria-label="Move down"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onToggleVisibility(); }}
              className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100 transition"
              aria-label={section.isVisible ? "Hide section" : "Show section"}
            >
              {section.isVisible ? (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition"
            >
              Edit
            </button>
            {!isSystemManaged && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onDuplicate(); }}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100 transition"
                aria-label="Duplicate section"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onRemove(); }}
              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition"
              aria-label="Remove section"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function SectionEditorPanel({
  section,
  onClose,
  onSave,
  onAdd,
  onPreview,
  previewListings,
  previewLoading,
  previewError,
  allSections,
  isCreating = false,
  campaignMetadata,
}: {
  section: Section;
  onClose: () => void;
  onSave: (updates: Partial<Section>) => void;
  onAdd?: (newSection: Section) => void;
  onPreview: (section: Section, query: PropertyQuery) => void;
  previewListings: PreviewListing[];
  previewLoading: boolean;
  previewError: string | null;
  allSections: Section[];
  isCreating?: boolean;
  campaignMetadata?: Record<string, CampaignDisplayMetadata>;
}) {
  const sectionDisplay = resolveHomepageSectionDisplayName(section, campaignMetadata);
  const isCampaignPlacement = sectionDisplay.isCampaignPlacement;
  // Campaign placements inherit their listing rules from the campaign and do
  // not persist a propertyQuery. The editor still needs safe initial values for
  // its shared local state, but must not write those values back to the record.
  const query = section.propertyQuery ?? defaultPropertyQuery(section.templateId);
  const typeConfig = getTemplateTypeConfig(section.templateId);
  const [localQuery, setLocalQuery] = useState<PropertyQuery>(query);
  const [localTitle, setLocalTitle] = useState(section.title || "");
  const [localSubtitle, setLocalSubtitle] = useState(section.subtitle || "");
  const [localDescription, setLocalDescription] = useState(section.description || "");
  const [localVisible, setLocalVisible] = useState(section.isVisible);
  const [localMaxProperties, setLocalMaxProperties] = useState(section.maxProperties ?? 12);
  const [activeTab, setActiveTab] = useState<SectionEditorTab>("basic");
  const [countryCode, setCountryCode] = useState("");
  const [cityId, setCityId] = useState("");
  const [countryName, setCountryName] = useState(query.country || "");
  const [cityName, setCityName] = useState(query.city || "");
  const [manualSearch, setManualSearch] = useState("");
  const [manualChoices, setManualChoices] = useState<ListingChoice[]>([]);
  const [manualSearchLoading, setManualSearchLoading] = useState(false);
  const [editorLoading, setEditorLoading] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  // Rule builder state
  const [ruleBuilder, setRuleBuilder] = useState<RuleGroup>({ operator: "AND", conditions: [], groups: [] });
  // Audience targeting state
  const [audience, setAudience] = useState<AudienceTargeting>(localQuery.audience || {
    allVisitors: true,
    anonymousOnly: false,
    signedInOnly: false,
    countries: [],
    cities: [],
  });

  // Attach local state to section for auto-save before publish
  useEffect(() => {
    const sectionWithState = section as any;
    sectionWithState._localQuery = localQuery;
    sectionWithState._localTitle = localTitle;
    sectionWithState._localSubtitle = localSubtitle;
    sectionWithState._localDescription = localDescription;
    sectionWithState._localVisible = localVisible;
    sectionWithState._ruleBuilder = ruleBuilder;
    sectionWithState._audience = audience;
  }, [localQuery, localTitle, localSubtitle, localDescription, localVisible, ruleBuilder, audience, section]);

  const pins = localQuery.manualListingIds;
  const isSystemManaged = typeConfig.resolver.startsWith("personalized_") || typeConfig.resolver === "system_managed";

  // Initialize activeTab to first enabled tab
  useEffect(() => {
    if (typeConfig.enabledTabs.length > 0 && !typeConfig.enabledTabs.includes(activeTab)) {
      setActiveTab(typeConfig.enabledTabs[0]);
    }
  }, [typeConfig.enabledTabs, activeTab]);

  useEffect(() => {
    let mounted = true;
    setEditorLoading(true);
    const initializeLocation = async () => {
      let resolvedCountryCode = countryCode;
      if (query.country && !countryCode) {
        try {
          const res = await fetch(`/api/v1/admin/cms/locations/countries?q=${encodeURIComponent(query.country)}`);
          const json = await res.json();
          const data = json.data || json || [];
          const country = data.find((c: { name: string; isoCode: string }) =>
            c.name.toLowerCase() === query.country!.toLowerCase()
            || c.isoCode.toLowerCase() === query.country!.toLowerCase(),
          );
          if (country && mounted) {
            resolvedCountryCode = country.isoCode;
            setCountryCode(country.isoCode);
            setCountryName(country.name);
            if (query.country !== country.name) {
              setLocalQuery((previous) => ({ ...previous, country: country.name }));
            }
          }
        } catch {}
      }
      if (query.city && (resolvedCountryCode || countryCode) && !cityId) {
        try {
          const legacyCity = query.city.match(/^[A-Za-z]{2}:(.+)$/)?.[1];
          const citySearch = (legacyCity || query.city).replace(/[_-]+/g, " ");
          const cityRes = await fetch(
            `/api/v1/admin/cms/locations/cities?q=${encodeURIComponent(citySearch)}&countryCode=${resolvedCountryCode || countryCode}`,
          );
          const cityJson = await cityRes.json();
          const cityData = cityJson.data || cityJson || [];
          const city = cityData.find((c: { name: string; id: string }) =>
            c.id === query.city || c.name.toLowerCase() === citySearch.toLowerCase(),
          );
          if (city && mounted) {
            setCityId(city.id);
            setCityName(city.name);
            if (query.city !== city.name) {
              setLocalQuery((previous) => ({ ...previous, city: city.name }));
            }
          }
        } catch {}
      }
    };
    initializeLocation().finally(() => {
      if (mounted) setEditorLoading(false);
    });
    return () => { mounted = false; };
  }, [query.country, query.city, countryCode, cityId]);

  useEffect(() => {
    const changed =
      localTitle !== section.title ||
      localSubtitle !== section.subtitle ||
      localDescription !== section.description ||
      localVisible !== section.isVisible ||
      localMaxProperties !== (section.maxProperties ?? 12) ||
      JSON.stringify(localQuery) !== JSON.stringify(query) ||
      JSON.stringify(ruleBuilder) !== JSON.stringify(localQuery.rules) ||
      JSON.stringify(audience) !== JSON.stringify(localQuery.audience);
    setHasUnsavedChanges(changed);
  }, [localTitle, localSubtitle, localDescription, localVisible, localMaxProperties, localQuery, section, ruleBuilder, audience]);

  // Validation based on typeConfig
  useEffect(() => {
    const errors: Record<string, string> = {};
    for (const field of typeConfig.requiredFields) {
      const value = localQuery[field as keyof PropertyQuery];
      if (value === undefined || value === null || (Array.isArray(value) && value.length === 0) || value === "") {
        errors[field] = getFieldLabel(field) + " is required for " + getTemplateName(section.templateId);
      }
    }
    // Check if selection method is allowed
    if (typeConfig.allowedSelectionMethods.length > 0 && !typeConfig.allowedSelectionMethods.includes(localQuery.selectionMethod)) {
      errors.selectionMethod = "This selection method is not allowed for " + getTemplateName(section.templateId);
    }
    setValidationErrors(errors);
  }, [localQuery, typeConfig, section.templateId]);

  const canSave = hasUnsavedChanges && Object.keys(validationErrors).length === 0;

  const updateQuery = useCallback((patch: Partial<PropertyQuery>) => {
    setLocalQuery((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleCountryChange = useCallback((value: string, option?: { name: string; isoCode: string } | null) => {
    setCountryCode(value);
    setCountryName(option?.name || "");
    if (value) {
      updateQuery({ country: option?.name || "" });
    } else {
      updateQuery({ country: undefined });
      setCityId("");
      setCityName("");
    }
  }, [updateQuery]);

  const handleCityChange = useCallback((value: string, option?: { id: string; name: string; countryName: string } | null) => {
    setCityId(value);
    setCityName(option?.name || "");
    if (value && option) {
      updateQuery({ city: option.name });
    } else {
      updateQuery({ city: undefined });
    }
  }, [updateQuery]);

  const handleManualSearch = useCallback(async () => {
    if (!manualSearch.trim()) return;
    setManualSearchLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/cms/sections/listings?q=${encodeURIComponent(manualSearch)}`);
      const json = await res.json();
      setManualChoices(json.data || json || []);
    } catch {
      setManualChoices([]);
    } finally {
      setManualSearchLoading(false);
    }
  }, [manualSearch]);

  const handlePinListing = useCallback((listingId: string) => {
    if (pins.includes(listingId)) return;
    if (pins.length >= localQuery.limit) return;
    updateQuery({ manualListingIds: [...pins, listingId] });
  }, [pins, localQuery.limit, updateQuery]);

  const handleUnpinListing = useCallback((listingId: string) => {
    updateQuery({ manualListingIds: pins.filter((id) => id !== listingId) });
  }, [pins, updateQuery]);

  const movePin = useCallback(
    (from: number, to: number) => {
      const ids = [...pins];
      const [moved] = ids.splice(from, 1);
      ids.splice(to, 0, moved);
      updateQuery({ manualListingIds: ids });
    },
    [pins, updateQuery]
  );

  const handlePreview = useCallback(() => {
    onPreview(section, localQuery);
  }, [onPreview, section, localQuery]);

  const handleSave = useCallback(() => {
    const updates: Partial<Section> = {
      title: localTitle,
      subtitle: localSubtitle,
      description: localDescription,
      isVisible: localVisible,
      maxProperties: localMaxProperties,
      ...(!isCampaignPlacement && {
        propertyQuery: {
          ...localQuery,
          rules: ruleBuilder,
          audience,
        },
      }),
    };
    if (isCreating) {
      onAdd?.({ ...section, ...updates } as Section);
    } else {
      onSave(updates);
    }
  }, [localTitle, localSubtitle, localDescription, localVisible, localMaxProperties, localQuery, ruleBuilder, audience, isCampaignPlacement, onSave, onAdd, isCreating, section]);

  const renderBasicTab = () => (
    <div className="space-y-4">
      {isCampaignPlacement && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950">
          <p className="font-medium">Campaign placement</p>
          <p className="mt-1 text-xs text-indigo-800">
            Campaign: {sectionDisplay.campaignLabel} · {sectionDisplay.presentationLabel}. Property and audience rules are inherited from its published campaign.
          </p>
          {(section.templateId === "CAMPAIGN_PROPERTY_CAROUSEL" || section.templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL") && (
            <label className="mt-3 block text-xs font-medium text-indigo-950">Maximum displayed properties
              <input
                type="number"
                min={1}
                max={50}
                value={localMaxProperties}
                onChange={(event) => setLocalMaxProperties(Math.max(1, Math.min(50, Number(event.target.value) || 1)))}
                className="mt-1 block w-28 rounded-lg border border-indigo-200 bg-white px-2 py-1.5 text-sm"
              />
            </label>
          )}
        </div>
      )}
      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">
          {isCampaignPlacement ? "Section Heading Override (Optional)" : "Section Heading"}
        </label>
        <input
          value={localTitle}
          onChange={(e) => setLocalTitle(e.target.value)}
          placeholder={
            isCampaignPlacement
              ? sectionDisplay.campaignName || "Optional section heading override"
              : "e.g., Luxury Villas in Riyadh"
          }
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">Subtitle (Optional)</label>
        <input
          value={localSubtitle}
          onChange={(e) => setLocalSubtitle(e.target.value)}
          placeholder="Short descriptive subtitle"
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">Description (Optional)</label>
        <textarea
          value={localDescription}
          onChange={(e) => setLocalDescription(e.target.value)}
          placeholder="Internal description for admin reference"
          rows={2}
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-zinc-700">
        <input
          type="checkbox"
          checked={localVisible}
          onChange={(e) => setLocalVisible(e.target.checked)}
          className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
        />
        Visible on homepage
      </label>
    </div>
  );

  const renderSelectionTab = () => {
    const allowedMethods = getAllowedSelectionMethods(typeConfig);
    const currentMethod = allowedMethods.find((m) => m.value === localQuery.selectionMethod);
    
    return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-zinc-700 mb-1">Selection Method</label>
        <select
          value={currentMethod ? localQuery.selectionMethod : allowedMethods[0]?.value || "AUTOMATIC"}
          onChange={(e) => updateQuery({ selectionMethod: e.target.value as SelectionMethod })}
          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
          disabled={allowedMethods.length <= 1}
        >
          {allowedMethods.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
        {allowedMethods.length <= 1 && (
          <p className="mt-1 text-xs text-zinc-500">Selection method is fixed for this section type.</p>
        )}
        {currentMethod && (
          <p className="mt-1 text-xs text-zinc-500">{currentMethod.description}</p>
        )}
      </div>

      {localQuery.selectionMethod !== "AUTOMATIC" && typeConfig.supportsManualPinning && (
        <div className="space-y-3 p-3 rounded-xl bg-zinc-50">
          <div className="flex gap-2">
            <input
              value={manualSearch}
              onChange={(e) => setManualSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), handleManualSearch())}
              placeholder="Search published properties by title or city…"
              className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
            />
            <button
              type="button"
              onClick={handleManualSearch}
              disabled={manualSearchLoading || !manualSearch.trim()}
              className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
            >
              {manualSearchLoading ? "Searching…" : "Search"}
            </button>
          </div>
          {manualChoices.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-1">
              {manualChoices.map((listing) => (
                <div key={listing.id} className="flex items-center gap-2 rounded-lg bg-white p-2">
                  <img src={listing.imageUrl} alt="" className="size-8 rounded object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium truncate">{listing.title}</p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {listing.city && listing.country ? `${listing.city}, ${listing.country}` : listing.city || listing.country || "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={pins.includes(listing.id) || pins.length >= localQuery.limit}
                    onClick={() => handlePinListing(listing.id)}
                    className="rounded border border-zinc-200 px-2 py-1 text-xs disabled:opacity-40"
                  >
                    {pins.includes(listing.id) ? "Pinned" : "Pin"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {pins.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-700">Pinned Properties ({pins.length}/{localQuery.limit})</span>
            {localQuery.selectionMethod === "HYBRID" && (
              <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
                Auto-fills remaining slots
              </span>
            )}
          </div>
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {pins.map((listingId, pinIndex) => {
              const choice = manualChoices.find((c) => c.id === listingId) || allSections.flatMap((s) => []).find((c: any) => c.id === listingId);
              return (
                <div key={listingId} className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white p-2 text-xs">
                  <span className="w-5 text-center text-zinc-400 font-medium">{pinIndex + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{choice?.title || listingId}</p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {choice?.city && choice?.country ? `${choice.city}, ${choice.country}` : choice?.city || choice?.country || "—"}
                    </p>
                  </div>
                  <button type="button" disabled={pinIndex === 0} onClick={() => movePin(pinIndex, pinIndex - 1)} className="p-1 disabled:opacity-30" aria-label="Move up">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
                  </button>
                  <button type="button" disabled={pinIndex === pins.length - 1} onClick={() => movePin(pinIndex, pinIndex + 1)} className="p-1 disabled:opacity-30" aria-label="Move down">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
                  </button>
                  <button type="button" onClick={() => handleUnpinListing(listingId)} className="p-1 text-rose-600 hover:bg-rose-50 rounded" aria-label="Remove">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
  };

  const renderFiltersTab = () => {
    const showCountry = isFilterAllowed("country", typeConfig);
    const showCity = isFilterAllowed("city", typeConfig);
    const showCategory = isFilterAllowed("category", typeConfig);
    const showLimit = isFilterAllowed("limit", typeConfig);
    const showSortBy = isFilterAllowed("sortBy", typeConfig);
    const showFeaturedOnly = isFilterAllowed("featuredOnly", typeConfig);
    const categoryIsRequired = typeConfig.requiredFields.includes("category");

    if (!showCountry && !showCity && !showCategory && !showLimit && !showSortBy && !showFeaturedOnly) {
      return (
        <div className="space-y-4">
          <p className="text-sm text-zinc-500 text-center py-8">
            No basic filters available for this section type.
          </p>
        </div>
      );
    }

    return (
    <div className="space-y-4">
      {(showCountry || showCity) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showCountry && (
            <CountrySelect
              value={countryCode}
              onChange={handleCountryChange}
              label="Country"
              placeholder="Search countries…"
              selectedLabel={countryName}
              clearable={false}
            />
          )}
          {showCity && (
            <CitySelect
              value={cityId}
              onChange={handleCityChange}
              countryCode={countryCode}
              label="City"
              placeholder="Search cities…"
              selectedLabel={cityName}
              clearable={false}
            />
          )}
        </div>
      )}
      {showCategory && (
        <PropertyCategorySelect
          value={localQuery.category || ""}
          onChange={(value) => updateQuery({ category: value || undefined })}
          city={localQuery.city}
          country={localQuery.country}
          required={categoryIsRequired}
          error={validationErrors.category}
        />
      )}
      {(showLimit || showSortBy || showFeaturedOnly) && (
        <div className="grid gap-3 sm:grid-cols-3">
          {showLimit && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Maximum Listings</label>
              <input
                type="number"
                min={1}
                max={50}
                value={localQuery.limit}
                onChange={(e) => updateQuery({ limit: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
          {showSortBy && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Sort By</label>
              <select
                value={localQuery.sortBy}
                onChange={(e) => updateQuery({ sortBy: e.target.value as SortBy })}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              >
                {SORT_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </div>
          )}
          {showFeaturedOnly && (
            <div className="flex items-end">
              <label className="flex items-center gap-2 w-full text-xs text-zinc-700">
                <input
                  type="checkbox"
                  checked={localQuery.featuredOnly}
                  onChange={(e) => updateQuery({ featuredOnly: e.target.checked })}
                  className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                />
                Featured properties only
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

  const renderPreviewTab = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-zinc-700">Live Preview</span>
        <button
          type="button"
          onClick={handlePreview}
          disabled={previewLoading}
          className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800 disabled:opacity-50"
        >
          {previewLoading ? "Refreshing…" : "Refresh Preview"}
        </button>
      </div>
      {previewError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{previewError}</div>
      )}
      {previewLoading && <PreviewListingsSkeleton count={8} />}
      {previewListings.length === 0 && !previewLoading && !previewError && (
        <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center">
          <svg className="w-12 h-12 mx-auto text-zinc-300" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p className="mt-3 text-sm font-medium text-zinc-700">No matching properties</p>
          <p className="mt-1 text-xs text-zinc-500">
            Adjust your filters, location, or selection method to see matching listings.
          </p>
        </div>
      )}
      {previewListings.length > 0 && !previewLoading && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {previewListings.slice(0, 8).map((listing) => (
            <div key={listing.id} className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
              <div className="aspect-[4/3] bg-zinc-100 relative overflow-hidden">
                {listing.photos[0] ? (
                  <img src={listing.photos[0]} alt={listing.title} className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-400">
                    <svg className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 002 2v12a2 2 0 002 2z" />
                    </svg>
                  </div>
                )}
                {listing.isFeatured && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-600 text-white">Featured</span>
                )}
                {listing.isGuestFavorite && (
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-600 text-white">Guest Fav</span>
                )}
              </div>
              <div className="p-3 space-y-1">
                <p className="text-sm font-medium text-zinc-900 truncate">{listing.title}</p>
                <p className="text-xs text-zinc-500 truncate">
                  {listing.city && listing.country ? `${listing.city}, ${listing.country}` : listing.city || listing.country || "—"}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-900">
                    {listing.currency} {listing.price.toLocaleString()}<span className="text-xs font-normal">/night</span>
                  </span>
                  {listing.rating && (
                    <span className="flex items-center gap-1 text-xs text-amber-600">
                      <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14l-5-4.87 6.26-2.16L12 2z" /></svg>
                      {listing.rating.toFixed(1)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {previewListings.length > 8 && (
        <p className="text-xs text-zinc-500 text-center">Showing 8 of {previewListings.length} matching properties</p>
      )}
    </div>
  );

  const renderAdvancedFiltersTab = () => {
    const showBedrooms = isFilterAllowed("bedrooms", typeConfig);
    const showBathrooms = isFilterAllowed("bathrooms", typeConfig);
    const showGuests = isFilterAllowed("guests", typeConfig);
    const showMinPrice = isFilterAllowed("minPrice", typeConfig);
    const showMaxPrice = isFilterAllowed("maxPrice", typeConfig);
    const showMinRating = isFilterAllowed("minRating", typeConfig);
    const showMinReviewsCount = isFilterAllowed("minReviewsCount", typeConfig);
    const showAmenities = isFilterAllowed("amenities", typeConfig);
    const showInstantBook = isFilterAllowed("instantBook", typeConfig);
    const showIsGuestFavorite = isFilterAllowed("isGuestFavorite", typeConfig);

    const hasAnyFilters = showBedrooms || showBathrooms || showGuests || showMinPrice || showMaxPrice || 
      showMinRating || showMinReviewsCount || showAmenities || showInstantBook || showIsGuestFavorite;

    if (!hasAnyFilters) {
      return (
        <div className="space-y-4">
          <p className="text-sm text-zinc-500 text-center py-8">
            No advanced filters available for this section type.
          </p>
        </div>
      );
    }

    return (
    <div className="space-y-4">
      {(showBedrooms || showBathrooms) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showBedrooms && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Bedrooms (min)</label>
              <input
                type="number"
                min={0}
                max={20}
                value={localQuery.bedrooms || ""}
                onChange={(e) => updateQuery({ bedrooms: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
          {showBathrooms && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Bathrooms (min)</label>
              <input
                type="number"
                min={0}
                max={20}
                value={localQuery.bathrooms || ""}
                onChange={(e) => updateQuery({ bathrooms: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
        </div>
      )}
      {showGuests && (
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Guests (min)</label>
          <input
            type="number"
            min={1}
            max={20}
            value={localQuery.guests || ""}
            onChange={(e) => updateQuery({ guests: e.target.value ? Number(e.target.value) : undefined })}
            placeholder="Any"
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
          />
        </div>
      )}
      {(showMinPrice || showMaxPrice) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showMinPrice && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Min Price (/night)</label>
              <input
                type="number"
                min={0}
                value={localQuery.minPrice || ""}
                onChange={(e) => updateQuery({ minPrice: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
          {showMaxPrice && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Max Price (/night)</label>
              <input
                type="number"
                min={0}
                value={localQuery.maxPrice || ""}
                onChange={(e) => updateQuery({ maxPrice: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
        </div>
      )}
      {(showMinRating || showMinReviewsCount) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showMinRating && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Min Rating</label>
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={localQuery.minRating || ""}
                onChange={(e) => updateQuery({ minRating: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
          {showMinReviewsCount && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Min Reviews Count</label>
              <input
                type="number"
                min={0}
                value={localQuery.minReviewsCount || ""}
                onChange={(e) => updateQuery({ minReviewsCount: e.target.value ? Number(e.target.value) : undefined })}
                placeholder="Any"
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
            </div>
          )}
        </div>
      )}
      {showAmenities && (
        <div>
          <label className="block text-xs font-medium text-zinc-700 mb-1">Amenities (All required)</label>
          <div className="flex flex-wrap gap-2">
            {[
              "wifi",
              "pool",
              "kitchen",
              "air_conditioning",
              "heating",
              "washer",
              "dryer",
              "tv",
              "parking",
              "gym",
              "spa",
              "breakfast",
              "pet_friendly",
              "smoking_allowed",
              "events_allowed",
            ].map((amenity) => (
              <label key={amenity} className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm cursor-pointer hover:bg-zinc-50">
                <input
                  type="checkbox"
                  checked={localQuery.amenities?.includes(amenity) || false}
                  onChange={(e) =>
                    updateQuery({
                      amenities: e.target.checked
                        ? [...(localQuery.amenities || []), amenity]
                        : (localQuery.amenities || []).filter((a) => a !== amenity),
                    })
                  }
                  className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                />
                <span className="capitalize">{amenity.replace(/_/g, " ")}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {(showInstantBook || showIsGuestFavorite) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {showInstantBook && (
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={localQuery.instantBook || false}
                onChange={(e) => updateQuery({ instantBook: e.target.checked })}
                className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              Instant Book only
            </label>
          )}
          {showIsGuestFavorite && (
            <label className="flex items-center gap-2 text-sm text-zinc-700">
              <input
                type="checkbox"
                checked={localQuery.isGuestFavorite || false}
                onChange={(e) => updateQuery({ isGuestFavorite: e.target.checked })}
                className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
              />
              Guest Favorite only
            </label>
          )}
        </div>
      )}
    </div>
  );
};

  const renderRuleBuilderTab = () => (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-zinc-50">
        <p className="text-xs text-zinc-600 mb-3">
          Build complex filter rules using AND/OR logic. Rules are applied in addition to the basic filters above.
        </p>
        <div className="space-y-2">
          {ruleBuilder.conditions.map((condition, index) => (
            <div key={index} className="flex gap-2 items-center">
              <select
                value={condition.field}
                onChange={(e) => {
                  const newConditions = [...ruleBuilder.conditions];
                  newConditions[index] = { ...newConditions[index], field: e.target.value };
                  setRuleBuilder({ ...ruleBuilder, conditions: newConditions });
                }}
                className="w-32 rounded-lg border border-zinc-200 px-2 py-1.5 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              >
                <option value="city">City</option>
                <option value="country">Country</option>
                <option value="category">Category</option>
                <option value="propertyType">Property Type</option>
                <option value="placeCategory">Place Category</option>
                <option value="amenities">Amenities</option>
                <option value="bedrooms">Bedrooms</option>
                <option value="bathrooms">Bathrooms</option>
                <option value="guests">Guests</option>
                <option value="price">Price</option>
                <option value="weekdayBasePrice">Weekday Base Price</option>
                <option value="rating">Rating</option>
                <option value="reviewsCount">Reviews Count</option>
                <option value="isFeatured">Is Featured</option>
                <option value="isGuestFavorite">Is Guest Favorite</option>
                <option value="instantBook">Instant Book</option>
              </select>
              <select
                value={condition.operator}
                onChange={(e) => {
                  const newConditions = [...ruleBuilder.conditions];
                  newConditions[index] = { ...newConditions[index], operator: e.target.value };
                  setRuleBuilder({ ...ruleBuilder, conditions: newConditions });
                }}
                className="w-40 rounded-lg border border-zinc-200 px-2 py-1.5 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              >
                <option value="EQUALS">Equals</option>
                <option value="NOT_EQUALS">Not Equals</option>
                <option value="CONTAINS">Contains</option>
                <option value="NOT_CONTAINS">Not Contains</option>
                <option value="IN">In List</option>
                <option value="NOT_IN">Not In List</option>
                <option value="GREATER_THAN">Greater Than</option>
                <option value="LESS_THAN">Less Than</option>
                <option value="GREATER_THAN_OR_EQUAL">Greater Than or Equal</option>
                <option value="LESS_THAN_OR_EQUAL">Less Than or Equal</option>
              </select>
              <input
                type="text"
                value={String(condition.value)}
                onChange={(e) => {
                  const newConditions = [...ruleBuilder.conditions];
                  newConditions[index] = { ...newConditions[index], value: e.target.value };
                  setRuleBuilder({ ...ruleBuilder, conditions: newConditions });
                }}
                placeholder="Value"
                className="flex-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-sm focus:border-zinc-900 focus:ring-zinc-200"
              />
              <button
                type="button"
                onClick={() => {
                  const newConditions = ruleBuilder.conditions.filter((_, i) => i !== index);
                  setRuleBuilder({ ...ruleBuilder, conditions: newConditions });
                }}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                aria-label="Remove condition"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setRuleBuilder({
                ...ruleBuilder,
                conditions: [
                  ...ruleBuilder.conditions,
                  { field: "city", operator: "EQUALS", value: "" },
                ],
              })
            }
            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            + Add Condition
          </button>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-zinc-700">
            <select
              value={ruleBuilder.operator}
              onChange={(e) => setRuleBuilder({ ...ruleBuilder, operator: e.target.value as "AND" | "OR" })}
              className="rounded-lg border border-zinc-200 px-2 py-1.5 text-sm focus:border-zinc-900 focus:ring-zinc-200"
            >
              <option value="AND">AND (all conditions must match)</option>
              <option value="OR">OR (any condition can match)</option>
            </select>
          </label>
          <span className="text-xs text-zinc-500">Group operator</span>
        </div>
      </div>
    </div>
  );

  const renderAudienceTab = () => (
    <div className="space-y-4">
      <div className="p-3 rounded-xl bg-zinc-50">
        <p className="text-xs text-zinc-600 mb-3">
          Control which visitors can see this section. Use location targeting for region-specific promotions.
        </p>
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={audience.allVisitors}
              onChange={(e) => setAudience({ ...audience, allVisitors: e.target.checked })}
              className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
            />
            All visitors (default)
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={audience.anonymousOnly}
              onChange={(e) => setAudience({ ...audience, anonymousOnly: e.target.checked, signedInOnly: false })}
              className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
            />
            Anonymous visitors only
          </label>
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={audience.signedInOnly}
              onChange={(e) => setAudience({ ...audience, signedInOnly: e.target.checked, anonymousOnly: false })}
              className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
            />
            Signed-in guests only
          </label>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CountrySelect
          value={audience.countries[0] || ""}
          onChange={(value) => setAudience({ ...audience, countries: value ? [value] : [] })}
          label="Target Country"
          placeholder="Search countries…"
        />
        <CitySelect
          value={audience.cities[0] || ""}
          onChange={(value) => setAudience({ ...audience, cities: value ? [value] : [] })}
          countryCode={audience.countries[0] || ""}
          label="Target City"
          placeholder="Search cities…"
        />
      </div>
      {audience.countries.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-zinc-600">
          <span>Targeting country:</span>
          <span className="font-medium">{audience.countries[0]}</span>
        </div>
      )}
      {audience.cities.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-zinc-600">
          <span>Targeting city:</span>
          <span className="font-medium">{audience.cities[0]}</span>
        </div>
      )}
    </div>
  );

  // Render the editor content (shared between mobile and desktop)
  const renderEditorContent = () => {
    if (editorLoading) {
      return (
        <div className="space-y-6 animate-pulse" aria-busy="true" aria-hidden="true">
          <ModalFieldSkeleton label type="input" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ModalFieldSkeleton label type="select" />
            <ModalFieldSkeleton label type="select" />
            <ModalFieldSkeleton label type="input" />
            <ModalFieldSkeleton label type="select" />
          </div>
          <ModalFieldSkeleton label type="textarea" />
          <PreviewListingsSkeleton count={4} />
        </div>
      );
    }
    return (
      <div className="space-y-6">
        {renderValidationError(validationErrors)}
        {activeTab === "basic" && renderBasicTab()}
        {activeTab === "selection" && renderSelectionTab()}
        {activeTab === "filters" && renderFiltersTab()}
        {activeTab === "advanced" && renderAdvancedFiltersTab()}
        {activeTab === "rules" && renderRuleBuilderTab()}
        {activeTab === "audience" && renderAudienceTab()}
        {activeTab === "preview" && renderPreviewTab()}
      </div>
    );
  };

  // Centered Modal - works on all screen sizes
  const modal = renderSectionEditorModal({
    isCreating,
    section,
    activeTab,
    setActiveTab,
    typeConfig,
    getTemplateName,
    getEnabledTabs,
    renderEditorContent,
    onClose,
    handleSave,
    hasUnsavedChanges,
    validationErrors,
  });

  return <>{modal}</>;
}

export function HomepageSectionsClient() {
  const searchParams = useSearchParams();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [configuration, setConfiguration] = useState<Configuration>(emptyConfiguration);
  const [publishedConfiguration, setPublishedConfiguration] = useState<Configuration | null>(null);
  const [revision, setRevision] = useState<number | null>(null);
  const [status, setStatus] = useState("UNCONFIGURED");
  const [loading, setLoading] = useState(true);
  const [countsLoading, setCountsLoading] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [creatingSection, setCreatingSection] = useState<boolean>(false);
  const [previewListings, setPreviewListings] = useState<PreviewListing[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewSectionId, setPreviewSectionId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishLoading, setPublishLoading] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  // Section matching counts from published resolver (same as homepage)
  const [sectionCounts, setSectionCounts] = useState<Record<string, number>>({});
  const [countryPreviews, setCountryPreviews] = useState<Record<string, CountryAwarePreview>>({});
  const [campaignPlacementAvailability, setCampaignPlacementAvailability] = useState<Record<string, CampaignPlacementAvailability>>({});
  const [campaignMetadata, setCampaignMetadata] = useState<Record<string, CampaignDisplayMetadata>>({});
  // Section type selector modal
  const [showTypeSelector, setShowTypeSelector] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<SectionTemplateId | null>(null);
  const [pendingCampaignId, setPendingCampaignId] = useState<string | null>(null);
  const consumedCampaignIntent = useRef<string | null>(null);
  const configurationErrors = useMemo(
    () => configuration.sections.flatMap((section) => getSectionValidationErrors(section)),
    [configuration],
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/v1/admin/cms/sections");
      if (!response.ok) throw new Error("Unable to load homepage sections.");
      const data = (await response.json()).data;
      setTemplates(data.templates || []);
      setConfiguration(normalize(data.homepage.draftConfiguration || emptyConfiguration));
      const publishedConfig = data.homepage.publishedConfiguration ? normalize(data.homepage.publishedConfiguration) : null;
      setPublishedConfiguration(publishedConfig);
      setRevision(data.homepage.revisionNumber ?? data.homepage.draftRevisionNumber);
      setStatus(data.homepage.status || "UNCONFIGURED");
      setCampaignPlacementAvailability(data.homepage.campaignPlacementAvailability || {});
      setCampaignMetadata(data.homepage.campaignMetadata || {});

      // Fetch section counts for published configuration using same resolver as homepage
      if (publishedConfig) {
        setCountsLoading(true);
        try {
          const countsResponse = await fetch("/api/v1/admin/cms/sections/counts");
          if (countsResponse.ok) {
            const countsData = await countsResponse.json();
            setSectionCounts(countsData.data?.counts || {});
            setCountryPreviews(countsData.data?.previews || {});
          }
        } catch (countsError) {
          console.warn("[cms-sections] Failed to fetch section counts:", countsError);
        } finally {
          setCountsLoading(false);
        }
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to load homepage sections.", { title: "Error" });
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const task = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(task);
  }, [refresh]);
  useEffect(() => {
    const campaignId = searchParams.get("campaignId")?.trim();
    if (!campaignId || !templates.length || consumedCampaignIntent.current === campaignId) return;
    consumedCampaignIntent.current = campaignId;
    setPendingCampaignId(campaignId);
    const requested = searchParams.get("presentation");
    const initial = requested && isCampaignPresentationTemplate(requested)
      ? requested
      : "CAMPAIGN_HERO";
    if (configuration.sections.some((section) => section.campaignId === campaignId && section.templateId === initial)) {
      toast.error("This campaign already has a placement using the selected presentation style.", { title: "Error" });
      return;
    }
    setSelectedTemplateId(initial);
    setShowTypeSelector(true);
  }, [searchParams, templates.length, configuration.sections]);

  const update = useCallback((updater: (current: Configuration) => Configuration) => {
    setConfiguration((current) => normalize(updater(current)));
  }, []);
  const updateSection = useCallback((id: string, updater: (section: Section) => Section) =>
    update((current) => ({ ...current, sections: current.sections.map((section) => section.id === id ? updater(section) : section) })),
  [update]);

  const handlePreview = useCallback(async (section: Section, query: PropertyQuery) => {
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const payload = {
        templateId: section.templateId,
        city: query.city,
        country: query.country,
        category: query.category,
        featuredOnly: query.featuredOnly,
        limit: Math.min(query.limit, 20),
        sortBy: query.sortBy,
        manualListingIds: query.manualListingIds,
        selectionMethod: query.selectionMethod,
        // Advanced filters
        amenities: query.amenities,
        bedrooms: query.bedrooms,
        bathrooms: query.bathrooms,
        guests: query.guests,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        minRating: query.minRating,
        minReviewsCount: query.minReviewsCount,
        instantBook: query.instantBook,
        isGuestFavorite: query.isGuestFavorite,
        rules: query.rules,
      };
      const isCampaign = isCampaignPresentationTemplate(section.templateId);
      const res = await fetch(isCampaign ? "/api/v1/admin/cms/sections/campaign-preview" : "/api/v1/admin/cms/sections/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isCampaign
          ? { campaignId: section.campaignId, maxProperties: section.maxProperties }
          : payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || json.error || "Preview failed");
      setPreviewListings(isCampaign ? (json.data?.properties || []) : (json.data || json || []));
    } catch (cause) {
      setPreviewError(cause instanceof Error ? cause.message : "Preview failed");
      setPreviewListings([]);
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  const handleEdit = useCallback((section: Section) => {
    setEditingSection(section);
    setCreatingSection(false);
    setPreviewListings([]);
    setPreviewError(null);
    setPreviewSectionId(null);
  }, []);

  const handleCreateSection = useCallback(() => {
    setShowTypeSelector(true);
    setSelectedTemplateId(null);
  }, []);

  const handleTypeSelect = useCallback((templateId: SectionTemplateId) => {
    setSelectedTemplateId(templateId);
  }, []);

  const handleConfirmTypeSelection = useCallback(() => {
    if (!selectedTemplateId) return;
    setShowTypeSelector(false);
    setCreatingSection(true);
    const newSec = newSection(configuration.sections.length, selectedTemplateId);
    // Apply template-specific defaults
    const template = templates.find((t) => t.id === selectedTemplateId);
    const defaultQuery = template?.defaultConfig?.propertyQuery as Partial<PropertyQuery> | undefined;
    const isCampaign = isCampaignPresentationTemplate(selectedTemplateId);
    const isMarketing = isMarketingSectionTemplate(selectedTemplateId);
    setEditingSection({
      ...newSec,
      templateId: selectedTemplateId,
      sectionKey: `${selectedTemplateId.toLowerCase()}-${Date.now()}`,
      propertyQuery: isCampaign || isMarketing
        ? undefined
        : {
            ...(newSec.propertyQuery ?? defaultPropertyQuery(selectedTemplateId)),
            ...defaultQuery,
          },
      ...(isMarketing ? {
        title: "",
        marketingConfig: createDefaultMarketingConfig(selectedTemplateId),
      } : {}),
      ...(pendingCampaignId ? {
        campaignId: pendingCampaignId,
        maxProperties: selectedTemplateId === "CAMPAIGN_PROPERTY_CAROUSEL" || selectedTemplateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL" ? 12 : undefined,
      } : {}),
    });
    setPreviewListings([]);
    setPreviewError(null);
    setPreviewSectionId(null);
    setSelectedTemplateId(null);
    setPendingCampaignId(null);
  }, [selectedTemplateId, configuration.sections.length, templates, pendingCampaignId]);

  const handleCancelTypeSelection = useCallback(() => {
    setShowTypeSelector(false);
    setSelectedTemplateId(null);
    setPendingCampaignId(null);
  }, []);

  const handleSaveSection = useCallback((updates: Partial<Section>) => {
    if (!editingSection) return;
    updateSection(editingSection.id, (current) => ({ ...current, ...updates }));
    setEditingSection(null);
    setCreatingSection(false);
  }, [editingSection, updateSection]);

  const hasUnsavedEditorChanges = useCallback(() => {
    if (!editingSection) return false;
    if (isMarketingSectionTemplate(editingSection.templateId)) return false;
    const section = editingSection as any;
    const hasPropertyQueryChanges = !isCampaignPresentationTemplate(editingSection.templateId) && (
      JSON.stringify(section._localQuery) !== JSON.stringify(section.propertyQuery) ||
      JSON.stringify(section._ruleBuilder) !== JSON.stringify(section.propertyQuery?.rules) ||
      JSON.stringify(section._audience) !== JSON.stringify(section.propertyQuery?.audience)
    );
    return (
      section._localTitle !== section.title ||
      section._localSubtitle !== section.subtitle ||
      section._localDescription !== section.description ||
      section._localVisible !== section.isVisible ||
      hasPropertyQueryChanges
    );
  }, [editingSection]);

  const flushEditorChanges = useCallback(() => {
    if (editingSection && !isMarketingSectionTemplate(editingSection.templateId) && hasUnsavedEditorChanges()) {
      handleSaveSection({
        title: (editingSection as any)._localTitle ?? editingSection.title,
        subtitle: (editingSection as any)._localSubtitle ?? editingSection.subtitle,
        description: (editingSection as any)._localDescription ?? editingSection.description,
        isVisible: (editingSection as any)._localVisible ?? editingSection.isVisible,
        ...(!isCampaignPresentationTemplate(editingSection.templateId) && {
          propertyQuery: {
            ...((editingSection as any)._localQuery ?? editingSection.propertyQuery ?? defaultPropertyQuery(editingSection.templateId)),
            rules: (editingSection as any)._ruleBuilder ?? editingSection.propertyQuery?.rules,
            audience: (editingSection as any)._audience ?? editingSection.propertyQuery?.audience,
          },
        }),
      } as Partial<Section>);
    }
  }, [editingSection, handleSaveSection, hasUnsavedEditorChanges]);

  const persist = useCallback(async (publish = false) => {
    if (publish) {
      setPublishLoading(true);
    } else {
      setSaving(true);
    }
    try {
      flushEditorChanges();
      const response = await fetch(`/api/v1/admin/cms/sections${publish ? "/publish" : ""}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configuration, expectedRevisionNumber: revision ?? undefined, changeSummary: publish ? "Published homepage section changes" : "Saved homepage section draft" }),
      });
      const payload = await response.json().catch(() => ({}));
      const validationMessage = payload?.error?.details?.map((detail: { message?: string }) => detail.message).filter(Boolean).join(" ");
      if (!response.ok) throw new Error(validationMessage || payload?.error?.message || payload?.error || "Unable to save homepage sections.");
      const state = payload.data || payload;
      setConfiguration(normalize(state.draftConfiguration || emptyConfiguration));
      setPublishedConfiguration(state.publishedConfiguration ? normalize(state.publishedConfiguration) : null);
      setRevision(state.revisionNumber ?? state.draftRevisionNumber);
      setStatus(state.status);
      setCampaignPlacementAvailability(state.campaignPlacementAvailability || {});
      setCampaignMetadata(state.campaignMetadata || {});
      
      // Show cache clearing state
      setClearingCache(true);
      
      // Wait for cache invalidation to propagate before showing success
      const cacheClearDelay = publish ? 1500 : 500;
      await new Promise(resolve => setTimeout(resolve, cacheClearDelay));
      
      setClearingCache(false);
      
      const message = publish ? "Homepage sections published successfully. Changes are now live on the homepage." : "Draft saved successfully. Changes will appear on the homepage after publishing.";
      toast.success(message, { title: "Success", duration: 5000 });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to save homepage sections.";
      toast.error(message, { title: "Error", duration: 8000 });
    } finally {
      setSaving(false);
      setPublishLoading(false);
      setClearingCache(false);
    }
  }, [configuration, revision, flushEditorChanges]);

  const unpublish = useCallback(async () => {
    setSaving(true);
    try {
      const response = await fetch("/api/v1/admin/cms/sections/unpublish", { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message || payload?.error || "Unable to unpublish homepage sections.");
      const state = payload.data || payload;
      setPublishedConfiguration(state.publishedConfiguration ? normalize(state.publishedConfiguration) : null);
      setStatus(state.status);
      setCampaignPlacementAvailability(state.campaignPlacementAvailability || {});
      setCampaignMetadata(state.campaignMetadata || {});
      
      // Show cache clearing state
      setClearingCache(true);
      
      // Wait for cache invalidation to propagate before showing success
      await new Promise(resolve => setTimeout(resolve, 500));
      
      setClearingCache(false);
      
      const message = "Homepage section configuration unpublished. Draft changes are preserved.";
      toast.success(message, { title: "Success", duration: 5000 });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to unpublish homepage sections.";
      toast.error(message, { title: "Error", duration: 8000 });
    } finally {
      setSaving(false);
      setClearingCache(false);
    }
  }, []);

  const handleAddSection = useCallback((newSectionData: Section) => {
    update((current) => ({ sections: [...current.sections, newSectionData] }));
    setCreatingSection(false);
    setEditingSection(null);
  }, [update]);

  const handleDuplicateSection = useCallback((section: Section) => {
    const duplicated = newSection(configuration.sections.length, section.templateId);
    const displayLabel = resolveHomepageSectionDisplayName(section, campaignMetadata).displayName;
    const clonedMarketingConfig =
      isMarketingSectionTemplate(section.templateId) && section.marketingConfig
        ? {
            ...JSON.parse(JSON.stringify(section.marketingConfig)),
            internalName: section.marketingConfig.internalName
              ? `${section.marketingConfig.internalName} (Copy)`
              : `${displayLabel} (Copy)`,
          }
        : undefined;
    const newSectionData: Section = {
      ...section,
      ...duplicated,
      id: duplicated.id,
      sectionKey: `${section.sectionKey}-copy-${Date.now()}`,
      title: `${displayLabel} (Copy)`,
      ...(clonedMarketingConfig ? { marketingConfig: clonedMarketingConfig, propertyQuery: undefined } : {}),
      displayOrder: configuration.sections.length,
    };
    update((current) => ({ sections: [...current.sections, newSectionData] }));
  }, [configuration.sections.length, campaignMetadata, update]);

  const handleCloseEditor = useCallback(() => {
    setEditingSection(null);
    setCreatingSection(false);
    setPreviewListings([]);
    setPreviewError(null);
    setPreviewSectionId(null);
  }, []);

  const reorder = useCallback((from: number, to: number) => {
    update((current) => {
      const rows = current.sections.slice();
      const [moved] = rows.splice(from, 1);
      rows.splice(to, 0, moved);
      return { sections: rows };
    });
  }, [update]);

  const propertyTemplate = useMemo(() => templates.find((template) => template.id === "LISTING_CARD_CAROUSEL"), [templates]);
  const publishedSectionIds = useMemo(
    () => new Set((publishedConfiguration?.sections || []).flatMap((s) => [s.id, s.sectionKey])),
    [publishedConfiguration],
  );

  if (loading) return <AdminPageSkeleton />;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium tracking-tight text-zinc-900">Homepage Property Sections</h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-500">
            Manage published property rows with live preview. Drag to reorder sections on the homepage.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/" target="_blank" rel="noreferrer" className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
            View Homepage
          </a>
          <button
            type="button"
            onClick={() => void persist(false)}
            disabled={saving || publishLoading || configurationErrors.length > 0}
            title={configurationErrors[0] || "Fix validation errors before saving"}
            className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 flex items-center gap-1.5"
          >
            {saving && !clearingCache && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
            {clearingCache && (
              <svg className="animate-spin h-4 w-4 text-amber-600" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
            {clearingCache ? "Clearing cache…" : "Save Draft"}
          </button>
          <button
            type="button"
            onClick={() => void persist(true)}
            disabled={saving || publishLoading || configurationErrors.length > 0}
            title={configurationErrors[0] || "Fix validation errors before publishing"}
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 flex items-center gap-1.5"
          >
            {publishLoading && !clearingCache && (
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
            {clearingCache && (
              <svg className="animate-spin h-4 w-4 text-amber-600" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
            {clearingCache ? "Clearing cache…" : publishLoading ? "Publishing…" : status === "PUBLISHED" ? "Publish Changes" : "Publish"}
          </button>
          {status === "PUBLISHED" && (
            <button
              type="button"
              onClick={() => void unpublish()}
              disabled={saving || publishLoading}
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 disabled:opacity-50 flex items-center gap-1.5"
            >
              {clearingCache && (
                <svg className="animate-spin h-4 w-4 text-amber-600" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              )}
              {clearingCache ? "Clearing cache…" : "Unpublish"}
            </button>
          )}
        </div>
      </header>

      {configurationErrors.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 animate-in slide-in-from-top-2 duration-200">
          <p className="font-medium flex items-center gap-2">
            <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>
            Fix incomplete sections before saving or publishing
          </p>
          <ul className="mt-2 list-disc pl-5 text-xs space-y-1">
            {configurationErrors.map((message) => <li key={message}>{message}</li>)}
          </ul>
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white shadow-xs">
        <div className="p-5 border-b border-zinc-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-medium text-zinc-900">Configured Sections</h2>
              <p className="mt-1 text-xs text-zinc-500">
                Drag rows to control published homepage order. Hidden rows remain in draft.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCreateSection}
              disabled={!propertyTemplate}
              className="rounded-xl bg-zinc-900 px-3 py-2 text-xs font-medium text-white disabled:opacity-50 cursor-pointer"
            >
              Add Section
            </button>
          </div>
        </div>
        <div className="divide-y divide-zinc-200">
          {!configuration.sections.length && (
            <div className="p-8 text-center">
              <p className="text-sm text-zinc-500">No managed sections yet.</p>
              <p className="mt-1 text-xs text-zinc-400">Click &ldquo;Add Section&rdquo; to create your first section.</p>
            </div>
          )}
          {configuration.sections.map((section, index) => (
            <SectionRow
              key={section.id}
              section={section}
              index={index}
              totalCount={configuration.sections.length}
              onEdit={() => handleEdit(section)}
              onToggleVisibility={() => updateSection(section.id, (s) => ({ ...s, isVisible: !s.isVisible }))}
              onRemove={() => update((current) => ({ sections: current.sections.filter((row) => row.id !== section.id) }))}
              onDuplicate={() => handleDuplicateSection(section)}
              onReorder={reorder}
              draggedId={draggedId}
              setDraggedId={setDraggedId}
              validationErrors={getSectionValidationErrors(section)}
              matchingCount={sectionCounts[section.id] ?? sectionCounts[section.sectionKey] ?? 0}
              countryPreview={countryPreviews[section.id] || countryPreviews[section.sectionKey]}
              countsLoading={countsLoading}
              campaignAvailability={campaignPlacementAvailability[section.id] || campaignPlacementAvailability[section.sectionKey]}
              campaignMetadata={campaignMetadata}
              isInPublishedRevision={publishedSectionIds.has(section.id) || publishedSectionIds.has(section.sectionKey)}
            />
          ))}
        </div>
      </section>

      {publishedConfiguration && (
        <p className="text-xs text-zinc-500">
          Live revision contains {publishedConfiguration.sections.length} managed section(s). Draft revision {revision ?? "—"} is shown above.
        </p>
      )}

      {(editingSection || creatingSection) && (
        editingSection && isMarketingSectionTemplate(editingSection.templateId) ? (
          <MarketingSectionModal
            section={editingSection}
            isCreating={creatingSection}
            onClose={handleCloseEditor}
            onSave={handleSaveSection}
            onAdd={handleAddSection}
          />
        ) : (
          <SectionEditorPanel
            section={editingSection || newSection(configuration.sections.length)}
            onClose={handleCloseEditor}
            onSave={handleSaveSection}
            onAdd={handleAddSection}
            onPreview={handlePreview}
            previewListings={previewListings}
            previewLoading={previewLoading}
            previewError={previewError}
            allSections={configuration.sections}
            isCreating={creatingSection}
            campaignMetadata={campaignMetadata}
          />
        )
      )}

      {/* Section Type Selector Modal */}
      {showTypeSelector && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="type-selector-title">
          <div className="fixed inset-0 bg-black/50" onClick={handleCancelTypeSelection} aria-hidden="true" />
          <div className="relative flex w-full max-w-3xl max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
            <header className="flex flex-none items-center justify-between border-b border-zinc-200 px-6 py-4">
              <h2 id="type-selector-title" className="text-lg font-medium text-zinc-900">{pendingCampaignId ? "Choose Campaign Presentation" : "Choose Section Type"}</h2>
              <button type="button" onClick={handleCancelTypeSelection} className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100" aria-label="Close">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 space-y-6">
              <p className="text-sm text-zinc-500">
                {pendingCampaignId
                  ? "Choose how the selected campaign should appear. Campaign content, audience, schedule and property rules are inherited."
                  : "Choose a property collection row or dynamic marketing section for your homepage layout."}
              </p>

              {(pendingCampaignId
                ? [
                    {
                      heading: "Campaign Sections",
                      items: templates.filter((t) => isCampaignPresentationTemplate(t.id)),
                      campaignHintOnly: false,
                    },
                  ]
                : [
                    {
                      heading: "Property Sections",
                      items: templates.filter((t) => t.supportsPropertyQuery && !isCampaignPresentationTemplate(t.id)),
                      campaignHintOnly: false,
                    },
                    {
                      heading: "Marketing Sections",
                      items: templates.filter((t) => isMarketingSectionTemplate(t.id)),
                      campaignHintOnly: false,
                    },
                    {
                      heading: "Campaign Sections",
                      items: templates.filter((t) => isCampaignPresentationTemplate(t.id)),
                      campaignHintOnly: true,
                    },
                  ]
              ).map((group) => (
                <div key={group.heading} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-600">{group.heading}</h3>
                    {group.campaignHintOnly && (
                      <span className="text-[11px] text-zinc-500">Attach from Promotions &amp; Campaigns</span>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {group.items.map((template) => {
                      const isSystem = template.id === "RECOMMENDED_FOR_YOU" || template.id === "RECENTLY_VIEWED" || template.id === "POPULAR_NEAR_YOU";
                      const isUnavailable = template.isAvailable === false || group.campaignHintOnly;
                      const rowTypeInfo = ROW_TYPE_LABELS[template.id] || { label: template.name, color: "bg-zinc-100 text-zinc-800", icon: "📦" };
                      return (
                        <button
                          key={template.id}
                          type="button"
                          onClick={() => handleTypeSelect(template.id as SectionTemplateId)}
                          disabled={isSystem || isUnavailable}
                          className={`relative min-w-0 p-4 rounded-xl border-2 transition-all text-left ${
                            selectedTemplateId === template.id
                              ? "border-amber-500 bg-amber-50"
                              : "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50"
                          } ${(isSystem || isUnavailable) ? "opacity-55 cursor-not-allowed" : "cursor-pointer"}`}
                        >
                          <div className="mb-2 flex items-start gap-2">
                            <span className="flex-none text-2xl">{rowTypeInfo.icon}</span>
                            <span className="min-w-0 break-words font-medium leading-tight text-zinc-900">{template.name}</span>
                          </div>
                          <p className="line-clamp-2 break-words text-xs text-zinc-500">
                            {template.isAvailable === false
                              ? template.unavailableReason
                              : group.campaignHintOnly
                              ? "Added from Manage Homepage Placement in Promotions & Campaigns."
                              : template.description}
                          </p>
                          {isSystem && (
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-600">
                              System
                            </span>
                          )}
                          {group.campaignHintOnly && (
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700">
                              Campaigns
                            </span>
                          )}
                          {template.isAvailable === false && !group.campaignHintOnly && (
                            <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 text-zinc-600">
                              Unavailable
                            </span>
                          )}
                          {selectedTemplateId === template.id && (
                            <div className="absolute inset-0 border-amber-500" aria-hidden="true">
                              <svg className="absolute bottom-2 right-2 w-5 h-5 text-amber-500" fill="currentColor" viewBox="0 0 24 24"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z"/></svg>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-none justify-end gap-3 border-t border-zinc-200 bg-white px-6 py-4">
              <button type="button" onClick={handleCancelTypeSelection} className="px-4 py-2 rounded-lg border border-zinc-300 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmTypeSelection}
                disabled={!selectedTemplateId}
                className="px-4 py-2 rounded-lg bg-zinc-900 text-white text-sm font-medium disabled:opacity-50"
              >
                Create Section
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
