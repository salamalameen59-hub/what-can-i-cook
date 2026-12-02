/**
 * Home curated ingredient search: filter + honest relevance ranking.
 * Separate from external discovery ranking.
 */

import type { MockRecipe } from "@/data/mock-recipes";
import { parseIngredientQuery } from "@/lib/external-discovery";
import {
  catalogSearchMatches,
  ingredientNamesMatch,
  matchRecipeToPantry,
  type PantryLike,
} from "@/lib/ingredient-matching";
import { listDiscoverableCatalogRecipes } from "@/lib/recipe-catalog";

export type CuratedSearchHit = {
  recipe: MockRecipe;
  /** Ingredient-token overlap with the query (primary). */
  queryScore: number;
  /** Pantry ingredients present on the recipe when pantry was supplied. */
  pantryHits: number;
  /** 0–100 when pantry supplied and recipe has ingredients; else null. */
  pantryPercent: number | null;
};

function tokenHitsRecipe(
  token: string,
  recipe: Pick<MockRecipe, "title" | "tags" | "ingredients">,
): { ingredient: boolean; titleOrTag: boolean } {
  const ingredient =
    recipe.ingredients?.some((ing) => ingredientNamesMatch(ing, token)) ??
    false;
  const titleOrTag =
    catalogSearchMatches(token, {
      title: recipe.title,
      tags: recipe.tags,
    }) && !ingredient;
  return { ingredient, titleOrTag };
}

/**
 * Score a discoverable recipe against a Home ingredient query.
 * Returns null when the recipe should not appear in Matches.
 */
export function scoreCuratedRecipeForQuery(
  query: string,
  recipe: Pick<MockRecipe, "title" | "tags" | "ingredients" | "id">,
  pantry?: PantryLike[] | null,
): Omit<CuratedSearchHit, "recipe"> | null {
  const q = query.trim();
  if (!q) return null;

  const tokens = parseIngredientQuery(q);
  const parts = tokens.length > 0 ? tokens : [q.toLowerCase()];

  let ingredientHits = 0;
  let softHits = 0;
  for (const token of parts) {
    const { ingredient, titleOrTag } = tokenHitsRecipe(token, recipe);
    if (ingredient) ingredientHits += 1;
    else if (titleOrTag) softHits += 1;
  }

  // Whole-query fallback (cuisine-ish / multi-word titles) without double-counting.
  const wholeMatch =
    ingredientHits + softHits === 0 &&
    catalogSearchMatches(q, {
      title: recipe.title,
      tags: recipe.tags,
      ingredients: recipe.ingredients,
    });

  if (ingredientHits + softHits === 0 && !wholeMatch) return null;

  // Ingredient identity hits outweigh title/tag-only soft matches.
  const queryScore = ingredientHits * 4 + softHits + (wholeMatch ? 1 : 0);

  let pantryHits = 0;
  let pantryPercent: number | null = null;
  if (pantry != null) {
    const match = matchRecipeToPantry(recipe.ingredients ?? [], pantry);
    pantryHits = match.matchCount;
    pantryPercent = match.percent;
  }

  return { queryScore, pantryHits, pantryPercent };
}

function compareHits(a: CuratedSearchHit, b: CuratedSearchHit): number {
  if (b.queryScore !== a.queryScore) return b.queryScore - a.queryScore;
  if (b.pantryHits !== a.pantryHits) return b.pantryHits - a.pantryHits;
  const ap = a.pantryPercent ?? -1;
  const bp = b.pantryPercent ?? -1;
  if (bp !== ap) return bp - ap;
  return a.recipe.title.localeCompare(b.recipe.title);
}

/**
 * Full discoverable catalogue search for Home Matches.
 * @param pantry `null`/omitted = do not boost by pantry; `[]` = empty kitchen (0 hits).
 */
export function searchCuratedRecipesForHome(
  query: string,
  options: { pantry?: PantryLike[] | null } = {},
): CuratedSearchHit[] {
  const q = query.trim();
  if (!q) return [];

  const pantry = options.pantry;
  const hits: CuratedSearchHit[] = [];
  for (const recipe of listDiscoverableCatalogRecipes()) {
    const scored = scoreCuratedRecipeForQuery(q, recipe, pantry);
    if (!scored) continue;
    hits.push({ recipe, ...scored });
  }
  return hits.sort(compareHits);
}

/**
 * Ingredient tip tokens drawn from the discoverable catalogue (frequent names).
 * Soft suggestions only — never imply a guaranteed match.
 */
export function catalogueSearchTipIngredients(limit = 5): string[] {
  const counts = new Map<string, number>();
  for (const recipe of listDiscoverableCatalogRecipes()) {
    const seen = new Set<string>();
    for (const raw of recipe.ingredients ?? []) {
      const key = raw.toLowerCase().trim();
      if (key.length < 3 || key.includes("optional")) continue;
      if (seen.has(key)) continue;
      seen.add(key);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([name]) => name);
}

/** Honest empty-search tip — does not promise a recipe for the tip ingredients. */
export function emptyCuratedSearchTip(query: string): string {
  const tips = catalogueSearchTipIngredients(5);
  const tipList =
    tips.length > 0
      ? tips.slice(0, 4).join(", ")
      : "garlic, rice, chickpeas, okra";
  return `No curated matches for “${query.trim()}” yet. Common catalogue ingredients include ${tipList} — searching them may surface recipes when those ingredients appear in a dish, not a guarantee.`;
}

export function emptySearchToastTip(query: string): string {
  const tips = catalogueSearchTipIngredients(4);
  const tipList =
    tips.length > 0 ? tips.slice(0, 3).join(", ") : "garlic, rice, chickpeas";
  return `No matches for “${query.trim()}” yet. You could try ingredients that appear often in the catalogue (${tipList}) — results depend on what’s listed.`;
}
