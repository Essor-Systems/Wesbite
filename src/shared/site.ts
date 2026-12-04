/** The public origin, used for canonical URLs and cross-origin checks. */
export const SITE_ORIGIN = 'https://essorsystems.com';
/** Hosts that may submit forms besides the request's own origin. */
export const TRUSTED_ORIGINS: ReadonlyArray<string> = [SITE_ORIGIN, 'https://www.essorsystems.com'];
/** The team inbox that receives audit requests via Resend. */
export const CONTACT_INBOX = 'contact@essorsystems.com';
export const SITE_NAME = 'Essor Systems';
