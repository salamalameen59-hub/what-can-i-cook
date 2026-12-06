/**
 * Recipe-suggestion contract for generated (non-curated) ideas.
 *
 * A suggestion arrives as an untrusted `RecipeSuggestionClaim` (e.g. parsed
 * model JSON). The server classifier re-derives every bucket from the user's
 * submitted ingredients and returns a `ValidatedRecipeSuggestion`; nothing in
 * the claim decides availability or the match tier.
 *
 * Suggestions are ephemeral: never persisted, never curated catalogue recipes.
 */

export type ExtraIngredientImportance = "major" | "optional_garnish";

export type ExtraIngredient = {
  name: string;
  importance: ExtraIngredientImportance;
};

/** Untrusted suggestion payload — every list is a claim to be checked. */
export type RecipeSuggestionClaim = {
  title: string;
  summary?: string;
  /** Claimed to come from the user's submitted ingredients. */
  matched_user_ingredients: string[];
  /** Claimed cupboard basics the user is assumed to have (salt, oil, …). */
  assumed_pantry_basics: string[];
  /** Claimed shopping list. */
  extra_ingredients_needed: ExtraIngredient[];
  /** Any tier the source asserted. Ignored by the classifier. */
  claimed_match_tier?: string;
};

export type RecipeSuggestionMatchTier =
  | "exact_match"
  | "close_match"
  | "needs_extra_items";

export const MATCH_TIER_LABELS: Record<RecipeSuggestionMatchTier, string> = {
  exact_match: "Exact Match",
  close_match: "Close Match",
  needs_extra_items: "Needs Extra Items",
};

export type SuggestionBucket =
  | "matched_user_ingredients"
  | "assumed_pantry_basics"
  | "extra_ingredients_needed";

/**
 * Audit entry for every claim the classifier moved, dropped, or added.
 * `from: "title"` marks a key ingredient named in the title that no list
 * accounted for and the user did not submit.
 */
export type SuggestionCorrection = {
  name: string;
  from: SuggestionBucket | "title";
  /**
   * `null` when the claim was dropped as empty or a duplicate, or replaced
   * by its parts (`compound_split`).
   */
  to: SuggestionBucket | null;
  reason:
    | "compound_split"
    | "not_in_user_ingredients"
    | "not_an_allowed_basic"
    | "user_has_ingredient"
    | "allowed_basic"
    | "key_ingredient_not_garnish"
    | "invalid_importance"
    | "title_key_not_listed"
    | "duplicate"
    | "empty";
};

export type ValidatedRecipeSuggestion = {
  title: string;
  summary?: string;
  matched_user_ingredients: string[];
  assumed_pantry_basics: string[];
  extra_ingredients_needed: ExtraIngredient[];
  match_tier: RecipeSuggestionMatchTier;
  match_label: string;
  corrections: SuggestionCorrection[];
};

/** Prefix for temporary suggestion ids. Never a curated or `ext:` id. */
export const SUGGESTION_ID_PREFIX = "suggest:" as const;

export function isRecipeSuggestionId(id: string): boolean {
  return id.startsWith(SUGGESTION_ID_PREFIX);
}

export const SUGGESTION_NOTICE =
  "Mock suggestion · temporary · not a curated What Can I Cook? recipe · not saved" as const;

/** One classified suggestion as returned by `POST /api/suggest-recipes`. */
export type TemporaryRecipeSuggestion = ValidatedRecipeSuggestion & {
  /** `suggest:<provider>:<slug>` — not usable with Cook, Planner or favourites. */
  id: string;
  provider: "mock";
  mock: true;
  temporary: true;
  curated: false;
  /** The source's own tier, kept only for audit; never used for display. */
  claimed_match_tier: string | null;
  /** True when the source claimed a tier the classifier did not assign. */
  claim_overridden: boolean;
};

/**
 * What the UI may render for a suggestion: the classifier's output plus the
 * temporary id and flags. The source's claimed tier is deliberately absent.
 */
export type DisplayRecipeSuggestion = Omit<
  TemporaryRecipeSuggestion,
  "claimed_match_tier" | "claim_overridden"
>;

export type SuggestRecipesSuccessBody = {
  ok: true;
  provider: "mock";
  mock: true;
  temporary: true;
  curated: false;
  persisted: false;
  notice: typeof SUGGESTION_NOTICE;
  /** Sanitised ingredients every suggestion was classified against. */
  ingredients: string[];
  suggestions: TemporaryRecipeSuggestion[];
};
