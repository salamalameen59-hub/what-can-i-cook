/**
 * Provider-neutral external recipe discovery DTO.
 * Ids are always namespaced (`ext:…`) and never curated catalogue ids.
 */

export const EXTERNAL_ATTRIBUTION_LABEL =
  "External recipe · not verified by What Can I Cook?" as const;

export type ExternalRecipeProvider = "mock" | "spoonacular" | (string & {});

export type ExternalRecipeRef = {
  /** Stable app id, e.g. `ext:mock:garlic-shrimp-skillet` */
  id: string;
  provider: ExternalRecipeProvider;
  providerRecipeId: string;
  title: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  /** Full ingredient names for search / display */
  ingredients: string[];
  availableIngredients: string[];
  missingIngredients: string[];
  timeMinutes: number | null;
  cuisine: string | null;
  publisher: {
    /** Genuine publisher name when known; empty when unavailable (do not invent). */
    name: string;
    /**
     * Genuine https source URL when known.
     * `null` / empty when unavailable — never fabricate example.com placeholders.
     */
    url: string | null;
  };
  attributionLabel: typeof EXTERNAL_ATTRIBUTION_LABEL;
};

export type ExternalDiscoveryQuery = {
  ingredients: string[];
};

export type ExternalDiscoveryResult =
  | { ok: true; recipes: ExternalRecipeRef[] }
  | {
      ok: false;
      reason: "empty" | "unavailable" | "error";
      message: string;
    };

/** True for namespaced external discovery ids (never curated WCIC ids). */
export function isExternalRecipeId(id: string): boolean {
  return id.startsWith("ext:");
}
