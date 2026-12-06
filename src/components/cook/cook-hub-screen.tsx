"use client";

import { RecipeCard } from "@/components/home/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import {
  getRecipeDetail,
  isRecipeHidden,
  type RecipeDetail,
} from "@/data/mock-recipe-details";
import type { MockRecipe } from "@/data/mock-recipes";
import { cn } from "@/lib/cn";
import type { PantryIngredient } from "@/data/mock-kitchen";
import {
  loadCookingHistory,
  type CookingHistoryEntry,
} from "@/lib/cooking-history-storage";
import {
  clearCookSession,
  loadAllCookSessions,
  type CookSession,
} from "@/lib/cook-session-storage";
import { getCookSteps } from "@/lib/cook-steps";
import { loadFavourites } from "@/lib/favourites-storage";
import { loadPantry } from "@/lib/kitchen-storage";
import { matchRecipeIdToPantry } from "@/lib/pantry-match";
import {
  distinctCuisinesFromIds,
  findRecipeById,
} from "@/lib/recipe-catalog";
import { cookModeHref, recipeDetailHref } from "@/lib/recipe-routes";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function formatCookedAt(ms: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function progressForSession(
  session: CookSession,
  detail: RecipeDetail | null,
): { label: string; ratio: number } {
  const total = detail ? getCookSteps(detail).length : 0;
  if (total <= 0) {
    return { label: "In progress", ratio: 0 };
  }
  const step = Math.min(Math.max(0, session.stepIndex), total - 1);
  const completed = new Set(session.completedSteps).size;
  const ratio = Math.min(1, Math.max(completed / total, step / total));
  return {
    label: `Step ${step + 1} of ${total}`,
    ratio,
  };
}

export function CookHubScreen() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [sessions, setSessions] = useState<CookSession[]>([]);
  const [history, setHistory] = useState<CookingHistoryEntry[]>([]);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [pantry, setPantry] = useState<PantryIngredient[]>([]);
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const refresh = useCallback(() => {
    setSessions(loadAllCookSessions());
    setHistory(loadCookingHistory());
    setFavouriteIds(loadFavourites());
    setPantry(loadPantry());
  }, []);

  useEffect(() => {
    refresh();
    setHydrated(true);
  }, [refresh]);

  const openRecipe = useCallback(
    (id: string) => {
      const href = recipeDetailHref(id);
      if (href) router.push(href);
    },
    [router],
  );

  const recentlyCooked = useMemo(() => {
    const seen = new Set<string>();
    const rows: { entry: CookingHistoryEntry; recipe: MockRecipe }[] = [];
    for (const entry of history) {
      if (seen.has(entry.recipeId)) continue;
      const recipe = findRecipeById(entry.recipeId);
      if (!recipe) continue;
      seen.add(entry.recipeId);
      rows.push({ entry, recipe });
      if (rows.length >= 8) break;
    }
    return rows;
  }, [history]);

  const favouriteRecipes = useMemo(() => {
    return favouriteIds
      .map((id) => findRecipeById(id))
      .filter((r): r is MockRecipe => r !== null);
  }, [favouriteIds]);

  const totalMeals = history.length;
  const uniqueRecipes = useMemo(() => {
    return new Set(history.map((h) => h.recipeId)).size;
  }, [history]);
  const totalMinutes = useMemo(
    () => history.reduce((sum, h) => sum + (h.totalMinutes || 0), 0),
    [history],
  );
  const cuisinesExplored = useMemo(
    () => distinctCuisinesFromIds(history.map((h) => h.recipeId)),
    [history],
  );

  function handleResume(recipeId: string) {
    const href = cookModeHref(recipeId);
    if (href) router.push(href);
  }

  function handleClearSession(recipeId: string) {
    clearCookSession(recipeId);
    setSessions(loadAllCookSessions());
    setConfirmClearId(null);
    setToast("Cook session cleared");
  }

  if (!hydrated) {
    return (
      <div className="animate-rise space-y-4 pb-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          Cook
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">
          Your Cooking Space
        </h1>
        <p className="text-sm text-fg-muted">Loading your kitchen…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 pb-2">
      {/* Header */}
      <section className="animate-rise space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          Cook
        </p>
        <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-fg sm:text-4xl">
          Your Cooking Space
        </h1>
        <p className="max-w-md text-base leading-relaxed text-fg-muted">
          Resume unfinished cooks, revisit plates you&apos;ve made, and jump
          back into discovery — all from this device.
        </p>
      </section>

      {/* Continue Cooking — one card per unfinished recipe */}
      <section className="animate-rise-delay space-y-3" id="continue">
        <SectionHeading
          title="Continue Cooking"
          subtitle={
            sessions.length === 0
              ? "No unfinished sessions on this device"
              : sessions.length === 1
                ? "Pick up exactly where you left off"
                : `${sessions.length} unfinished sessions — each recipe keeps its own progress`
          }
        />
        {sessions.length === 0 ? (
          <EmptyCard
            message="Start Cooking from any recipe — your progress saves here so you can resume later."
            href="/explore"
            cta="Find a recipe to cook"
          />
        ) : (
          <div className="space-y-3">
            {sessions.map((session) => {
              const detail = getRecipeDetail(session.recipeId);
              const card = findRecipeById(session.recipeId);
              const title =
                detail?.title ?? card?.title ?? session.recipeId;
              const image = detail?.image ?? card?.image;
              const alt = detail?.imageAlt ?? card?.imageAlt ?? title;
              const progress = progressForSession(session, detail);
              const confirming = confirmClearId === session.recipeId;
              const hidden = isRecipeHidden(session.recipeId);
              return (
                <Card
                  key={session.recipeId}
                  glow={session === sessions[0] && !hidden}
                  className="overflow-hidden p-0"
                >
                  <div className="flex flex-col sm:flex-row">
                    <button
                      type="button"
                      onClick={() => openRecipe(session.recipeId)}
                      className="relative aspect-[16/10] w-full shrink-0 sm:aspect-auto sm:w-40 sm:min-h-[9rem]"
                      aria-label={`Open recipe ${title}`}
                    >
                      {image ? (
                        <Image
                          src={image}
                          alt={alt}
                          fill
                          sizes="(max-width: 512px) 100vw, 160px"
                          className="object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 bg-surface-raised" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-transparent sm:bg-gradient-to-r" />
                    </button>
                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {hidden ? (
                            <Badge tone="muted">Not available yet</Badge>
                          ) : (
                            <>
                              <Badge tone="accent">
                                {session.paused ? "Paused" : "In progress"}
                              </Badge>
                              <Badge tone="muted">{progress.label}</Badge>
                            </>
                          )}
                        </div>
                        <h3 className="font-display text-lg font-bold tracking-tight">
                          {title}
                        </h3>
                        {hidden ? (
                          <p className="text-sm text-fg-muted">
                            This recipe&apos;s steps aren&apos;t finished, so
                            Cooking Mode is off for it. Your progress is kept
                            until you clear it.
                          </p>
                        ) : (
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
                            <div
                              className="h-full rounded-full bg-accent transition-[width] duration-300"
                              style={{
                                width: `${Math.round(progress.ratio * 100)}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {hidden ? null : (
                          <Button
                            onClick={() => handleResume(session.recipeId)}
                          >
                            Resume cooking
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          onClick={() => openRecipe(session.recipeId)}
                        >
                          View recipe
                        </Button>
                        {!confirming ? (
                          <Button
                            variant="ghost"
                            onClick={() =>
                              setConfirmClearId(session.recipeId)
                            }
                          >
                            Clear session
                          </Button>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="secondary"
                              onClick={() =>
                                handleClearSession(session.recipeId)
                              }
                            >
                              Confirm clear
                            </Button>
                            <Button
                              variant="ghost"
                              onClick={() => setConfirmClearId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        )}
                      </div>
                      <p className="text-[11px] text-fg-subtle">
                        Clearing this session only removes this recipe —
                        other unfinished cooks stay intact.
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Recently Cooked */}
      <section className="space-y-3" id="recent">
        <SectionHeading
          title="Recently Cooked"
          subtitle={
            recentlyCooked.length
              ? "From your real cooking history"
              : "Empty until you finish a cook"
          }
        />
        {recentlyCooked.length === 0 ? (
          <EmptyCard
            message="Complete a recipe in Cooking Mode — finished plates appear here from local history."
            href="/explore"
            cta="Browse recipes"
          />
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
            {recentlyCooked.map(({ recipe, entry }) => (
              <div key={entry.id} className="w-[11.5rem] shrink-0 space-y-1.5">
                <RecipeCard
                  recipe={recipe}
                  compact
                  unavailable={isRecipeHidden(recipe.id)}
                  pantryMatch={matchRecipeIdToPantry(
                    recipe.id,
                    pantry,
                    recipe.ingredients,
                  )}
                  onSelect={() => openRecipe(recipe.id)}
                />
                <p className="px-0.5 text-[11px] text-fg-subtle">
                  {formatCookedAt(entry.completedAt)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved Recipes */}
      <section className="space-y-3" id="saved">
        <SectionHeading
          title="Saved Recipes"
          subtitle={
            favouriteRecipes.length
              ? `${favouriteRecipes.length} favourite${favouriteRecipes.length === 1 ? "" : "s"} on this device`
              : "Heart recipes from details to save them"
          }
        />
        {favouriteRecipes.length === 0 ? (
          <EmptyCard
            message="No favourites yet. Open a recipe and tap the heart to keep it here."
            href="/explore"
            cta="Find recipes to save"
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {favouriteRecipes.slice(0, 6).map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                compact
                unavailable={isRecipeHidden(recipe.id)}
                pantryMatch={matchRecipeIdToPantry(
                  recipe.id,
                  pantry,
                  recipe.ingredients,
                )}
                onSelect={() => openRecipe(recipe.id)}
              />
            ))}
          </div>
        )}
        {favouriteRecipes.length > 6 ? (
          <Link
            href="/profile#favourites"
            className="inline-flex text-sm font-semibold text-accent hover:text-accent-bright"
          >
            See all favourites on Profile →
          </Link>
        ) : null}
      </section>

      {/* Quick Actions */}
      <section className="space-y-3" id="actions">
        <SectionHeading
          title="Quick Actions"
          subtitle="Jump back into discovery and your pantry"
        />
        <div className="grid grid-cols-1 gap-2">
          <QuickAction
            href="/explore"
            title="Find Something to Cook"
            blurb="Search and filter the catalog"
          />
          <QuickAction
            href="/explore#something-new"
            title="Cook Something New"
            blurb="Ideas outside your usual rotation"
          />
          <QuickAction
            href="/kitchen"
            title="Open My Kitchen"
            blurb="Check pantry items and matches"
          />
        </div>
      </section>

      {/* Cooking Activity */}
      <section className="space-y-3" id="activity">
        <SectionHeading
          title="Cooking Activity"
          subtitle="Genuine totals from localStorage — never invented"
        />
        {totalMeals === 0 &&
        favouriteIds.length === 0 &&
        sessions.length === 0 ? (
          <EmptyCard
            message="Cook, save, or start a session — stats fill in from what you actually do on this device."
            href="/explore"
            cta="Start exploring"
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile label="Meals cooked" value={totalMeals} />
              <StatTile label="Unique recipes" value={uniqueRecipes} />
              <StatTile label="Minutes logged" value={totalMinutes} />
              <StatTile label="Favourites" value={favouriteIds.length} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={sessions.length ? "accent" : "muted"}>
                {sessions.length === 0
                  ? "No active session"
                  : sessions.length === 1
                    ? "1 active session"
                    : `${sessions.length} active sessions`}
              </Badge>
              <Badge tone="muted">
                {cuisinesExplored.length} cuisine
                {cuisinesExplored.length === 1 ? "" : "s"} explored
              </Badge>
            </div>
            {cuisinesExplored.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {cuisinesExplored.map((c) => (
                  <Badge key={c} tone="muted">
                    {c}
                  </Badge>
                ))}
              </div>
            ) : null}
          </>
        )}
      </section>

      {toast ? <Toast message={toast} onDismiss={dismissToast} /> : null}
    </div>
  );
}

function SectionHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div>
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <Card className="space-y-1 px-2.5 py-3 text-center">
      <p className="font-display text-2xl font-extrabold tracking-tight text-accent">
        {value}
      </p>
      <p className="text-[11px] font-medium leading-snug text-fg-muted">
        {label}
      </p>
    </Card>
  );
}

function EmptyCard({
  message,
  href,
  cta,
}: {
  message: string;
  href: string;
  cta: string;
}) {
  return (
    <Card className="space-y-3">
      <p className="text-sm text-fg-muted">{message}</p>
      <Link
        href={href}
        className="inline-flex text-sm font-semibold text-accent hover:text-accent-bright"
      >
        {cta} →
      </Link>
    </Card>
  );
}

function QuickAction({
  href,
  title,
  blurb,
}: {
  href: string;
  title: string;
  blurb: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card transition-colors",
        "hover:border-accent/40 hover:bg-surface-raised",
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <p className="font-display text-base font-bold tracking-tight text-fg">
          {title}
        </p>
        <p className="text-sm text-fg-muted">{blurb}</p>
      </div>
      <span className="shrink-0 text-accent" aria-hidden>
        →
      </span>
    </Link>
  );
}
