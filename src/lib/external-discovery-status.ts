/**
 * Home external-discovery fetch status — keeps loading / empty / error distinct.
 */

import type { ExternalRecipeRef } from "@/lib/external-recipe-types";
import type { ExternalDiscoveryClientResult } from "@/lib/external-discovery-client";

export type ExternalDiscoveryStatus =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "success"; recipes: ExternalRecipeRef[] }
  | { kind: "error"; message: string };

/** Apply a client fetch result without treating abort as a user-visible error. */
export function applyExternalDiscoveryResult(
  previous: ExternalDiscoveryStatus,
  result: ExternalDiscoveryClientResult,
): ExternalDiscoveryStatus {
  if (result.ok) {
    return { kind: "success", recipes: result.recipes };
  }
  if (result.error === "aborted") {
    return previous;
  }
  return {
    kind: "error",
    message:
      result.error.trim() ||
      "External discovery is unavailable. Curated matches still work.",
  };
}

/** UI phase for the External discoveries section (query already non-empty). */
export type ExternalDiscoveryUiPhase =
  | "loading"
  | "empty"
  | "results"
  | "error";

export function externalDiscoveryUiPhase(
  status: ExternalDiscoveryStatus,
): ExternalDiscoveryUiPhase | null {
  switch (status.kind) {
    case "idle":
      return null;
    case "loading":
      return "loading";
    case "error":
      return "error";
    case "success":
      return status.recipes.length === 0 ? "empty" : "results";
    default:
      return null;
  }
}

export function externalRecipesFromStatus(
  status: ExternalDiscoveryStatus,
): ExternalRecipeRef[] {
  return status.kind === "success" ? status.recipes : [];
}
