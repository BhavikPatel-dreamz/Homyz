"use client";

/* eslint-disable @next/next/no-img-element, react-hooks/set-state-in-effect -- Campaign preview covers can be user-selected URLs and effects initialize editor form state */

import { useState, useEffect, useMemo, useCallback } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import {
  SearchableFilterCombobox,
  type SearchableFilterPage,
} from "@/components/ui/searchable-filter-combobox";
import {
  CAMPAIGN_TYPES,
  CAMPAIGN_TYPE_METADATA,
  DISCOUNT_TYPES,
  FUNDING_SOURCES,
  FUNDING_SOURCE_LABELS,
  SELECTION_METHODS,
  SELECTION_METHOD_METADATA,
  AUDIENCE_TYPES,
  AUDIENCE_TYPE_METADATA,
  DEFAULT_PROPERTY_SELECTION,
  DEFAULT_AUDIENCE_TARGETING,
  DEFAULT_CAMPAIGN_APPEARANCE,
  resolveCampaignAppearance,
  type CampaignType,
  type DiscountType,
  type FundingSource,
  type CtaTargetType,
  type CampaignPayload,
  type SelectionMethod,
  type AudienceType,
  type PropertySelection,
  type AudienceTargeting,
  type CampaignAppearance,
  generateCampaignSlug,
  normalizeCouponCode,
  formatAudienceSummary,
  formatSelectionSummary,
} from "@/lib/cms/campaign-registry";
import { PROPERTY_TYPES } from "@/lib/constants/listing-enums";
import { CANONICAL_AMENITIES } from "@/lib/constants/amenities";
import type { CampaignEligibilitySummary, PropertyCardItem } from "@/services/campaign-eligibility.service";

export interface ListingPickerItem {
  id: string;
  title: string;
  city: string | null;
  country: string | null;
  category: string | null;
  hostName: string | null;
  price: number;
  photo: string | null;
  status: string;
  isEligible: boolean;
  ineligibilityReason?: string;
}

export interface CampaignModalItem {
  id: string;
  campaignName: string;
  publicHeading: string;
  subtitle: string;
  description: string;
  slug: string;
  campaignType: CampaignType;
  publicationState: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "ARCHIVED";
  effectiveStatus: string;
  financialReadiness: string;
  hostParticipationSummary?: string;
  selectionSummary?: string;
  audienceSummary?: string;
  paused: boolean;
  coverImageUrl: string;
  coverImageAlt: string;
  promotionalLabel: string;
  discountSummary: string;
  fundingSource: FundingSource | null;
  couponCode: string | null;
  schedule: {
    startImmediately: boolean;
    startAt: string | null;
    endAt: string | null;
    timezone: string;
  } | null;
  offer: {
    discountType: DiscountType | null;
    discountValue: number | null;
    currency: string;
    fundingSource: FundingSource | null;
    platformSharePercent: number | null;
    hostSharePercent: number | null;
    maxDiscountPerBooking: number | null;
    minBookingAmount: number | null;
    minStayNights: number | null;
    couponCode: string | null;
    budget: number | null;
    maxTotalRedemptions: number | null;
    maxRedemptionsPerGuest: number | null;
    allowHostDiscountCombinations: boolean;
  } | null;
  cta: {
    label: string;
    targetType: CtaTargetType;
    targetReference: string;
  } | null;
  propertySelection?: PropertySelection | null;
  audience?: AudienceTargeting | null;
  payload: CampaignPayload | null;
  draftVersionNumber: number | null;
  publishedVersionNumber: number | null;
  updatedAt: string;
  homepagePlacement?: {
    status: "NOT_ADDED" | "DRAFT" | "PUBLISHED" | "HIDDEN";
    styles: string[];
    placementIds: string[];
  };
}

interface CampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: CampaignModalItem | null;
  initialTab?: number;
  onSaved: (savedCampaign: CampaignModalItem) => void;
}

const TABS = [
  "Basic Information",
  "Content & Media",
  "Properties & Eligibility",
  "Offers & Funding",
  "Audience & Schedule",
  "Preview & Review",
] as const;

function toLocalDatetimeString(isoString: string | null | undefined): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function toIsoString(localDatetime: string): string | null {
  if (!localDatetime) return null;
  try {
    const d = new Date(localDatetime);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
}

function campaignApiErrorMessage(
  data: { error?: { message?: string; details?: Array<{ path?: string; message: string }> }; message?: string },
  fallback: string,
): string {
  const details = data.error?.details;
  if (details?.length) {
    return details.map((detail) => `${detail.path ? `${detail.path}: ` : ""}${detail.message}`).join("; ");
  }
  return data.error?.message || data.message || fallback;
}

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
];

const POPULAR_AMENITIES = CANONICAL_AMENITIES.slice(0, 10);

