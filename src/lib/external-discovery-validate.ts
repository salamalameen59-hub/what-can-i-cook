/**
 * Shared request validation / normalisation for external discovery API.
 */

import { parseIngredientQuery } from "@/lib/external-discovery";

/** Max distinct ingredient tokens accepted per request. */
export const MAX_INGREDIENTS = 12;
/** Max characters per ingredient token. */
export const MAX_INGREDIENT_LENGTH = 40;
/** Hard cap on recipes returned to the client. */
export const MAX_RESULTS = 6;
/**
 * Soft in-memory rate limit (per process). Not production-grade —
 * use edge/WAF limits before any live provider.
 */
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 60;

export type ValidatedIngredients =
  | { ok: true; ingredients: string[] }
  | { ok: false; status: 400; error: string };

function clampToken(raw: string): string | null {
  const t = raw.toLowerCase().trim();
  if (t.length < 2) return null;
  if (t.length > MAX_INGREDIENT_LENGTH) return null;
  // Reject control chars / obvious junk
  if (/[^\p{L}\p{N}\s\-'.]/u.test(t)) return null;
  return t;
}

/**
 * Normalise a free-text query or string array into a bounded ingredient list.
 */
export function validateIngredientsInput(
  input: unknown,
): ValidatedIngredients {
  let rawTokens: string[] = [];

  if (typeof input === "string") {
    rawTokens = parseIngredientQuery(input);
  } else if (Array.isArray(input)) {
    if (input.length > MAX_INGREDIENTS * 2) {
      return {
        ok: false,
        status: 400,
        error: "Too many ingredients in request.",
      };
    }
    for (const item of input) {
      if (typeof item !== "string") {
        return {
          ok: false,
          status: 400,
          error: "Ingredients must be strings.",
        };
      }
      rawTokens.push(item);
    }
  } else if (input == null) {
    return { ok: false, status: 400, error: "Ingredients are required." };
  } else {
    return {
      ok: false,
      status: 400,
      error: "Ingredients must be a string or string array.",
    };
  }

  const seen = new Set<string>();
  const ingredients: string[] = [];
  for (const raw of rawTokens) {
    const token = clampToken(raw);
    if (!token) continue;
    if (seen.has(token)) continue;
    seen.add(token);
    ingredients.push(token);
    if (ingredients.length > MAX_INGREDIENTS) {
      return {
        ok: false,
        status: 400,
        error: `At most ${MAX_INGREDIENTS} ingredients allowed.`,
      };
    }
  }

  if (ingredients.length === 0) {
    return {
      ok: false,
      status: 400,
      error: "Provide at least one valid ingredient.",
    };
  }

  return { ok: true, ingredients };
}

/** Very small process-local rate limiter — not a security boundary. */
const hitBuckets = new Map<string, number[]>();

export function checkInMemoryRateLimit(
  key: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSec?: number } {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const prev = hitBuckets.get(key) ?? [];
  const recent = prev.filter((t) => t >= windowStart);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    hitBuckets.set(key, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  hitBuckets.set(key, recent);
  return { allowed: true };
}

/** Test helper — clears rate-limit buckets. */
export function resetInMemoryRateLimitForTests(): void {
  hitBuckets.clear();
}
