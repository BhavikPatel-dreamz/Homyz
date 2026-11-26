import { z } from "zod";
import {
  MARKETING_SECTION_META,
  MarketingConfigSchema,
  getMarketingSectionValidationErrors,
  isMarketingSectionTemplate,
  type MarketingSectionTemplateId,
} from "@/lib/cms/marketing-sections";

// ─────────────────────────────────────────────────────────────────────────────
// Homepage Section Registry & Template Contracts (Phase 3 Foundation)
// ─────────────────────────────────────────────────────────────────────────────

export type SectionTemplateId =
  | "HERO_SEARCH_BANNER"
  | "CITY_GRID_CAROUSEL"
  | "LISTING_CARD_CAROUSEL"
  | "PROMOTIONAL_SPLIT_BANNER"
  | "FAQ_ACCORDION_SECTION"
  // Advanced property row types
  | "FEATURED_PROPERTIES"
  | "LUXURY_PREMIUM_STAYS"
  | "BUDGET_FRIENDLY_PROPERTIES"
  | "NEWLY_PUBLISHED_STAYS"
  | "CATEGORY_BASED_STAYS"
  | "AMENITY_BASED_STAYS"
  | "DESTINATION_SPECIFIC_PROPERTIES"
  | "SEASONAL_PROMOTIONAL_COLLECTIONS"
  | "RECOMMENDED_FOR_YOU"
  | "RECENTLY_VIEWED"
  | "POPULAR_NEAR_YOU"
  | "TRENDING_PROPERTIES"
  | "TOP_RATED_STAYS"
  | "NEARBY_PROPERTIES"
  // Discovery row types (previously hardcoded)
  | "GUEST_FAVOURITES"
  | "POPULAR_HOMES"
  | "LUXURY_VILLAS"
  | "TOP_RATED_5_STAR_STAYS"
  | "CITY_APARTMENTS"
  | "COZY_CABINS"
  | "FAMILY_FRIENDLY_HOMES"
  | "RECOMMENDED_STAYS"
  | "SUPERHOST_STAYS"
  | "GREAT_VALUE_STAYS"
  | "TRENDING_STAYS"
  // Country-aware discovery row types
  | "NEARBY_DESTINATIONS"
  | "MOST_BOOKED_CITIES"
  | "TOURIST_DESTINATIONS"
  | "POPULAR_HOMES_IN_COUNTRY"
  | "NEWLY_ADDED_IN_COUNTRY"
  | "RECOMMENDED_IN_COUNTRY"
  // Campaign presentation types
  | "CAMPAIGN_HERO"
  | "CAMPAIGN_PROPERTY_CAROUSEL"
  | "CAMPAIGN_DESTINATION_SPOTLIGHT"
  | "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL"
  // Dynamic Marketing section types
  | "MARKETING_BANNER"
  | "MARKETING_IMAGE_TEXT"
  | "MARKETING_FEATURES_BENEFITS"
  | "MARKETING_APP_DOWNLOAD"
  | "MARKETING_LOYALTY_REFERRAL"
  | "MARKETING_TESTIMONIALS";

export type CampaignSectionTemplateId = Extract<SectionTemplateId, `CAMPAIGN_${string}`>;

export const CAMPAIGN_PRESENTATION_TYPES = [
  "CAMPAIGN_HERO",
  "CAMPAIGN_PROPERTY_CAROUSEL",
  "CAMPAIGN_DESTINATION_SPOTLIGHT",
  "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL",
] as const;

export function isCampaignPresentationTemplate(templateId: string): templateId is CampaignSectionTemplateId {
  return (CAMPAIGN_PRESENTATION_TYPES as readonly string[]).includes(templateId);
}

export const PropertySelectionMethodSchema = z.enum(["AUTOMATIC", "MANUAL", "HYBRID"]);
export type PropertySelectionMethod = z.infer<typeof PropertySelectionMethodSchema>;

export const RuleOperatorSchema = z.enum(["EQUALS", "NOT_EQUALS", "CONTAINS", "NOT_CONTAINS", "IN", "NOT_IN", "GREATER_THAN", "LESS_THAN", "GREATER_THAN_OR_EQUAL", "LESS_THAN_OR_EQUAL"]);
export type RuleOperator = z.infer<typeof RuleOperatorSchema>;

export const RuleFieldSchema = z.enum([
  "city",
  "country",
  "category",
  "propertyType",
  "placeCategory",
  "amenities",
  "bedrooms",
  "bathrooms",
  "guests",
  "price",
  "weekdayBasePrice",
  "rating",
  "reviewsCount",
  "isFeatured",
  "isGuestFavorite",
  "instantBook",
]);
export type RuleField = z.infer<typeof RuleFieldSchema>;

export const RuleConditionSchema = z.object({
  field: RuleFieldSchema,
  operator: RuleOperatorSchema,
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.array(z.number())]),
});
export type RuleCondition = z.infer<typeof RuleConditionSchema>;

export interface RuleGroup {
  operator: "AND" | "OR";
  conditions: RuleCondition[];
  groups?: RuleGroup[];
}

