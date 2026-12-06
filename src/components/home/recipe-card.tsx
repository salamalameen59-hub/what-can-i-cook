import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { MockRecipe } from "@/data/mock-recipes";
import { cn } from "@/lib/cn";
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

/**
 * Visual cue only — rendered inside the card's single tap target, so it
 * opens the same destination as the rest of the card.
 */
export function CookNowCue({
  label = "Cook now",
  size = "md",
  className,
}: {
  label?: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-accent font-semibold tracking-tight text-ink",
        size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3.5 text-sm",
        className,
      )}
    >
      {label}
      <span>→</span>
    </span>
  );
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
  // Match % lives in the pantry label below, so meta stays time + difficulty.
  const meta = unavailable
    ? []
    : [`${recipe.timeMinutes} min`, recipe.difficulty].filter(Boolean);

  return (
    <Card
      as="article"
      glow={glow}
      className={
        compact
          ? "h-full overflow-hidden p-0"
          : "overflow-hidden p-0 transition-transform active:scale-[0.99]"
      }
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex h-full w-full flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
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
          <div className="absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-transparent" />
          <div className="absolute bottom-2.5 left-2.5">
            {unavailable ? (
              <Badge tone="neutral">Not available yet</Badge>
            ) : (
              <CookNowCue size={compact ? "sm" : "md"} />
            )}
          </div>
        </div>
        <div className={compact ? "space-y-1 p-3" : "space-y-1 p-3.5"}>
          <h3
            className={
              compact
                ? "font-display text-sm font-bold leading-snug tracking-tight sm:text-base"
                : "font-display text-base font-bold leading-snug tracking-tight sm:text-lg"
            }
          >
            {recipe.title}
          </h3>
          {meta.length > 0 ? (
            <p className="text-xs tabular-nums text-fg-subtle">
              {meta.join(" · ")}
            </p>
          ) : null}
          <p className={compact ? "text-xs text-fg-muted" : "text-sm text-fg-muted"}>
            {primaryLabel}
          </p>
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
          {!compact && recipe.tags.length > 0 ? (
            <p className="pt-0.5 text-xs text-fg-subtle">
              {recipe.tags.join(" · ")}
            </p>
          ) : null}
        </div>
      </button>
    </Card>
  );
}