function hexLuminance(hex: string) {
  const values = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  const [red, green, blue] = values.map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string) {
  const [lighter, darker] = [hexLuminance(foreground), hexLuminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function AppearanceColorControl({
  label,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  value: string;
  defaultValue: string;
  onChange: (value: string) => void;
}) {
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
  return (
    <div className="rounded-lg border border-zinc-200 p-2 dark:border-zinc-700">
      <div className="flex items-center justify-between gap-2">
        <label className="truncate text-[11px] font-medium leading-4 text-zinc-800 dark:text-zinc-100" title={label}>{label}</label>
        <button type="button" onClick={() => onChange(defaultValue)} aria-label={`Reset ${label} to default`} title="Reset to default" className="shrink-0 text-xs font-semibold text-amber-700 hover:text-amber-800">↺</button>
      </div>
      <div className="mt-1 flex items-center gap-1.5">
        <input aria-label={`${label} picker`} type="color" value={valid ? value : defaultValue} onChange={(event) => onChange(event.target.value.toUpperCase())} className="size-6 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0" />
        <input aria-label={`${label} HEX value`} value={value} onChange={(event) => onChange(event.target.value.toUpperCase())} maxLength={7} spellCheck={false} className="min-w-0 flex-1 rounded-md border border-zinc-200 px-1.5 py-1 font-mono text-[11px] text-zinc-900 focus:border-amber-500 focus:outline-none" />
      </div>
      {!valid && <p className="mt-1 text-xs text-rose-600">Enter a six-digit HEX color.</p>}
    </div>
  );
}

export function CampaignModal({
  isOpen,
  onClose,
  campaign,
  initialTab = 0,
  onSaved,
}: CampaignModalProps) {
  const isEdit = Boolean(campaign);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [seoMediaPickerOpen, setSeoMediaPickerOpen] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Tab 1: Basic Information
  const [campaignName, setCampaignName] = useState("");
  const [campaignType, setCampaignType] = useState<CampaignType>("MARKETING");
  const [publicHeading, setPublicHeading] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [slug, setSlug] = useState("");
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);

  // Tab 2: Content & Media
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [coverImageAssetId, setCoverImageAssetId] = useState<string | null>(null);
  const [coverImageAlt, setCoverImageAlt] = useState("");
  const [promotionalLabel, setPromotionalLabel] = useState("");
  const [seoMetaTitle, setSeoMetaTitle] = useState("");
  const [seoMetaDescription, setSeoMetaDescription] = useState("");
  const [seoOgImageUrl, setSeoOgImageUrl] = useState("");
  const [seoOgImageAssetId, setSeoOgImageAssetId] = useState<string | null>(null);
  const [ctaLabel, setCtaLabel] = useState("");
  const [ctaTargetType, setCtaTargetType] = useState<CtaTargetType>("NONE");
  const [ctaTargetReference, setCtaTargetReference] = useState("");
  const [appearance, setAppearance] = useState<CampaignAppearance>({ ...DEFAULT_CAMPAIGN_APPEARANCE });

  // Tab 3: Properties & Eligibility Selection
  const [selectionMethod, setSelectionMethod] = useState<SelectionMethod>("AUTOMATIC");
  const [filterCountry, setFilterCountry] = useState("");
  const [filterCity, setFilterCity] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterAmenities, setFilterAmenities] = useState<string[]>([]);
  const [filterMinPrice, setFilterMinPrice] = useState<number | "">("");
  const [filterMaxPrice, setFilterMaxPrice] = useState<number | "">("");
  const [filterFeaturedOnly, setFilterFeaturedOnly] = useState(false);
  const [filterMinRating, setFilterMinRating] = useState<number | "">("");
  const [manualPropertyIds, setManualPropertyIds] = useState<string[]>([]);
  const [manualPropertiesList, setManualPropertiesList] = useState<ListingPickerItem[]>([]);

  // Country & City options
  const [countries, setCountries] = useState<Array<{ name: string; isoCode: string }>>([]);
  const [cities, setCities] = useState<Array<{ id: string; name: string }>>([]);
  const [citySearchQuery, setCitySearchQuery] = useState("");

  // Property Picker (for Manual / Hybrid)
  const [propertySearchQuery, setPropertySearchQuery] = useState("");
  const [pickerResults, setPickerResults] = useState<ListingPickerItem[]>([]);
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerTotal, setPickerTotal] = useState(0);

  // Tab 4: Offers & Funding
  const [discountType, setDiscountType] = useState<DiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState<number | "">("");
  const [currency, setCurrency] = useState("SAR");
  const [fundingSource, setFundingSource] = useState<FundingSource>("HOMYZ");
  const [platformSharePercent, setPlatformSharePercent] = useState<number | "">(50);
  const [hostSharePercent, setHostSharePercent] = useState<number | "">(50);
  const [maxDiscountPerBooking, setMaxDiscountPerBooking] = useState<number | "">("");
  const [minBookingAmount, setMinBookingAmount] = useState<number | "">("");
  const [minStayNights, setMinStayNights] = useState<number | "">("");
  const [couponCode, setCouponCode] = useState("");
  const [budget, setBudget] = useState<number | "">("");
  const [maxTotalRedemptions, setMaxTotalRedemptions] = useState<number | "">("");
  const [maxRedemptionsPerGuest, setMaxRedemptionsPerGuest] = useState<number | "">("");
  const [allowHostDiscountCombinations, setAllowHostDiscountCombinations] = useState(false);

  // Tab 5: Audience & Schedule
  const [audienceType, setAudienceType] = useState<AudienceType>("ALL");
  const [visitorCountries, setVisitorCountries] = useState<string[]>([]);
  const [visitorCountryInput, setVisitorCountryInput] = useState("");
  const [startImmediately, setStartImmediately] = useState(false);
  const [startAtLocal, setStartAtLocal] = useState("");
  const [endAtLocal, setEndAtLocal] = useState("");
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      return "UTC";
    }
  });

  // Tab 6: Real Eligibility Preview State
  const [previewSummary, setPreviewSummary] = useState<CampaignEligibilitySummary | null>(null);
  const [previewProperties, setPreviewProperties] = useState<PropertyCardItem[]>([]);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  // Fetch Country options on load
  useEffect(() => {
    fetch("/api/v1/admin/cms/locations/countries")
      .then((res) => res.json())
      .then((data) => {
        if (data?.data) {
          setCountries(data.data);
        }
      })
      .catch(() => {});
  }, []);

  // Fetch City options when Country or city search query changes
  useEffect(() => {
    if (!filterCountry) {
      setCities([]);
      return;
    }

    const countryObj = countries.find(
      (c) => c.name.toLowerCase() === filterCountry.toLowerCase() || c.isoCode.toLowerCase() === filterCountry.toLowerCase()
    );
    const countryCode = countryObj ? countryObj.isoCode : filterCountry;

    if (!citySearchQuery || citySearchQuery.length < 2) {
      return;
    }

    const timer = setTimeout(() => {
      fetch(`/api/v1/admin/cms/locations/cities?countryCode=${encodeURIComponent(countryCode)}&q=${encodeURIComponent(citySearchQuery)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.data) {
            setCities(data.data);
          }
        })
        .catch(() => setCities([]));
    }, 250);

    return () => clearTimeout(timer);
  }, [filterCountry, citySearchQuery, countries]);

  // Search Property Picker results
  const fetchPickerProperties = useCallback(
    (pageToFetch: number) => {
      setPickerLoading(true);
      const params = new URLSearchParams({
        page: String(pageToFetch),
        limit: "10",
      });
      if (propertySearchQuery.trim()) {
        params.set("q", propertySearchQuery.trim());
      }
      if (filterCountry.trim()) params.set("country", filterCountry.trim());
      if (filterCity.trim()) params.set("city", filterCity.trim());
      if (filterCategory.trim()) params.set("category", filterCategory.trim());

      fetch(`/api/v1/admin/cms/campaigns/properties?${params}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.data) {
            setPickerResults(data.data.items || []);
            setPickerTotal(data.data.pagination?.total || 0);
          }
        })
        .catch(() => {
          setPickerResults([]);
        })
        .finally(() => setPickerLoading(false));
    },
    [propertySearchQuery, filterCountry, filterCity, filterCategory]
  );

  useEffect(() => {
    if (activeTab === 2 && (selectionMethod === "MANUAL" || selectionMethod === "HYBRID")) {
      const timer = setTimeout(() => {
        fetchPickerProperties(1);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [activeTab, selectionMethod, propertySearchQuery, fetchPickerProperties]);

  const loadCtaReferenceOptions = useCallback(async (
    kind: "destination" | "property",
    query: string,
    signal: AbortSignal,
    selected?: string,
  ): Promise<SearchableFilterPage> => {
    const params = new URLSearchParams({ kind, q: query.trim() });
    if (selected) params.set("id", selected);
    const response = await fetch(`/api/v1/admin/cms/campaigns/references?${params}`, { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(campaignApiErrorMessage(data, "Unable to load CTA targets."));
    const items = Array.isArray(data.data) ? data.data : [];
    return {
      hasMore: false,
      options: items.map((item: { id: string; name?: string; title?: string; city?: string; country?: string }) => ({
        value: item.id,
        label: kind === "destination" ? (item.name || item.city || "Destination") : (item.title || item.name || "Listing"),
        description: kind === "destination"
          ? [item.city, item.country].filter(Boolean).join(", ")
          : [item.city, item.country].filter(Boolean).join(", ") || undefined,
      })),
    };
  }, []);

  // Populate form on campaign change or open
  useEffect(() => {
    if (campaign) {
      setCampaignName(campaign.campaignName || "");
      setCampaignType(campaign.campaignType || "MARKETING");
      setPublicHeading(campaign.publicHeading || "");
      setSubtitle(campaign.subtitle || "");
      setDescription(campaign.description || "");
      setSlug(campaign.slug || "");
      setIsSlugManuallyEdited(true);

      setCoverImageUrl(campaign.coverImageUrl || "");
      setCoverImageAssetId(campaign.payload?.coverImageAssetId ?? null);
      setCoverImageAlt(campaign.coverImageAlt || "");
      setPromotionalLabel(campaign.promotionalLabel || "");
      setSeoMetaTitle(campaign.payload?.seo?.metaTitle || "");
      setSeoMetaDescription(campaign.payload?.seo?.metaDescription || "");
      setSeoOgImageUrl(campaign.payload?.seo?.ogImageUrl || "");
      setSeoOgImageAssetId(campaign.payload?.seo?.ogImageAssetId ?? null);
      setAppearance(resolveCampaignAppearance(campaign.payload?.appearance));

      if (campaign.cta) {
        setCtaLabel(campaign.cta.label || "");
        setCtaTargetType(campaign.cta.targetType || "NONE");
        setCtaTargetReference(campaign.cta.targetReference || "");
      } else {
        setCtaLabel("");
        setCtaTargetType("NONE");
        setCtaTargetReference("");
      }

      const pSel = campaign.propertySelection || campaign.payload?.propertySelection || DEFAULT_PROPERTY_SELECTION;
      setSelectionMethod(pSel.selectionMethod || "AUTOMATIC");
      setFilterCountry(pSel.filters?.country || "");
      setFilterCity(pSel.filters?.city || "");
      setFilterCategory(pSel.filters?.category || "");
      setFilterAmenities(pSel.filters?.amenities || []);
      setFilterMinPrice(pSel.filters?.minPrice ?? "");
      setFilterMaxPrice(pSel.filters?.maxPrice ?? "");
      setFilterFeaturedOnly(Boolean(pSel.filters?.featuredOnly));
      setFilterMinRating(pSel.filters?.minRating ?? "");
      setManualPropertyIds(pSel.manualPropertyIds || []);

      const aud = campaign.audience || campaign.payload?.audience || DEFAULT_AUDIENCE_TARGETING;
      setAudienceType(aud.audienceType || "ALL");
      setVisitorCountries(aud.visitorCountries || []);

      if (campaign.offer) {
        setDiscountType(campaign.offer.discountType || "PERCENTAGE");
        setDiscountValue(campaign.offer.discountValue ?? "");
        setCurrency(campaign.offer.currency || "SAR");
        setFundingSource(campaign.offer.fundingSource || "HOMYZ");
        setPlatformSharePercent(campaign.offer.platformSharePercent ?? 50);
        setHostSharePercent(campaign.offer.hostSharePercent ?? 50);
        setMaxDiscountPerBooking(campaign.offer.maxDiscountPerBooking ?? "");
        setMinBookingAmount(campaign.offer.minBookingAmount ?? "");
        setMinStayNights(campaign.offer.minStayNights ?? "");
        setCouponCode(campaign.offer.couponCode || "");
        setBudget(campaign.offer.budget ?? "");
        setMaxTotalRedemptions(campaign.offer.maxTotalRedemptions ?? "");
        setMaxRedemptionsPerGuest(campaign.offer.maxRedemptionsPerGuest ?? "");
        setAllowHostDiscountCombinations(Boolean(campaign.offer.allowHostDiscountCombinations));
      } else {
        setDiscountType("PERCENTAGE");
        setDiscountValue("");
        setCurrency("SAR");
        setFundingSource("HOMYZ");
        setPlatformSharePercent(50);
        setHostSharePercent(50);
        setMaxDiscountPerBooking("");
        setMinBookingAmount("");
        setMinStayNights("");
        setCouponCode("");
        setBudget("");
        setMaxTotalRedemptions("");
        setMaxRedemptionsPerGuest("");
        setAllowHostDiscountCombinations(false);
      }

      if (campaign.schedule) {
        setStartImmediately(Boolean(campaign.schedule.startImmediately));
        setStartAtLocal(toLocalDatetimeString(campaign.schedule.startAt));
        setEndAtLocal(toLocalDatetimeString(campaign.schedule.endAt));
        setTimezone(campaign.schedule.timezone || "UTC");
      } else {
        setStartImmediately(false);
        setStartAtLocal("");
        setEndAtLocal("");
        setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
      }
    } else {
      // New campaign reset
      setCampaignName("");
      setCampaignType("MARKETING");
      setPublicHeading("");
      setSubtitle("");
      setDescription("");
      setSlug("");
      setIsSlugManuallyEdited(false);

      setCoverImageUrl("");
      setCoverImageAssetId(null);
      setCoverImageAlt("");
      setPromotionalLabel("");
      setSeoMetaTitle("");
      setSeoMetaDescription("");
      setSeoOgImageUrl("");
      setSeoOgImageAssetId(null);
      setCtaLabel("");
      setCtaTargetType("NONE");
      setCtaTargetReference("");
      setAppearance({ ...DEFAULT_CAMPAIGN_APPEARANCE });

      setSelectionMethod("AUTOMATIC");
      setFilterCountry("");
      setFilterCity("");
      setFilterCategory("");
      setFilterAmenities([]);
      setFilterMinPrice("");
      setFilterMaxPrice("");
      setFilterFeaturedOnly(false);
      setFilterMinRating("");
      setManualPropertyIds([]);
      setManualPropertiesList([]);

      setAudienceType("ALL");
      setVisitorCountries([]);

      setDiscountType("PERCENTAGE");
      setDiscountValue("");
      setCurrency("SAR");
      setFundingSource("HOMYZ");
      setPlatformSharePercent(50);
      setHostSharePercent(50);
      setMaxDiscountPerBooking("");
      setMinBookingAmount("");
      setMinStayNights("");
      setCouponCode("");
      setBudget("");
      setMaxTotalRedemptions("");
      setMaxRedemptionsPerGuest("");
      setAllowHostDiscountCombinations(false);

      setStartImmediately(false);
      setStartAtLocal("");
      setEndAtLocal("");
      setTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
    }

    setActiveTab(initialTab);
    setErrorMessage(null);
    setPreviewSummary(null);
  }, [campaign, initialTab, isOpen]);

  // Load details of manual properties if any
  useEffect(() => {
    if (manualPropertyIds.length > 0) {
      fetch(`/api/v1/admin/cms/campaigns/properties?limit=50&q=`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.data?.items) {
            const idSet = new Set(manualPropertyIds);
            const matching = data.data.items.filter((item: ListingPickerItem) => idSet.has(item.id));
            setManualPropertiesList(matching);
          }
        })
        .catch(() => {});
    } else {
      setManualPropertiesList([]);
    }
  }, [manualPropertyIds]);

  const handleNameChange = (name: string) => {
    setCampaignName(name);
    if (!isSlugManuallyEdited) {
      setSlug(generateCampaignSlug(name));
    }
  };

  const handlePlatformShareChange = (val: number | "") => {
    setPlatformSharePercent(val);
    if (typeof val === "number" && val >= 0 && val <= 100) {
      setHostSharePercent(100 - val);
    }
  };

  const handleHostShareChange = (val: number | "") => {
    setHostSharePercent(val);
    if (typeof val === "number" && val >= 0 && val <= 100) {
      setPlatformSharePercent(100 - val);
    }
  };

  // Add/Remove Manual Property
  const handleAddManualProperty = (property: ListingPickerItem) => {
    if (!manualPropertyIds.includes(property.id)) {
      setManualPropertyIds([...manualPropertyIds, property.id]);
      setManualPropertiesList([...manualPropertiesList, property]);
    }
  };

  const handleRemoveManualProperty = (id: string) => {
    setManualPropertyIds(manualPropertyIds.filter((pId) => pId !== id));
    setManualPropertiesList(manualPropertiesList.filter((p) => p.id !== id));
  };

  const handleMoveManualProperty = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= manualPropertyIds.length) return;

    const newIds = [...manualPropertyIds];
    const [movedId] = newIds.splice(index, 1);
    newIds.splice(targetIndex, 0, movedId);
    setManualPropertyIds(newIds);

    const newList = [...manualPropertiesList];
    const [movedProp] = newList.splice(index, 1);
    newList.splice(targetIndex, 0, movedProp);
    setManualPropertiesList(newList);
  };

  // Visitor country tag management
  const handleAddVisitorCountry = () => {
    const code = visitorCountryInput.trim().toUpperCase();
    if (code && !visitorCountries.includes(code)) {
      setVisitorCountries([...visitorCountries, code]);
      setVisitorCountryInput("");
    }
  };

  const handleRemoveVisitorCountry = (code: string) => {
    setVisitorCountries(visitorCountries.filter((c) => c !== code));
  };

  // Construct current CampaignPayload
  const buildCurrentPayload = useCallback((): CampaignPayload => {
    return {
      campaignName: campaignName.trim(),
      campaignType,
      publicHeading: publicHeading.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      slug: slug.trim(),
      coverImageAssetId,
      coverImageUrl: coverImageUrl.trim(),
      coverImageAlt: coverImageAlt.trim(),
      promotionalLabel: promotionalLabel.trim(),
      seo: {
        metaTitle: seoMetaTitle.trim(),
        metaDescription: seoMetaDescription.trim(),
        ogImageUrl: seoOgImageUrl.trim(),
        ogImageAssetId: seoOgImageAssetId,
      },
      appearance,
      cta: {
        label: ctaLabel.trim(),
        targetType: ctaTargetType,
        targetReference: ctaTargetReference.trim(),
      },
      propertySelection: {
        selectionMethod,
        filters: {
          country: filterCountry.trim() || null,
          city: filterCity.trim() || null,
          category: filterCategory.trim() || null,
          amenities: filterAmenities,
          minPrice: typeof filterMinPrice === "number" ? filterMinPrice : null,
          maxPrice: typeof filterMaxPrice === "number" ? filterMaxPrice : null,
          featuredOnly: filterFeaturedOnly,
          minRating: typeof filterMinRating === "number" ? filterMinRating : null,
        },
        manualPropertyIds,
      },
      audience: {
        audienceType,
        visitorCountries,
      },
      offer: {
        discountType: campaignType === "MARKETING" ? null : discountType,
        discountValue: campaignType === "MARKETING" ? null : typeof discountValue === "number" ? discountValue : null,
        currency,
        fundingSource: campaignType === "MARKETING" ? null : fundingSource,
        platformSharePercent:
          campaignType === "MARKETING" || fundingSource !== "SHARED"
            ? null
            : typeof platformSharePercent === "number"
            ? platformSharePercent
            : null,
        hostSharePercent:
          campaignType === "MARKETING" || fundingSource !== "SHARED"
            ? null
            : typeof hostSharePercent === "number"
            ? hostSharePercent
            : null,
        maxDiscountPerBooking:
          campaignType === "MARKETING" ? null : typeof maxDiscountPerBooking === "number" ? maxDiscountPerBooking : null,
        minBookingAmount:
          campaignType === "MARKETING" ? null : typeof minBookingAmount === "number" ? minBookingAmount : null,
        minStayNights:
          campaignType === "MARKETING" ? null : typeof minStayNights === "number" ? minStayNights : null,
        couponCode: campaignType === "COUPON" ? normalizeCouponCode(couponCode) : null,
        budget: typeof budget === "number" ? budget : null,
        maxTotalRedemptions: typeof maxTotalRedemptions === "number" ? maxTotalRedemptions : null,
        maxRedemptionsPerGuest: typeof maxRedemptionsPerGuest === "number" ? maxRedemptionsPerGuest : null,
        allowHostDiscountCombinations,
      },
      schedule: {
        startImmediately,
        startAt: toIsoString(startAtLocal),
        endAt: toIsoString(endAtLocal),
        timezone,
      },
    };
  }, [
    campaignName,
    campaignType,
    publicHeading,
    subtitle,
    description,
    slug,
    coverImageAssetId,
    coverImageUrl,
    coverImageAlt,
    promotionalLabel,
    seoMetaTitle,
    seoMetaDescription,
    seoOgImageUrl,
    seoOgImageAssetId,
    appearance,
    ctaLabel,
    ctaTargetType,
    ctaTargetReference,
    selectionMethod,
    filterCountry,
    filterCity,
    filterCategory,
    filterAmenities,
    filterMinPrice,
    filterMaxPrice,
    filterFeaturedOnly,
    filterMinRating,
    manualPropertyIds,
    audienceType,
    visitorCountries,
    discountType,
    discountValue,
    currency,
    fundingSource,
    platformSharePercent,
    hostSharePercent,
    maxDiscountPerBooking,
    minBookingAmount,
    minStayNights,
    couponCode,
    budget,
    maxTotalRedemptions,
    maxRedemptionsPerGuest,
    allowHostDiscountCombinations,
    startImmediately,
    startAtLocal,
    endAtLocal,
    timezone,
  ]);

  // Fetch real database eligibility preview when Preview tab is activated
  const loadEligibilityPreview = useCallback(async () => {
    setIsLoadingPreview(true);
    setPreviewError(null);
    try {
      const payload = buildCurrentPayload();
      const res = await fetch("/api/v1/admin/cms/campaigns/eligibility-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign?.id,
          payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || "Failed to load eligibility preview");
      }
      setPreviewSummary(data.data.summary);
      setPreviewProperties(data.data.properties || []);
    } catch (err: unknown) {
      setPreviewError(err instanceof Error ? err.message : "Failed to load real database preview");
    } finally {
      setIsLoadingPreview(false);
    }
  }, [buildCurrentPayload, campaign]);

  useEffect(() => {
    if (activeTab === 5) {
      loadEligibilityPreview();
    }
  }, [activeTab, loadEligibilityPreview]);

  // Validation checks
  const validationErrors = useMemo(() => {
    const errors: string[] = [];
    if (!campaignName.trim()) errors.push("Campaign name is required.");
    if (!publicHeading.trim()) errors.push("Public heading is required.");
    if (!slug.trim()) errors.push("Unique slug is required.");

    if (selectionMethod === "MANUAL" && manualPropertyIds.length === 0) {
      errors.push("Manual selection requires at least one selected property.");
    }

    if (campaignType !== "MARKETING") {
      if (!discountType) errors.push("Discount type must be selected.");
      if (typeof discountValue !== "number" || discountValue <= 0) {
        errors.push("Discount value must be greater than zero.");
      }
      if (discountType === "PERCENTAGE" && typeof discountValue === "number" && discountValue > 100) {
        errors.push("Percentage discount cannot exceed 100%.");
      }
      if (!fundingSource) errors.push("Funding source must be selected.");
      if (fundingSource === "SHARED") {
        const p = typeof platformSharePercent === "number" ? platformSharePercent : 0;
        const h = typeof hostSharePercent === "number" ? hostSharePercent : 0;
        if (p + h !== 100) {
          errors.push(`Shared funding must total 100% (currently ${p + h}%).`);
        }
      }
      if (campaignType === "COUPON") {
        const normalized = normalizeCouponCode(couponCode);
        if (!normalized || normalized.length < 2) {
          errors.push("Coupon campaign requires a valid coupon code (min 2 characters).");
        }
      }
    }

    if (
      ctaLabel.trim()
      && ["DESTINATION", "PROPERTY", "INTERNAL_PAGE"].includes(ctaTargetType)
      && !ctaTargetReference.trim()
    ) {
      errors.push(`Select a target before publishing a ${ctaTargetType.toLowerCase().replace("_", " ")} CTA.`);
    }
    if (
      ctaLabel.trim() &&
      ctaTargetType === "INTERNAL_PAGE" &&
      ctaTargetReference.trim() &&
      (!ctaTargetReference.startsWith("/") || ctaTargetReference.startsWith("//"))
    ) {
      errors.push("Internal CTA routes must start with a single '/'.");
    }

    if (startAtLocal && endAtLocal) {
      const s = new Date(startAtLocal).getTime();
      const e = new Date(endAtLocal).getTime();
      if (e <= s) {
        errors.push("End date and time must be after start date and time.");
      }
    }

    return errors;
  }, [
    campaignName,
    publicHeading,
    slug,
    selectionMethod,
    manualPropertyIds,
    campaignType,
    discountType,
    discountValue,
    fundingSource,
    platformSharePercent,
    hostSharePercent,
    couponCode,
    ctaLabel,
    ctaTargetType,
    ctaTargetReference,
    startAtLocal,
    endAtLocal,
  ]);

  const appearanceValidationError = Object.entries(appearance).find(([key, value]) =>
    key === "overlayOpacity"
      ? typeof value !== "number" || value < 0 || value > 80
      : !/^#[0-9A-F]{6}$/.test(value as string),
  );
  const appearanceContrastWarnings = [
    contrastRatio(appearance.ctaTextColor, appearance.ctaBackgroundColor) < 4.5 ? "CTA text may be difficult to read against its button background." : null,
    contrastRatio(appearance.badgeTextColor, appearance.badgeBackgroundColor) < 4.5 ? "Promotional badge text may be difficult to read." : null,
  ].filter(Boolean) as string[];
  const isValid = validationErrors.length === 0 && !appearanceValidationError;

  // Save Draft
  const handleSaveDraft = async () => {
    if (!campaignName.trim() || !publicHeading.trim() || !slug.trim()) {
      const message = "Please fill out campaign name, public heading, and slug before saving.";
      setErrorMessage(message);
      toast.error(message, { title: "Campaign save failed" });
      setActiveTab(0);
      return;
    }
    if (appearanceValidationError) {
      const message = `Fix the ${appearanceValidationError[0]} appearance value before saving.`;
      setErrorMessage(message);
      toast.error(message, { title: "Campaign save failed" });
      setActiveTab(1);
      return;
    }

    setSavingDraft(true);
    setErrorMessage(null);

    try {
      const payload = buildCurrentPayload();
      let res: Response;

      if (isEdit && campaign?.id) {
        res = await fetch(`/api/v1/admin/cms/campaigns/${campaign.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
      } else {
        res = await fetch("/api/v1/admin/cms/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(campaignApiErrorMessage(data, "Failed to save draft."));
      }

      onSaved(data.data);
      toast.success(
        isEdit
          ? `Campaign "${data.data.campaignName}" draft updated. The published homepage remains unchanged until you publish.`
          : `Campaign "${data.data.campaignName}" draft created successfully.`,
        { title: "Campaign saved" },
      );
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred while saving draft.";
      setErrorMessage(message);
      toast.error(message, { title: "Campaign save failed" });
    } finally {
      setSavingDraft(false);
    }
  };

  // Publish
  const handlePublish = async () => {
    if (!isValid) {
      const message = validationErrors[0] || "Fix the appearance color values before publishing.";
      setErrorMessage(message);
      toast.error(message, { title: "Campaign publish failed" });
      setActiveTab(appearanceValidationError ? 1 : 5);
      return;
    }

    setPublishing(true);
    setErrorMessage(null);

    try {
      const payload = buildCurrentPayload();
      let targetId = campaign?.id;

      if (!targetId) {
        const createRes = await fetch("/api/v1/admin/cms/campaigns", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload }),
        });
        const createData = await createRes.json();
        if (!createRes.ok) {
          throw new Error(campaignApiErrorMessage(createData, "Failed to create campaign draft before publishing."));
        }
        targetId = createData.data.id;
      }

      const pubRes = await fetch(`/api/v1/admin/cms/campaigns/${targetId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const pubData = await pubRes.json();
      if (!pubRes.ok) {
        throw new Error(campaignApiErrorMessage(pubData, "Failed to publish campaign."));
      }

      onSaved(pubData.data);
      toast.success(`Campaign "${pubData.data.campaignName}" is now live. Homepage content has been refreshed.`, {
        title: "Campaign published",
      });
      onClose();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred while publishing.";
      setErrorMessage(message);
      toast.error(message, { title: "Campaign publish failed" });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <ModalOverlay
      isOpen={isOpen}
      onClose={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
    >
      <div className="relative mx-auto flex h-[90vh] max-h-[900px] w-full max-w-[1050px] flex-col rounded-2xl bg-white shadow-2xl ring-1 ring-black/5 dark:bg-zinc-900">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
              <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                {isEdit ? "Edit Campaign" : "Create Promotional Campaign"}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {CAMPAIGN_TYPE_METADATA[campaignType].label} • Phase 01 Campaign Architecture
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 dark:hover:bg-zinc-800"
            aria-label="Close modal"
          >
            <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Tabs Navigation */}
        <div className="flex shrink-0 border-b border-zinc-200 bg-zinc-50/60 px-6 overflow-x-auto dark:border-zinc-800 dark:bg-zinc-900/50">
          <nav className="flex space-x-1 py-2" aria-label="Tabs">
            {TABS.map((tabLabel, idx) => {
              const isActive = activeTab === idx;
              return (
                <button
                  key={tabLabel}
                  type="button"
                  onClick={() => setActiveTab(idx)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-white text-zinc-900 shadow-xs ring-1 ring-zinc-200/80 dark:bg-zinc-800 dark:text-white dark:ring-zinc-700"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
                  }`}
                >
                  {tabLabel}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Error Alert Banner */}
        {errorMessage && (
          <div className="mx-6 mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
            <div className="flex items-center gap-2">
              <svg className="size-4 shrink-0 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-600 hover:text-rose-800"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Scrollable Modal Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 text-zinc-800 dark:text-zinc-200">
          {/* TAB 1: Basic Information */}
          {activeTab === 0 && (
            <div className="space-y-6">
              {/* Campaign Type Selector Cards */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  Campaign Engine &amp; Type <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {CAMPAIGN_TYPES.map((typeKey) => {
                    const meta = CAMPAIGN_TYPE_METADATA[typeKey];
                    const isSelected = campaignType === typeKey;
                    return (
                      <button
                        key={typeKey}
                        type="button"
                        onClick={() => setCampaignType(typeKey)}
                        className={`flex flex-col text-left rounded-xl p-4 border transition cursor-pointer ${
                          isSelected
                            ? "border-amber-500 bg-amber-50/50 dark:border-amber-400 dark:bg-amber-950/20 ring-1 ring-amber-500"
                            : "border-zinc-200 hover:border-zinc-300 bg-white dark:border-zinc-800 dark:bg-zinc-800/40"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {meta.label}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                              isSelected
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200"
                                : "bg-zinc-100 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300"
                            }`}
                          >
                            {meta.badgeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Two Column Form Layout */}
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    Campaign Name (Admin Only) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={campaignName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Summer Getaways 2026"
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <p className="mt-1 text-xs text-zinc-500">Internal title used by admins in reporting and tables.</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    Unique Campaign Slug <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setIsSlugManuallyEdited(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                    }}
                    placeholder="summer-getaways-2026"
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm font-mono text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <p className="mt-1 text-xs text-zinc-500">Canonical URL identifier. Auto-generated from name.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    Public Headline (Guest-Facing) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={publicHeading}
                    onChange={(e) => setPublicHeading(e.target.value)}
                    placeholder="e.g. Discover Luxury Villas in Dubai"
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    Subtitle (Optional)
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Save on premier stays across the UAE"
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                  Campaign Description
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide promotional context, editorial details, or booking instructions..."
                  className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3 dark:border-zinc-700 dark:bg-zinc-800/40">
                <div>
                  <h4 className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    Optional SEO &amp; Social Sharing Metadata
                  </h4>
                  <p className="mt-0.5 text-[11px] text-zinc-500">
                    Applied only when this campaign is published, active, and open to public audiences. Private or coupon codes are never exposed automatically.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Meta Title (Optional)
                    </label>
                    <input
                      type="text"
                      value={seoMetaTitle}
                      onChange={(e) => setSeoMetaTitle(e.target.value)}
                      placeholder={publicHeading || campaignName || "Uses published campaign heading"}
                      maxLength={160}
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Social Sharing Image (Optional)
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSeoMediaPickerOpen(true)}
                        className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
                      >
                        {seoOgImageUrl ? "Change SEO Image" : "Select SEO Image"}
                      </button>
                      {seoOgImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setSeoOgImageUrl("");
                            setSeoOgImageAssetId(null);
                          }}
                          className="text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Meta Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={seoMetaDescription}
                    onChange={(e) => setSeoMetaDescription(e.target.value)}
                    placeholder={subtitle || "Defaults to public campaign summary"}
                    maxLength={320}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Content & Media */}
          {activeTab === 1 && (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  Campaign Cover Image
                </label>
                <div className="flex flex-col sm:flex-row items-start gap-4">
                  {coverImageUrl ? (
                    <div className="relative size-36 shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
                      <img
                        src={coverImageUrl}
                        alt={coverImageAlt || "Campaign cover"}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCoverImageUrl("");
                          setCoverImageAssetId(null);
                        }}
                        className="absolute top-1.5 right-1.5 rounded-full bg-zinc-900/80 p-1 text-white hover:bg-zinc-950"
                        title="Remove image"
                      >
                        <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <div className="flex size-36 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50 text-zinc-400">
                      <svg className="size-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}

                  <div className="flex-1 space-y-3">
                    <button
                      type="button"
                      onClick={() => setMediaPickerOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 transition cursor-pointer"
                    >
                      <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                      </svg>
                      Select From Media Library
                    </button>
                    <p className="text-xs text-zinc-500">
                      High resolution horizontal photo (16:9 or 2:1 ratio recommended). Never use random property photos.
                    </p>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Image Alt Text (Accessibility &amp; SEO)
                      </label>
                      <input
                        type="text"
                        value={coverImageAlt}
                        onChange={(e) => setCoverImageAlt(e.target.value)}
                        placeholder="e.g. Panoramic view of beachfront luxury villa in Dubai"
                        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 pt-2 border-t border-zinc-100">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    Promotional Tag / Badge Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={promotionalLabel}
                    onChange={(e) => setPromotionalLabel(e.target.value)}
                    placeholder="e.g. Eid Special, Limited Time, Summer Deal"
                    className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-zinc-500">Displayed as a pill badge on the card header.</p>
                </div>

              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                    CTA Destination Action
                  </label>
                  <select
                    value={ctaTargetType}
                    onChange={(e) => {
                      const targetType = e.target.value as CtaTargetType;
                      setCtaTargetType(targetType);
                      setCtaTargetReference("");
                      if (targetType === "NONE") setCtaLabel("");
                    }}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="NONE">No Button / Editorial Banner Only</option>
                    <option value="CAMPAIGN_PROPERTIES">Show Campaign Property Results</option>
                    <option value="DESTINATION">Link to Featured Destination</option>
                    <option value="PROPERTY">Link to Specific Published Listing</option>
                    {/* <option value="INTERNAL_PAGE">Internal Platform Route (/search, /destinations, etc.)</option> */}
                  </select>
                </div>

                {ctaTargetType !== "NONE" && (
                  <div>
                    <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
                      CTA Button Text
                    </label>
                    <input
                      type="text"
                      value={ctaLabel}
                      onChange={(e) => setCtaLabel(e.target.value)}
                      placeholder="e.g. Explore Deals, Book Now, View Properties"
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                )}

                {ctaTargetType === "DESTINATION" && (
                  <SearchableFilterCombobox
                    key="campaign-destination-cta"
                    label="Select Destination"
                    placeholder="Choose a published featured destination"
                    value={ctaTargetReference}
                    onChange={setCtaTargetReference}
                    loadOptions={(query, _page, signal, selected) => loadCtaReferenceOptions("destination", query, signal, selected)}
                    cacheScope="campaign-destination-cta"
                    portal
                  />
                )}

                {ctaTargetType === "PROPERTY" && (
                  <SearchableFilterCombobox
                    key="campaign-property-cta"
                    label="Select Published Listing"
                    placeholder="Choose a published listing"
                    value={ctaTargetReference}
                    onChange={setCtaTargetReference}
                    loadOptions={(query, _page, signal, selected) => loadCtaReferenceOptions("property", query, signal, selected)}
                    cacheScope="campaign-property-cta"
                    portal
                  />
                )}

                {ctaTargetType === "INTERNAL_PAGE" && (
                  <div>
                    <label className="block text-sm font-medium text-zinc-800 mb-1">
                      Route Path <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={ctaTargetReference}
                      onChange={(e) => setCtaTargetReference(e.target.value)}
                      placeholder="/search or /stays"
                      className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Properties & Eligibility Selection (Part 02 core) */}
          {activeTab === 2 && (
            <div className="space-y-6">
              {/* Selection Method Segmented Radio Cards */}
              <div>
                <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-2">
                  Property Selection Method <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {SELECTION_METHODS.map((mKey) => {
                    const meta = SELECTION_METHOD_METADATA[mKey];
                    const isSelected = selectionMethod === mKey;
                    return (
                      <button
                        key={mKey}
                        type="button"
                        onClick={() => setSelectionMethod(mKey)}
                        className={`flex flex-col text-left rounded-xl p-4 border transition cursor-pointer ${
                          isSelected
                            ? "border-amber-500 bg-amber-50/50 dark:border-amber-400 dark:bg-amber-950/20 ring-1 ring-amber-500"
                            : "border-zinc-200 hover:border-zinc-300 bg-white dark:border-zinc-800"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {meta.label}
                          </span>
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-600">
                            {meta.badgeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          {meta.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Automatic Filters Area (for AUTOMATIC and HYBRID) */}
              {(selectionMethod === "AUTOMATIC" || selectionMethod === "HYBRID") && (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-5 space-y-4 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        Automatic Matching Filters
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Properties must match these criteria. All filters are optional.
                      </p>
                    </div>
                    {(filterCountry || filterCity || filterCategory || filterAmenities.length > 0 || filterMinPrice || filterMaxPrice || filterFeaturedOnly || filterMinRating) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterCountry("");
                          setFilterCity("");
                          setFilterCategory("");
                          setFilterAmenities([]);
                          setFilterMinPrice("");
                          setFilterMaxPrice("");
                          setFilterFeaturedOnly(false);
                          setFilterMinRating("");
                        }}
                        className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                      >
                        Clear All Filters
                      </button>
                    )}
                  </div>

                  {/* Location Selection Dropdowns */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Country
                      </label>
                      <select
                        value={filterCountry}
                        onChange={(e) => {
                          setFilterCountry(e.target.value);
                          setFilterCity("");
                        }}
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      >
                        <option value="">All Countries</option>
                        {countries.map((c) => (
                          <option key={c.isoCode} value={c.name}>
                            {c.name} ({c.isoCode})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        City {filterCountry ? `(in ${filterCountry})` : "(Select country first)"}
                      </label>
                      <input
                        type="text"
                        disabled={!filterCountry}
                        value={citySearchQuery || filterCity}
                        onChange={(e) => {
                          setCitySearchQuery(e.target.value);
                          setFilterCity(e.target.value);
                        }}
                        placeholder={filterCountry ? "Type 2+ letters to search cities..." : "Select country first"}
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 disabled:bg-zinc-100 disabled:text-zinc-400 focus:border-amber-500 focus:outline-none"
                      />
                      {cities.length > 0 && filterCountry && (
                        <div className="mt-1 max-h-36 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-sm">
                          {cities.map((city) => (
                            <button
                              key={city.id}
                              type="button"
                              onClick={() => {
                                setFilterCity(city.name);
                                setCitySearchQuery("");
                                setCities([]);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-zinc-800 hover:bg-zinc-100 rounded-lg"
                            >
                              {city.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Category, Rating, Price Range */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Property Category / Type
                      </label>
                      <select
                        value={filterCategory}
                        onChange={(e) => setFilterCategory(e.target.value)}
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      >
                        <option value="">All Categories</option>
                        {PROPERTY_TYPES.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Minimum Guest Rating
                      </label>
                      <select
                        value={filterMinRating}
                        onChange={(e) => setFilterMinRating(e.target.value ? parseFloat(e.target.value) : "")}
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      >
                        <option value="">Any Rating</option>
                        <option value="4.0">★ 4.0 &amp; Above</option>
                        <option value="4.5">★ 4.5 &amp; Above</option>
                        <option value="4.8">★ 4.8 &amp; Above</option>
                      </select>
                    </div>

                    <div className="flex items-center pt-5">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        <input
                          type="checkbox"
                          checked={filterFeaturedOnly}
                          onChange={(e) => setFilterFeaturedOnly(e.target.checked)}
                          className="size-4 rounded border-zinc-300 text-amber-600 focus:ring-amber-500"
                        />
                        <span>Featured Properties Only</span>
                      </label>
                    </div>
                  </div>

                  {/* Price Range */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Min Nightly Price (SAR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={filterMinPrice}
                        onChange={(e) => setFilterMinPrice(e.target.value ? parseFloat(e.target.value) : "")}
                        placeholder="e.g. 200"
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Max Nightly Price (SAR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={filterMaxPrice}
                        onChange={(e) => setFilterMaxPrice(e.target.value ? parseFloat(e.target.value) : "")}
                        placeholder="e.g. 2500"
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Amenities Tags */}
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Required Amenities
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {POPULAR_AMENITIES.map((amenity) => {
                        const isSelected = filterAmenities.includes(amenity.id);
                        return (
                          <button
                            key={amenity.id}
                            type="button"
                            onClick={() => {
                              if (isSelected) {
                                setFilterAmenities(filterAmenities.filter((a) => a !== amenity.id));
                              } else {
                                setFilterAmenities([...filterAmenities, amenity.id]);
                              }
                            }}
                            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                              isSelected
                                ? "bg-amber-600 text-white"
                                : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100"
                            }`}
                          >
                            {amenity.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Property Picker Area (for MANUAL and HYBRID) */}
              {(selectionMethod === "MANUAL" || selectionMethod === "HYBRID") && (
                <div className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-5 space-y-4 dark:border-zinc-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {selectionMethod === "HYBRID" ? "Pinned Manual Properties (Appear First)" : "Hand-Picked Properties"}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Selected: {manualPropertyIds.length} {manualPropertyIds.length === 1 ? "property" : "properties"}
                        {pickerTotal > 0 && ` • ${pickerTotal} available matching filters`}
                      </p>
                    </div>
                  </div>

                  {/* Search Bar for Property Picker */}
                  <div className="relative">
                    <input
                      type="text"
                      value={propertySearchQuery}
                      onChange={(e) => setPropertySearchQuery(e.target.value)}
                      placeholder="Search properties by title, city or ID..."
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 pl-9 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                    />
                    <svg className="absolute left-3 top-2.5 size-4 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>

                  {/* Search Results Picker List */}
                  {pickerLoading ? (
                    <div className="space-y-2 py-3">
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="h-12 w-full animate-pulse rounded-xl bg-zinc-200/60" />
                      ))}
                    </div>
                  ) : pickerResults.length > 0 ? (
                    <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                      {pickerResults.map((prop) => {
                        const isAdded = manualPropertyIds.includes(prop.id);
                        return (
                          <div
                            key={prop.id}
                            className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-2.5 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {prop.photo ? (
                                <img
                                  src={prop.photo}
                                  alt=""
                                  className="size-10 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <div className="size-10 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-400 shrink-0">
                                  🏠
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-medium text-zinc-900 truncate">{prop.title}</p>
                                <p className="text-[11px] text-zinc-500">
                                  {prop.city || "—"}, {prop.country || "—"} • {prop.price} SAR/night • Host: {prop.hostName}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={isAdded}
                              onClick={() => handleAddManualProperty(prop)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer shrink-0 ${
                                isAdded
                                  ? "bg-zinc-100 text-zinc-400 cursor-not-allowed"
                                  : "bg-zinc-900 text-white hover:bg-zinc-800"
                              }`}
                            >
                              {isAdded ? "Added" : "+ Add"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-zinc-500 text-center py-2">
                      No matching properties found. Try a different search keyword.
                    </p>
                  )}

                  {/* Selected Properties Order Table */}
                  {manualPropertyIds.length > 0 && (
                    <div className="pt-2 border-t border-zinc-200">
                      <h4 className="text-xs font-medium text-zinc-800 mb-2">
                        Currently Selected Properties ({manualPropertyIds.length})
                      </h4>
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {manualPropertyIds.map((pId, idx) => {
                          const propObj = manualPropertiesList.find((p) => p.id === pId) || {
                            id: pId,
                            title: `Property (${pId})`,
                            city: null,
                            price: null,
                          };
                          return (
                            <div
                              key={pId}
                              className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-mono text-zinc-400 w-4">#{idx + 1}</span>
                                <span className="font-medium text-zinc-900 truncate max-w-xs">{propObj.title}</span>
                                {propObj.city && <span className="text-zinc-500 text-[11px]">• {propObj.city}</span>}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveManualProperty(idx, "up")}
                                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                                  title="Move Up"
                                >
                                  ▲
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === manualPropertyIds.length - 1}
                                  onClick={() => handleMoveManualProperty(idx, "down")}
                                  className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer"
                                  title="Move Down"
                                >
                                  ▼
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveManualProperty(pId)}
                                  className="rounded p-1 text-rose-600 hover:bg-rose-50 cursor-pointer ml-1"
                                  title="Remove"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Offers & Funding */}
          {activeTab === 3 && (
            <div className="space-y-6">
              {campaignType === "MARKETING" ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 text-sm text-blue-900 space-y-2">
                  <div className="flex items-center gap-2">
                    <svg className="size-5 text-blue-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <h3 className="font-medium text-blue-950">Marketing Campaign (No Financial Discount)</h3>
                  </div>
                  <p className="text-xs text-blue-800 leading-relaxed">
                    This campaign type is strictly editorial. It promotes destinations, collections, or properties without modifying booking prices or requiring host financial funding.
                  </p>
                  <p className="text-xs text-blue-700">
                    All financial offer fields, discount calculations, budget settings, and host participation allocations are automatically disabled.
                  </p>
                </div>
              ) : (
                <>
                  {/* Financial Fields */}
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1">
                        Discount Type <span className="text-rose-500">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {DISCOUNT_TYPES.map((dType) => (
                          <button
                            key={dType}
                            type="button"
                            onClick={() => setDiscountType(dType)}
                            className={`rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                              discountType === dType
                                ? "border-zinc-900 bg-zinc-900 text-white"
                                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                            }`}
                          >
                            {dType === "PERCENTAGE" ? "Percentage (%)" : "Fixed Amount"}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-800 mb-1">
                        Discount Value <span className="text-rose-500">*</span>
                      </label>
                      <div className="flex items-center">
                        <input
                          type="number"
                          min="0"
                          max={discountType === "PERCENTAGE" ? 100 : undefined}
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value ? parseFloat(e.target.value) : "")}
                          placeholder={discountType === "PERCENTAGE" ? "e.g. 15" : "e.g. 200"}
                          className="w-full rounded-xl border border-zinc-200 px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-amber-500 focus:outline-none"
                        />
                        <span className="ml-2 text-xs font-medium text-zinc-500">
                          {discountType === "PERCENTAGE" ? "%" : currency}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Funding Source Selector */}
                  <div>
                    <label className="block text-sm font-medium text-zinc-800 mb-1">
                      Funding Source <span className="text-rose-500">*</span>
                    </label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {FUNDING_SOURCES.map((fSource) => (
                        <button
                          key={fSource}
                          type="button"
                          onClick={() => setFundingSource(fSource)}
                          className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                            fundingSource === fSource
                              ? "border-amber-500 bg-amber-50/50 ring-1 ring-amber-500"
                              : "border-zinc-200 bg-white hover:border-zinc-300"
                          }`}
                        >
                          <span className="block text-xs font-medium text-zinc-900">
                            {FUNDING_SOURCE_LABELS[fSource]}
                          </span>
                          <span className="mt-1 block text-[11px] text-zinc-500">
                            {fSource === "HOMYZ" && "100% funded by platform. Host consent not required."}
                            {fSource === "HOST" && "100% funded by Host. Requires explicit Host authorization."}
                            {fSource === "SHARED" && "Co-funded between Homyz and Host according to configured split."}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Shared Split Controls */}
                  {fundingSource === "SHARED" && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
                      <h4 className="text-xs font-medium text-amber-950 uppercase tracking-wide">
                        Shared Contribution Allocation
                      </h4>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">
                            Homyz Contribution (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={platformSharePercent}
                            onChange={(e) => handlePlatformShareChange(e.target.value ? parseFloat(e.target.value) : "")}
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">
                            Host Contribution (%)
                          </label>
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={hostSharePercent}
                            onChange={(e) => handleHostShareChange(e.target.value ? parseFloat(e.target.value) : "")}
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-amber-800">
                        Combined contributions must equal 100%. Host must authorize this exact contribution.
                      </p>
                    </div>
                  )}

                  {/* Coupon Code Input */}
                  {campaignType === "COUPON" && (
                    <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-2">
                      <label className="block text-sm font-medium text-purple-950">
                        Unique Promo Code <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                        placeholder="e.g. HOMYZ10, EID2026"
                        className="w-full rounded-xl border border-purple-200 bg-white px-3.5 py-2 font-mono text-sm uppercase text-purple-900 placeholder:text-purple-300 focus:border-purple-500 focus:outline-none"
                      />
                      <p className="text-xs text-purple-700">
                        Normalized automatically. Guests must apply this code during booking checkout.
                      </p>
                    </div>
                  )}

                  {/* Booking Thresholds */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Max Discount Per Booking (SAR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={maxDiscountPerBooking}
                        onChange={(e) => setMaxDiscountPerBooking(e.target.value ? parseFloat(e.target.value) : "")}
                        placeholder="e.g. 500 (Optional)"
                        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Min Booking Amount (SAR)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={minBookingAmount}
                        onChange={(e) => setMinBookingAmount(e.target.value ? parseFloat(e.target.value) : "")}
                        placeholder="e.g. 1000 (Optional)"
                        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">
                        Min Stay (Nights)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={minStayNights}
                        onChange={(e) => setMinStayNights(e.target.value ? parseInt(e.target.value, 10) : "")}
                        placeholder="e.g. 2 (Optional)"
                        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Collapsible Advanced Settings */}
                  <div className="pt-2 border-t border-zinc-100">
                    <button
                      type="button"
                      onClick={() => setShowAdvanced(!showAdvanced)}
                      className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 hover:text-zinc-900 cursor-pointer"
                    >
                      <span>{showAdvanced ? "▼ Hide Advanced Limits" : "▶ Show Advanced Limits (Budget & Caps)"}</span>
                    </button>

                    {showAdvanced && (
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-xl border border-zinc-200 bg-zinc-50/50 p-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">Total Campaign Budget (SAR)</label>
                          <input
                            type="number"
                            min="0"
                            value={budget}
                            onChange={(e) => setBudget(e.target.value ? parseFloat(e.target.value) : "")}
                            placeholder="e.g. 50000"
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">Max Total Redemptions</label>
                          <input
                            type="number"
                            min="1"
                            value={maxTotalRedemptions}
                            onChange={(e) => setMaxTotalRedemptions(e.target.value ? parseInt(e.target.value, 10) : "")}
                            placeholder="e.g. 500"
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">Max Redemptions Per Guest</label>
                          <input
                            type="number"
                            min="1"
                            value={maxRedemptionsPerGuest}
                            onChange={(e) => setMaxRedemptionsPerGuest(e.target.value ? parseInt(e.target.value, 10) : "")}
                            placeholder="e.g. 1"
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 5: Audience & Schedule */}
          {activeTab === 4 && (
            <div className="space-y-6">
              {/* Audience Targeting Section */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Guest Audience Targeting
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Specify which guests are eligible for this campaign promotion.
                  </p>
                </div>

                {/* Audience Segment Radio Cards */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {AUDIENCE_TYPES.map((aKey) => {
                    const meta = AUDIENCE_TYPE_METADATA[aKey];
                    const isSelected = audienceType === aKey;
                    return (
                      <button
                        key={aKey}
                        type="button"
                        onClick={() => setAudienceType(aKey)}
                        className={`flex flex-col text-left rounded-xl p-3.5 border transition cursor-pointer ${
                          isSelected
                            ? "border-amber-500 bg-amber-50/50 ring-1 ring-amber-500"
                            : "border-zinc-200 bg-white hover:border-zinc-300"
                        }`}
                      >
                        <span className="text-xs font-medium text-zinc-900 mb-0.5">{meta.label}</span>
                        <span className="text-[11px] text-zinc-500 leading-relaxed">{meta.description}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Visitor Country Origins */}
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Visitor Country / Origin Restriction (Optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={visitorCountryInput}
                      onChange={(e) => setVisitorCountryInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddVisitorCountry();
                        }
                      }}
                      placeholder="Enter 2-letter ISO country code (e.g. SA, AE, US) and press Add"
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddVisitorCountry}
                      className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 shrink-0 cursor-pointer"
                    >
                      Add Origin
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    Important: Visitor country represents where the guest is located when booking, which is separate from where the property is located. Leave empty to allow visitors from any country.
                  </p>

                  {visitorCountries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {visitorCountries.map((code) => (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 text-white px-2.5 py-1 text-xs font-medium"
                        >
                          <span>{code}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveVisitorCountry(code)}
                            className="text-zinc-400 hover:text-white cursor-pointer"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Schedule Section */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50/50 p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    Campaign Duration &amp; Lifecycle
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Set activation start and expiration timing.
                  </p>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3.5">
                  <div>
                    <span className="block text-xs font-medium text-zinc-900">Start Immediately Upon Publish</span>
                    <span className="block text-[11px] text-zinc-500">Campaign goes active as soon as published without scheduled delay.</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={startImmediately}
                    onChange={(e) => setStartImmediately(e.target.checked)}
                    className="size-4 rounded border-zinc-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Start Date &amp; Time {!startImmediately && "(Required if not immediate)"}
                    </label>
                    <input
                      type="datetime-local"
                      disabled={startImmediately}
                      value={startAtLocal}
                      onChange={(e) => setStartAtLocal(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 disabled:bg-zinc-100 disabled:text-zinc-400 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      End / Expiration Date &amp; Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={endAtLocal}
                      onChange={(e) => setEndAtLocal(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Canonical Schedule Timezone
                  </label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 focus:border-amber-500 focus:outline-none"
                  >
                    {COMMON_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: Preview & Review */}
          {activeTab === 5 && (
            <div className="space-y-6">
              <section className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 dark:border-zinc-700 dark:bg-zinc-800/40">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Text Appearance</h3>
                    <p className="text-[11px] text-zinc-500">Changes update the preview below immediately.</p>
                  </div>
                  <button type="button" onClick={() => setAppearance({ ...DEFAULT_CAMPAIGN_APPEARANCE })} className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50">Reset all</button>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
                  <AppearanceColorControl label="Public Headline Color" value={appearance.headlineColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.headlineColor} onChange={(headlineColor) => setAppearance((current) => ({ ...current, headlineColor }))} />
                  <AppearanceColorControl label="Subtitle Color" value={appearance.subtitleColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.subtitleColor} onChange={(subtitleColor) => setAppearance((current) => ({ ...current, subtitleColor }))} />
                  <AppearanceColorControl label="Description Color" value={appearance.descriptionColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.descriptionColor} onChange={(descriptionColor) => setAppearance((current) => ({ ...current, descriptionColor }))} />
                  <AppearanceColorControl label="CTA Button Text Color" value={appearance.ctaTextColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.ctaTextColor} onChange={(ctaTextColor) => setAppearance((current) => ({ ...current, ctaTextColor }))} />
                  <AppearanceColorControl label="CTA Button Background Color" value={appearance.ctaBackgroundColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.ctaBackgroundColor} onChange={(ctaBackgroundColor) => setAppearance((current) => ({ ...current, ctaBackgroundColor }))} />
                  <AppearanceColorControl label="Promotional Badge Text Color" value={appearance.badgeTextColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.badgeTextColor} onChange={(badgeTextColor) => setAppearance((current) => ({ ...current, badgeTextColor }))} />
                  <AppearanceColorControl label="Promotional Badge Background Color" value={appearance.badgeBackgroundColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.badgeBackgroundColor} onChange={(badgeBackgroundColor) => setAppearance((current) => ({ ...current, badgeBackgroundColor }))} />
                  <AppearanceColorControl label="Banner Overlay Color" value={appearance.overlayColor} defaultValue={DEFAULT_CAMPAIGN_APPEARANCE.overlayColor} onChange={(overlayColor) => setAppearance((current) => ({ ...current, overlayColor }))} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  <label htmlFor="campaign-overlay-opacity" className="font-medium text-zinc-700">Overlay opacity <span className="text-zinc-500">{appearance.overlayOpacity}%</span></label>
                  <input id="campaign-overlay-opacity" type="range" min="0" max="80" step="1" value={appearance.overlayOpacity} onChange={(event) => setAppearance((current) => ({ ...current, overlayOpacity: Number(event.target.value) }))} className="h-1.5 w-44 accent-amber-600" />
                  <p className="text-zinc-500">Display layer only; the original image stays unchanged.</p>
                </div>
                {(appearanceValidationError || appearanceContrastWarnings.length > 0) && <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900"><p className="font-medium">Contrast & validation</p>{appearanceValidationError && <p>Fix the {appearanceValidationError[0]} appearance value before saving.</p>}{appearanceContrastWarnings.map((warning) => <p key={warning}>{warning}</p>)}</div>}
              </section>

              {/* Content Card Preview */}
              <div>
                <h3 className="text-sm font-medium text-zinc-900 mb-3">Live Content Card Preview</h3>
                <div className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-900 shadow-md">
                  {coverImageUrl && (
                    <div className="absolute inset-0">
                      <img
                        src={coverImageUrl}
                        alt={coverImageAlt || "Campaign preview"}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0" style={{ backgroundColor: appearance.overlayColor, opacity: appearance.overlayOpacity / 100 }} />
                  <div className="relative z-10 p-6 sm:p-8 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-white/20 backdrop-blur-md px-3 py-1 text-xs font-medium uppercase tracking-wide">
                        {CAMPAIGN_TYPE_METADATA[campaignType].badgeLabel}
                      </span>
                      {promotionalLabel && (
                        <span className="rounded-full px-3 py-1 text-xs font-medium uppercase tracking-wide" style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}>
                          {promotionalLabel}
                        </span>
                      )}
                      {campaignType === "COUPON" && couponCode && (
                        <span className="rounded-full bg-purple-500/90 text-white px-3 py-1 text-xs font-mono font-medium">
                          CODE: {couponCode}
                        </span>
                      )}
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={{ color: appearance.headlineColor }}>
                      {publicHeading || "Your Public Campaign Heading"}
                    </h2>

                    {subtitle && <p className="max-w-xl text-sm" style={{ color: appearance.subtitleColor }}>{subtitle}</p>}
                    {description && (
                      <p className="max-w-2xl line-clamp-2 text-xs" style={{ color: appearance.descriptionColor }}>{description}</p>
                    )}

                    {ctaTargetType !== "NONE" && ctaLabel && (
                      <div className="pt-2">
                        <span className="inline-block rounded-xl px-4 py-2 text-sm font-medium shadow-sm" style={{ backgroundColor: appearance.ctaBackgroundColor, color: appearance.ctaTextColor }}>
                          {ctaLabel}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Review Breakdown Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 rounded-xl border border-zinc-200 p-4 bg-zinc-50/50 text-xs">
                <div>
                  <span className="text-zinc-500 block">Campaign Name</span>
                  <span className="font-medium text-zinc-900">{campaignName || "—"}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Slug</span>
                  <span className="font-mono font-medium text-zinc-800">{slug || "—"}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Campaign Engine</span>
                  <span className="font-medium text-zinc-900">{CAMPAIGN_TYPE_METADATA[campaignType].label}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Property Selection</span>
                  <span className="font-medium text-zinc-900">{formatSelectionSummary({ selectionMethod, filters: { country: filterCountry, city: filterCity, category: filterCategory }, manualPropertyIds })}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Audience Targeting</span>
                  <span className="font-medium text-zinc-900">{formatAudienceSummary({ audienceType, visitorCountries })}</span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Discount Offer</span>
                  <span className="font-medium text-zinc-900">
                    {campaignType === "MARKETING"
                      ? "None (Marketing)"
                      : discountType === "PERCENTAGE"
                      ? `${discountValue || 0}% off`
                      : `${currency} ${discountValue || 0} off`}
                  </span>
                </div>
              </div>

              {/* Real Server-Side Campaign Eligibility Preview */}
              <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-medium text-zinc-900">
                      Real Database Property Eligibility Preview
                    </h3>
                    <p className="text-xs text-zinc-500">
                      Real-time evaluation against active database listings and host authorization states.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadEligibilityPreview}
                    disabled={isLoadingPreview}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer disabled:opacity-50"
                  >
                    <span>{isLoadingPreview ? "Evaluating..." : "↻ Refresh Preview"}</span>
                  </button>
                </div>

                {isLoadingPreview ? (
                  <div className="space-y-3 py-6">
                    <div className="h-16 w-full animate-pulse rounded-xl bg-zinc-100" />
                    <div className="h-24 w-full animate-pulse rounded-xl bg-zinc-100" />
                  </div>
                ) : previewError ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                    {previewError}
                  </div>
                ) : previewSummary ? (
                  <div className="space-y-4">
                    {/* Eligibility Count Stats */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-center">
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                        <span className="block text-lg font-medium text-zinc-900">{previewSummary.totalMatching}</span>
                        <span className="text-[11px] text-zinc-500">Total Matching</span>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                        <span className="block text-lg font-medium text-emerald-700">{previewSummary.eligiblePropertiesCount}</span>
                        <span className="text-[11px] text-emerald-800">Listing Eligible (Stage A)</span>
                      </div>
                      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                        <span className="block text-lg font-medium text-blue-700">{previewSummary.financiallyReadyCount}</span>
                        <span className="text-[11px] text-blue-800">Offer Ready (Stage B)</span>
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                        <span className="block text-lg font-medium text-amber-700">{previewSummary.awaitingHostCount}</span>
                        <span className="text-[11px] text-amber-800">Awaiting Host Consent</span>
                      </div>
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-3">
                        <span className="block text-lg font-medium text-zinc-700">{previewSummary.excludedCount}</span>
                        <span className="text-[11px] text-zinc-500">Excluded Properties</span>
                      </div>
                    </div>

                    {/* Zero Results Helpful Empty State */}
                    {previewSummary.totalMatching === 0 ? (
                      <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center space-y-2">
                        <div className="text-2xl">🔍</div>
                        <h4 className="text-sm font-medium text-zinc-900">No properties match your current criteria</h4>
                        <p className="text-xs text-zinc-500 max-w-md mx-auto">
                          We checked the database and found 0 published properties matching your selection. Try loosening location filters, adjusting price ranges, or switching from manual to automatic selection.
                        </p>
                      </div>
                    ) : (
                      /* Matching Property Cards Sample */
                      <div className="space-y-2">
                        <h4 className="text-xs font-medium text-zinc-700 uppercase tracking-wide">
                          Sample Properties ({previewProperties.length} shown)
                        </h4>
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {previewProperties.map((prop) => (
                            <div
                              key={prop.id}
                              className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white p-3 text-xs"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {prop.photos && prop.photos[0] ? (
                                  <img
                                    src={prop.photos[0]}
                                    alt=""
                                    className="size-10 rounded-lg object-cover shrink-0"
                                  />
                                ) : (
                                  <div className="size-10 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-400 shrink-0">
                                    🏠
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-medium text-zinc-900 truncate">{prop.title}</span>
                                    <span className="text-[10px] text-zinc-400">({prop.selectionSource})</span>
                                  </div>
                                  <p className="text-[11px] text-zinc-500">
                                    {prop.city || "—"}, {prop.country || "—"} • {prop.price} SAR • Host: {prop.hostName}
                                  </p>
                                  {prop.exclusionReasons && prop.exclusionReasons.length > 0 && (
                                    <p className="text-[11px] text-rose-600 mt-0.5">
                                      Exclusion: {prop.exclusionReasons.join("; ")}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    prop.stageAEligible
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-rose-100 text-rose-800"
                                  }`}
                                >
                                  {prop.stageAEligible ? "Stage A: Eligible" : "Stage A: Ineligible"}
                                </span>

                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                    prop.stageBStatus === "READY"
                                      ? "bg-blue-100 text-blue-800"
                                      : prop.stageBStatus === "AWAITING_HOST_AUTHORIZATION"
                                      ? "bg-amber-100 text-amber-800"
                                      : prop.stageBStatus === "NOT_APPLICABLE"
                                      ? "bg-zinc-100 text-zinc-700"
                                      : "bg-rose-100 text-rose-800"
                                  }`}
                                >
                                  {prop.stageBStatus === "READY" && "Stage B: Ready"}
                                  {prop.stageBStatus === "AWAITING_HOST_AUTHORIZATION" && "Stage B: Awaiting Host"}
                                  {prop.stageBStatus === "HOST_DECLINED" && "Stage B: Declined"}
                                  {prop.stageBStatus === "NOT_APPLICABLE" && "Stage B: N/A"}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Validation Checklist Box */}
              <div className="rounded-xl border border-zinc-200 p-4 space-y-2">
                <h4 className="text-xs font-medium text-zinc-900 uppercase tracking-wide">
                  Configuration Readiness Checklist
                </h4>
                {validationErrors.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-600 font-medium">
                    <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>All mandatory fields, selection rules, and funding configurations are valid.</span>
                  </div>
                ) : (
                  <ul className="space-y-1 text-xs text-rose-600">
                    {validationErrors.map((err, i) => (
                      <li key={i} className="flex items-center gap-1.5">
                        <span>•</span>
                        <span>{err}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-zinc-200 bg-zinc-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2">
            {activeTab > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab(activeTab - 1)}
                className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
              >
                ← Back
              </button>
            )}
            {activeTab < TABS.length - 1 && (
              <button
                type="button"
                onClick={() => setActiveTab(activeTab + 1)}
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                Next →
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={savingDraft || publishing}
              onClick={handleSaveDraft}
              className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
            >
              {savingDraft ? "Saving..." : "Save as Draft"}
            </button>

            <button
              type="button"
              disabled={savingDraft || publishing}
              onClick={handlePublish}
              className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
            >
              {publishing ? "Publishing..." : isEdit && campaign?.publicationState === "PUBLISHED" ? "Update Live" : "Publish Campaign"}
            </button>
          </div>
        </div>
      </div>

      {/* Media Picker Modal */}
      {mediaPickerOpen && (
        <CmsMediaPickerModal
          isOpen={mediaPickerOpen}
          onClose={() => setMediaPickerOpen(false)}
          onSelect={(asset) => {
            setCoverImageUrl(asset.url);
            if (!coverImageAlt && asset.altText) {
              setCoverImageAlt(asset.altText);
            }
            setMediaPickerOpen(false);
          }}
        />
      )}

      {seoMediaPickerOpen && (
        <CmsMediaPickerModal
          isOpen={seoMediaPickerOpen}
          onClose={() => setSeoMediaPickerOpen(false)}
          currentUrl={seoOgImageUrl || coverImageUrl}
          title="Select Campaign Social Sharing Image"
          onSelect={(asset) => {
            setSeoOgImageUrl(asset.url);
            setSeoOgImageAssetId(asset.id);
            setSeoMediaPickerOpen(false);
          }}
        />
      )}
    </ModalOverlay>
  );
}
