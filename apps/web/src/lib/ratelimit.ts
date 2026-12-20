import { translator } from "@/i18n/messages";
import type { Locale } from "@/i18n/locales";

/**
 * In-memory sliding-window limiter. Enough for one process (self-host, our single cloud VM);
 * swap for a Postgres-backed one if we ever run several replicas.
 */
const hits = new Map<string, number[]>();
const LOGIN_PER_IP = Math.max(1, Number(process.env.OZVI_LOGIN_PER_IP) || 20);

export const LIMITS = {
  item: { max: 10, windowMs: 60 * 60_000 },
  comment: { max: 30, windowMs: 60 * 60_000 },
  /** Short bursts (scripts, copy-paste floods) on top of the hourly limits. */
  itemBurst: { max: 4, windowMs: 2 * 60_000 },
  commentBurst: { max: 6, windowMs: 60_000 },
  /** Edits and deletions of own posts and comments; moderation by the team. */
  edit: { max: 60, windowMs: 60 * 60_000 },
  vote: { max: 120, windowMs: 60 * 60_000 },
  widgetIp: { max: 30, windowMs: 60 * 60_000 },
  mcpIp: { max: 600, windowMs: 10 * 60_000 },
  mcp: { max: 300, windowMs: 10 * 60_000 },
  ai: { max: 30, windowMs: 60 * 60_000 },
  /** Post translations per viewer (signed-in user or IP); only cache misses count. */
  translate: { max: 60, windowMs: 60 * 60_000 },
  /** English pivots of typed idea titles (cross-language "similar ideas"), per viewer. */
  pivot: { max: 40, windowMs: 60 * 60_000 },
  /** Embeddings of typed idea titles (similar ideas while writing, the question on submit), per viewer. */
  similar: { max: 120, windowMs: 60 * 60_000 },
  /** Sign-in codes per IP an hour (OZVI_LOGIN_PER_IP, default 20; checking codes allows twice as many). */
  loginIp: { max: LOGIN_PER_IP, windowMs: 60 * 60_000 },
  loginVerifyIp: { max: 2 * LOGIN_PER_IP, windowMs: 60 * 60_000 },
  signup: { max: 5, windowMs: 60 * 60_000 },
  /** New free cloud workspaces per IP a day (several accounts from one place; OZVI_FREE_WORKSPACES_PER_IP, default 3). */
  freeWorkspaceIp: { max: Math.max(1, Number(process.env.OZVI_FREE_WORKSPACES_PER_IP) || 3), windowMs: 24 * 60 * 60_000 },
  cimd: { max: 30, windowMs: 10 * 60_000 },
  invite: { max: 20, windowMs: 60 * 60_000 },
  /** Opt-in statistics from self-hosted servers: one a day is normal, a few per IP is plenty. */
  telemetryIp: { max: 10, windowMs: 60 * 60_000 },
  /** Team CSV exports (each one reads the whole filtered list). */
  export: { max: 60, windowMs: 10 * 60_000 },
  /** Import previews and starts (parsing files, calling Canny). */
  import: { max: 60, windowMs: 10 * 60_000 },
  /** Linear/Jira calls on behalf of the team (connect, test, create/link issues). */
  tracker: { max: 30, windowMs: 60_000 },
  /** Public REST API: per token, and per client IP before a token is known (bad or missing tokens). */
  api: { max: 600, windowMs: 10 * 60_000 },
  apiIp: { max: 1200, windowMs: 10 * 60_000 },
} as const;

export function allow(kind: keyof typeof LIMITS, key: string, now = Date.now()): boolean {
  return take(kind, key, now).ok;
}

/** What a limiter call tells an API client (RateLimit-* headers): the cap, what is left, seconds until a slot frees up. */
export interface RateState { ok: boolean; limit: number; remaining: number; resetSeconds: number }

/** Like allow(), with the numbers for RateLimit-Limit / -Remaining / -Reset and Retry-After. */
export function take(kind: keyof typeof LIMITS, key: string, now = Date.now()): RateState {
  const { max, windowMs } = LIMITS[kind];
  const k = `${kind}:${key}`;
  const list = (hits.get(k) ?? []).filter((t) => t > now - windowMs);
  const reset = (l: number[]) => Math.max(1, Math.ceil(((l[0] ?? now) + windowMs - now) / 1000));
  if (list.length >= max) { hits.set(k, list); return { ok: false, limit: max, remaining: 0, resetSeconds: reset(list) }; }
  list.push(now);
  hits.set(k, list);
  if (hits.size > 50_000) for (const [key2, v] of hits) if (!v.some((t) => t > now - 3600_000)) hits.delete(key2);
  return { ok: true, limit: max, remaining: max - list.length, resetSeconds: reset(list) };
}

/** Gives back a slot taken at `at` (an attempt that did not go through should not count against the limit). */
export function release(kind: keyof typeof LIMITS, key: string, at: number): void {
  const k = `${kind}:${key}`;
  const list = hits.get(k);
  const i = list?.lastIndexOf(at) ?? -1;
  if (i >= 0) list!.splice(i, 1);
}

/** Seconds until the first of these limits lets the person in again (0 = none of them is full). */
export function waitFor(...checks: [keyof typeof LIMITS, string][]): number {
  const now = Date.now();
  let wait = 0;
  for (const [kind, key] of checks) {
    const { max, windowMs } = LIMITS[kind];
    const list = (hits.get(`${kind}:${key}`) ?? []).filter((t) => t > now - windowMs);
    if (list.length >= max) wait = Math.max(wait, Math.ceil((list[list.length - max]! + windowMs - now) / 1000));
  }
  return wait;
}

/** `seconds`: how long until it works again (waitFor); the message then says it in minutes. */
export class RateLimitError extends Error {
  constructor(locale: Locale = "sk", readonly seconds = 0) {
    const t = translator(locale, "errors");
    super(seconds > 0 ? t("rateLimitWait", { minutes: Math.max(1, Math.ceil(seconds / 60)) }) : t("rateLimit"));
  }
}

/** The same limit after the MCP backend wrapped it as a tool error: the API still answers 429 with Retry-After. */
export const rateLimited = <E extends Error>(wrapped: E, e: RateLimitError) => Object.assign(wrapped, { rateLimitSeconds: e.seconds || 60 });
