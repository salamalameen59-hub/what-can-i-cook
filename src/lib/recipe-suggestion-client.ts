/**
 * Browser client for POST /api/suggest-recipes (mock, temporary suggestions).
 * Never persists anything. Strips the source's claimed tier so the UI can
 * only render the classifier's `match_label`.
 */

import { MAX_INGREDIENTS } from "@/lib/external-discovery-validate";
import {
  MATCH_TIER_LABELS,
  SUGGESTION_NOTICE,
  isRecipeSuggestionId,
  type DisplayRecipeSuggestion,
  type ExtraIngredient,
  type RecipeSuggestionMatchTier,
} from "@/lib/recipe-suggestion-types";

export type RecipeSuggestionClientResult =
  | {
      ok: true;
      notice: string;
      /** Sanitised ingredients the server classified against. */
      ingredients: string[];
      suggestions: DisplayRecipeSuggestion[];
    }
  | { ok: false; error: string; status?: number };

export const SUGGESTION_UNAVAILABLE_MESSAGE =
  "Temporary suggestions are unavailable right now.";

/**
 * Split free text into ingredient entries on commas, semicolons and new
 * lines. Spaces are kept so multi-word names ("ripe plantain") stay whole.
 */
export function parseSuggestionInput(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,;\n]+/)) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** Comma-separated prefill from pantry names, capped at the API limit. */
export function pantrySuggestionInput(
  pantry: { name: string }[],
  max = MAX_INGREDIENTS,
): string {
  return parseSuggestionInput(pantry.map((p) => p.name).join(","))
    .slice(0, max)
    .join(", ");
}

/** Client-side check before any request; the server still validates fully. */
export function checkSuggestionInput(
  ingredients: string[],
): { ok: true } | { ok: false; error: string } {
  if (ingredients.length === 0) {
    return { ok: false, error: "Add at least one ingredient to get ideas." };
  }
  if (ingredients.length > MAX_INGREDIENTS) {
    return {
      ok: false,
      error: `Use at most ${MAX_INGREDIENTS} ingredients (you have ${ingredients.length}).`,
    };
  }
  return { ok: true };
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === "string");
}

function toExtras(v: unknown): ExtraIngredient[] | null {
  if (!Array.isArray(v)) return null;
  const out: ExtraIngredient[] = [];
  for (const e of v) {
    if (
      !e ||
      typeof e !== "object" ||
      typeof (e as { name?: unknown }).name !== "string"
    ) {
      return null;
    }
    const importance = (e as { importance?: unknown }).importance;
    if (importance !== "major" && importance !== "optional_garnish") return null;
    out.push({ name: (e as { name: string }).name, importance });
  }
  return out;
}

/**
 * Rebuild one suggestion from untrusted JSON, keeping only displayable
 * fields. Returns null for anything that is not a well-formed `suggest:` item
 * whose label agrees with its classifier tier.
 */
export function toDisplaySuggestion(raw: unknown): DisplayRecipeSuggestion | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !isRecipeSuggestionId(r.id)) return null;
  if (typeof r.title !== "string" || !r.title.trim()) return null;
  const tier = r.match_tier as RecipeSuggestionMatchTier;
  if (typeof tier !== "string" || !(tier in MATCH_TIER_LABELS)) return null;
  if (r.match_label !== MATCH_TIER_LABELS[tier]) return null;
  if (
    !isStringArray(r.matched_user_ingredients) ||
    !isStringArray(r.assumed_pantry_basics)
  ) {
    return null;
  }
  const extras = toExtras(r.extra_ingredients_needed);
  if (!extras) return null;

  return {
    id: r.id,
    provider: "mock",
    mock: true,
    temporary: true,
    curated: false,
    title: r.title,
    summary: typeof r.summary === "string" ? r.summary : undefined,
    matched_user_ingredients: r.matched_user_ingredients,
    assumed_pantry_basics: r.assumed_pantry_basics,
    extra_ingredients_needed: extras,
    match_tier: tier,
    match_label: MATCH_TIER_LABELS[tier],
    corrections: Array.isArray(r.corrections)
      ? (r.corrections as DisplayRecipeSuggestion["corrections"])
      : [],
  };
}

/**
 * Request temporary suggestions. On any failure returns ok:false so the
 * caller can keep curated Kitchen suggestions working.
 */
export async function fetchRecipeSuggestions(
  ingredients: string[],
  options: { signal?: AbortSignal } = {},
): Promise<RecipeSuggestionClientResult> {
  const check = checkSuggestionInput(ingredients);
  if (!check.ok) return { ok: false, error: check.error, status: 400 };

  try {
    const res = await fetch("/api/suggest-recipes", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ingredients }),
      signal: options.signal,
      cache: "no-store",
    });

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      return { ok: false, error: SUGGESTION_UNAVAILABLE_MESSAGE, status: res.status };
    }

    if (!res.ok) {
      const serverError =
        body &&
        typeof body === "object" &&
        typeof (body as { error?: unknown }).error === "string"
          ? (body as { error: string }).error
          : null;
      // Only 4xx messages describe the user's input; hide anything else.
      const error =
        res.status >= 400 && res.status < 500 && serverError
          ? serverError
          : SUGGESTION_UNAVAILABLE_MESSAGE;
      return { ok: false, error, status: res.status };
    }

    const b = body as Record<string, unknown> | null;
    if (
      !b ||
      typeof b !== "object" ||
      b.ok !== true ||
      b.temporary !== true ||
      b.curated !== false ||
      !Array.isArray(b.suggestions)
    ) {
      return { ok: false, error: SUGGESTION_UNAVAILABLE_MESSAGE, status: res.status };
    }

    const suggestions = b.suggestions
      .map(toDisplaySuggestion)
      .filter((s): s is DisplayRecipeSuggestion => s !== null);

    return {
      ok: true,
      notice: typeof b.notice === "string" ? b.notice : SUGGESTION_NOTICE,
      ingredients: isStringArray(b.ingredients) ? b.ingredients : [],
      suggestions,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, error: "aborted" };
    }
    return { ok: false, error: SUGGESTION_UNAVAILABLE_MESSAGE };
  }
}

export type RecipeSuggestionStatus =
  | { kind: "idle" }
  | { kind: "loading" }
  | {
      kind: "success";
      notice: string;
      ingredients: string[];
      suggestions: DisplayRecipeSuggestion[];
    }
  | { kind: "invalid"; message: string }
  | { kind: "error"; message: string };

/** Apply a client result; an abort keeps the previous status. */
export function applyRecipeSuggestionResult(
  previous: RecipeSuggestionStatus,
  result: RecipeSuggestionClientResult,
): RecipeSuggestionStatus {
  if (result.ok) {
    return {
      kind: "success",
      notice: result.notice,
      ingredients: result.ingredients,
      suggestions: result.suggestions,
    };
  }
  if (result.error === "aborted") return previous;
  if (result.status === 400) {
    return { kind: "invalid", message: result.error };
  }
  return {
    kind: "error",
    message: result.error.trim() || SUGGESTION_UNAVAILABLE_MESSAGE,
  };
}
