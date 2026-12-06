import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * True for a temporary suggestion id, raw or percent-encoded
 * (`suggest%3Amock%3A…` as it can arrive in a route param).
 */
export function isSuggestionRouteId(id: string): boolean {
  return isRecipeSuggestionId(id) || isRecipeSuggestionId(safeDecode(id));
}

/** `/recipe/[id]` href, or null for ids that have no recipe page. */
export function recipeDetailHref(id: string): string | null {
  if (!id || isSuggestionRouteId(id)) return null;
  return `/recipe/${id}`;
}

/** `/cook/[id]` href, or null for ids that cannot enter Cooking Mode. */
export function cookModeHref(id: string): string | null {
  if (!id || isSuggestionRouteId(id)) return null;
  return `/cook/${id}`;
}
