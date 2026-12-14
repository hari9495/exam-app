import { useEffect, useState } from 'react';
import type { LiveOtpSignIn } from '@yukthix/ui/lifecycle';
import { API_BASE, apiFetch } from './api-client';
import { yxAuthMessage } from './yx-auth-messages';

// The outside help page (/yx/portal/<company>/<portal>): public calls with no YukthiX sign-in. After the email code the
// API hands out a portal session token; it is sent as X-Portal-Session and kept in this tab only (sessionStorage).

export type PortalError = Error & { status?: number; retryAfterSeconds?: number };

const key = (org: string, portal: string) => `yx-portal:${org}/${portal}`;

export const portalSession = {
  get: (org: string, portal: string): string | null => {
    try {
      return window.sessionStorage.getItem(key(org, portal));
    } catch {
      return null;
    }
  },
  set: (org: string, portal: string, token: string | null) => {
    try {
      if (token) window.sessionStorage.setItem(key(org, portal), token);
      else window.sessionStorage.removeItem(key(org, portal));
    } catch {
      /* storage blocked: the session lasts until the page reloads */
    }
  },
};

/** One call under /desk/portal/<org>/<portal>. Errors carry the status and, on 429, how long to wait. */
export async function portalFetch<T>(org: string, portal: string, path: string, opts: { method?: 'GET' | 'POST'; body?: unknown; token?: string | null } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/desk/portal/${encodeURIComponent(org)}/${encodeURIComponent(portal)}${path}`, {
      method: opts.method ?? 'GET',
      credentials: 'omit',
      headers: { ...(opts.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(opts.token ? { 'X-Portal-Session': opts.token } : {}) },
      ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }),
    });
  } catch {
    throw Object.assign(new Error('We could not reach the help page. Check your connection and try again.'), { status: 0 });
  }
  if (res.ok) return (res.status === 204 ? null : await res.json()) as T;
  const body = (await res.json().catch(() => ({}))) as { message?: string | string[]; retryAfterSeconds?: number; errors?: Record<string, string> };
  const wait = body.retryAfterSeconds ?? Number(res.headers.get('Retry-After') ?? 0);
  const message =
    res.status === 429
      ? `Too many tries. Wait ${wait > 0 ? `${wait} seconds` : 'a minute'} and try again.`
      : (Array.isArray(body.message) ? body.message[0] : body.message) || (res.status >= 500 ? 'Something went wrong on our side. Try again in a moment.' : 'That did not work. Try again.');
  // Answer 1842: per-field messages of a refused raise (400 FIELD_ERRORS) reach the form.
  throw Object.assign(new Error(message), { status: res.status, retryAfterSeconds: wait || undefined, ...(body.errors ? { errors: body.errors } : {}) }) as PortalError;
}

/**
 * The designed portal sign-in (T9 OtpSignIn) on a portal's /code and /verify: refusals in plain words, and a send
 * refused for too many tries says the real wait the API gave ("Try again in 42 seconds").
 */
export function otpSignIn(base: string, onToken: (token: string, email: string) => unknown): LiveOtpSignIn {
  const plain = (e: unknown): never => {
    throw new Error(yxAuthMessage(e, 'That did not work. Try again.'));
  };
  const post = (path: string, body: unknown) => apiFetch(`${base}${path}`, { method: 'POST', body: JSON.stringify(body) }).catch(plain);
  return {
    validMinutes: 5,
    onSendCode: (email) => post('/code', { email }),
    onVerify: async (email, code) => {
      await onToken(((await post('/verify', { email, code })) as { token: string }).token, email);
    },
  };
}

/**
 * The company's display name for a portal sign-in, from the public branding lookup by slug (already public before
 * sign-in; only the name is used). Shows the slug until it loads, or if the lookup fails.
 */
export function usePortalTenant(org: string): string {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (apiFetch(`/organizations/by-slug/${encodeURIComponent(org)}/branding`) as Promise<{ name?: string }>)
      .then((b) => live && setName(b?.name?.trim() || null))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [org]);
  return name ?? org;
}