export const RuleGroupSchema: z.ZodType<RuleGroup> = z.object({
  operator: z.enum(["AND", "OR"]),
  conditions: z.array(RuleConditionSchema),
  groups: z.array(z.lazy(() => RuleGroupSchema)).optional(),
});

export const AudienceTargetingSchema = z.object({
  allVisitors: z.boolean().default(true),
  anonymousOnly: z.boolean().default(false),
  signedInOnly: z.boolean().default(false),
  countries: z.array(z.string()).default([]),
  cities: z.array(z.string()).default([]),
});
export type AudienceTargeting = z.infer<typeof AudienceTargetingSchema>;

export interface SectionTemplateDefinition {
  id: SectionTemplateId;
  name: string;
  description: string;
  category: "HERO" | "DESTINATIONS" | "LISTINGS" | "MARKETING" | "SUPPORT" | "PERSONALIZED" | "DISCOVERY";
  supportsPropertyQuery: boolean;
  supportsMedia: boolean;
  supportsCta: boolean;
  defaultConfig: Record<string, unknown>;
  isSystemManaged?: boolean;
  singleton?: boolean;
  /** False when the required public resolver data is not available yet. */
  isAvailable?: boolean;
  unavailableReason?: string;
  // Type-specific configuration
  typeConfig?: SectionTypeConfig;
}

export interface SectionTypeConfig {
  // Selection methods supported by this type
  allowedSelectionMethods: PropertySelectionMethod[];
  // Default selection method
  defaultSelectionMethod: PropertySelectionMethod;
  // Tabs to show in the editor
  enabledTabs: SectionEditorTab[];
  // Required fields for validation
  requiredFields: RequiredField[];
  // Filters allowed for this type
  allowedFilters: FilterField[];
  // Default filters applied by this type
  defaultFilters: Record<string, unknown>;
  // Whether this type requires a location
  requiresLocation: boolean;
  // Whether this type supports manual pinning
  supportsManualPinning: boolean;
  // Whether this type supports hybrid mode
  supportsHybrid: boolean;
  // Custom resolver name
  resolver: SectionResolverType;
  // Validation rules
  validationRules?: ValidationRule[];
}

export type SectionEditorTab = 
  | "basic" 
  | "selection" 
  | "filters" 
  | "advanced" 
  | "rules" 
  | "audience" 
  | "preview";

export type RequiredField = 
  | "city" 
  | "country" 
  | "category" 
  | "amenities" 
  | "minPrice" 
  | "maxPrice" 
  | "minRating" 
  | "minReviewsCount" 
  | "selectionMethod";

export type FilterField = 
  | "city" 
  | "country" 
  | "category" 
  | "propertyType" 
  | "amenities" 
  | "bedrooms" 
  | "bathrooms" 
  | "guests" 
  | "minPrice" 
  | "maxPrice" 
  | "minRating" 
  | "minReviewsCount" 
  | "instantBook" 
  | "isGuestFavorite" 
  | "featuredOnly" 
  | "sortBy" 
  | "limit" 
  | "selectionMethod" 
  | "manualListingIds" 
  | "rules"
  | "maxDistanceKm"
  | "minListingCount"
  | "maxDestinations"
  | "minBookingCount"
  | "bookingWindowDays"
  | "onlyVerified";

export type SectionResolverType = 
  | "generic" 
  | "featured" 
  | "luxury" 
  | "budget" 
  | "newly_published" 
  | "category" 
  | "amenity" 
  | "destination" 
  | "seasonal" 
  | "trending" 
  | "top_rated" 
  | "nearby" 
  | "personalized_recommended" 
  | "personalized_recently_viewed" 
  | "personalized_popular_near_you" 
  | "system_managed"
  | "hero"
  | "city_grid"
  | "promotional_banner"
  | "faq"
  | "guest_favourites"
  | "popular_homes"
  | "luxury_villas"
  | "top_rated_5_star"
  | "city_apartments"
  | "cozy_cabins"
  | "family_friendly_homes"
  | "recommended_stays"
  | "superhost_stays"
  | "great_value_stays"
  | "trending_stays"
  | "nearby_destinations"
  | "most_booked_cities"
  | "tourist_destinations"
  | "popular_homes_in_country"
  | "newly_added_in_country"
  | "recommended_in_country";

export interface ValidationRule {
  field: string;
  rule: "required" | "min" | "max" | "minLength" | "pattern";
  value?: number | string;
  message: string;
}

export const PropertyQueryConfigSchema = z.object({
  city: z.string().optional(),
  country: z.string().optional(),
  category: z.string().optional(),
  featuredOnly: z.boolean().default(false),
  manualListingIds: z.array(z.string()).default([]),
  selectionMethod: PropertySelectionMethodSchema.default("AUTOMATIC"),
  limit: z.number().int().min(1).max(50).default(12),
  sortBy: z.enum(["POPULARITY", "NEWEST", "RATING", "PRICE_ASC", "PRICE_DESC"]).default("POPULARITY"),
  activeOnly: z.boolean().default(true),
  // Advanced filters
  amenities: z.array(z.string()).default([]),
  bedrooms: z.number().int().min(0).max(20).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  guests: z.number().int().min(1).max(20).optional(),
  minPrice: z.number().int().min(0).optional(),
  maxPrice: z.number().int().min(0).optional(),
  minRating: z.number().min(0).max(5).optional(),
  minReviewsCount: z.number().int().min(0).optional(),
  instantBook: z.boolean().default(false),
  isGuestFavorite: z.boolean().default(false),
  // Rule builder
  rules: RuleGroupSchema.optional(),
  // Audience targeting
  audience: AudienceTargetingSchema.optional(),
  // Scheduling
  scheduledAt: z.string().datetime().optional(),
  scheduledUntil: z.string().datetime().optional(),
});

