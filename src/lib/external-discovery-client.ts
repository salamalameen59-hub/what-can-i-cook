/**
 * Browser client for /api/external-recipes.
 * Never sends or reads provider credentials.
 */

import type { ExternalRecipeRef } from "@/lib/external-recipe-types";
import { isExternalRecipeId } from "@/lib/external-recipe-types";

export type ExternalDiscoveryClientResult =
  | { ok: true; provider: string; recipes: ExternalRecipeRef[] }
  | { ok: false; error: string; status?: number };

/**
 * Fetch external discoveries for a free-text ingredient query.
 * On any failure returns ok:false — callers keep curated search working.
 */
export async function fetchExternalDiscoveries(
  query: string,
  options: { signal?: AbortSignal; limit?: number } = {},
): Promise<ExternalDiscoveryClientResult> {
  const q = query.trim();
  if (!q) {
    return { ok: true, provider: "mock", recipes: [] };
  }

  try {
    const params = new URLSearchParams();
    params.set("ingredients", q);
    if (options.limit != null) params.set("limit", String(options.limit));

    const res = await fetch(`/api/external-recipes?${params.toString()}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: options.signal,
      cache: "no-store",
    });

    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      return {
        ok: false,
        error: "External discovery returned an invalid response.",
        status: res.status,
      };
    }

    if (!res.ok) {
      const error =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof (body as { error: unknown }).error === "string"
          ? (body as { error: string }).error
          : "External discovery is unavailable.";
      return { ok: false, error, status: res.status };
    }

    if (
      !body ||
      typeof body !== "object" ||
      (body as { ok?: unknown }).ok !== true ||
      !Array.isArray((body as { recipes?: unknown }).recipes)
    ) {
      return {
        ok: false,
        error: "External discovery returned an unexpected shape.",
        status: res.status,
      };
    }

    const provider =
      typeof (body as { provider?: unknown }).provider === "string"
        ? (body as { provider: string }).provider
        : "unknown";

    const recipes = (body as { recipes: ExternalRecipeRef[] }).recipes.filter(
      (r) => r && typeof r.id === "string" && isExternalRecipeId(r.id),
    );

    return { ok: true, provider, recipes };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return { ok: false, error: "aborted" };
    }
    return {
      ok: false,
      error: "External discovery is unavailable.",
    };
  }
}
