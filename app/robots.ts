import type { MetadataRoute } from 'next';
import { isPublicSearchEnvironment, SITE_URL } from '../lib/site-seo';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  if (!isPublicSearchEnvironment()) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/' }, sitemap: SITE_URL + '/sitemap.xml' };
}