export const SectionConfigSchema = z.object({
  id: z.string().min(1).optional(),
  templateId: z.enum([
    "HERO_SEARCH_BANNER",
    "CITY_GRID_CAROUSEL",
    "LISTING_CARD_CAROUSEL",
    "PROMOTIONAL_SPLIT_BANNER",
    "FAQ_ACCORDION_SECTION",
    // Advanced property row types
    "FEATURED_PROPERTIES",
    "LUXURY_PREMIUM_STAYS",
    "BUDGET_FRIENDLY_PROPERTIES",
    "NEWLY_PUBLISHED_STAYS",
    "CATEGORY_BASED_STAYS",
    "AMENITY_BASED_STAYS",
    "DESTINATION_SPECIFIC_PROPERTIES",
    "SEASONAL_PROMOTIONAL_COLLECTIONS",
    "RECOMMENDED_FOR_YOU",
    "RECENTLY_VIEWED",
    "POPULAR_NEAR_YOU",
    "TRENDING_PROPERTIES",
    "TOP_RATED_STAYS",
    "NEARBY_PROPERTIES",
    // Discovery row types
    "GUEST_FAVOURITES",
    "POPULAR_HOMES",
    "LUXURY_VILLAS",
    "TOP_RATED_5_STAR_STAYS",
    "CITY_APARTMENTS",
    "COZY_CABINS",
    "FAMILY_FRIENDLY_HOMES",
    "RECOMMENDED_STAYS",
    "SUPERHOST_STAYS",
    "GREAT_VALUE_STAYS",
    "TRENDING_STAYS",
    // Country-aware discovery row types
    "NEARBY_DESTINATIONS",
    "MOST_BOOKED_CITIES",
    "TOURIST_DESTINATIONS",
    "POPULAR_HOMES_IN_COUNTRY",
    "NEWLY_ADDED_IN_COUNTRY",
    "RECOMMENDED_IN_COUNTRY",
    // Campaign property row types
    "CAMPAIGN_HERO",
    "CAMPAIGN_PROPERTY_CAROUSEL",
    "CAMPAIGN_DESTINATION_SPOTLIGHT",
    "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL",
    // Dynamic Marketing section types
    "MARKETING_BANNER",
    "MARKETING_IMAGE_TEXT",
    "MARKETING_FEATURES_BENEFITS",
    "MARKETING_APP_DOWNLOAD",
    "MARKETING_LOYALTY_REFERRAL",
    "MARKETING_TESTIMONIALS",
  ]),
  sectionKey: z.string().min(1),
  title: z.string().max(100).optional(),
  subtitle: z.string().max(250).optional(),
  description: z.string().max(500).optional(),
  displayOrder: z.number().int().default(0),
  isVisible: z.boolean().default(true),
  placement: z.literal("HOMEPAGE_PROPERTY_ROWS").default("HOMEPAGE_PROPERTY_ROWS"),
  /** Campaign placements inherit selection, audience and offer settings from this campaign. */
  campaignId: z.string().min(1).optional(),
  /** A campaign placement may narrow, but never expand, the campaign collection. */
  maxProperties: z.number().int().min(1).max(50).optional(),
  /** Dynamic marketing section content, appearance, layout, CTA and optional schedule. */
  marketingConfig: MarketingConfigSchema.optional(),
  propertyQuery: PropertyQueryConfigSchema.optional(),
  desktopColumns: z.number().int().min(1).max(6).default(4),
  mobileScrollMode: z.enum(["SNAP_HORIZONTAL", "STACKED"]).default("SNAP_HORIZONTAL"),
  ctaText: z.string().max(50).optional(),
  ctaLink: z.string().max(200).optional(),
  // Advanced settings
  rowType: z.string().optional(),
  isSystemManaged: z.boolean().default(false),
});

export type SectionConfig = z.infer<typeof SectionConfigSchema>;

export const HomepageSectionsConfigurationSchema = z.object({
  sections: z.array(SectionConfigSchema).superRefine((sections, ctx) => {
    const keys = new Set<string>();
    for (const [index, section] of sections.entries()) {
      if (keys.has(section.sectionKey)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, "sectionKey"],
          message: "Each homepage section key must be unique.",
        });
      }
      keys.add(section.sectionKey);
    }
  }),
});

export type HomepageSectionsConfiguration = z.infer<typeof HomepageSectionsConfigurationSchema>;

