/**
 * Overlay My Kitchen pantry onto external discovery DTOs.
 * Provider/fixture available/missing lists are never shown as live pantry truth.
 */

import {
  matchRecipeToPantry,
  type PantryLike,
  type RecipePantryMatch,
} from "@/lib/ingredient-matching";
import type { ExternalRecipeRef } from "@/lib/external-recipe-types";

export type ExternalPantryMatchStatus = "pending" | "ready";

export type ExternalRecipeWithPantry = ExternalRecipeRef & {
  /** `pending` when My Kitchen has not loaded — do not show counts. */
  pantryMatchStatus: ExternalPantryMatchStatus;
  /** Present when status is ready; null when pending. */
  pantryMatch: RecipePantryMatch | null;
};

/**
 * Recalculate available / missing from `recipe.ingredients` against My Kitchen.
 *
 * @param pantry `null` = pantry not loaded yet (avoid misleading fixture counts).
 *               `[]` = loaded empty pantry (everything missing).
 */
export function withExternalPantryMatch(
  recipe: ExternalRecipeRef,
  pantry: PantryLike[] | null,
): ExternalRecipeWithPantry {
  if (pantry === null) {
    return {
      ...recipe,
      // Clear fixture sample lists so UI cannot accidentally treat them as live.
      availableIngredients: [],
      missingIngredients: [],
      pantryMatchStatus: "pending",
      pantryMatch: null,
    };
  }

  const match = matchRecipeToPantry(recipe.ingredients, pantry);
  return {
    ...recipe,
    availableIngredients: match.available,
    missingIngredients: match.missing,
    pantryMatchStatus: "ready",
    pantryMatch: match,
  };
}

/** Map a list of external refs (ids/attribution unchanged). */
export function mapExternalRecipesWithPantry(
  recipes: readonly ExternalRecipeRef[],
  pantry: PantryLike[] | null,
): ExternalRecipeWithPantry[] {
  return recipes.map((r) => withExternalPantryMatch(r, pantry));
}
