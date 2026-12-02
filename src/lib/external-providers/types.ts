/**
 * Provider-neutral interface for external recipe discovery.
 * Home and API routes depend only on ExternalRecipeRef — never on
 * Spoonacular/Edamam response shapes.
 */

import type { ExternalRecipeRef } from "@/lib/external-recipe-types";

export type ExternalProviderSearchOptions = {
  /** Cap on returned recipes (server also enforces a hard max). */
  limit?: number;
};

export interface ExternalRecipeProvider {
  /** Stable provider id: "mock" | "spoonacular" | "edamam" | … */
  readonly id: string;
  /**
   * Search by normalised ingredient tokens.
   * Must return only ExternalRecipeRef (ext:… ids). No network for mock.
   */
  search(
    ingredients: string[],
    options?: ExternalProviderSearchOptions,
  ): Promise<ExternalRecipeRef[]>;
}