const CAMPAIGN_PRESENTATION_TYPE_CONFIG: SectionTypeConfig = {
  // Campaign selection is owned by the published campaign, never by this editor.
  allowedSelectionMethods: [],
  defaultSelectionMethod: "AUTOMATIC",
  enabledTabs: ["basic", "preview"],
  requiredFields: [],
  allowedFilters: [],
  defaultFilters: {},
  requiresLocation: false,
  supportsManualPinning: false,
  supportsHybrid: false,
  resolver: "generic",
};

function campaignPresentationTemplate(
  id: CampaignSectionTemplateId,
  name: string,
  description: string,
  supportsPropertyQuery: boolean,
): SectionTemplateDefinition {
  return {
    id,
    name,
    description,
    category: "MARKETING",
    supportsPropertyQuery,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      maxProperties: supportsPropertyQuery ? 12 : undefined,
    },
    typeConfig: CAMPAIGN_PRESENTATION_TYPE_CONFIG,
  };
}

function marketingSectionTemplate(id: MarketingSectionTemplateId): SectionTemplateDefinition {
  const meta = MARKETING_SECTION_META[id];
  return {
    id,
    name: meta.name,
    description: meta.description,
    category: "MARKETING",
    supportsPropertyQuery: false,
    supportsMedia: id !== "MARKETING_TESTIMONIALS",
    supportsCta: id !== "MARKETING_APP_DOWNLOAD" && id !== "MARKETING_TESTIMONIALS" && id !== "MARKETING_FEATURES_BENEFITS",
    defaultConfig: {},
    typeConfig: CAMPAIGN_PRESENTATION_TYPE_CONFIG,
  };
}

