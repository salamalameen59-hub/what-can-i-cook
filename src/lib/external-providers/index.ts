/**
 * Active external recipe provider.
 * Swap implementations here without touching Home UI.
 */

import { mockExternalRecipeProvider } from "@/lib/external-providers/mock-provider";
import type { ExternalRecipeProvider } from "@/lib/external-providers/types";

/**
 * Currently always mock. Future: read EXTERNAL_RECIPE_PROVIDER env and
 * return spoonacular/edamam adapters — never expose keys to the client.
 */
export function getExternalRecipeProvider(): ExternalRecipeProvider {
  return mockExternalRecipeProvider;
}

export type { ExternalRecipeProvider, ExternalProviderSearchOptions } from "@/lib/external-providers/types";
