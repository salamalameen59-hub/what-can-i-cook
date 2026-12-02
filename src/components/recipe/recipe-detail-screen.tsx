"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecipeUnavailable } from "@/components/recipe/recipe-unavailable";
import { Toast } from "@/components/ui/toast";
import {
  getRecipeDetail,
  type RecipeDetail,
} from "@/data/mock-recipe-details";
import type { PantryIngredient } from "@/data/mock-kitchen";
import { loadPantry } from "@/lib/kitchen-storage";
import {
  isFavourite,
  loadFavourites,
  toggleFavourite,
} from "@/lib/favourites-storage";
import { cn } from "@/lib/cn";
import { matchRecipeToPantry } from "@/lib/ingredient-matching";
import {
  formatPantryCountLine,
} from "@/lib/pantry-match";
import { formatScaledAmount, scaleAmount } from "@/lib/recipe-scale";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

type RecipeDetailScreenProps = {
  recipeId: string;
};

export function RecipeDetailScreen({ recipeId }: RecipeDetailScreenProps) {
  const recipe = useMemo(() => getRecipeDetail(recipeId), [recipeId]);

  if (!recipe) {
    return <MissingRecipe recipeId={recipeId} />;
  }

  if (recipe.status === "incomplete") {
    return <UnavailableRecipe recipe={recipe} />;
  }

  return <RecipeDetailBody recipe={recipe} />;
}

/** Generated placeholder detail is never rendered as a finished recipe. */
function UnavailableRecipe({ recipe }: { recipe: RecipeDetail }) {
  const storedFavourite = useSyncExternalStore(
    subscribeToStorage,
    () => isFavourite(recipe.id, loadFavourites()),
    () => false,
  );
  const [removed, setRemoved] = useState(false);
  const favourited = storedFavourite && !removed;
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  function handleRemoveFavourite() {
    const next = toggleFavourite(recipe.id);
    setRemoved(!next.includes(recipe.id));
    setToast("Removed from Favourites");
  }

  return (
    <>
      <RecipeUnavailable
        title={recipe.title}
        heading="This recipe isn't available yet"
        body="We haven't finished writing and checking its ingredients and steps, so it's left out of recommendations, search, the Planner and Cooking Mode for now."
      >
        {favourited ? (
          <>
            <p className="text-sm text-fg-muted">
              It&apos;s still saved in your favourites. You can keep it there
              or remove it.
            </p>
            <Button
              variant="secondary"
              size="md"
              onClick={handleRemoveFavourite}
            >
              Remove from Favourites
            </Button>
          </>
        ) : (
          <p className="text-sm text-fg-muted">
            Anything you saved for it on this device — history, plans or
            cooking progress — is kept.
          </p>
        )}
      </RecipeUnavailable>
      <Toast message={toast} onDismiss={dismissToast} />
    </>
  );
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function MissingRecipe({ recipeId }: { recipeId: string }) {
  const router = useRouter();
  return (
    <div className="animate-rise space-y-4 pb-2">
      <Badge tone="accent">Not found</Badge>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        Recipe missing
      </h1>
      <p className="text-base text-fg-muted">
        No detail for <span className="text-fg">{recipeId}</span> in the mock
        catalog yet.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => router.back()}>Go back</Button>
        <Link
          href="/"
          className="inline-flex h-11 items-center text-sm font-medium text-accent hover:text-accent-bright"
        >
          Home
        </Link>
      </div>
    </div>
  );
}

