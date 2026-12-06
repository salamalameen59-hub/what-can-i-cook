"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  SUGGESTION_NOTICE,
  type TemporaryRecipeSuggestion,
} from "@/lib/recipe-suggestion-types";
import { useId, useState } from "react";

type RecipeSuggestionCardProps = {
  suggestion: TemporaryRecipeSuggestion;
  defaultExpanded?: boolean;
};

function listOrNone(names: string[]): string {
  return names.length > 0 ? names.join(", ") : "None";
}

/**
 * Self-contained card for a temporary suggestion. Details expand inline:
 * suggestions have no recipe page, Cooking Mode, Planner slot or favourite,
 * so this card renders no links and offers none of those actions.
 * Only the classifier's `match_label` is shown, never `claimed_match_tier`.
 */
export function RecipeSuggestionCard({
  suggestion,
  defaultExpanded = false,
}: RecipeSuggestionCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const detailsId = useId();
  const major = suggestion.extra_ingredients_needed
    .filter((e) => e.importance === "major")
    .map((e) => e.name);
  const garnish = suggestion.extra_ingredients_needed
    .filter((e) => e.importance === "optional_garnish")
    .map((e) => e.name);

  return (
    <Card as="article" className="space-y-2 p-3.5" data-suggestion-id={suggestion.id}>
      <div className="flex flex-wrap gap-1.5">
        <Badge tone="accent">{suggestion.match_label}</Badge>
        <Badge tone="muted">Temporary suggestion</Badge>
      </div>
      <h3 className="font-display text-base font-bold leading-snug tracking-tight sm:text-lg">
        {suggestion.title}
      </h3>
      {suggestion.summary ? (
        <p className="text-sm text-fg-muted">{suggestion.summary}</p>
      ) : null}
      <p className="text-xs text-fg-subtle">{SUGGESTION_NOTICE}</p>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((v) => !v)}
        className="text-sm font-semibold text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {expanded ? "Hide details" : "Show details"}
      </button>
      {expanded ? (
        <dl id={detailsId} className="space-y-1.5 text-sm">
          <div>
            <dt className="font-medium">You have</dt>
            <dd className="text-fg-muted">
              {listOrNone(suggestion.matched_user_ingredients)}
            </dd>
          </div>
          <div>
            <dt className="font-medium">Assumed basics</dt>
            <dd className="text-fg-muted">
              {listOrNone(suggestion.assumed_pantry_basics)}
            </dd>
          </div>
          <div>
            <dt className="font-medium">Still need</dt>
            <dd className="text-fg-muted">{listOrNone(major)}</dd>
          </div>
          {garnish.length > 0 ? (
            <div>
              <dt className="font-medium">Optional garnish</dt>
              <dd className="text-fg-muted">{listOrNone(garnish)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </Card>
  );
}
