/**
 * Reusable external recipe discovery search.
 * Mock provider by default; future live providers map into the same DTO.
 * Ranking is independent of curated Home search.
 */

import { MOCK_EXTERNAL_RECIPES } from "@/data/mock-external-recipes";
import type {
  ExternalDiscoveryQuery,
  ExternalDiscoveryResult,
  ExternalRecipeRef,
} from "@/lib/external-recipe-types";
import { ingredientNamesMatch } from "@/lib/ingredient-matching";

const MAX_RESULTS = 6;

/** Split a free-text Home query into ingredient-like tokens. */
export function parseIngredientQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,;/|]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function normalizeToken(value: string): string {
  return value.toLowerCase().trim();
}

/**
 * Ingredient-line match: use shared identity rules (aliases, plurals, false-match guards).
 * Avoid open substring matching that elevates weak hits.
 */
function ingredientLineMatchesToken(ingredient: string, token: string): boolean {
  if (ingredientNamesMatch(ingredient, token)) return true;
  const ing = normalizeToken(ingredient);
  const t = normalizeToken(token);
  if (!t || !ing || t.length < 3) return false;
  // Exact equality after normalize only for leftover cases identity missed.
  return ing === t;
}

function titleMatchesToken(title: string, token: string): boolean {
  const t = normalizeToken(token);
  if (t.length < 3) return false;
  const parts = title.split(/[\s,/|&-]+/).filter(Boolean);
  if (parts.some((part) => ingredientNamesMatch(part, token))) return true;
  return normalizeToken(title).includes(t);
}

export type ExternalSearchHit = {
  recipe: ExternalRecipeRef;
  /** Ingredient-token hits (primary). */
  ingredientScore: number;
  /** Title/cuisine soft hits (secondary). */
  softScore: number;
};

/**
 * Score an external recipe against query tokens.
 * Ingredient identity hits outrank title-only soft matches.
 */
export function scoreExternalRecipeAgainstTokens(
  recipe: ExternalRecipeRef,
  tokens: string[],
): ExternalSearchHit | null {
  if (tokens.length === 0) return null;
  let ingredientScore = 0;
  let softScore = 0;
  for (const token of tokens) {
    const onIngredient = recipe.ingredients.some((ing) =>
      ingredientLineMatchesToken(ing, token),
    );
    if (onIngredient) {
      ingredientScore += 1;
      continue;
    }
    if (
      titleMatchesToken(recipe.title, token) ||
      (recipe.cuisine != null &&
        normalizeToken(recipe.cuisine).includes(normalizeToken(token)) &&
        normalizeToken(token).length >= 4)
    ) {
      softScore += 1;
    }
  }
  if (ingredientScore + softScore === 0) return null;
  return { recipe, ingredientScore, softScore };
}

function compareExternalHits(a: ExternalSearchHit, b: ExternalSearchHit): number {
  if (b.ingredientScore !== a.ingredientScore) {
    return b.ingredientScore - a.ingredientScore;
  }
  if (b.softScore !== a.softScore) return b.softScore - a.softScore;
  return a.recipe.title.localeCompare(b.recipe.title);
}

/**
 * Search mock (or future provider) external recipes by ingredient tokens.
 * Never returns curated WCIC catalogue entries.
 * Does not use fixture available/missing lists for ranking.
 */
export function searchExternalRecipes(
  ingredients: string[] | string,
  options: { limit?: number } = {},
): ExternalRecipeRef[] {
  const tokens = (
    typeof ingredients === "string"
      ? parseIngredientQuery(ingredients)
      : ingredients.map(normalizeToken).filter((t) => t.length >= 2)
  ).filter(Boolean);

  if (tokens.length === 0) return [];

  const limit = options.limit ?? MAX_RESULTS;
  const ranked = MOCK_EXTERNAL_RECIPES.map((recipe) =>
    scoreExternalRecipeAgainstTokens(recipe, tokens),
  )
    .filter((row): row is ExternalSearchHit => row != null)
    .sort(compareExternalHits)
    .slice(0, limit)
    .map((row) => row.recipe);

  return ranked;
}

/** Structured result helper for callers that want empty/error messaging. */
export function queryExternalDiscovery(
  query: ExternalDiscoveryQuery,
): ExternalDiscoveryResult {
  const recipes = searchExternalRecipes(query.ingredients);
  if (recipes.length === 0) {
    return {
      ok: false,
      reason: "empty",
      message: "No external discoveries for those ingredients yet.",
    };
  }
  return { ok: true, recipes };
}
