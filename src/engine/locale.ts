export type Locale = 'en' | 'fr';
export type DisplayCurrency = 'EUR' | 'USD';
export type CurrencySymbol = '€' | '$';

const EUROPEAN_REGIONS = new Set([
  'AD',
  'AL',
  'AT',
  'BA',
  'BE',
  'BG',
  'CH',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'EU',
  'FI',
  'FR',
  'GB',
  'GR',
  'HR',
  'HU',
  'IE',
  'IS',
  'IT',
  'LI',
  'LT',
  'LU',
  'LV',
  'MC',
  'ME',
  'MK',
  'MT',
  'NL',
  'NO',
  'PL',
  'PT',
  'RO',
  'RS',
  'SE',
  'SI',
  'SK',
  'SM',
  'VA',
  '150',
]);

const EUROPEAN_LANGUAGES = new Set([
  'bg',
  'cs',
  'da',
  'de',
  'el',
  'es',
  'et',
  'fi',
  'fr',
  'hr',
  'hu',
  'is',
  'it',
  'lt',
  'lv',
  'mt',
  'nb',
  'nl',
  'nn',
  'no',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'sv',
]);

function getBrowserLanguageTags(): readonly string[] {
  if (typeof navigator === 'undefined') return ['en-US'];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages.filter((tag): tag is string => Boolean(tag));
  }
  return navigator.language ? [navigator.language] : ['en-US'];
}

function parseLanguageTag(tag: string): { language: string; region?: string } {
  const normalized = tag.trim().replace(/_/g, '-');
  if (typeof Intl !== 'undefined' && typeof Intl.Locale === 'function') {
    try {
      const parsed = new Intl.Locale(normalized);
      return {
        language: parsed.language.toLowerCase(),
        region: parsed.region?.toUpperCase(),
      };
    } catch {
      // Fallback to simple splitting below
    }
  }

  const parts = normalized.split('-');
  const language = (parts[0] ?? 'en').toLowerCase();
  const regionPart = parts.slice(1).find((part) => /^[a-z]{2}$|^\d{3}$/i.test(part));
  return {
    language,
    region: regionPart?.toUpperCase(),
  };
}

/** Detects the supported UI locale ('en' | 'fr') from browser language preferences. */
export function detectBrowserLocale(): Locale {
  for (const tag of getBrowserLanguageTags()) {
    const { language } = parseLanguageTag(tag);
    if (language === 'fr') return 'fr';
    if (language === 'en') return 'en';
  }
  return 'en';
}

/**
 * Picks EUR for European browser locales/regions and USD otherwise (e.g. en-US).
 */
export function detectDisplayCurrency(): DisplayCurrency {
  const tags = getBrowserLanguageTags();
  const primary = tags[0];
  if (primary) {
    const { language, region } = parseLanguageTag(primary);
    if (region) {
      return EUROPEAN_REGIONS.has(region) ? 'EUR' : 'USD';
    }
    if (EUROPEAN_LANGUAGES.has(language)) {
      return 'EUR';
    }
  }

  if (typeof Intl !== 'undefined') {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz?.startsWith('Europe/')) {
        return 'EUR';
      }
    } catch {
      // Ignore timezone lookup issues
    }
  }

  return 'USD';
}

export function currencyToSymbol(currency: DisplayCurrency): CurrencySymbol {
  return currency === 'EUR' ? '€' : '$';
}

/** Returns the best 2-letter region code from browser preferences, if available. */
export function detectBrowserRegion(): string | null {
  for (const tag of getBrowserLanguageTags()) {
    const { region } = parseLanguageTag(tag);
    if (region && /^[A-Z]{2}$/.test(region) && region !== 'EU') {
      return region;
    }
  }
  return null;
}

export function getNumberLocale(locale: Locale): string {
  return locale === 'fr' ? 'fr-FR' : 'en-US';
}
