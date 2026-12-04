import { getCountries, getCountryCallingCode, type CountryCode } from 'libphonenumber-js/min';

const names = new Intl.DisplayNames(['en'], { type: 'region' });

export interface PhoneCountry {
  readonly code: CountryCode;
  readonly name: string;
  readonly callingCode: string;
  readonly flag: string;
}

/** Countries for the callback phone field: France first, then alphabetical. */
export const phoneCountries: ReadonlyArray<PhoneCountry> = getCountries()
  .map((code) => ({
    code,
    name: names.of(code) ?? code,
    callingCode: getCountryCallingCode(code),
    flag: [...code].map((letter) => String.fromCodePoint(letter.charCodeAt(0) + 127397)).join(''),
  }))
  .sort(
    (a, b) =>
      Number(b.code === 'FR') - Number(a.code === 'FR') || a.name.localeCompare(b.name, 'en'),
  );
