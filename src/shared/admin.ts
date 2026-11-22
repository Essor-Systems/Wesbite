/** Addresses on this domain may open /admin, as may members of the Cloudflare account. */
export const ADMIN_DOMAIN = 'essorsystems.com';

export type AdminIdentity = { email: string; source: 'access' | 'local' };

/** Shown when a request reaches /admin without a valid Access token. */
export const LOGIN_PATH = '/admin/login';
/** The RGPD erasure page. */
export const ERASURE_PATH = '/admin/donnees';
/** Cloudflare Access serves this path on every domain it protects. */
export const ACCESS_LOGOUT_PATH = '/cdn-cgi/access/logout';

/** What the sign-in page can offer, as worked out by the server. */
export type LoginState = 'elsewhere' | 'access-missing' | 'unverified';

export const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Admin documents are read-only; changes go through server functions. */
export const ADMIN_ONLY_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD']);

export const isAdminPath = (pathname: string) =>
  pathname === '/admin' || pathname.startsWith('/admin/');

/** The report periods, in days; 0 means all time. */
export const PERIOD_DAYS = [7, 30, 90, 0] as const;
export type PeriodDays = (typeof PERIOD_DAYS)[number];
export const PERIOD_LABELS: Record<PeriodDays, string> = {
  7: '7 jours',
  30: '30 jours',
  90: '90 jours',
  0: 'Tout',
};
export const DEFAULT_PERIOD: PeriodDays = 30;
export const periodOf = (days: number | undefined): PeriodDays =>
  PERIOD_DAYS.find((period) => period === days) ?? DEFAULT_PERIOD;
