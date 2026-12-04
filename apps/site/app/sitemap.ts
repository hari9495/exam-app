import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/content';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', 'hr/', 'hire/', 'assess/', 'pricing/', 'security/', 'about/', 'contact/'].map((p) => ({ url: `${SITE_URL}/${p}` }));
}
