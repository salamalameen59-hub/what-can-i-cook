/**
 * Offline mock provider — wraps fixture matching; no network.
 */

import { searchExternalRecipes } from "@/lib/external-discovery";
import type {
  ExternalProviderSearchOptions,
  ExternalRecipeProvider,
} from "@/lib/external-providers/types";
import type { ExternalRecipeRef } from "@/lib/external-recipe-types";

export const mockExternalRecipeProvider: ExternalRecipeProvider = {
  id: "mock",
  async search(
    ingredients: string[],
    options: ExternalProviderSearchOptions = {},
  ): Promise<ExternalRecipeRef[]> {
    return searchExternalRecipes(ingredients, { limit: options.limit });
  },
};
