/**
 * Currencies that Homyz can use as an authoritative listing/booking currency.
 * Keep this list separate from display-only conversion helpers: a campaign
 * discount may use one only when the server-side rate provider has a rate for
 * the pair in the quote snapshot.
 */
export const SUPPORTED_CURRENCIES = [
  "SAR", "USD", "EUR", "AED", "GBP", "CAD", "AUD", "INR", "JPY", "CHF",
  "KWD", "QAR", "BHD", "OMR", "EGP", "JOD", "SGD", "THB", "BRL", "ZAR",
  "TRY", "MYR", "IDR",
] as const;

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export function isSupportedCurrency(currency: string | null | undefined): currency is SupportedCurrency {
  return typeof currency === "string"
    && SUPPORTED_CURRENCIES.includes(currency.trim().toUpperCase() as SupportedCurrency);
}

export type RateFreshnessStatus = "LIVE" | "CACHED" | "STALE_FALLBACK";

export interface ExchangeRateSnapshot {
  baseCurrency: SupportedCurrency;
  /** Rate: 1 unit of baseCurrency = rates[TARGET] units of TARGET. */
  rates: Partial<Record<SupportedCurrency, number>>;
  fetchedAt: string; // ISO timestamp
  source: string; // "SAMA_OFFICIAL_PEG" | "OPEN_EXCHANGE_RATES" | "ECB_REFERENCE" | "FALLBACK_CACHE"
  isStale: boolean;
  ttlSeconds: number;
}

export interface CurrencyConversionResult {
  originalAmountCents: number;
  originalCurrency: SupportedCurrency;
  convertedAmountCents: number;
  targetCurrency: SupportedCurrency;
  exchangeRateUsed: number;
  rateDateKey: string;
  rateTimestamp: string;
  rateSource: string;
  isStaleRate: boolean;
  precision: number; // minor units (2 for SAR/USD/EUR/GBP/AED)
}

export interface ExchangeRateProvider {
  name: string;
  getLatestRates(base?: SupportedCurrency): Promise<ExchangeRateSnapshot>;
  getHistoricalRates(dateKey: string, base?: SupportedCurrency): Promise<ExchangeRateSnapshot>;
}
