import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';
import { TextEncoder, TextDecoder } from 'util';
import { randomUUID } from 'crypto';

// Polyfill for TextEncoder/TextDecoder -- Node's own runtime has these as
// globals, but jest-environment-jsdom does not expose them inside the jsdom
// VM sandbox it creates per test file. The `qrcode` package needs one to
// encode a URL into a QR code.
if (typeof (globalThis as { TextEncoder?: unknown }).TextEncoder === 'undefined') {
  (globalThis as unknown as { TextEncoder: unknown }).TextEncoder = TextEncoder;
}
if (typeof (globalThis as { TextDecoder?: unknown }).TextDecoder === 'undefined') {
  (globalThis as unknown as { TextDecoder: unknown }).TextDecoder = TextDecoder;
}

// Polyfill for crypto.randomUUID -- like TextEncoder above, Node's runtime has this as a global
// but jest-environment-jsdom's VM sandbox doesn't expose it. Client-side id generation
// (e.g. the blueprint stage-rules editor) calls crypto.randomUUID() directly.
if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis, 'crypto', {
    value: { ...(globalThis as { crypto?: object }).crypto, randomUUID },
    configurable: true,
  });
}

// Element-prototype polyfills only apply under jsdom; node-environment tests (e.g. the SSR check)
// have no Element.
if (typeof Element !== 'undefined') {
  // Polyfill for hasPointerCapture - needed for Radix UI components in jsdom
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }

  // Polyfill for scrollIntoView - needed for Radix UI Select in jsdom
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }

  // ProseMirror (the kit's rich text editor) measures ranges and asks which element is under a point when it
  // places the caret or scrolls the selection into view; jsdom has no layout. Same polyfills as the kit's test setup.
  const noRect = { x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON() {} } as DOMRect;
  Range.prototype.getBoundingClientRect ??= () => noRect;
  Range.prototype.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  document.elementFromPoint ??= () => null;
}

// Polyfill for ResizeObserver - needed for Radix UI RadioGroup's bubble
// input (useSize) in jsdom, which jsdom does not implement.
if (typeof (globalThis as { ResizeObserver?: unknown }).ResizeObserver === 'undefined') {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Polyfill for IntersectionObserver -- needed for framer-motion's `whileInView`
// (used by scroll-reveal animations), which jsdom does not implement.
if (typeof (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver === 'undefined') {
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Minimal Fetch API `Response` polyfill.
// jest-environment-jsdom (jsdom itself) does not implement the Fetch API, so
// `global.fetch` mocks that construct `new Response(json, { status })` throw
// `ReferenceError: Response is not defined` even though Node's own runtime has
// a global `fetch`/`Response` -- that global lives in the outer Node realm and
// is not exposed inside the jsdom VM sandbox Jest creates for each test file.
// This implements just the subset (`status`, `ok`, `json()`, `blob()`, `headers`) that the test
// suite's fetch mocks rely on.
if (typeof (globalThis as { Response?: unknown }).Response === 'undefined') {
  class PolyfillHeaders {
    private readonly data: Record<string, string>;

    constructor(init?: Record<string, string>) {
      this.data = init ?? {};
    }

    get(name: string): string | null {
      return this.data[name] ?? null;
    }
  }

  class PolyfillResponse {
    readonly status: number;
    readonly ok: boolean;
    private readonly bodyData: unknown;
    readonly headers: PolyfillHeaders;

    constructor(body?: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
      this.bodyData = body;
      this.status = init.status ?? 200;
      this.ok = this.status >= 200 && this.status < 300;
      this.headers = new PolyfillHeaders(init.headers);
    }

    async json() {
      if (typeof this.bodyData === 'string') {
        return JSON.parse(this.bodyData);
      }
      return undefined;
    }

    async text() {
      if (typeof this.bodyData === 'string') {
        return this.bodyData;
      }
      return '';
    }

    async blob(): Promise<Blob> {
      if (this.bodyData instanceof Blob) {
        return this.bodyData;
      }
      return new Blob([]);
    }
  }

  (globalThis as unknown as { Response: unknown }).Response = PolyfillResponse;
}

// jsdom has no matchMedia; framer-motion's useReducedMotion needs it. Default to "no preference".
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

// Every test runs as a browser that has signed in before: AuthProvider only asks /auth/refresh when this
// hint (set with a token, cleared when the session ends) is present. Tests of the signed-out case clear it.
if (typeof window !== 'undefined') {
  beforeEach(() => {
    try {
      window.localStorage.setItem('yx-session', '1');
    } catch {
      /* node environment */
    }
  });
}

// findBy* / waitFor give up after 1 s by default. A screen's first render in a test file (module start-up, then the
// sign-in refresh, then GET /users/me, then a re-render with the ~430 time-zone options of the profile form) takes about
// 0.9 s on an idle machine and 1.4 s or more while the other jest workers run: the cause of the ProfileForm
// "Unable to find … Jane Recruiter" failures seen only in a full run. Passing tests return as soon as the element
// shows; 4 s matches packages/yx-ui (test-setup.ts) and stays far below the 15 s test timeout.
configure({ asyncUtilTimeout: 4000 });
