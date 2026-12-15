import { corsOptionsFor } from './cors-options';

const env = { WEB_ORIGIN: 'https://app.example.test', SITE_ORIGIN: 'https://www.example.test' } as NodeJS.ProcessEnv;

describe('corsOptionsFor', () => {
  it('lets the marketing site post to /leads without cookies', () => {
    expect(corsOptionsFor('/api/v1/leads', 'https://www.example.test', env)).toEqual(
      expect.objectContaining({ origin: 'https://www.example.test', credentials: false, methods: ['POST'] }),
    );
  });

  it('gives the marketing site nothing on any other route', () => {
    const o = corsOptionsFor('/api/v1/employees', 'https://www.example.test', env);
    expect(o.origin).toBe('https://app.example.test');
    expect(o.credentials).toBe(true);
  });

  it('does not match look-alike paths', () => {
    expect(corsOptionsFor('/api/v1/leads-export', 'https://www.example.test', env).origin).toBe('https://app.example.test');
  });

  it('keeps the web app credentialed on /leads too', () => {
    expect(corsOptionsFor('/api/v1/leads', 'https://app.example.test', env)).toEqual(expect.objectContaining({ origin: 'https://app.example.test', credentials: true }));
  });

  it('without SITE_ORIGIN behaves exactly as before', () => {
    const o = corsOptionsFor('/api/v1/leads', 'https://www.example.test', { WEB_ORIGIN: 'https://app.example.test' } as NodeJS.ProcessEnv);
    expect(o).toEqual({ origin: 'https://app.example.test', credentials: true, exposedHeaders: ['Content-Disposition', 'Retry-After'] });
  });

  it('adds company subdomains when a base domain is set', () => {
    const o = corsOptionsFor('/api/v1/me', 'https://acme.example.test', { ...env, YX_BASE_DOMAIN: 'example.test' });
    expect(Array.isArray(o.origin) && o.origin.some((x) => x instanceof RegExp && x.test('https://acme.example.test'))).toBe(true);
  });
});
