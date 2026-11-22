import { SITE_NAME, SITE_ORIGIN } from '~/shared/site';

/** The head tags every page needs: its title, description, canonical address and social card. */
export function seo({
  title,
  description,
  path = '/',
  noindex = false,
}: {
  title: string;
  description: string;
  path?: string;
  noindex?: boolean;
}) {
  const canonical = new URL(path, SITE_ORIGIN).href;
  return {
    meta: [
      { title },
      { name: 'description', content: description },
      ...(noindex ? [{ name: 'robots', content: 'noindex, nofollow' }] : []),
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'fr_FR' },
      { property: 'og:site_name', content: SITE_NAME },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: canonical },
    ],
    links: noindex ? [] : [{ rel: 'canonical', href: canonical }],
  };
}

export const ADMIN_DESCRIPTION = 'Espace d’administration.';