export const SECTION_TEMPLATE_REGISTRY: Record<SectionTemplateId, SectionTemplateDefinition> = {
  HERO_SEARCH_BANNER: {
    id: "HERO_SEARCH_BANNER",
    name: "Hero Search Banner",
    description: "Primary above-the-fold banner with search controls",
    category: "HERO",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      showSearchBar: true,
      badgeText: "Exclusive stays",
    },
  },
  CITY_GRID_CAROUSEL: {
    id: "CITY_GRID_CAROUSEL",
    name: "City Destinations Carousel",
    description: "Horizontal carousel of destination cards with high-quality photography",
    category: "DESTINATIONS",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      mobileScrollMode: "SNAP_HORIZONTAL",
    },
  },
  LISTING_CARD_CAROUSEL: {
    id: "LISTING_CARD_CAROUSEL",
    name: "Listing Card Carousel Row",
    description: "Horizontal carousel of property cards with progressive lazy loading",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
  },
  PROMOTIONAL_SPLIT_BANNER: {
    id: "PROMOTIONAL_SPLIT_BANNER",
    name: "Promotional Split Banner",
    description: "Two-column marketing feature with imagery, headline, and call-to-action",
    category: "MARKETING",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      layout: "IMAGE_LEFT",
    },
  },
  FAQ_ACCORDION_SECTION: {
    id: "FAQ_ACCORDION_SECTION",
    name: "FAQ Accordion Section",
    description: "Collapsible questions and answers for customer reassurance",
    category: "SUPPORT",
    supportsPropertyQuery: false,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      allowMultipleOpen: false,
    },
  },
  // Advanced property row types - Editorial & Merchandising
  FEATURED_PROPERTIES: {
    id: "FEATURED_PROPERTIES",
    name: "Featured Properties",
    description: "Curated collection of featured/highlighted properties",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
        featuredOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC", "MANUAL", "HYBRID"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "selection", "filters", "advanced", "audience", "preview"],
      requiredFields: [],
      allowedFilters: ["city", "country", "featuredOnly", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { featuredOnly: true, sortBy: "POPULARITY" },
      requiresLocation: false,
      supportsManualPinning: true,
      supportsHybrid: true,
      resolver: "featured",
    },
  },
  LUXURY_PREMIUM_STAYS: {
    id: "LUXURY_PREMIUM_STAYS",
    name: "Luxury & Premium Stays",
    description: "High-end properties with premium amenities and pricing",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "PRICE_DESC",
        activeOnly: true,
        minPrice: 50000,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["minPrice"],
      allowedFilters: ["city", "country", "category", "amenities", "minPrice", "minRating", "minReviewsCount", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { minPrice: 50000, sortBy: "PRICE_DESC" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "luxury",
    },
  },
  BUDGET_FRIENDLY_PROPERTIES: {
    id: "BUDGET_FRIENDLY_PROPERTIES",
    name: "Budget-Friendly Properties",
    description: "Affordable stays with great value",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "PRICE_ASC",
        activeOnly: true,
        maxPrice: 15000,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["maxPrice"],
      allowedFilters: ["city", "country", "minPrice", "maxPrice", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { maxPrice: 15000, sortBy: "PRICE_ASC" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "budget",
    },
  },
  NEWLY_PUBLISHED_STAYS: {
    id: "NEWLY_PUBLISHED_STAYS",
    name: "Newly Published Stays",
    description: "Recently added properties to the platform",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "NEWEST",
        activeOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: [],
      allowedFilters: ["city", "country", "limit"],
      defaultFilters: { sortBy: "NEWEST" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "newly_published",
    },
  },
  CATEGORY_BASED_STAYS: {
    id: "CATEGORY_BASED_STAYS",
    name: "Category-Based Stays",
    description: "Properties filtered by specific category/type",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["category"],
      allowedFilters: ["city", "country", "category", "amenities", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { sortBy: "POPULARITY" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "category",
    },
  },
  AMENITY_BASED_STAYS: {
    id: "AMENITY_BASED_STAYS",
    name: "Amenity-Based Stays",
    description: "Properties with specific amenities (pool, gym, wifi, etc.)",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["amenities"],
      allowedFilters: ["city", "country", "category", "amenities", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { sortBy: "POPULARITY" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "amenity",
    },
  },
  DESTINATION_SPECIFIC_PROPERTIES: {
    id: "DESTINATION_SPECIFIC_PROPERTIES",
    name: "Destination-Specific Properties",
    description: "Properties in a specific city or region",
    category: "LISTINGS",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["city", "country"],
      allowedFilters: ["city", "country", "sortBy", "limit", "selectionMethod", "manualListingIds"],
      defaultFilters: { sortBy: "POPULARITY" },
      requiresLocation: true,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "destination",
    },
  },
  SEASONAL_PROMOTIONAL_COLLECTIONS: {
    id: "SEASONAL_PROMOTIONAL_COLLECTIONS",
    name: "Seasonal/Promotional Collections",
    description: "Time-limited collections for seasons, holidays, or promotions",
    category: "MARKETING",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    isAvailable: false,
    unavailableReason: "Seasonal campaigns are not yet linked to a public listing-eligibility source.",
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  // System-Generated Discovery Rows (singleton, system-managed)
  RECOMMENDED_FOR_YOU: {
    id: "RECOMMENDED_FOR_YOU",
    name: "Recommended for You",
    description: "Personalized recommendations based on guest behavior",
    category: "PERSONALIZED",
    supportsPropertyQuery: false,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
    },
    isSystemManaged: true,
    singleton: true,
    typeConfig: {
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
  },
  RECENTLY_VIEWED: {
    id: "RECENTLY_VIEWED",
    name: "Recently Viewed",
    description: "Properties the guest has recently viewed",
    category: "PERSONALIZED",
    supportsPropertyQuery: false,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
    },
    isSystemManaged: true,
    singleton: true,
    typeConfig: {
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
  },
  POPULAR_NEAR_YOU: {
    id: "POPULAR_NEAR_YOU",
    name: "Popular Near You",
    description: "Popular properties near the guest's location",
    category: "DISCOVERY",
    supportsPropertyQuery: false,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
    },
    isSystemManaged: true,
    singleton: true,
    typeConfig: {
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
  },
  TRENDING_PROPERTIES: {
    id: "TRENDING_PROPERTIES",
    name: "Trending Properties",
    description: "Currently trending properties based on engagement",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: [],
      allowedFilters: ["city", "country", "category", "limit"],
      defaultFilters: { sortBy: "POPULARITY" },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "trending",
    },
  },
  TOP_RATED_STAYS: {
    id: "TOP_RATED_STAYS",
    name: "Top-Rated Stays",
    description: "Highest rated properties by guest reviews",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "RATING",
        activeOnly: true,
        minRating: 4.5,
        minReviewsCount: 10,
      },
    },
    typeConfig: {
      allowedSelectionMethods: ["AUTOMATIC"],
      defaultSelectionMethod: "AUTOMATIC",
      enabledTabs: ["basic", "filters", "advanced", "audience", "preview"],
      requiredFields: ["minRating", "minReviewsCount"],
      allowedFilters: ["city", "country", "minRating", "minReviewsCount", "limit"],
      defaultFilters: { sortBy: "RATING", minRating: 4.5, minReviewsCount: 10 },
      requiresLocation: false,
      supportsManualPinning: false,
      supportsHybrid: false,
      resolver: "top_rated",
    },
  },
  NEARBY_PROPERTIES: {
    id: "NEARBY_PROPERTIES",
    name: "Nearby Properties",
    description: "Properties near a searched destination",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    isAvailable: false,
    unavailableReason: "Nearby rows need a guest-location request context, which CMS rows do not currently receive.",
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  // Discovery row types (previously hardcoded in homepage.service.ts)
  GUEST_FAVOURITES: {
    id: "GUEST_FAVOURITES",
    name: "Guest Favourites",
    description: "Properties qualified as Guest Favourites based on reviews and booking reliability",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  POPULAR_HOMES: {
    id: "POPULAR_HOMES",
    name: "Popular Homes",
    description: "Most popular properties in a specific city or globally",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  LUXURY_VILLAS: {
    id: "LUXURY_VILLAS",
    name: "Luxury Villas & Private Estates",
    description: "High-end villas, estates, and properties with private pools",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "PRICE_DESC",
        activeOnly: true,
        minPrice: 25000,
      },
    },
    typeConfig: {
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
  },
  TOP_RATED_5_STAR_STAYS: {
    id: "TOP_RATED_5_STAR_STAYS",
    name: "Top-Rated 5-Star Stays",
    description: "Properties with 4.7+ rating from guest reviews",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "RATING",
        activeOnly: true,
        minRating: 4.7,
      },
    },
    typeConfig: {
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
  },
  CITY_APARTMENTS: {
    id: "CITY_APARTMENTS",
    name: "City Lofts & Modern Apartments",
    description: "Apartments, lofts, studios, penthouses in urban areas",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
        category: "APARTMENT",
      },
    },
    typeConfig: {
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
  },
  COZY_CABINS: {
    id: "COZY_CABINS",
    name: "Cozy Cabins & Countryside Retreats",
    description: "Cabins, cottages, chalets, and countryside properties",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
        category: "CABIN",
      },
    },
    typeConfig: {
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
  },
  FAMILY_FRIENDLY_HOMES: {
    id: "FAMILY_FRIENDLY_HOMES",
    name: "Spacious Family-Friendly Homes",
    description: "Properties accommodating 4+ guests or with 2+ bedrooms",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
        guests: 4,
      },
    },
    typeConfig: {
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
  },
  RECOMMENDED_STAYS: {
    id: "RECOMMENDED_STAYS",
    name: "Recommended Stays",
    description: "Personalized recommendations based on popularity and guest preferences",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  SUPERHOST_STAYS: {
    id: "SUPERHOST_STAYS",
    name: "Stays Hosted by Superhosts",
    description: "Properties hosted by qualified Superhosts",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  GREAT_VALUE_STAYS: {
    id: "GREAT_VALUE_STAYS",
    name: "Great Value Stays",
    description: "Affordable properties with high popularity scores",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
        maxPrice: 18000,
      },
    },
    typeConfig: {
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
  },
  TRENDING_STAYS: {
    id: "TRENDING_STAYS",
    name: "Trending Stays",
    description: "Currently trending properties based on search and booking activity",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  NEARBY_DESTINATIONS: {
    id: "NEARBY_DESTINATIONS",
    name: "Nearby Destinations",
    description: "Destination cities near the visitor's location within their country",
    category: "DESTINATIONS",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      maxDestinations: 8,
      minListingCount: 1,
      maxDistanceKm: 300,
      showDistance: true,
      showListingCount: true,
    },
    isAvailable: true,
    typeConfig: {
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
  },
  MOST_BOOKED_CITIES: {
    id: "MOST_BOOKED_CITIES",
    name: "Most Booked Cities",
    description: "Cities with the highest booking activity in the visitor's country",
    category: "DESTINATIONS",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      maxDestinations: 8,
      minBookingCount: 5,
      bookingWindowDays: 90,
      showBookingCount: true,
      fallbackToPopular: true,
    },
    isAvailable: true,
    typeConfig: {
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
  },
  TOURIST_DESTINATIONS: {
    id: "TOURIST_DESTINATIONS",
    name: "Tourist Destinations",
    description: "Admin-verified tourist destinations within the visitor's country",
    category: "DESTINATIONS",
    supportsPropertyQuery: false,
    supportsMedia: true,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      maxDestinations: 8,
      minListingCount: 1,
      onlyVerified: true,
      showListingCount: true,
    },
    isAvailable: true,
    typeConfig: {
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
  },
  POPULAR_HOMES_IN_COUNTRY: {
    id: "POPULAR_HOMES_IN_COUNTRY",
    name: "Popular Homes in Your Country",
    description: "Most popular properties in the visitor's country",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  NEWLY_ADDED_IN_COUNTRY: {
    id: "NEWLY_ADDED_IN_COUNTRY",
    name: "Newly Added in Your Country",
    description: "Recently published properties in the visitor's country",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "NEWEST",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  RECOMMENDED_IN_COUNTRY: {
    id: "RECOMMENDED_IN_COUNTRY",
    name: "Recommended in Your Country",
    description: "Recommended properties in the visitor's country based on popularity",
    category: "DISCOVERY",
    supportsPropertyQuery: true,
    supportsMedia: false,
    supportsCta: true,
    defaultConfig: {
      desktopColumns: 4,
      propertyQuery: {
        limit: 12,
        sortBy: "POPULARITY",
        activeOnly: true,
      },
    },
    typeConfig: {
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
  },
  CAMPAIGN_HERO: campaignPresentationTemplate(
    "CAMPAIGN_HERO",
    "Campaign Hero Banner",
    "A campaign cover, public content and CTA. It does not configure properties.",
    false,
  ),
  CAMPAIGN_PROPERTY_CAROUSEL: campaignPresentationTemplate(
    "CAMPAIGN_PROPERTY_CAROUSEL",
    "Campaign Property Carousel",
    "Published campaign properties in campaign selection order.",
    true,
  ),
  CAMPAIGN_DESTINATION_SPOTLIGHT: campaignPresentationTemplate(
    "CAMPAIGN_DESTINATION_SPOTLIGHT",
    "Campaign Destination Spotlight",
    "An editorial campaign feature for the campaign's canonical destination.",
    false,
  ),
  CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL: campaignPresentationTemplate(
    "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL",
    "Hero Banner + Property Carousel",
    "The campaign hero immediately followed by its eligible property carousel.",
    true,
  ),
  MARKETING_BANNER: marketingSectionTemplate("MARKETING_BANNER"),
  MARKETING_IMAGE_TEXT: marketingSectionTemplate("MARKETING_IMAGE_TEXT"),
  MARKETING_FEATURES_BENEFITS: marketingSectionTemplate("MARKETING_FEATURES_BENEFITS"),
  MARKETING_APP_DOWNLOAD: marketingSectionTemplate("MARKETING_APP_DOWNLOAD"),
  MARKETING_LOYALTY_REFERRAL: marketingSectionTemplate("MARKETING_LOYALTY_REFERRAL"),
  MARKETING_TESTIMONIALS: marketingSectionTemplate("MARKETING_TESTIMONIALS"),
};

export function listSectionTemplates(): SectionTemplateDefinition[] {
  return Object.values(SECTION_TEMPLATE_REGISTRY);
}

const DEFAULT_PROPERTY_ROW_TYPE_CONFIG: SectionTypeConfig = {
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
};

export function getSectionTypeConfig(templateId: SectionTemplateId | string): SectionTypeConfig {
  return (SECTION_TEMPLATE_REGISTRY as Record<string, SectionTemplateDefinition>)[templateId]?.typeConfig ?? DEFAULT_PROPERTY_ROW_TYPE_CONFIG;
}

export function validateSectionConfig(input: unknown): SectionConfig {
  return SectionConfigSchema.parse(input);
}

// These identifiers were written by the first campaign homepage prototype.
// Campaign placement is now intentionally limited to the four presentation
// contracts above. Keep old revisions editable by translating their shape at
// the read boundary; the normalized form is persisted the next time an admin
// saves the homepage draft.
const LEGACY_CAMPAIGN_PRESENTATION_MIGRATIONS: Record<string, CampaignSectionTemplateId> = {
  CAMPAIGN_SEASONAL_DEALS: "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL",
  CAMPAIGN_SPECIAL_OFFERS: "CAMPAIGN_HERO",
  CAMPAIGN_DESTINATION_PROMOTIONS: "CAMPAIGN_DESTINATION_SPOTLIGHT",
  CAMPAIGN_FEATURED_PROPERTIES: "CAMPAIGN_PROPERTY_CAROUSEL",
  CAMPAIGN_PROMOTIONAL_COLLECTIONS: "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizePersistedHomepageSectionsConfiguration(input: unknown): unknown {
  if (!isRecord(input) || !Array.isArray(input.sections)) return input;

  return {
    ...input,
    sections: input.sections.map((section) => {
      if (!isRecord(section) || typeof section.templateId !== "string") return section;
      const templateId = LEGACY_CAMPAIGN_PRESENTATION_MIGRATIONS[section.templateId];
      if (!templateId) return section;

      const propertyQuery = isRecord(section.propertyQuery) ? section.propertyQuery : undefined;
      const embeddedCampaignId = typeof propertyQuery?.campaignId === "string"
        ? propertyQuery.campaignId
        : undefined;
      const normalizedPropertyQuery = { ...(propertyQuery || {}) };
      delete normalizedPropertyQuery.campaignId;
      const usesPropertyCarousel = templateId === "CAMPAIGN_PROPERTY_CAROUSEL"
        || templateId === "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";

      return {
        ...section,
        templateId,
        campaignId: typeof section.campaignId === "string" ? section.campaignId : embeddedCampaignId,
        maxProperties: typeof section.maxProperties === "number"
          ? section.maxProperties
          : usesPropertyCarousel && typeof propertyQuery?.limit === "number"
            ? propertyQuery.limit
            : undefined,
        ...(propertyQuery ? { propertyQuery: normalizedPropertyQuery } : {}),
      };
    }),
  };
}

/**
 * Parses persisted revisions without applying current editor requirements.
 * Existing drafts must remain editable when a newer registry adds a required
 * field; strict validation is reserved for save and publish operations.
 */
export function parseHomepageSectionsConfiguration(input: unknown): HomepageSectionsConfiguration {
  return HomepageSectionsConfigurationSchema.parse(normalizePersistedHomepageSectionsConfiguration(input));
}

export function validateHomepageSectionsConfiguration(
  input: unknown,
  options: { isDraft?: boolean } = {},
): HomepageSectionsConfiguration {
  const configuration = parseHomepageSectionsConfiguration(input);
  const strict = options.isDraft !== true;
  for (const [index, section] of configuration.sections.entries()) {
    if (isCampaignPresentationTemplate(section.templateId)) {
      if (!section.campaignId) {
        throw new z.ZodError([{
          code: "custom",
          path: ["sections", index, "campaignId"],
          message: `${section.templateId} requires a selected campaign.`,
        }]);
      }
      // Campaign presentation types deliberately do not validate generic
      // propertyQuery.selectionMethod. That query belongs to the campaign.
      continue;
    }
    if (isMarketingSectionTemplate(section.templateId)) {
      const marketingErrors = getMarketingSectionValidationErrors(section, { strict });
      if (marketingErrors.length > 0) {
        throw new z.ZodError([{
          code: "custom",
          path: ["sections", index, "marketingConfig"],
          message: marketingErrors[0],
        }]);
      }
      continue;
    }
    if (!section.propertyQuery) continue;
    const typeConfig = getSectionTypeConfig(section.templateId);
    const query = section.propertyQuery;

    if (!typeConfig.allowedSelectionMethods.includes(query.selectionMethod)) {
      throw new z.ZodError([{
        code: "custom",
        path: ["sections", index, "propertyQuery", "selectionMethod"],
        message: `${section.templateId} does not support ${query.selectionMethod} selection.`,
      }]);
    }

    for (const field of typeConfig.requiredFields) {
      const value = query[field as keyof typeof query];
      if (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0)) {
        throw new z.ZodError([{
          code: "custom",
          path: ["sections", index, "propertyQuery", field],
          message: `${section.templateId} requires ${field}.`,
        }]);
      }
    }
  }
  return configuration;
}

export interface CampaignDisplayMetadata {
  campaignId: string;
  campaignName: string | null;
  publicHeading: string | null;
  publicationStatus?: string | null;
}

export interface HomepageSectionDisplaySummary {
  displayName: string;
  campaignLabel: string;
  campaignName: string | null;
  presentationLabel: string;
  isCampaignPlacement: boolean;
  isMissingCampaign: boolean;
  hasHeadingOverride: boolean;
}

const CAMPAIGN_PRESENTATION_DISPLAY_LABELS: Record<CampaignSectionTemplateId, string> = {
  CAMPAIGN_HERO: "Hero Banner",
  CAMPAIGN_PROPERTY_CAROUSEL: "Property Carousel",
  CAMPAIGN_DESTINATION_SPOTLIGHT: "Destination Spotlight",
  CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL: "Hero + Property Carousel",
};

function humanizeTemplateId(templateId: string): string {
  return templateId
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getHomepageSectionTypeLabel(templateId: string): string {
  if (isCampaignPresentationTemplate(templateId)) {
    return CAMPAIGN_PRESENTATION_DISPLAY_LABELS[templateId];
  }
  const registered = (SECTION_TEMPLATE_REGISTRY as Record<string, SectionTemplateDefinition>)[templateId];
  return registered?.name || humanizeTemplateId(templateId);
}

/**
 * Resolves a human-readable display name for any homepage section using the
 * unified priority:
 * 1. Explicit section heading override
 * 2. Published campaign name
 * 3. Published campaign headline
 * 4. Meaningful section type label (or "Unavailable Campaign" for missing refs)
 */
export function resolveHomepageSectionDisplayName(
  section: Pick<SectionConfig, "templateId" | "title" | "campaignId" | "marketingConfig">,
  campaignsById?: Record<string, CampaignDisplayMetadata | undefined> | null,
): HomepageSectionDisplaySummary {
  const isCampaignPlacement = isCampaignPresentationTemplate(section.templateId);
  const headingOverride = section.title?.trim() || "";
  const presentationLabel = getHomepageSectionTypeLabel(section.templateId);

  if (isMarketingSectionTemplate(section.templateId)) {
    const internalName = section.marketingConfig?.internalName?.trim() || "";
    return {
      displayName: headingOverride || internalName || presentationLabel,
      campaignLabel: "",
      campaignName: null,
      presentationLabel,
      isCampaignPlacement: false,
      isMissingCampaign: false,
      hasHeadingOverride: Boolean(headingOverride),
    };
  }

  if (!isCampaignPlacement) {
    return {
      displayName: headingOverride || presentationLabel,
      campaignLabel: "",
      campaignName: null,
      presentationLabel,
      isCampaignPlacement: false,
      isMissingCampaign: false,
      hasHeadingOverride: Boolean(headingOverride),
    };
  }

  const campaign = section.campaignId ? campaignsById?.[section.campaignId] ?? null : null;
  const resolvedCampaignName = campaign?.campaignName?.trim() || "";
  const resolvedCampaignHeadline = campaign?.publicHeading?.trim() || "";
  const bestCampaignTitle = resolvedCampaignName || resolvedCampaignHeadline;
  const isMissingCampaign = Boolean(section.campaignId && !campaign);
  const campaignLabel = bestCampaignTitle || (section.campaignId ? "Unavailable Campaign" : "Not selected");

  const displayName =
    headingOverride ||
    bestCampaignTitle ||
    (section.campaignId ? "Unavailable Campaign" : presentationLabel);

  return {
    displayName,
    campaignLabel,
    campaignName: resolvedCampaignName || resolvedCampaignHeadline || null,
    presentationLabel,
    isCampaignPlacement: true,
    isMissingCampaign,
    hasHeadingOverride: Boolean(headingOverride),
  };
}

/**
 * Formats dropdown labels for the Campaign Homepage Position selector so campaign
 * placements appear as "<Campaign Name> — <Presentation Style>" and regular
 * sections show their configured heading without raw IDs or section keys.
 */
export function resolveHomepagePositionOptionLabel(
  section: Pick<SectionConfig, "templateId" | "title" | "campaignId" | "marketingConfig">,
  campaignsById?: Record<string, CampaignDisplayMetadata | undefined> | null,
): string {
  const summary = resolveHomepageSectionDisplayName(section, campaignsById);
  if (!summary.isCampaignPlacement) {
    return summary.displayName;
  }
  const titlePart = summary.hasHeadingOverride ? summary.displayName : summary.campaignLabel;
  return `${titlePart} — ${summary.presentationLabel}`;
}
