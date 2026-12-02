"use client";

import { ExternalRecipeCard } from "@/components/home/external-recipe-card";
import { Button } from "@/components/ui/button";
import type { PantryLike } from "@/lib/ingredient-matching";
import {
  mapExternalRecipesWithPantry,
  type ExternalRecipeWithPantry,
} from "@/lib/external-pantry-match";
import {
  externalDiscoveryUiPhase,
  externalRecipesFromStatus,
  type ExternalDiscoveryStatus,
} from "@/lib/external-discovery-status";
import { catalogueSearchTipIngredients } from "@/lib/home-curated-search";
import { useMemo } from "react";

function rankExternalByPantry(
  recipes: ExternalRecipeWithPantry[],
): ExternalRecipeWithPantry[] {
  return [...recipes].sort((a, b) => {
    if (a.pantryMatchStatus !== "ready" || b.pantryMatchStatus !== "ready") {
      return 0;
    }
    const aHits = a.pantryMatch?.matchCount ?? 0;
    const bHits = b.pantryMatch?.matchCount ?? 0;
    if (bHits !== aHits) return bHits - aHits;
    const ap = a.pantryMatch?.percent ?? -1;
    const bp = b.pantryMatch?.percent ?? -1;
    if (bp !== ap) return bp - ap;
    return a.title.localeCompare(b.title);
  });
}

type ExternalDiscoverySectionProps = {
  status: ExternalDiscoveryStatus;
  query: string;
  /**
   * `null` while My Kitchen has not loaded — cards must not show fixture
   * available/missing counts. Pass `[]` for a loaded empty pantry.
   */
  pantry: PantryLike[] | null;
  onRetry?: () => void;
};

export function ExternalDiscoverySection({
  status,
  query,
  pantry,
  onRetry,
}: ExternalDiscoverySectionProps) {
  const q = query.trim();
  const phase = externalDiscoveryUiPhase(status);
  const recipes = externalRecipesFromStatus(status);
  const withPantry = useMemo(() => {
    const overlaid = mapExternalRecipesWithPantry(recipes, pantry);
    // After provider ranking, prefer stronger live pantry overlap when ready.
    return pantry != null ? rankExternalByPantry(overlaid) : overlaid;
  }, [recipes, pantry]);

  const emptyTipIngredients = useMemo(
    () => catalogueSearchTipIngredients(4).slice(0, 3).join(", "),
    [],
  );

  if (!q || phase === null) return null;

  const countLabel =
    phase === "loading"
      ? "Loading…"
      : phase === "error"
        ? "Unavailable"
        : phase === "empty"
          ? "None"
          : `${withPantry.length} result${withPantry.length === 1 ? "" : "s"}`;

  return (
    <div
      id="external-discoveries"
      className="space-y-3 border-t border-border/60 pt-4"
      data-external-phase={phase}
      aria-busy={phase === "loading"}
    >
      <div className="space-y-1">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-tight text-accent">
            External discoveries
          </h2>
          <span className="text-xs text-fg-subtle">{countLabel}</span>
        </div>
        <p className="text-xs leading-relaxed text-fg-subtle">
          Suggestions from outside What Can I Cook?. We did not author or verify
          these recipes — open the publisher for the full method. Available /
          missing reflect your My Kitchen pantry.
        </p>
      </div>

      {phase === "loading" ? (
        <p
          className="rounded-[var(--radius-card)] border border-border/70 bg-surface-raised/50 px-3.5 py-3 text-sm text-fg-muted"
          role="status"
        >
          Looking for external ideas for “{q}”…
        </p>
      ) : null}

      {phase === "error" && status.kind === "error" ? (
        <div className="space-y-3 rounded-[var(--radius-card)] border border-border/70 bg-surface-raised/50 px-3.5 py-3">
          <p className="text-sm text-fg-muted" role="alert">
            Couldn&apos;t load external discoveries
            {status.message ? `: ${status.message}` : "."} Curated matches above
            still work.
          </p>
          {onRetry ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={onRetry}
            >
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}

      {phase === "empty" ? (
        <p className="rounded-[var(--radius-card)] border border-border/70 bg-surface-raised/50 px-3.5 py-3 text-sm text-fg-muted">
          No external discoveries for “{q}” yet. Sample listings often mention
          ingredients such as {emptyTipIngredients || "garlic, rice, eggs"} —
          that does not guarantee a hit for those words.
        </p>
      ) : null}

      {phase === "results" ? (
        <ul className="flex flex-col gap-3">
          {withPantry.map((recipe) => (
            <li key={recipe.id}>
              <ExternalRecipeCard recipe={recipe} />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
