import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { MockRecipe } from "@/data/mock-recipes";
import {
  pantryAvailabilitySummary,
  type RecipePantryMatch,
} from "@/lib/ingredient-matching";
import { stillNeedIngredients } from "@/lib/pantry-match";
import Image from "next/image";

const MAX_STILL_NEED_NAMES = 4;

function formatStillNeed(names: string[]): string {
  const shown = names.slice(0, MAX_STILL_NEED_NAMES).join(", ");
  const extra = names.length - MAX_STILL_NEED_NAMES;
  return extra > 0 ? `${shown} +${extra} more` : shown;
}

type RecipeCardProps = {
  recipe: MockRecipe;
  glow?: boolean;
  compact?: boolean;
  onSelect?: () => void;
  /** Live pantry overlap — when set, drives available / missing / % (never static invent). */
  pantryMatch?: RecipePantryMatch | null;
  /** Preference / taste reason — distinct from pantry match. */
  preferenceLabel?: string | null;
  /** Stored favourite / history entry whose recipe is hidden (incomplete). */
  unavailable?: boolean;
};

export function RecipeCard({
  recipe,
  glow = false,
  compact = false,
  onSelect,
  pantryMatch = null,
  preferenceLabel = null,
  unavailable = false,
}: RecipeCardProps) {
  const summary =
    pantryMatch && !unavailable ? pantryAvailabilitySummary(pantryMatch) : null;
  const stillNeed =
    pantryMatch && !unavailable ? stillNeedIngredients(pantryMatch) : [];
  const primaryLabel = unavailable
    ? "Recipe not available yet"
    : pantryMatch
      ? pantryMatch.matchLabel
      : recipe.matchLabel;

  return (
    <Card
      as="article"
      glow={glow}
      className={
        compact
          ? "overflow-hidden p-0"
          : "overflow-hidden p-0 transition-transform active:scale-[0.99]"
      }
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
      >
        <div
          className={
            compact
              ? "relative aspect-[4/3] w-full"
              : "relative aspect-[16/10] w-full"
          }
        >
          <Image
            src={recipe.image}
            alt={recipe.imageAlt}
            fill
            sizes="(max-width: 512px) 100vw, 480px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-bg/80 via-transparent to-transparent" />
          <div className="absolute bottom-2 left-2 flex flex-wrap gap-1.5">
            {unavailable ? (
              <Badge tone="neutral">Not available yet</Badge>
            ) : (
              <Badge tone="accent">{recipe.timeMinutes} min</Badge>
            )}
            {recipe.difficulty && !unavailable ? (
              <Badge tone="neutral">{recipe.difficulty}</Badge>
            ) : null}
            {summary && summary.percentText !== "—" ? (
              <Badge tone="muted">{summary.percentText} match</Badge>
            ) : null}
          </div>
        </div>
        <div className="space-y-1.5 p-3.5">
          <h3 className="font-display text-base font-bold leading-snug tracking-tight sm:text-lg">
            {recipe.title}
          </h3>
          <p className="text-sm text-fg-muted">{primaryLabel}</p>
          {summary ? (
            <p className="text-xs text-fg-subtle">
              {summary.availableText} · {summary.missingText}
            </p>
          ) : null}
          {stillNeed.length > 0 ? (
            <p className="text-xs font-medium text-fg-muted">
              Still need: {formatStillNeed(stillNeed)}
            </p>
          ) : null}
          {preferenceLabel ? (
            <p className="text-xs text-fg-subtle">{preferenceLabel}</p>
          ) : null}
          {!compact ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {recipe.tags.map((tag) => (
                <Badge key={tag} tone="muted">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </button>
    </Card>
  );
}
