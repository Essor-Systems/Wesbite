import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  type CountryCode,
} from 'libphonenumber-js/min';
import { detectBrowserRegion, type DisplayCurrency, type Locale } from './locale';

export interface PhoneCountry {
  readonly code: CountryCode;
  readonly name: string;
  readonly searchText: string;
  readonly callingCode: string;
  readonly flag: string;
}

const ALL_COUNTRIES = getCountries();

const MAIN_COUNTRY_BY_CALLING_CODE: Partial<Record<string, CountryCode>> = {
  '1': 'US',
  '7': 'RU',
  '39': 'IT',
  '44': 'GB',
  '47': 'NO',
  '61': 'AU',
  '212': 'MA',
  '262': 'RE',
  '358': 'FI',
  '590': 'GP',
  '599': 'CW',
};

const FIRST_COUNTRY_BY_CALLING_CODE = new Map<string, CountryCode>();
for (const code of ALL_COUNTRIES) {
  const callingCode = getCountryCallingCode(code);
  if (!FIRST_COUNTRY_BY_CALLING_CODE.has(callingCode)) {
    FIRST_COUNTRY_BY_CALLING_CODE.set(callingCode, code);
  }
}

const countryListCache = new Map<string, ReadonlyArray<PhoneCountry>>();

/** Lowercases and strips accents for forgiving country search. */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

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
  const list: ReadonlyArray<PhoneCountry> = ALL_COUNTRIES.map((code) => {
    const name = names.of(code) ?? code;
    const callingCode = getCountryCallingCode(code);
    return {
      code,
      name,
      callingCode,
      searchText: `${normalizeSearchText(name)} ${code.toLowerCase()} +${callingCode} ${callingCode}`,
      flag: [...code].map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 127397)).join(''),
    };
  }).sort(
    (a, b) =>
      Number(b.code === preferredCountry) - Number(a.code === preferredCountry) ||
      a.name.localeCompare(b.name, locale),
  );

  countryListCache.set(cacheKey, list);
  return list;
}

/**
 * Infers the country from a phone string starting with `+` (e.g. `+33` -> `FR`).
 * Returns `null` when `+` is typed with no recognized calling code yet, or keeps
 * `currentCountry` when no leading `+` is present.
 */
export function detectCountryFromPhoneInput(
  rawInput: string,
  currentCountry: CountryCode,
): CountryCode | null {
  const trimmed = rawInput.trimStart();
  if (!trimmed.startsWith('+')) {
    return currentCountry;
  }

  const ayt = new AsYouType();
  ayt.input(trimmed);

  const exactCountry = ayt.getCountry();
  if (exactCountry) {
    return exactCountry;
  }

  const callingCode = ayt.getCallingCode();
  if (!callingCode) {
    return null;
  }

  // Keep the user's explicit selection if it shares the same calling code (e.g. CA +1).
  if (getCountryCallingCode(currentCountry) === callingCode) {
    return currentCountry;
  }

  return (
    MAIN_COUNTRY_BY_CALLING_CODE[callingCode] ??
    FIRST_COUNTRY_BY_CALLING_CODE.get(callingCode) ??
    null
  );
}

/**
 * Replaces or prepends the calling code inside the phone input value when the user
 * chooses a country from the dropdown (so `+33` stays part of the phone number).
 */
export function applyCountryToPhoneInput(rawInput: string, nextCountry: CountryCode): string {
  const nextPrefix = `+${getCountryCallingCode(nextCountry)}`;
  const trimmed = rawInput.trim();

  if (!trimmed) {
    return `${nextPrefix} `;
  }

  if (trimmed.startsWith('+')) {
    const ayt = new AsYouType();
    ayt.input(trimmed);
    const oldCallingCode = ayt.getCallingCode();

    const remainder = oldCallingCode
      ? trimmed.replace(new RegExp(`^\\+${oldCallingCode}\\s*`), '')
      : trimmed.replace(/^\+\d*\s*/, '');

    return remainder ? `${nextPrefix} ${remainder}` : `${nextPrefix} `;
  }

  return `${nextPrefix} ${trimmed}`;
}

export function getPhonePlaceholder(country: CountryCode | null): string {
  if (!country) return '+33 6 12 34 56 78';
  if (country === 'FR') return '+33 6 12 34 56 78';
  if (country === 'US' || country === 'CA') return '+1 555 234 5678';
  if (country === 'GB') return '+44 7700 900077';
  return `+${getCountryCallingCode(country)} 12 34 56 78`;
}
