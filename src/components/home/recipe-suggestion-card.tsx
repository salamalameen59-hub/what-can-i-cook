"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  SUGGESTION_NOTICE,
  type DisplayRecipeSuggestion,
  type RecipeSuggestionMatchTier,
  type SuggestionCorrection,
} from "@/lib/recipe-suggestion-types";
import { useId, useState } from "react";

type RecipeSuggestionCardProps = {
  suggestion: DisplayRecipeSuggestion;
  defaultExpanded?: boolean;
};

const TIER_TONE: Record<RecipeSuggestionMatchTier, "accent" | "neutral" | "muted"> = {
  exact_match: "accent",
  close_match: "neutral",
  needs_extra_items: "muted",
};

const MISSING_REASON: Partial<Record<SuggestionCorrection["reason"], string>> = {
  not_in_user_ingredients: "not in your ingredients",
  key_ingredient_not_garnish: "a key ingredient, not an optional garnish",
  title_key_not_listed: "named in the dish but not in your ingredients",
  not_an_allowed_basic: "not a cupboard basic we assume you have",
  invalid_importance: "not in your ingredients",
};

function listOrNone(names: string[]): string {
  return names.length > 0 ? names.join(", ") : "None";
}

function missingSummary(major: string[], garnish: string[]): string {
  const garnishNote =
    garnish.length > 0 ? ` Optional garnish: ${garnish.join(", ")}.` : "";
  if (major.length === 0) {
    return `Uses only your ingredients plus basics.${garnishNote}`;
  }
  const noun = major.length === 1 ? "major ingredient" : "major ingredients";
  return `Missing ${major.length} ${noun}: ${major.join(", ")}.${garnishNote}`;
}

/**
 * Self-contained card for a temporary suggestion. Details expand inline:
 * suggestions have no recipe page, Cooking Mode, Planner slot or favourite,
 * so this card renders no links and offers none of those actions.
 * Only the classifier's `match_label` is shown, never the source's claim.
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
  const reasons: { name: string; why: string }[] = [];
  for (const c of suggestion.corrections) {
    const why = MISSING_REASON[c.reason];
    if (c.to !== "extra_ingredients_needed" || !why) continue;
    if (!major.includes(c.name) || reasons.some((r) => r.name === c.name)) continue;
    reasons.push({ name: c.name, why });
  }

  return (
    <Card
      as="article"
      className="space-y-2 p-3.5"
      data-suggestion-id={suggestion.id}
      data-match-tier={suggestion.match_tier}
    >
      <div className="flex flex-wrap gap-1.5">
        <Badge tone={TIER_TONE[suggestion.match_tier]}>
          {suggestion.match_label}
        </Badge>
        <Badge tone="muted">Temporary suggestion</Badge>
      </div>
      <h3 className="font-display text-base font-bold leading-snug tracking-tight sm:text-lg">
        {suggestion.title}
      </h3>
      {suggestion.summary ? (
        <p className="text-sm text-fg-muted">{suggestion.summary}</p>
      ) : null}
      <p className="text-sm font-medium text-fg" data-missing-summary>
        {missingSummary(major, garnish)}
      </p>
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
          {reasons.length > 0 ? (
            <div>
              <dt className="font-medium">Why these are missing</dt>
              <dd className="text-fg-muted">
                <ul className="list-disc space-y-0.5 pl-5">
                  {reasons.map((r) => (
                    <li key={r.name}>
                      {r.name}: {r.why}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          ) : null}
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
