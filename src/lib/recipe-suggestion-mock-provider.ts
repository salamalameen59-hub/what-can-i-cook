/**
 * Local mock recipe-suggestion provider. No network, no API keys.
 *
 * Every candidate is an untrusted claim: it is passed through
 * `classifyRecipeSuggestion` against the request's ingredients, and only the
 * classifier's buckets and tier are returned. Results are request-scoped and
 * never written to the catalogue, Planner, favourites or Cook.
 */

import { MOCK_SUGGESTION_CANDIDATES } from "@/data/mock-recipe-suggestions";
import { classifyRecipeSuggestion } from "@/lib/recipe-suggestion-classifier";
import {
  SUGGESTION_ID_PREFIX,
  type RecipeSuggestionMatchTier,
  type TemporaryRecipeSuggestion,
} from "@/lib/recipe-suggestion-types";

const TIER_ORDER: Record<RecipeSuggestionMatchTier, number> = {
  exact_match: 0,
  close_match: 1,
  needs_extra_items: 2,
};

export function mockSuggestionId(slug: string): string {
  return `${SUGGESTION_ID_PREFIX}mock:${slug}`;
}

/** Classified mock suggestions, best tier first; ties keep candidate order. */
export function suggestMockRecipes(
  ingredients: string[],
  limit = MOCK_SUGGESTION_CANDIDATES.length,
): TemporaryRecipeSuggestion[] {
  return MOCK_SUGGESTION_CANDIDATES.map(({ slug, claim }, index) => {
    const validated = classifyRecipeSuggestion(claim, ingredients);
    const claimed = claim.claimed_match_tier ?? null;
    const suggestion: TemporaryRecipeSuggestion = {
      id: mockSuggestionId(slug),
      provider: "mock",
      mock: true,
      temporary: true,
      curated: false,
      ...validated,
      claimed_match_tier: claimed,
      claim_overridden: claimed != null && claimed !== validated.match_tier,
    };
    return { suggestion, index };
  })
    .sort(
      (a, b) =>
        TIER_ORDER[a.suggestion.match_tier] -
          TIER_ORDER[b.suggestion.match_tier] || a.index - b.index,
    )
    .slice(0, Math.max(0, limit))
    .map(({ suggestion }) => suggestion);
}
