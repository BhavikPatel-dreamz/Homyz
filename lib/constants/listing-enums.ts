import {
  LISTING_TYPE_DEFINITIONS,
  MASTER_PROPERTY_TYPES,
  PROPERTY_CATEGORIES,
  canonicalizeListingTypeCode,
  canonicalizePropertyTypeCode,
  formatListingClassificationLabel,
  getListingTypeLabel,
  getPropertyCategoryLabel,
  getPropertyTypeDescription,
  getPropertyTypeLabel,
  inferCategoryForPropertyType,
  resolvePropertyCategoryCode,
  type TranslationFn,
} from "./property-classification";

export * from "./property-classification";

export const PROPERTY_TYPES = MASTER_PROPERTY_TYPES.filter((pt) => pt.active).map((pt) => ({
  id: pt.code,
  label: pt.label,
}));

export const LISTING_TYPES = LISTING_TYPE_DEFINITIONS.map((lt) => ({
  id: lt.code,
  label: lt.label,
}));

export const PRIMARY_PROPERTY_CATEGORIES = PROPERTY_CATEGORIES.filter((cat) => cat.active).map((cat) => ({
  id: cat.code,
  label: cat.label,
}));

export const CANCELLATION_POLICIES = [
  { id: "FLEXIBLE", label: "Flexible" },
  { id: "MODERATE", label: "Moderate" },
  { id: "LIMITED", label: "Limited" },
  { id: "FIRM", label: "Firm" },
  { id: "STRICT", label: "Strict" },
] as const;

const CANCELLATION_POLICY_ALIASES: Record<string, string> = {
  FLEXIBLE: "FLEXIBLE",
  MODERATE: "MODERATE",
  LIMITED: "LIMITED",
  FIRM: "FIRM",
  STRICT: "STRICT",
  SUPER_STRICT: "STRICT",
  "SUPER STRICT": "STRICT",
};

const ACCESSIBILITY_ALIASES: Record<string, string> = {
  disabled_parking: "accessible_parking",
  accessible_parking: "accessible_parking",
  "accessible parking": "accessible_parking",
  "accessible parking spot": "accessible_parking",
  lit_path: "lit_path",
  "lit path": "lit_path",
  step_free_access: "step_free_access",
  step_free: "step_free_access",
  "step free access": "step_free_access",
  "step-free access": "step_free_access",
  "step free": "step_free_access",
  wide_entrance: "wide_entrance",
  "wide entrance": "wide_entrance",
  "guest entrance wider than 32 inches": "wide_entrance",
  pool_hoist: "pool_hoist",
  "swimming pool or hot tub hoist": "pool_hoist",
  ceiling_hoist: "ceiling_hoist",
  "ceiling or mobile hoist": "ceiling_hoist",
};

export interface AccessibilityFeatureDetail {
  featureId: string;
  photos: string[];
}

const CANCELLATION_POLICY_LABELS: Record<string, string> = Object.fromEntries(
  CANCELLATION_POLICIES.map(({ id, label }) => [id, label])
);

function canonicalizeEnum(value: string | undefined | null, aliasMap: Record<string, string>, fallback: string): string {
  if (value === undefined || value === null) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  const upper = trimmed.toUpperCase();
  const normalized = upper
    .replace(/&/g, "AND")
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  if (aliasMap[upper]) return aliasMap[upper];
  if (aliasMap[normalized]) return aliasMap[normalized];
  if (aliasMap[trimmed]) return aliasMap[trimmed];
  return normalized || fallback;
}

export function canonicalPropertyType(value: string | undefined | null): string {
  return canonicalizePropertyTypeCode(value, "APARTMENT");
}

export function propertyTypeLabel(value: string | undefined | null, t?: TranslationFn): string {
  return getPropertyTypeLabel(value, t);
}

export function propertyTypeDescription(value: string | undefined | null, t?: TranslationFn): string {
  return getPropertyTypeDescription(value, t);
}

export function propertyCategoryLabel(value: string | undefined | null, t?: TranslationFn): string {
  return getPropertyCategoryLabel(value, t);
}

export { formatListingClassificationLabel };

export function normalizeMostLikeSelection(value: string | undefined | null): string {
  const direct = resolvePropertyCategoryCode(value);
  if (direct) return direct;
  return inferCategoryForPropertyType(value, null);
}

export function canonicalListingType(value: string | undefined | null): string {
  return canonicalizeListingTypeCode(value, "ENTIRE_PLACE");
}

export function listingTypeLabel(value: string | undefined | null, t?: TranslationFn): string {
  return getListingTypeLabel(value, t);
}

export function canonicalCancellationPolicy(value: string | undefined | null): string {
  return canonicalizeEnum(value, CANCELLATION_POLICY_ALIASES, "FLEXIBLE");
}

export function cancellationPolicyLabel(value: string | undefined | null, t?: TranslationFn): string {
  const canonical = canonicalCancellationPolicy(value);
  if (t) {
    const key = `host_cancellation_policy_${canonical.toLowerCase()}`;
    const translated = t(key);
    if (translated && translated !== key) return translated;
  }
  return CANCELLATION_POLICY_LABELS[canonical] ?? canonical.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

export function normalizeAccessibilityFeature(input: string | undefined | null): string {
  if (input === undefined || input === null) return "";
  const trimmed = String(input).trim();
  if (!trimmed) return "";
  const lower = trimmed.toLowerCase();
  if (ACCESSIBILITY_ALIASES[lower]) return ACCESSIBILITY_ALIASES[lower];
  const slug = lower.replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  if (ACCESSIBILITY_ALIASES[slug]) return ACCESSIBILITY_ALIASES[slug];
  return slug;
}

export function normalizeAccessibilityFeatureIds(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = normalizeAccessibilityFeature(String(value));
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

export function normalizeAccessibilityFeatureDetails(values: unknown): AccessibilityFeatureDetail[] {
  if (!Array.isArray(values)) return [];

  const details = new Map<string, string[]>();
  for (const value of values) {
    if (!value || typeof value !== "object") continue;
    const record = value as Record<string, unknown>;
    const featureId = normalizeAccessibilityFeature(typeof record.featureId === "string" ? record.featureId : "");
    if (!featureId) continue;
    const photos = Array.isArray(record.photos)
      ? record.photos.filter((photo): photo is string => typeof photo === "string" && photo.trim().length > 0)
      : [];
    const existing = details.get(featureId) ?? [];
    details.set(featureId, [...new Set([...existing, ...photos])].slice(0, 10));
  }

  return Array.from(details, ([featureId, photos]) => ({ featureId, photos }));
}
