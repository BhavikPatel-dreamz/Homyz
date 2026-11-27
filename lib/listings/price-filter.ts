import { convertCurrency, getCurrencySymbol, LISTING_CURRENCY } from "@/lib/currency";

export interface PriceRangeBounds {
  min: number;
  max: number;
}

export interface DisplayPriceBounds {
  availableMin: number;
  availableMax: number;
  hasPriceRange: boolean;
}

/** Converts a DB minor-unit price (SAR halalas) to floor display major units. */
export function dbMinorToDisplayMin(
  minorUnits: number,
  displayCurrency: string = LISTING_CURRENCY,
): number {
  if (!Number.isFinite(minorUnits) || minorUnits <= 0) return 0;
  const convertedMinor = convertCurrency(minorUnits, LISTING_CURRENCY, displayCurrency);
  return Math.max(0, Math.floor(convertedMinor / 100));
}

/** Converts a DB minor-unit price (SAR halalas) to ceil display major units. */
export function dbMinorToDisplayMax(
  minorUnits: number,
  displayCurrency: string = LISTING_CURRENCY,
): number {
  if (!Number.isFinite(minorUnits) || minorUnits <= 0) return 0;
  const convertedMinor = convertCurrency(minorUnits, LISTING_CURRENCY, displayCurrency);
  return Math.max(0, Math.ceil(convertedMinor / 100));
}

/** Converts a DB minor-unit price (SAR halalas) to rounded display major units. */
export function dbMinorToDisplayPrice(
  minorUnits: number,
  displayCurrency: string = LISTING_CURRENCY,
): number {
  if (!Number.isFinite(minorUnits) || minorUnits <= 0) return 0;
  const convertedMinor = convertCurrency(minorUnits, LISTING_CURRENCY, displayCurrency);
  return Math.max(0, Math.round(convertedMinor / 100));
}

/** Converts a display major-unit price back to DB minor units (SAR halalas). */
export function displayMajorToDbMinor(
  displayMajor: number,
  displayCurrency: string = LISTING_CURRENCY,
): number {
  if (!Number.isFinite(displayMajor) || displayMajor <= 0) return 0;
  const convertedMinor = convertCurrency(displayMajor * 100, displayCurrency, LISTING_CURRENCY);
  return Math.max(0, Math.round(convertedMinor));
}

/** Computes display-currency slider bounds from the search context's DB price range. */
export function getDisplayPriceBounds(
  availablePriceRange?: PriceRangeBounds,
  displayCurrency: string = LISTING_CURRENCY,
): DisplayPriceBounds {
  const rawMin = Math.max(0, availablePriceRange?.min ?? 0);
  const rawMax = Math.max(rawMin, availablePriceRange?.max ?? 0);
  const availableMin = dbMinorToDisplayMin(rawMin, displayCurrency);
  const availableMax = Math.max(availableMin, dbMinorToDisplayMax(rawMax, displayCurrency));
  return {
    availableMin,
    availableMax,
    hasPriceRange: availableMax > availableMin,
  };
}

/** Resolves the applied DB minor-unit price range into clamped display major units. */
export function resolveAppliedDisplayPriceRange(params: {
  appliedMinMinor?: number;
  appliedMaxMinor?: number;
  availableMin: number;
  availableMax: number;
  hasPriceRange: boolean;
  displayCurrency?: string;
}): { minPrice?: number; maxPrice?: number } {
  const displayCurrency = params.displayCurrency ?? LISTING_CURRENCY;
  const hasMin = typeof params.appliedMinMinor === "number" && Number.isFinite(params.appliedMinMinor);
  const hasMax = typeof params.appliedMaxMinor === "number" && Number.isFinite(params.appliedMaxMinor);

  if (!params.hasPriceRange) {
    return {
      minPrice: hasMin ? dbMinorToDisplayPrice(params.appliedMinMinor!, displayCurrency) : undefined,
      maxPrice: hasMax ? dbMinorToDisplayPrice(params.appliedMaxMinor!, displayCurrency) : undefined,
    };
  }

  const rawDisplayMin = hasMin
    ? dbMinorToDisplayPrice(params.appliedMinMinor!, displayCurrency)
    : params.availableMin;
  const rawDisplayMax = hasMax
    ? dbMinorToDisplayPrice(params.appliedMaxMinor!, displayCurrency)
    : params.availableMax;

  const minPrice = Math.min(Math.max(rawDisplayMin, params.availableMin), params.availableMax);
  const maxPrice = Math.max(Math.min(rawDisplayMax, params.availableMax), minPrice);
  return { minPrice, maxPrice };
}

/**
 * Converts draft display-currency bounds into authoritative DB minor-unit query
 * parameters. Shared by both preview counts (`countOnly=true`) and actual searches.
 */
export function toPriceQueryParams(params: {
  minPrice?: number;
  maxPrice?: number;
  availableMin: number;
  availableMax: number;
  hasPriceRange: boolean;
  displayCurrency?: string;
  fallbackMinMinor?: number;
  fallbackMaxMinor?: number;
}): { minPrice: number | null; maxPrice: number | null } {
  const displayCurrency = params.displayCurrency ?? LISTING_CURRENCY;

  if (!params.hasPriceRange) {
    if (params.minPrice === undefined && params.maxPrice === undefined) {
      return { minPrice: null, maxPrice: null };
    }
    const minMinor =
      typeof params.fallbackMinMinor === "number"
        ? params.fallbackMinMinor
        : typeof params.minPrice === "number"
          ? displayMajorToDbMinor(params.minPrice, displayCurrency)
          : null;
    const maxMinor =
      typeof params.fallbackMaxMinor === "number"
        ? params.fallbackMaxMinor
        : typeof params.maxPrice === "number"
          ? displayMajorToDbMinor(params.maxPrice, displayCurrency)
          : null;
    return { minPrice: minMinor, maxPrice: maxMinor };
  }

  const min = Math.min(Math.max(params.minPrice ?? params.availableMin, params.availableMin), params.availableMax);
  const max = Math.max(Math.min(params.maxPrice ?? params.availableMax, params.availableMax), min);

  const minMinor = min > params.availableMin ? displayMajorToDbMinor(min, displayCurrency) : null;
  let maxMinor = max < params.availableMax ? displayMajorToDbMinor(max, displayCurrency) : null;

  if (minMinor !== null && maxMinor !== null && maxMinor < minMinor) {
    maxMinor = minMinor;
  }

  return { minPrice: minMinor, maxPrice: maxMinor };
}

/** Formats a display major-unit price with consistent currency symbol spacing. */
export function formatDisplayFilterPrice(
  amountMajor: number,
  currencyCodeOrSymbol: string = LISTING_CURRENCY,
): string {
  const symbol = currencyCodeOrSymbol.length === 3 && currencyCodeOrSymbol === currencyCodeOrSymbol.toUpperCase()
    ? getCurrencySymbol(currencyCodeOrSymbol)
    : currencyCodeOrSymbol;
  const formatted = Math.round(amountMajor).toLocaleString("en");
  if (["$", "€", "£", "₹", "¥"].includes(symbol)) {
    return `${symbol}${formatted}`;
  }
  return `${symbol} ${formatted}`;
}
