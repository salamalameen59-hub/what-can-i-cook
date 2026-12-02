/**
 * Shared pantry-match presenter for cards, recipe detail, kitchen, and history.
 * One canonical ingredient list (recipe detail when known) + one matcher.
 */
import { getRecipeDetail } from "@/data/mock-recipe-details";
import {
  matchRecipeToPantry,
  type PantryLike,
  type RecipeIngredientLike,
  type RecipePantryMatch,
} from "@/lib/ingredient-matching";

/**
 * Canonical ingredients for pantry scoring.
 * Prefer full recipe-detail lines (with amounts/units) so qty-aware matching
 * stays available; fall back to catalog name strings only when detail is missing.
 */
export function ingredientsForPantryMatch(
  recipeId: string,
  fallbackNames: string[] = [],
): RecipeIngredientLike[] {
  const detail = getRecipeDetail(recipeId);
  if (detail && detail.ingredients.length > 0) {
    return detail.ingredients.map((ing) => ({
      name: ing.name,
      amount: ing.amount,
      unit: ing.unit,
    }));
  }
  return fallbackNames.map((name) => ({ name }));
}

/** Score a recipe id against the pantry using the shared ingredient source. */
export function matchRecipeIdToPantry(
  recipeId: string,
  pantry: PantryLike[],
  fallbackNames: string[] = [],
): RecipePantryMatch {
  return matchRecipeToPantry(
    ingredientsForPantryMatch(recipeId, fallbackNames),
    pantry,
  );
}

/**
 * Compact available/missing line used on recipe detail (and anywhere that
 * wants the same numbers as cards without the % label).
 */
export function formatPantryCountLine(match: RecipePantryMatch): string {
  if (match.incomplete) return "Ingredients unknown";
  if (match.emptyPantry) {
    return `0 in kitchen · ${match.total} missing`;
  }
  return `${match.matchCount} in kitchen · ${match.missing.length} missing`;
}
