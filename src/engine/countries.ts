import {
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  type CountryCode,
} from 'libphonenumber-js/min';
import { detectBrowserRegion, type DisplayCurrency, type Locale } from './locale';

export interface PhoneCountry {
  readonly code: CountryCode;
  readonly name: string;
  readonly callingCode: string;
  readonly flag: string;
}

const ALL_COUNTRIES = getCountries();

const countryListCache = new Map<string, ReadonlyArray<PhoneCountry>>();

/** Detects the best default phone country from browser region, falling back by locale/currency. */
export function detectDefaultPhoneCountry(locale: Locale, currency: DisplayCurrency): CountryCode {
  const region = detectBrowserRegion();
  if (region && isSupportedCountry(region)) {
    return region;
  }
  if (locale === 'fr' || currency === 'EUR') {
    return 'FR';
  }
  return 'US';
}

/** Countries for the callback phone field: preferred country first, then alphabetical in `locale`. */
export function getPhoneCountries(
  locale: Locale,
  preferredCountry: CountryCode = 'FR',
): ReadonlyArray<PhoneCountry> {
  const cacheKey = `${locale}:${preferredCountry}`;
  const cached = countryListCache.get(cacheKey);
  if (cached) return cached;

  const names = new Intl.DisplayNames([locale], { type: 'region' });
  const list: ReadonlyArray<PhoneCountry> = ALL_COUNTRIES.map((code) => ({
    code,
    name: names.of(code) ?? code,
    callingCode: getCountryCallingCode(code),
    flag: [...code].map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 127397)).join(''),
  })).sort(
    (a, b) =>
      Number(b.code === preferredCountry) - Number(a.code === preferredCountry) ||
      a.name.localeCompare(b.name, locale),
  );

  countryListCache.set(cacheKey, list);
  return list;
}
