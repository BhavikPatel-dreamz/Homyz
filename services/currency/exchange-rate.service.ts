import { defaultExchangeRateProvider } from "./exchange-rate-provider";
import type {
  CurrencyConversionResult,
  ExchangeRateProvider,
  ExchangeRateSnapshot,
  RateFreshnessStatus,
  SupportedCurrency,
} from "./currency-contracts";
import { isSupportedCurrency, SUPPORTED_CURRENCIES } from "./currency-contracts";

export type ExchangeRateConversionContext = {
  snapshot: ExchangeRateSnapshot;
  convertAmount: (params: {
    amountCents: number;
    fromCurrency: string;
    toCurrency: string;
  }) => CurrencyConversionResult;
};

export class ExchangeRateService {
  private provider: ExchangeRateProvider;
  private cachedSnapshot: ExchangeRateSnapshot | null = null;
  private cacheExpiresAt = 0;

  constructor(provider: ExchangeRateProvider = defaultExchangeRateProvider) {
    this.provider = provider;
  }

  /**
   * Retrieves active exchange rate snapshot with TTL caching.
   */
  async getRates(): Promise<ExchangeRateSnapshot> {
    const now = Date.now();
    if (this.cachedSnapshot && now < this.cacheExpiresAt) {
      return this.cachedSnapshot;
    }

    try {
      const fresh = await this.provider.getLatestRates("SAR");
      this.cachedSnapshot = fresh;
      this.cacheExpiresAt = now + (fresh.ttlSeconds || 3600) * 1000;
      return fresh;
    } catch (err) {
      if (this.cachedSnapshot) {
        // Return stale cache if provider fails
        return {
          ...this.cachedSnapshot,
          isStale: true,
          source: "FALLBACK_CACHE",
        };
      }
      throw err;
    }
  }

  /**
   * Retrieves status and freshness telemetry for administrative UI.
   */
  async getRatesStatus(): Promise<{
    baseCurrency: SupportedCurrency;
    rates: Partial<Record<SupportedCurrency, number>>;
    freshness: RateFreshnessStatus;
    lastUpdated: string;
    isStale: boolean;
    supportedCurrencies: SupportedCurrency[];
  }> {
    const snapshot = await this.getRates();
    const isCached = Date.now() < this.cacheExpiresAt;
    const freshness: RateFreshnessStatus = snapshot.isStale
      ? "STALE_FALLBACK"
      : isCached
        ? "CACHED"
        : "LIVE";

    return {
      baseCurrency: snapshot.baseCurrency,
      rates: snapshot.rates,
      freshness,
      lastUpdated: snapshot.fetchedAt,
      isStale: snapshot.isStale,
      supportedCurrencies: [...SUPPORTED_CURRENCIES],
    };
  }

  /**
   * Captures one exchange-rate snapshot for an authoritative quote. Campaign
   * thresholds, discount caps, funding and budget consumption must all use the
   * same snapshot, rather than independently refreshed rates.
   */
  async createConversionContext(params?: { rateDateKey?: string }): Promise<ExchangeRateConversionContext> {
    const snapshot = params?.rateDateKey
      ? await this.provider.getHistoricalRates(params.rateDateKey, "SAR")
      : await this.getRates();
    return {
      snapshot,
      convertAmount: (input) => this.convertWithSnapshot(input, snapshot, params?.rateDateKey),
    };
  }

  private convertWithSnapshot(params: {
    amountCents: number;
    fromCurrency: string;
    toCurrency: string;
  }, snapshot: ExchangeRateSnapshot, rateDateKey?: string): CurrencyConversionResult {
    const fromCode = params.fromCurrency.trim().toUpperCase();
    const toCode = params.toCurrency.trim().toUpperCase();
    if (!isSupportedCurrency(fromCode) || !isSupportedCurrency(toCode)) {
      throw new Error("A campaign exchange rate is unavailable for this currency pair.");
    }
    const amountCents = Math.round(params.amountCents);

    if (fromCode === toCode) {
      return {
        originalAmountCents: amountCents,
        originalCurrency: fromCode,
        convertedAmountCents: amountCents,
        targetCurrency: toCode,
        exchangeRateUsed: 1,
        rateDateKey: rateDateKey || snapshot.fetchedAt.slice(0, 10),
        rateTimestamp: snapshot.fetchedAt,
        rateSource: "IDENTITY",
        isStaleRate: snapshot.isStale,
        precision: 2,
      };
    }

    const fromRateToSar = snapshot.rates[fromCode];
    const toRateFromSar = snapshot.rates[toCode];
    if (
      !Number.isFinite(fromRateToSar) || !Number.isFinite(toRateFromSar)
      || !fromRateToSar || !toRateFromSar || fromRateToSar <= 0 || toRateFromSar <= 0
    ) {
      throw new Error("A campaign exchange rate is temporarily unavailable for this currency pair.");
    }

    const effectiveCrossRate = toRateFromSar / fromRateToSar;
    return {
      originalAmountCents: amountCents,
      originalCurrency: fromCode,
      convertedAmountCents: Math.round(amountCents * effectiveCrossRate),
      targetCurrency: toCode,
      exchangeRateUsed: effectiveCrossRate,
      rateDateKey: rateDateKey || snapshot.fetchedAt.slice(0, 10),
      rateTimestamp: snapshot.fetchedAt,
      rateSource: snapshot.source,
      isStaleRate: snapshot.isStale,
      precision: 2,
    };
  }

  /**
   * Converts an amount in minor units (cents / halalas) safely between currencies.
   * Preserves integer cents arithmetic without uncontrolled floating-point drift.
   */
  async convertAmount(params: {
    amountCents: number;
    fromCurrency: string;
    toCurrency: string;
    rateDateKey?: string;
  }): Promise<CurrencyConversionResult> {
    const context = await this.createConversionContext({ rateDateKey: params.rateDateKey });
    return context.convertAmount(params);
  }
}

export const exchangeRateService = new ExchangeRateService();