function RecipeDetailBody({ recipe }: { recipe: RecipeDetail }) {
  const router = useRouter();
  const [servings, setServings] = useState(recipe.baseServings);
  const [pantry, setPantry] = useState<PantryIngredient[]>([]);
  const [favourited, setFavourited] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    setServings(recipe.baseServings);
    setFavourited(isFavourite(recipe.id, loadFavourites()));
    setPantry(loadPantry());
  }, [recipe.id, recipe.baseServings]);

  const pantryMatch = useMemo(
    () => matchRecipeToPantry(recipe.ingredients, pantry),
    [recipe.ingredients, pantry],
  );

  const availability = useMemo(() => {
    const byName = new Map(
      pantryMatch.ingredients.map((row) => [row.name, row]),
    );
    return recipe.ingredients.map((ing) => {
      const row = byName.get(ing.name);
      return {
        ...ing,
        available: row?.available ?? false,
        qty: row?.qty ?? ("unknown" as const),
        qtyNote: row?.qtyNote,
        scaled: formatScaledAmount(
          scaleAmount(ing.amount, recipe.baseServings, servings),
          ing.unit,
        ),
      };
    });
  }, [recipe.ingredients, recipe.baseServings, servings, pantryMatch]);

  const missingCount = pantryMatch.missing.length;
  const haveCount = pantryMatch.matchCount;

  function bumpServings(delta: number) {
    setServings((s) => Math.min(12, Math.max(1, s + delta)));
  }

  function handleFavourite() {
    const next = toggleFavourite(recipe.id);
    const on = next.includes(recipe.id);
    setFavourited(on);
    setToast(on ? "Saved to Favourites" : "Removed from Favourites");
  }

  function handleStartCooking() {
    router.push(`/cook/${recipe.id}`);
  }

  return (
    <div className="flex flex-col gap-7 pb-6">
      {/* Back + actions */}
      <div className="animate-rise flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-muted transition-colors hover:text-fg"
        >
          <span aria-hidden>←</span> Back
        </button>
        <Button
          variant={favourited ? "primary" : "secondary"}
          size="md"
          onClick={handleFavourite}
          aria-pressed={favourited}
        >
          {favourited ? "Saved" : "Save"}
        </Button>
      </div>

      {/* 1. Hero */}
      <section className="animate-rise-delay -mx-4 overflow-hidden sm:mx-0 sm:rounded-card sm:border sm:border-border">
        <div className="relative aspect-[5/4] w-full sm:aspect-[16/10]">
          <Image
            src={recipe.image}
            alt={recipe.imageAlt}
            fill
            priority
            sizes="(max-width: 512px) 100vw, 480px"
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 sm:p-5">
            <div className="flex flex-wrap gap-1.5">
              {recipe.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} tone="accent">
                  {tag}
                </Badge>
              ))}
            </div>
            <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-4xl">
              {recipe.title}
            </h1>
          </div>
        </div>
      </section>

      {/* 2. Description */}
      <section className="space-y-3">
        <p className="text-base leading-relaxed text-fg-muted">
          {recipe.description}
        </p>
        {/* 3. Meta */}
        <div className="flex flex-wrap gap-2">
          <Badge tone="accent">Prep {recipe.prepMinutes} min</Badge>
          <Badge tone="accent">Cook {recipe.cookMinutes} min</Badge>
          <Badge>{recipe.difficulty}</Badge>
        </div>
      </section>

      {/* Sticky CTA row */}
      <div className="flex flex-wrap gap-2">
        <Button size="lg" className="flex-1" onClick={handleStartCooking}>
          Start Cooking
        </Button>
        <Button
          size="lg"
          variant="secondary"
          onClick={handleFavourite}
          aria-pressed={favourited}
        >
          {favourited ? "♥ Favourited" : "♡ Favourite"}
        </Button>
      </div>

      {/* 4. Servings */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold tracking-tight">
          Servings
        </h2>
        <Card className="flex items-center justify-between gap-3">
          <p className="text-sm text-fg-muted">
            Scales ingredient amounts from a base of {recipe.baseServings}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => bumpServings(-1)}
              disabled={servings <= 1}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-raised text-lg font-bold",
                "hover:border-accent/40 disabled:opacity-40",
              )}
              aria-label="Fewer servings"
            >
              −
            </button>
            <span className="min-w-[2ch] text-center font-display text-xl font-bold">
              {servings}
            </span>
            <button
              type="button"
              onClick={() => bumpServings(1)}
              disabled={servings >= 12}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-raised text-lg font-bold",
                "hover:border-accent/40 disabled:opacity-40",
              )}
              aria-label="More servings"
            >
              +
            </button>
          </div>
        </Card>
      </section>

      {/* 5–8. Ingredients + pantry + missing + substitutions */}
      <section className="space-y-3" id="ingredients">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight">
            Ingredients
          </h2>
          <p className="text-xs text-fg-subtle">
            {formatPantryCountLine(pantryMatch)}
          </p>
        </div>
        {pantryMatch.incomplete ? (
          <p className="text-sm text-fg-muted">
            Ingredient list is incomplete — counts stay unknown.
          </p>
        ) : null}
        <ul className="flex flex-col gap-2">
          {availability.map((ing) => (
            <li key={ing.name}>
              <Card
                className={cn(
                  "flex items-start gap-3 p-3",
                  ing.available
                    ? "border-accent/30 bg-accent/5"
                    : "border-border",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    ing.available
                      ? "bg-accent text-ink"
                      : "bg-surface-raised text-fg-subtle",
                  )}
                  aria-hidden
                >
                  {ing.available ? "✓" : "!"}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display text-base font-bold tracking-tight">
                      {ing.name}
                    </p>
                    <p className="text-sm tabular-nums text-fg-muted">
                      {ing.scaled}
                    </p>
                  </div>
                  <p className="text-xs text-fg-subtle">
                    {ing.available
                      ? "In My Kitchen"
                      : "Missing from My Kitchen"}
                  </p>
                  {ing.available && ing.qty === "insufficient" && ing.qtyNote ? (
                    <p className="text-xs text-fg-muted">
                      Low stock: {ing.qtyNote}
                    </p>
                  ) : null}
                  {ing.available && ing.qty === "sufficient" && ing.qtyNote ? (
                    <p className="text-xs text-fg-subtle">{ing.qtyNote}</p>
                  ) : null}
                  {!ing.available && ing.substitution ? (
                    <p className="text-sm text-accent">
                      Try: {ing.substitution}
                    </p>
                  ) : null}
                  {ing.available && ing.substitution ? (
                    <p className="text-xs text-fg-subtle">
                      Also works: {ing.substitution}
                    </p>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
        {pantryMatch.emptyPantry ? (
          <Card className="space-y-2 border-border/80">
            <p className="font-display text-sm font-bold tracking-tight">
              Add pantry items
            </p>
            <p className="text-sm text-fg-muted">
              My Kitchen is empty — add staples to see a live match.
            </p>
            <Link
              href="/kitchen"
              className="inline-block text-sm font-medium text-accent hover:text-accent-bright"
            >
              Open My Kitchen →
            </Link>
          </Card>
        ) : missingCount > 0 ? (
          <Card className="space-y-2 border-border/80">
            <p className="font-display text-sm font-bold tracking-tight">
              Shopping nudge
            </p>
            <p className="text-sm text-fg-muted">
              You&apos;re short{" "}
              {availability
                .filter((i) => !i.available)
                .map((i) => i.name.toLowerCase())
                .join(", ")}
              . Substitutions above cover a few gaps.
            </p>
            <Link
              href="/kitchen"
              className="inline-block text-sm font-medium text-accent hover:text-accent-bright"
            >
              Update My Kitchen →
            </Link>
          </Card>
        ) : pantryMatch.incomplete ? null : (
          <Card glow className="space-y-1">
            <p className="font-display text-sm font-bold tracking-tight text-accent">
              Kitchen ready
            </p>
            <p className="text-sm text-fg-muted">
              Every listed ingredient matches something in My Kitchen
              {haveCount > 0 ? ` (${haveCount} of ${pantryMatch.total})` : ""}.
            </p>
          </Card>
        )}
      </section>

      {/* 9. Equipment */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold tracking-tight">
          Required equipment
        </h2>
        <ul className="flex flex-wrap gap-1.5">
          {recipe.equipment.map((item) => (
            <Badge key={item} tone="muted">
              {item}
            </Badge>
          ))}
        </ul>
      </section>

      {/* 10. Steps */}
      <section className="space-y-3" id="steps">
        <h2 className="font-display text-xl font-bold tracking-tight">
          Prep overview
        </h2>
        <p className="text-sm text-fg-muted">
          Step-by-step outline — open Cooking Mode for timers and checklist.
        </p>
        <ol className="flex flex-col gap-3">
          {recipe.steps.map((step, index) => (
            <li key={index}>
              <Card className="flex gap-3 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 font-display text-sm font-bold text-accent">
                  {index + 1}
                </span>
                <p className="pt-1 text-sm leading-relaxed text-fg-muted">
                  {step}
                </p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      {/* 11. Nutrition */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Nutrition estimates
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Estimates only — not lab-verified. Per serving at {servings}{" "}
            serving{servings === 1 ? "" : "s"} (scaled from{" "}
            {recipe.baseServings}).
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat
            label="Calories"
            value={String(
              Math.round(
                (recipe.nutrition.calories * recipe.baseServings) / servings,
              ),
            )}
          />
          <Stat
            label="Protein"
            value={`${Math.round((recipe.nutrition.proteinG * recipe.baseServings) / servings)} g`}
          />
          <Stat
            label="Carbs"
            value={`${Math.round((recipe.nutrition.carbsG * recipe.baseServings) / servings)} g`}
          />
          <Stat
            label="Fat"
            value={`${Math.round((recipe.nutrition.fatG * recipe.baseServings) / servings)} g`}
          />
        </div>
        <p className="text-xs text-fg-subtle">
          Values are mock estimates for meal planning, not medical or dietary
          advice.
        </p>
      </section>

      {/* 12. Benefits */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Ingredient notes
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Culinary highlights — not medical claims.
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {recipe.benefits.map((b) => (
            <li key={b.name}>
              <Card className="space-y-1 p-3.5">
                <p className="font-display text-sm font-bold tracking-tight">
                  {b.name}
                </p>
                <p className="text-sm text-fg-muted">{b.note}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* 13. Pairings */}
      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Suggested pairings
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Sides and sips that finish the plate
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {recipe.pairings.map((pair) => (
            <li key={pair.title}>
              {pair.recipeId ? (
                <Link href={`/recipe/${pair.recipeId}`} className="block">
                  <PairingCard pair={pair} linked />
                </Link>
              ) : (
                <PairingCard pair={pair} />
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Bottom CTA */}
      <section className="space-y-3 pt-1">
        <Button size="lg" className="w-full" onClick={handleStartCooking}>
          Start Cooking
        </Button>
        <p className="text-center text-xs text-fg-subtle">
          Opens Cooking Mode for this recipe
        </p>
      </section>

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="space-y-1 p-3 text-center">
      <p className="font-display text-lg font-bold tracking-tight">{value}</p>
      <p className="text-xs uppercase tracking-wide text-fg-subtle">{label}</p>
    </Card>
  );
}

function PairingCard({
  pair,
  linked = false,
}: {
  pair: { title: string; note: string; image?: string };
  linked?: boolean;
}) {
  return (
    <Card
      className={cn(
        "overflow-hidden p-0",
        linked && "transition-colors hover:border-accent/40",
      )}
    >
      <div className="flex">
        {pair.image ? (
          <div className="relative h-24 w-24 shrink-0">
            <Image
              src={pair.image}
              alt=""
              fill
              sizes="96px"
              className="object-cover"
            />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-3 py-3">
          <p className="font-display text-base font-bold leading-snug tracking-tight">
            {pair.title}
          </p>
          <p className="text-sm text-fg-muted">{pair.note}</p>
          {linked ? (
            <p className="text-xs font-medium text-accent">View recipe →</p>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
