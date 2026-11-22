// The browser-sized metadata is enough to list countries and their calling codes. The server
// validates numbers against the complete metadata.
import { getCountries, getCountryCallingCode } from 'libphonenumber-js/min';

const names = new Intl.DisplayNames(['fr'], { type: 'region' });

/** Countries for the phone number field: France first, then alphabetical. */
export const phoneCountries = getCountries()
  .map((code) => ({
    code,
    name: names.of(code) ?? code,
    callingCode: getCountryCallingCode(code),
    flag: [...code].map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 127397)).join(''),
  }))
  .sort(
    (a, b) =>
      Number(b.code === 'FR') - Number(a.code === 'FR') || a.name.localeCompare(b.name, 'fr'),
  );
