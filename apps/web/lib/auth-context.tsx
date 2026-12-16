'use client';

import { refreshProofHeaders } from './native';
import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, setUnauthorizedHandler, signInPath, STAFF_SESSION_KEY } from './api-client';
import { decodeJwtPayload } from './jwt';
import { clearAllRecent } from './yx-recent';
import { removePushOnSignOut } from './yx-push';

interface AuthContextValue {
  accessToken: string | null;
  organizationSlug: string | null;
  role: string | null;
  actingSuperAdmin: boolean;
  actingOrgName: string | null;
  isLoading: boolean;
  /** True after this tab signed out on purpose: the sign-in page then gets no ?next= (that page was the last person's). */
  signedOut: boolean;
  login: (organizationSlug: string, accessToken: string) => void;
  /** Signs out; resolves to the sign-in page this person uses (the staff page for platform staff, else /yx/sign-in). */
  logout: () => Promise<string>;
  switchIntoOrg: (orgId: string) => Promise<void>;
  switchOutOfOrg: () => Promise<void>;
  impersonating: boolean;
  impersonatorEmail: string | null;
  impersonate: (userId: string) => Promise<void>;
  stopImpersonating: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const SLUG_STORAGE_KEY = 'organizationSlug';

// A super_admin "switch into org" mints an access-only acting token; a token refresh (on mount,
// on any 401, or a page reload) reissues the BASE super_admin token and would silently drop the
// acting state, bouncing the user out of the org console. Persisting the acting org id lets
// silentRefresh re-enter the org so the acting session survives refreshes.
const ACTING_ORG_STORAGE_KEY = 'actingOrgId';
// The refresh cookie is HttpOnly, so the browser cannot see whether a session exists. This flag (set with a
// token, cleared when it goes) says "this browser signed in": without it, a fresh visit to the sign-in page
// skips /auth/refresh instead of logging a 401 and spending a slot of the endpoint's strict rate limit.
// localStorage, not sessionStorage: a new tab beside a signed-in one must still pick the session up.
export const SESSION_HINT_KEY = 'yx-session';
function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return true; // storage blocked: behave as before and ask the API
  }
}
function setSessionHint(on: boolean) {
  try {
    if (on) window.localStorage.setItem(SESSION_HINT_KEY, '1');
    else window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* storage blocked */
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [actingSuperAdmin, setActingSuperAdmin] = useState(false);
  const [actingOrgName, setActingOrgName] = useState<string | null>(null);
  const [impersonating, setImpersonating] = useState(false);
  const [impersonatorEmail, setImpersonatorEmail] = useState<string | null>(null);
  const [organizationSlug, setOrganizationSlug] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const accessTokenRef = useRef<string | null>(null);
  accessTokenRef.current = accessToken;
  // Guards against silentRefresh re-entering the acting org more than once (the switch-into call
  // itself goes through apiFetch, whose 401 handler is silentRefresh).
  const restoringActingRef = useRef(false);
  // Several independent triggers can now ask for a refresh close together (401 retry, tab
  // refocus, the polling interval below) -- refresh tokens rotate on every use, so two concurrent
  // /auth/refresh calls would have the second one reuse an already-rotated token and trip the
  // reuse-detection path, revoking the whole session. Collapsing concurrent callers onto the same
  // in-flight request keeps that to one real call at a time.
  const refreshInFlightRef = useRef<Promise<string | null> | null>(null);
  // Cross-tab counterpart of refreshInFlightRef. A useRef lives in ONE tab's heap, so with
  // two tabs open each ran its own 5-minute interval and its own visibility-change refresh --
  // and refresh tokens rotate on every use, so the second tab's call arrived with a token the
  // first had just rotated, tripped reuse detection, and revoked the family: every tab logged
  // out. Measured in production: 119 forced logouts in 10 days, 72 within 10s of another for
  // the same user (ADO #6981). The server now forgives that race inside a short window; this
  // channel makes it rare in the first place by letting the tab that DID refresh hand the new
  // token to the others, so they adopt it instead of racing for their own.
  const refreshChannelRef = useRef<BroadcastChannel | null>(null);
  const queryClient = useQueryClient();

  function applyToken(token: string | null) {
    // A token for a different person (someone signs in where another session was still alive):
    // every cached answer, "who am I" first, belonged to the other person and must go.
    const before = accessTokenRef.current ? decodeJwtPayload(accessTokenRef.current)?.sub : null;
    const after = token ? decodeJwtPayload(token)?.sub : null;
    if (before && after && before !== after) queryClient.clear();
    accessTokenRef.current = token;
    setAccessToken(token);
    setSessionHint(token !== null);
    const payload = token ? decodeJwtPayload(token) : null;
    setRole(payload && typeof payload.role === 'string' ? payload.role : null);
    setActingSuperAdmin(Boolean(payload?.actingSuperAdmin));
    setActingOrgName(payload && typeof payload.actingOrgName === 'string' ? payload.actingOrgName : null);
    setImpersonating(Boolean(payload?.impersonatorUserId));
    setImpersonatorEmail(payload && typeof payload.impersonatorEmail === 'string' ? payload.impersonatorEmail : null);
    // Platform staff sign in again on their own page (api-client signInPath).
    if (typeof window !== 'undefined' && (payload?.role === 'super_admin' || payload?.actingSuperAdmin)) {
      window.sessionStorage.setItem(STAFF_SESSION_KEY, '1');
    }
    // A super_admin has no organizationSlug of their own (they log in without one), so acting
    // into an org left it stuck empty -- which silently disabled useSsoStatus()'s per-org check
    // (it no-ops without a slug) and showed staff actions like "Reset password" for every user
    // regardless of whether the org they were viewing actually had SSO enabled (ADO #6849).
    if (payload && typeof payload.actingOrgSlug === 'string') {
      setOrganizationSlug(payload.actingOrgSlug);
    } else if (payload?.role === 'super_admin' && !payload?.actingSuperAdmin) {
      setOrganizationSlug(null);
    }
  }

  async function silentRefresh(): Promise<string | null> {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }
    const promise = (async () => {
      try {
        // Answer 3347: inside the store app a session tied to the phone key carries the phone's signature.
        const result = await apiFetch('/auth/refresh', { method: 'POST', body: JSON.stringify({}), headers: await refreshProofHeaders() });
        // Refresh returns the BASE session token. If the user was acting into an org, re-enter it so
        // the acting session (and the org sidebar / results it grants) survives the refresh.
        const actingOrgId = typeof window !== 'undefined' ? window.sessionStorage.getItem(ACTING_ORG_STORAGE_KEY) : null;
        const payload = decodeJwtPayload(result.accessToken);
        if (actingOrgId && !restoringActingRef.current && payload?.role === 'super_admin' && !payload?.actingSuperAdmin) {
          restoringActingRef.current = true;
          try {
            const switched = await apiFetch(
              `/auth/super-admin/switch-into/${actingOrgId}`,
              { method: 'POST', body: JSON.stringify({}) },
              result.accessToken,
            );
            applyToken(switched.accessToken);
            refreshChannelRef.current?.postMessage({ type: 'token', accessToken: switched.accessToken });
            return switched.accessToken;
          } catch {
            // The org is gone or access was revoked -- fall back to the base super_admin session.
            if (typeof window !== 'undefined') window.sessionStorage.removeItem(ACTING_ORG_STORAGE_KEY);
          } finally {
            restoringActingRef.current = false;
          }
        }
        applyToken(result.accessToken);
        refreshChannelRef.current?.postMessage({ type: 'token', accessToken: result.accessToken });
        return result.accessToken;
      } catch (error) {
        // Only a definitive 401 (the server saying the refresh token itself is invalid,
        // expired, or revoked) means the session is actually over. Anything else --
        // 429 from the auth endpoints' strict rate limit (easy to trip with several tabs
        // of the app open, each refreshing independently), a network blip, a 5xx -- is
        // transient. Treating those the same as an invalid session would log someone out
        // from under a still-perfectly-valid access token just because one refresh
        // attempt got rate-limited; leave the existing session in place and let the next
        // trigger retry instead.
        if ((error as { status?: number } | undefined)?.status === 401) {
          applyToken(null);
          refreshChannelRef.current?.postMessage({ type: 'signed-out' });
          return null;
        }
        return accessTokenRef.current;
      }
    })();
    refreshInFlightRef.current = promise;
    try {
      return await promise;
    } finally {
      refreshInFlightRef.current = null;
    }
  }

  useEffect(() => {
    setUnauthorizedHandler(silentRefresh);
    const storedSlug = typeof window !== 'undefined' ? window.sessionStorage.getItem(SLUG_STORAGE_KEY) : null;
    if (storedSlug) {
      setOrganizationSlug(storedSlug);
    }
    // Feature-detected: absent BroadcastChannel (very old browsers, some test envs) means
    // exactly today's single-tab behaviour, nothing worse.
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('exam-platform-staff-auth');
      channel.onmessage = (event: MessageEvent<{ type: 'token'; accessToken: string } | { type: 'signed-out' }>) => {
        if (event.data?.type === 'token' && typeof event.data.accessToken === 'string') {
          // Another tab just refreshed. Adopt its token rather than racing for our own --
          // but only if it belongs to the SAME user this tab already holds. Same origin does
          // not mean same person: on a shared machine, user Y logging in beside user X's tab
          // must not hand X's tab Y's session (with X's cached data still on screen).
          const mine = accessTokenRef.current ? decodeJwtPayload(accessTokenRef.current)?.sub : null;
          const theirs = decodeJwtPayload(event.data.accessToken)?.sub;
          if (mine && theirs && mine !== theirs) return;
          applyToken(event.data.accessToken);
        } else if (event.data?.type === 'signed-out') {
          applyToken(null);
          queryClient.removeQueries({ queryKey: ['currentUser'] });
        }
      };
      refreshChannelRef.current = channel;
    }
    if (hasSessionHint()) silentRefresh().finally(() => setIsLoading(false));
    else setIsLoading(false);
    return () => {
      setUnauthorizedHandler(null);
      refreshChannelRef.current?.close();
      refreshChannelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A role change made by another admin only reaches this browser on its next token
  // refresh -- without this, a promoted/demoted user keeps the old role's nav and
  // route gates until the access token naturally expires (up to
  // ACCESS_TOKEN_TTL_SECONDS, 15min by default). `visibilitychange` catches a tab
  // switch away and back; the interval is the fallback for a tab that's the active
  // one the whole time and never fires it, which is the common case for this bug --
  // both the promoter and the promoted user just watching their screens.
  //
  // Deliberately NOT also listening for window `focus`: it fires alongside
  // `visibilitychange` on essentially the same "back to this tab" moment, so it only
  // doubles the request without covering anything extra -- and /auth/refresh is
  // strictly rate-limited (STRICT_AUTH_THROTTLE, apps/api/src/rate-limit-tiers.ts:
  // 5/60s). A user with several tabs of the app open all switching back at once is
  // real; the interval is 5 minutes for the same reason, comfortably inside the
  // 15-minute access-token TTL while keeping the steady-state request rate low.
  useEffect(() => {
    function refreshIfSignedIn() {
      if (accessTokenRef.current) {
        void silentRefresh();
      }
    }
    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        refreshIfSignedIn();
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = setInterval(refreshIfSignedIn, 300_000);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(intervalId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function login(slug: string, token: string) {
    setOrganizationSlug(slug);
    setSignedOut(false);
    applyToken(token);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(SLUG_STORAGE_KEY, slug);
    }
  }

  async function logout(): Promise<string> {
    const target = signInPath();
    // T2-E 52: this device's push subscription goes first, while the session can still remove it.
    await removePushOnSignOut();
    await apiFetch('/auth/logout', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
    setSignedOut(true);
    applyToken(null);
    // Sibling tabs must learn the family is dead, or their next scheduled refresh runs
    // straight into reuse detection against a family this tab just revoked.
    refreshChannelRef.current?.postMessage({ type: 'signed-out' });
    setOrganizationSlug(null);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(SLUG_STORAGE_KEY);
      window.sessionStorage.removeItem(ACTING_ORG_STORAGE_KEY);
      window.sessionStorage.removeItem(STAFF_SESSION_KEY);
    }
    // Ctrl K's Recent list (pages and records this person opened) goes with them.
    clearAllRecent();
    // Every cached answer belonged to the person who left (their permissions, two-step status, records):
    // the next person to sign in on this tab must not see or be routed by any of it.
    queryClient.clear();
    return target;
  }

  async function switchIntoOrg(orgId: string): Promise<void> {
    const result = await apiFetch(
      `/auth/super-admin/switch-into/${orgId}`,
      { method: 'POST', body: JSON.stringify({}) },
      accessTokenRef.current ?? undefined,
    );
    applyToken(result.accessToken);
    if (typeof window !== 'undefined') window.sessionStorage.setItem(ACTING_ORG_STORAGE_KEY, orgId);
  }

  async function switchOutOfOrg(): Promise<void> {
    // Clear the persisted org first so the silentRefresh below returns to the base session
    // instead of re-entering the org we're trying to leave.
    if (typeof window !== 'undefined') window.sessionStorage.removeItem(ACTING_ORG_STORAGE_KEY);
    await apiFetch(
      '/auth/super-admin/switch-out',
      { method: 'POST', body: JSON.stringify({}) },
      accessTokenRef.current ?? undefined,
    ).catch(() => undefined);
    await silentRefresh();
  }

  async function impersonate(userId: string): Promise<void> {
    const result = await apiFetch(
      `/auth/impersonate/${userId}`,
      { method: 'POST', body: JSON.stringify({}) },
      accessTokenRef.current ?? undefined,
    );
    applyToken(result.accessToken);
    queryClient.removeQueries({ queryKey: ['currentUser'] });
  }

  async function stopImpersonating(): Promise<string | null> {
    await apiFetch(
      '/auth/impersonate/stop',
      { method: 'POST', body: JSON.stringify({}) },
      accessTokenRef.current ?? undefined,
    ).catch(() => undefined);
    // silentRefresh restores the admin's own token from the (untouched) refresh cookie.
    // Return its role so the caller can navigate back to the admin's console rather than
    // leaving them on an impersonated-console route their real role can't access.
    const token = await silentRefresh();
    queryClient.removeQueries({ queryKey: ['currentUser'] });
    const payload = token ? decodeJwtPayload(token) : null;
    return payload && typeof payload.role === 'string' ? payload.role : null;
  }

  return (
    <AuthContext.Provider
      value={{
        accessToken,
        organizationSlug,
        role,
        actingSuperAdmin,
        actingOrgName,
        isLoading,
        signedOut,
        login,
        logout,
        switchIntoOrg,
        switchOutOfOrg,
        impersonating,
        impersonatorEmail,
        impersonate,
        stopImpersonating,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
