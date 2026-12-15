import type { MetadataRoute } from 'next';
import { SITE_URL } from '../lib/content';
import { SWITCH_PAGES } from '../lib/switch';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', 'hr/', 'hire/', 'assess/', 'pricing/', 'security/', 'about/', 'contact/', 'switch/', ...SWITCH_PAGES.map((s) => `switch/${s.slug}/`)].map((p) => ({ url: `${SITE_URL}/${p}` }));
}
