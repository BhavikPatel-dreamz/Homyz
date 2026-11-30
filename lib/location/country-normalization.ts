import { Country } from "country-state-city";

export type NormalizedCountry = {
  code: string;
  name: string;
  /** Safe exact values used by legacy listing country fields. */
  storedValues: string[];
};

function normalizeCountryToken(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

// These are search aliases, not location inventory. Country names and ISO codes
// come from country-state-city; aliases cover common terms users enter that are
// not formal ISO display names.
const COUNTRY_ALIASES = new Map<string, string>([
  ["ksa", "SA"],
  ["kingdom of saudi arabia", "SA"],
  ["المملكة العربية السعودية", "SA"],
  ["السعودية", "SA"],
  ["uae", "AE"],
  ["emirates", "AE"],
  ["دولة الإمارات العربية المتحدة", "AE"],
  ["الامارات العربية المتحدة", "AE"],
  ["الإمارات العربية المتحدة", "AE"],
  ["uk", "GB"],
  ["usa", "US"],
  ["us", "US"],
]);

const countriesByCode = new Map(
  Country.getAllCountries().map((country) => [country.isoCode.toUpperCase(), country]),
);
const countryCodeByName = new Map(
  Country.getAllCountries().map((country) => [normalizeCountryToken(country.name), country.isoCode.toUpperCase()]),
);

/**
 * Resolves an ISO code, canonical country name, or a common international
 * alias into one database-safe country identity. It deliberately does not use
 * substring matching, so a country selection cannot broaden to unrelated rows.
 */
export function normalizeCountry(value?: string | null): NormalizedCountry | null {
  const raw = value?.trim();
  if (!raw) return null;

  const token = normalizeCountryToken(raw);
  if (!token) return null;
  const directCode = /^[a-z]{2}$/i.test(raw) ? raw.toUpperCase() : null;
  const code = directCode || COUNTRY_ALIASES.get(token) || countryCodeByName.get(token);
  if (!code) return null;

  const country = countriesByCode.get(code);
  if (!country) return null;
  return {
    code,
    name: country.name,
    storedValues: [country.name, `${country.name} - ${code}`, code],
  };
}

