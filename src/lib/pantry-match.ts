/**
 * Shared pantry-match presenter for cards, recipe detail, kitchen, and history.
 * One canonical ingredient list (recipe detail when known) + one matcher.
 */
import { getRecipeDetail } from "@/data/mock-recipe-details";
import {
  matchRecipeToPantry,
  normalizeIngredientName,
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
 * Cupboard basics most kitchens keep but rarely log in My Kitchen.
 * Missing these never blocks a strong pantry recommendation.
 * Canonical names (after `normalizeIngredientName`).
 */
const PANTRY_STAPLES = new Set([
  "salt",
  "oil",
  "olive oil",
  "palm oil",
  "sesame oil",
  "vegetable oil",
  "water",
  "stock",
  "stock cube",
  "water or stock",
  "stock or water",
  "sugar",
  "black pepper",
  "salt pepper",
  "thyme",
  "cumin",
  "cumin seed",
  "curry powder",
  "bay leaf",
  "garam masala",
  "turmeric",
  "paprika",
  "chili powder",
  "cinnamon",
  "baking powder",
  "baking soda",
]);

/** Main proteins / legumes — a recipe missing one is not near-complete. */
const KEY_PROTEINS = new Set([
  "egg",
  "chicken",
  "beef",
  "lamb",
  "goat",
  "pork",
  "turkey",
  "fish",
  "salmon",
  "tuna",
  "shrimp",
  "prawn",
  "bean",
  "chickpea",
  "lentil",
  "tofu",
]);

/** Minimum share of core (non-staple, non-optional) ingredients on hand. */
export const STRONG_CORE_COVERAGE_PERCENT = 50;

export function isOptionalIngredient(name: string): boolean {
  return /^\s*optional\b/i.test(name);
}

export function isPantryStapleIngredient(name: string): boolean {
  return PANTRY_STAPLES.has(normalizeIngredientName(name));
}

function isCoreIngredient(name: string): boolean {
  return !isOptionalIngredient(name) && !isPantryStapleIngredient(name);
}

function titleTokens(recipe: { id: string; title: string }): Set<string> {
  const words = `${recipe.title} ${recipe.id}`
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);
  return new Set(words.map((w) => normalizeIngredientName(w)).filter(Boolean));
}

/**
 * Key ingredient: named in the recipe title/id (Beans in "Beans and ripe
 * plantain") or a main protein. Staples and optional lines never count.
 */
function isKeyIngredient(name: string, title: Set<string>): boolean {
  if (!isCoreIngredient(name)) return false;
  const canonical = normalizeIngredientName(name);
  const tokens = canonical.split(" ").filter(Boolean);
  if (tokens.some((t) => KEY_PROTEINS.has(t))) return true;
  const head = tokens[tokens.length - 1];
  return title.has(canonical) || (head != null && title.has(head));
}

/** Public form of the key-ingredient rule used by `assessPantryRecommendation`. */
export function isKeyIngredientForRecipe(
  name: string,
  recipe: { id: string; title: string },
): boolean {
  return isKeyIngredient(name, titleTokens(recipe));
}

export type PantryRecommendationAssessment = {
  /** Near-complete: safe to present as a strong pantry recommendation. */
  strong: boolean;
  /** Missing title ingredients / main proteins (subset of `stillNeed`). */
  keyMissing: string[];
  /** Missing core ingredients — excludes cupboard staples and optional lines. */
  stillNeed: string[];
  /** Share of core ingredients already in the pantry (0–100). */
  corePercent: number;
};

/**
 * Shared strong-match rule for Home Recommended and Kitchen suggestions.
 * Strong requires ≥2 pantry hits, no missing key ingredient, and at least
 * half of the core ingredients on hand — a raw % alone is not enough.
 */
export function assessPantryRecommendation(
  recipe: { id: string; title: string },
  match: RecipePantryMatch,
): PantryRecommendationAssessment {
  const title = titleTokens(recipe);
  const core = match.ingredients.filter((ing) => isCoreIngredient(ing.name));
  const stillNeed = core.filter((ing) => !ing.available).map((ing) => ing.name);
  const keyMissing = stillNeed.filter((name) => isKeyIngredient(name, title));
  const coreHave = core.length - stillNeed.length;
  const corePercent =
    core.length > 0
      ? Math.round((coreHave / core.length) * 100)
      : (match.percent ?? 0);

  const strong =
    !match.incomplete &&
    !match.emptyPantry &&
    match.matchCount >= 2 &&
    keyMissing.length === 0 &&
    corePercent >= STRONG_CORE_COVERAGE_PERCENT;

  return { strong, keyMissing, stillNeed, corePercent };
}

/** Missing core ingredients for card copy (staples / optional lines dropped). */
export function stillNeedIngredients(match: RecipePantryMatch): string[] {
  if (match.incomplete || match.emptyPantry) return [];
  return match.ingredients
    .filter((ing) => !ing.available && isCoreIngredient(ing.name))
    .map((ing) => ing.name);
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
