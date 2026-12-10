import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { companyOriginPattern } from './auth/company-scope';

const LEADS_PATH = /^\/api\/v1\/leads\/?(\?.*)?$/;

/**
 * CORS per request. The web app (WEB_ORIGIN) and each company's subdomain get credentialed CORS on every route.
 * The marketing site (SITE_ORIGIN) gets only its demo form: POST /leads, never cookies, so a flaw on the
 * public site can never read signed-in API responses.
 */
export function corsOptionsFor(url: string | undefined, origin: string | undefined, env: NodeJS.ProcessEnv = process.env): CorsOptions {
  const site = env.SITE_ORIGIN?.trim();
  if (site && origin === site && LEADS_PATH.test(url ?? '')) {
    return { origin: site, credentials: false, methods: ['POST'], allowedHeaders: ['Content-Type'] };
  }
  const companyOrigins = companyOriginPattern(env.YX_BASE_DOMAIN);
  return {
    origin: companyOrigins ? [env.WEB_ORIGIN ?? '', companyOrigins].filter(Boolean) : env.WEB_ORIGIN,
    credentials: true,
    exposedHeaders: ['Content-Disposition', 'Retry-After'],
  };
}
