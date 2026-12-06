/**
 * Offline validator for generated recipe suggestions.
 *
 * Every ingredient claim is re-bucketed against what the user actually
 * submitted, then the match tier is derived from the corrected buckets:
 *
 * Buckets (first rule that applies wins; claims from all three lists are
 * processed user → basics → extras, duplicates by ingredient identity dropped):
 *   1. Matches a submitted user ingredient (`ingredientNamesMatch`)
 *      → `matched_user_ingredients`, wherever the claim put it.
 *   2. Otherwise an allowed pantry basic (default: `isPantryStapleIngredient`)
 *      → `assumed_pantry_basics`.
 *   3. Otherwise → `extra_ingredients_needed`. Items the claim said the user
 *      had, or wrongly called a basic, become `major`. A claimed
 *      `optional_garnish` that is a key ingredient (named in the title, or a
 *      main protein / legume) becomes `major`.
 *
 * Tiers (the claim's own tier is ignored):
 *   - Exact Match: no `major` extras and ≥1 matched user ingredient.
 *     Optional garnishes are allowed.
 *   - Close Match: exactly one `major` extra, which is not a key ingredient,
 *     ≥2 matched user ingredients, and matched share of core
 *     (matched + major extras) ≥ STRONG_CORE_COVERAGE_PERCENT.
 *   - Needs Extra Items: everything else, including suggestions that use
 *     none of the user's ingredients.
 */

import { ingredientNamesMatch } from "@/lib/ingredient-matching";
import {
  STRONG_CORE_COVERAGE_PERCENT,
  isKeyIngredientForRecipe,
  isPantryStapleIngredient,
} from "@/lib/pantry-match";
import {
  MATCH_TIER_LABELS,
  type ExtraIngredient,
  type ExtraIngredientImportance,
  type RecipeSuggestionClaim,
  type RecipeSuggestionMatchTier,
  type SuggestionBucket,
  type SuggestionCorrection,
  type ValidatedRecipeSuggestion,
} from "@/lib/recipe-suggestion-types";

export type ClassifySuggestionOptions = {
  /**
   * Explicit allowlist of assumable basics. When omitted, the shared
   * `PANTRY_STAPLES` list from pantry matching is used.
   */
  allowedPantryBasics?: string[];
};

type PendingClaim = {
  name: string;
  from: SuggestionBucket;
  importance?: ExtraIngredientImportance;
};

function isAllowedBasic(
  name: string,
  allowed: string[] | undefined,
): boolean {
  if (allowed) return allowed.some((b) => ingredientNamesMatch(name, b));
  return isPantryStapleIngredient(name);
}

export function classifyRecipeSuggestion(
  claim: RecipeSuggestionClaim,
  submittedIngredients: string[],
  options: ClassifySuggestionOptions = {},
): ValidatedRecipeSuggestion {
  const userIngredients = submittedIngredients
    .map((s) => s.trim())
    .filter(Boolean);
  const recipeRef = { id: "", title: claim.title };

  const pending: PendingClaim[] = [
    ...claim.matched_user_ingredients.map((name) => ({
      name,
      from: "matched_user_ingredients" as const,
    })),
    ...claim.assumed_pantry_basics.map((name) => ({
      name,
      from: "assumed_pantry_basics" as const,
    })),
    ...claim.extra_ingredients_needed.map((e) => ({
      name: e.name,
      from: "extra_ingredients_needed" as const,
      importance: e.importance,
    })),
  ];

  const matched: string[] = [];
  const basics: string[] = [];
  const extras: ExtraIngredient[] = [];
  const corrections: SuggestionCorrection[] = [];
  const placed: string[] = [];

  for (const item of pending) {
    const name = item.name.trim();
    if (!name) {
      corrections.push({ name: item.name, from: item.from, to: null, reason: "empty" });
      continue;
    }
    if (placed.some((p) => ingredientNamesMatch(p, name))) {
      corrections.push({ name, from: item.from, to: null, reason: "duplicate" });
      continue;
    }
    placed.push(name);

    if (userIngredients.some((u) => ingredientNamesMatch(name, u))) {
      matched.push(name);
      if (item.from !== "matched_user_ingredients") {
        corrections.push({
          name,
          from: item.from,
          to: "matched_user_ingredients",
          reason: "user_has_ingredient",
        });
      }
      continue;
    }

    if (isAllowedBasic(name, options.allowedPantryBasics)) {
      basics.push(name);
      if (item.from !== "assumed_pantry_basics") {
        corrections.push({
          name,
          from: item.from,
          to: "assumed_pantry_basics",
          reason: "allowed_basic",
        });
      }
      continue;
    }

    if (item.from === "extra_ingredients_needed") {
      const claimed = item.importance ?? "major";
      if (
        claimed === "optional_garnish" &&
        isKeyIngredientForRecipe(name, recipeRef)
      ) {
        extras.push({ name, importance: "major" });
        corrections.push({
          name,
          from: item.from,
          to: "extra_ingredients_needed",
          reason: "key_ingredient_not_garnish",
        });
      } else {
        extras.push({ name, importance: claimed });
      }
      continue;
    }

    extras.push({ name, importance: "major" });
    corrections.push({
      name,
      from: item.from,
      to: "extra_ingredients_needed",
      reason:
        item.from === "matched_user_ingredients"
          ? "not_in_user_ingredients"
          : "not_an_allowed_basic",
    });
  }

  const match_tier = deriveMatchTier(matched, extras, recipeRef);

  return {
    title: claim.title,
    ...(claim.summary != null ? { summary: claim.summary } : {}),
    matched_user_ingredients: matched,
    assumed_pantry_basics: basics,
    extra_ingredients_needed: extras,
    match_tier,
    match_label: MATCH_TIER_LABELS[match_tier],
    corrections,
  };
}

function deriveMatchTier(
  matched: string[],
  extras: ExtraIngredient[],
  recipeRef: { id: string; title: string },
): RecipeSuggestionMatchTier {
  const major = extras.filter((e) => e.importance === "major");
  if (matched.length === 0) return "needs_extra_items";
  if (major.length === 0) return "exact_match";

  const corePercent = Math.round(
    (matched.length / (matched.length + major.length)) * 100,
  );
  if (
    major.length === 1 &&
    !isKeyIngredientForRecipe(major[0]!.name, recipeRef) &&
    matched.length >= 2 &&
    corePercent >= STRONG_CORE_COVERAGE_PERCENT
  ) {
    return "close_match";
  }
  return "needs_extra_items";
}
