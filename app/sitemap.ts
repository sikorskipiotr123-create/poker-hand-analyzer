import type { MetadataRoute } from 'next';
import { HOME_PATH, isPublicSearchEnvironment, SITE_URL } from '../lib/site-seo';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isPublicSearchEnvironment()) return [];
  const languages = { pl: SITE_URL + HOME_PATH.pl, en: SITE_URL + HOME_PATH.en, 'x-default': SITE_URL + '/' };
  return [
    ...Object.values(HOME_PATH).map(path => ({ url: SITE_URL + path, alternates: { languages } })),
    { url: SITE_URL + '/privacy' },
    { url: SITE_URL + '/contact' },
  ];
}
