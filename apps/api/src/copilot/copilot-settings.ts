/**
 * Copilot part 1 settings. Company settings (Settings › AI) live in the settings registry: copilot.enabled (off until a
 * System Admin switches it on, 3091), copilot.turns_per_hour / turns_per_day (30 / 150, 3096), copilot.keep_days (30,
 * 7-90, 3094) and copilot.india_only (3104). The platform keeps the list of approved AI providers (3104).
 */
export const COPILOT_KEYS = ['copilot.enabled', 'copilot.turns_per_hour', 'copilot.turns_per_day', 'copilot.keep_days', 'copilot.india_only'] as const;

/**
 * Answer 3104: YukthiX's list of approved AI providers, each with a data agreement that bars training on the data, and
 * the region where it processes. A comma list of host=REGION (an ISO country code), e.g. "api.anthropic.com=US". A
 * company's provider is its own key's host (openai-compatible) or Anthropic; a provider not on the list gets no copilot.
 * shortcut: one setting of up to 200 characters (about 8 providers); a table with the agreement's date when it grows.
 */
export const PROVIDERS_KEY = 'copilot.approved_providers';
export const PROVIDERS_DEFAULT = 'api.anthropic.com=US';
export const ANTHROPIC_HOST = 'api.anthropic.com';

const HOST = /^(?=.{1,100}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** The list as host → region, or an error in words. */
export function parseProviders(raw: string): { value: Map<string, string> } | { error: string } {
  const out = new Map<string, string>();
  for (const part of raw.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    const [host, region, ...rest] = part.split('=').map((x) => x.trim());
    if (rest.length || !host || !HOST.test(host) || !region || !/^[a-z]{2}$/.test(region)) return { error: `Approved AI providers: write each as host=REGION, e.g. api.anthropic.com=US ("${part}" is not).` };
    out.set(host, region.toUpperCase());
  }
  return out.size ? { value: out } : { error: 'Approved AI providers: list at least one, e.g. api.anthropic.com=US.' };
}

/** Where Anthropic calls go: the SDK follows ANTHROPIC_BASE_URL when the server sets it (review 6), else api.anthropic.com. */
export function anthropicHost(env: NodeJS.ProcessEnv = process.env): string | null {
  const base = env.ANTHROPIC_BASE_URL?.trim();
  if (!base) return ANTHROPIC_HOST;
  try {
    return new URL(base).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** The host a company's AI calls go to: its own OpenAI-compatible address, else Anthropic (its own key or YukthiX's). */
export function providerHost(org: { aiProvider: string | null; aiBaseUrl: string | null }, env: NodeJS.ProcessEnv = process.env): string | null {
  if (org.aiProvider !== 'openai-compatible') return anthropicHost(env);
  try {
    return org.aiBaseUrl ? new URL(org.aiBaseUrl).hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}
