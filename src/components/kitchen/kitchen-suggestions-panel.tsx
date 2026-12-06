"use client";

import { RecipeSuggestionCard } from "@/components/home/recipe-suggestion-card";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { MAX_INGREDIENTS } from "@/lib/external-discovery-validate";
import type { RecipeSuggestionStatus } from "@/lib/recipe-suggestion-client";
import { SUGGESTION_NOTICE } from "@/lib/recipe-suggestion-types";
import type { FormEvent } from "react";

type KitchenSuggestionsPanelProps = {
  status: RecipeSuggestionStatus;
  input: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  onUsePantry: () => void;
  onRetry: () => void;
};

const boxClass =
  "rounded-[var(--radius-card)] border border-border/70 bg-surface-raised/50 px-3.5 py-3 text-sm text-fg-muted";

/**
 * Temporary mock ideas from POST /api/suggest-recipes. Kept separate from the
 * curated Meal suggestions: cards here have no recipe page, Cook, Planner or
 * favourite actions, and nothing is saved.
 */
export function KitchenSuggestionsPanel({
  status,
  input,
  onInputChange,
  onSubmit,
  onUsePantry,
  onRetry,
}: KitchenSuggestionsPanelProps) {
  const loading = status.kind === "loading";

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <section
      className="space-y-3"
      id="temporary-suggestions"
      data-suggest-phase={status.kind}
      aria-busy={loading}
    >
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold tracking-tight">
          Try temporary ideas
        </h2>
        <p className="text-sm text-fg-muted">
          Mock ideas checked against the ingredients below. Each card says
          what you already have and what you would still need to buy.
        </p>
        <p className="text-xs text-fg-subtle" data-suggest-notice>
          {SUGGESTION_NOTICE}. These are not recipes you can open, cook, plan
          or favourite.
        </p>
      </div>

      <Card className="space-y-3">
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <label
            htmlFor="suggest-ingredients"
            className="text-xs font-semibold uppercase tracking-wide text-fg-subtle"
          >
            Ingredients (comma-separated, up to {MAX_INGREDIENTS})
          </label>
          <textarea
            id="suggest-ingredients"
            value={input}
            onChange={(e) => onInputChange(e.target.value)}
            rows={2}
            placeholder="e.g. eggs, plantain, onion, pepper"
            aria-invalid={status.kind === "invalid"}
            aria-describedby={
              status.kind === "invalid" ? "suggest-input-error" : undefined
            }
            className={cn(
              "w-full resize-y rounded-xl border border-border bg-surface-raised px-3 py-2",
              "text-sm text-fg placeholder:text-fg-subtle",
              "focus:border-accent/50 focus:outline-none focus:ring-1 focus:ring-accent/40",
            )}
          />
          {status.kind === "invalid" ? (
            <p
              id="suggest-input-error"
              role="alert"
              className="text-sm font-medium text-accent"
            >
              {status.message}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={loading} className="flex-1">
              {loading ? "Checking…" : "Get temporary ideas"}
            </Button>
            <Button type="button" variant="ghost" onClick={onUsePantry}>
              Use my pantry
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <p className={boxClass} role="status">
          Checking ideas against your ingredients…
        </p>
      ) : null}

      {status.kind === "error" ? (
        <div className={cn(boxClass, "space-y-3")}>
          <p role="alert">
            {status.message} Your curated meal suggestions above still work.
          </p>
          <Button type="button" variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}

      {status.kind === "success" ? (
        <div className="space-y-3">
          {status.ingredients.length > 0 ? (
            <p className="text-xs text-fg-subtle" data-suggest-checked>
              Checked against: {status.ingredients.join(", ")}
            </p>
          ) : null}
          {status.suggestions.length === 0 ? (
            <p className={boxClass}>
              No temporary ideas for these ingredients. Try different ones, or
              use the curated meal suggestions above.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {status.suggestions.map((s) => (
                <li key={s.id}>
                  <RecipeSuggestionCard suggestion={s} />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
