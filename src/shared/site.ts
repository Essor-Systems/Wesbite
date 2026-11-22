/** The public origin, used for canonical URLs and cross-origin checks. */
export const SITE_ORIGIN = 'https://essorsystems.com';
/** Hosts that may submit forms and send measurement events, besides the request's own origin. */
export const TRUSTED_ORIGINS: ReadonlyArray<string> = [SITE_ORIGIN, 'https://www.essorsystems.com'];
/** The team inbox. The Worker's email binding may only send here. */
export const CONTACT_INBOX = 'contact@essorsystems.com';
export const SITE_NAME = 'Essor Systems';
