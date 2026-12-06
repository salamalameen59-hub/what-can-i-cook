"use client";

import { RecipeCard } from "@/components/home/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import type { CuisineId } from "@/data/mock-explore";
import type { PantryIngredient } from "@/data/mock-kitchen";
import { isRecipeHidden } from "@/data/mock-recipe-details";
import type { MockRecipe } from "@/data/mock-recipes";
import {
  loadCookingHistory,
  type CookingHistoryEntry,
} from "@/lib/cooking-history-storage";
import { cn } from "@/lib/cn";
import { loadFavourites } from "@/lib/favourites-storage";
import { loadPantry } from "@/lib/kitchen-storage";
import { matchRecipeIdToPantry } from "@/lib/pantry-match";
import {
  CUISINE_OPTIONS,
  DIETARY_PREF_OPTIONS,
  EXPERIENCE_LEVELS,
  FOOD_PREF_OPTIONS,
  loadProfilePrefs,
  PROFILE_SEED,
  saveProfilePrefs,
  type CookingExperience,
  type ProfilePrefs,
  type ProfileSettings,
} from "@/lib/profile-storage";
import {
  cuisineForRecipeId,
  distinctCuisinesFromIds,
  findRecipeById,
} from "@/lib/recipe-catalog";
import { recipeDetailHref } from "@/lib/recipe-routes";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

const AVATAR_GLYPHS = ["🍳", "🥗", "🍜", "🍲", "🥑", "🍋", "🔥", "✨"] as const;

type Achievement = {
  id: string;
  title: string;
  blurb: string;
  unlocked: boolean;
  progressLabel: string;
};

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

function toggleInList<T extends string>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((x) => x !== value)
    : [...list, value];
}

export function ProfileScreen() {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<ProfilePrefs>(() => ({
    ...PROFILE_SEED,
    foodPreferences: [...PROFILE_SEED.foodPreferences],
    favouriteCuisines: [...PROFILE_SEED.favouriteCuisines],
    dietaryPreferences: [...PROFILE_SEED.dietaryPreferences],
    settings: { ...PROFILE_SEED.settings },
  }));
  const [history, setHistory] = useState<CookingHistoryEntry[]>([]);
  const [favouriteIds, setFavouriteIds] = useState<string[]>([]);
  const [pantry, setPantry] = useState<PantryIngredient[]>([]);
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftIntro, setDraftIntro] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  const dismissToast = useCallback(() => setToast(null), []);

  const openRecipe = useCallback(
    (id: string) => {
      const href = recipeDetailHref(id);
      if (href) router.push(href);
    },
    [router],
  );

  useEffect(() => {
    setPrefs(loadProfilePrefs());
    setHistory(loadCookingHistory());
    setFavouriteIds(loadFavourites());
    setPantry(loadPantry());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveProfilePrefs(prefs);
  }, [prefs, hydrated]);

  const totalMeals = history.length;
  const favouriteCount = favouriteIds.length;
  const cookedIds = useMemo(
    () => history.map((h) => h.recipeId),
    [history],
  );
  const cuisinesExplored = useMemo(
    () => distinctCuisinesFromIds(cookedIds),
    [cookedIds],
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
      if (rows.length >= 6) break;
    }
    return rows;
  }, [history]);

  const historyRows = useMemo(() => {
    return history
      .map((entry) => ({
        entry,
        recipe: findRecipeById(entry.recipeId),
      }))
      .slice(0, 20);
  }, [history]);

  const favouriteRecipes = useMemo(() => {
    return favouriteIds
      .map((id) => findRecipeById(id))
      .filter((r): r is MockRecipe => r !== null);
  }, [favouriteIds]);

  const achievements = useMemo((): Achievement[] => {
    const cuisineN = cuisinesExplored.length;
    return [
      {
        id: "first-cook",
        title: "First plate",
        blurb: "Finish your first cook in Cooking Mode.",
        unlocked: totalMeals >= 1,
        progressLabel: totalMeals >= 1 ? "Unlocked" : "0 / 1 meals",
      },
      {
        id: "five-meals",
        title: "Five meals in",
        blurb: "Complete five cooks — habit forming.",
        unlocked: totalMeals >= 5,
        progressLabel: `${Math.min(totalMeals, 5)} / 5 meals`,
      },
      {
        id: "ten-meals",
        title: "Ten-cook club",
        blurb: "Hit ten completed cooks.",
        unlocked: totalMeals >= 10,
        progressLabel: `${Math.min(totalMeals, 10)} / 10 meals`,
      },
      {
        id: "first-fav",
        title: "Hearted one",
        blurb: "Save a recipe to favourites.",
        unlocked: favouriteCount >= 1,
        progressLabel:
          favouriteCount >= 1 ? "Unlocked" : "0 / 1 favourites",
      },
      {
        id: "five-favs",
        title: "Favourites shelf",
        blurb: "Collect five saved recipes.",
        unlocked: favouriteCount >= 5,
        progressLabel: `${Math.min(favouriteCount, 5)} / 5 favourites`,
      },
      {
        id: "two-cuisines",
        title: "Cuisine curious",
        blurb: "Cook recipes from two different cuisines.",
        unlocked: cuisineN >= 2,
        progressLabel: `${Math.min(cuisineN, 2)} / 2 cuisines`,
      },
      {
        id: "four-cuisines",
        title: "World traveler",
        blurb: "Explore four distinct cuisines in your history.",
        unlocked: cuisineN >= 4,
        progressLabel: `${Math.min(cuisineN, 4)} / 4 cuisines`,
      },
    ];
  }, [totalMeals, favouriteCount, cuisinesExplored.length]);

  function startEditIdentity() {
    setDraftName(prefs.displayName);
    setDraftIntro(prefs.intro);
    setEditingIdentity(true);
  }

  function saveIdentity() {
    const name = draftName.trim() || PROFILE_SEED.displayName;
    const intro = draftIntro.trim() || PROFILE_SEED.intro;
    setPrefs((p) => ({ ...p, displayName: name, intro }));
    setEditingIdentity(false);
    setToast("Profile updated");
  }

  function setGlyph(glyph: string) {
    setPrefs((p) => ({ ...p, avatarGlyph: glyph }));
    setToast("Avatar updated");
  }

  function patchSettings(key: keyof ProfileSettings, value: boolean) {
    setPrefs((p) => ({
      ...p,
      settings: { ...p.settings, [key]: value },
    }));
  }

  function setExperience(level: CookingExperience) {
    setPrefs((p) => ({ ...p, experienceLevel: level }));
  }

  return (
    <div className="flex flex-col gap-8 pb-2">
      {/* Identity */}
      <section className="animate-rise space-y-4">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          Profile
        </p>
        <Card glow className="space-y-4">
          <div className="flex items-start gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-accent/35 bg-accent/10 text-3xl shadow-glow-sm"
              aria-hidden
            >
              {prefs.avatarGlyph}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-fg sm:text-3xl">
                {prefs.displayName}
              </h1>
              <p className="text-sm leading-relaxed text-fg-muted">
                {prefs.intro}
              </p>
              <div className="pt-1">
                <Badge tone="accent">{prefs.experienceLevel}</Badge>
              </div>
            </div>
          </div>

          {!editingIdentity ? (
            <Button variant="secondary" onClick={startEditIdentity}>
              Edit name & intro
            </Button>
          ) : (
            <div className="space-y-3 border-t border-border pt-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-fg-subtle">
                  Display name
                </span>
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={40}
                  className="h-11 w-full rounded-2xl border border-border bg-surface-raised px-3 text-sm text-fg outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/30"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-fg-subtle">
                  Personal intro
                </span>
                <textarea
                  value={draftIntro}
                  onChange={(e) => setDraftIntro(e.target.value)}
                  maxLength={180}
                  rows={3}
                  className="w-full resize-none rounded-2xl border border-border bg-surface-raised px-3 py-2.5 text-sm text-fg outline-none focus:border-accent/50 focus:ring-2 focus:ring-accent/30"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button onClick={saveIdentity}>Save</Button>
                <Button
                  variant="ghost"
                  onClick={() => setEditingIdentity(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          )}

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-fg-subtle">
              Avatar
            </p>
            <div className="flex flex-wrap gap-2">
              {AVATAR_GLYPHS.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={prefs.avatarGlyph === g}
                  onClick={() => setGlyph(g)}
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-full border text-xl transition-colors",
                    prefs.avatarGlyph === g
                      ? "border-accent bg-accent/15 shadow-glow-sm"
                      : "border-border bg-surface-raised hover:border-accent/40",
                  )}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </Card>
      </section>

      {/* Stats — real localStorage only */}
      <section className="animate-rise-delay space-y-3">
        <SectionHeading
          title="Your stats"
          subtitle="Pulled from this device only — never invented"
        />
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Meals cooked" value={totalMeals} />
          <StatTile label="Favourites" value={favouriteCount} />
          <StatTile label="Cuisines" value={cuisinesExplored.length} />
        </div>
        {cuisinesExplored.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {cuisinesExplored.map((c) => (
              <Badge key={c} tone="muted">
                {c}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-fg-subtle">
            Cook a recipe to start exploring cuisines.
          </p>
        )}
      </section>

      {/* Recently cooked */}
      <section className="space-y-3" id="recent">
        <SectionHeading
          title="Recently cooked"
          subtitle={
            recentlyCooked.length
              ? "Latest unique plates from your history"
              : "Nothing cooked yet"
          }
        />
        {recentlyCooked.length === 0 ? (
          <EmptyCard
            message="Finish a cook in Cooking Mode — it will show up here."
            href="/explore"
            cta="Find a recipe"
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

      {/* Cooking history */}
      <section className="space-y-3" id="history">
        <SectionHeading
          title="Cooking history"
          subtitle={
            history.length
              ? `${history.length} completion${history.length === 1 ? "" : "s"} on this device`
              : "Empty until you finish a cook"
          }
        />
        {historyRows.length === 0 ? (
          <EmptyCard
            message="Your completed cooks land here with time and optional ratings."
            href="/cook"
            cta="Open Cook"
          />
        ) : (
          <ul className="flex flex-col gap-2">
            {historyRows.map(({ entry, recipe }) => {
              const cuisine = cuisineForRecipeId(entry.recipeId);
              const title = recipe?.title ?? entry.recipeId;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => openRecipe(entry.recipeId)}
                    className="flex w-full items-center gap-3 rounded-card border border-border bg-surface p-3 text-left shadow-card transition-colors hover:border-accent/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                  >
                    <HistoryThumb recipe={recipe} title={title} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold tracking-tight">
                        {title}
                      </p>
                      <p className="text-xs text-fg-subtle">
                        {formatCookedAt(entry.completedAt)}
                        {cuisine ? ` · ${cuisine}` : ""}
                        {` · ${entry.totalMinutes} min`}
                        {isRecipeHidden(entry.recipeId)
                          ? " · recipe not available yet"
                          : ""}
                      </p>
                    </div>
                    {entry.rating ? (
                      <Badge tone="accent">{entry.rating}★</Badge>
                    ) : (
                      <Badge tone="muted">Done</Badge>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Saved favourites */}
      <section className="space-y-3" id="favourites">
        <SectionHeading
          title="Saved favourites"
          subtitle={
            favouriteRecipes.length
              ? `${favouriteRecipes.length} saved`
              : "Heart recipes from detail or completion"
          }
        />
        {favouriteRecipes.length === 0 ? (
          <EmptyCard
            message="Favourites you save elsewhere appear here — no fake fills."
            href="/"
            cta="Browse home"
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {favouriteRecipes.map((recipe) => (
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
      </section>

      {/* Achievements */}
      <section className="space-y-3" id="achievements">
        <SectionHeading
          title="Achievements"
          subtitle="Milestones from your real history & favourites"
        />
        <ul className="flex flex-col gap-2">
          {achievements.map((a) => (
            <li key={a.id}>
              <Card
                className={cn(
                  "flex items-start gap-3 py-3.5",
                  a.unlocked && "border-accent/30 shadow-glow-sm",
                )}
              >
                <div
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
                    a.unlocked
                      ? "border-accent/40 bg-accent/15 text-accent"
                      : "border-border bg-surface-raised text-fg-subtle",
                  )}
                  aria-hidden
                >
                  {a.unlocked ? "✓" : "·"}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold tracking-tight">{a.title}</p>
                    <Badge tone={a.unlocked ? "accent" : "muted"}>
                      {a.progressLabel}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-sm text-fg-muted">{a.blurb}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* Food preferences */}
      <PrefChipSection
        title="Food preferences"
        subtitle="What you usually crave"
        options={[...FOOD_PREF_OPTIONS]}
        selected={prefs.foodPreferences}
        onToggle={(value) =>
          setPrefs((p) => ({
            ...p,
            foodPreferences: toggleInList(p.foodPreferences, value),
          }))
        }
      />

      {/* Favourite cuisines */}
      <PrefChipSection
        title="Favourite cuisines"
        subtitle="Editable tastes — independent of cook stats"
        options={CUISINE_OPTIONS}
        selected={prefs.favouriteCuisines}
        onToggle={(value) =>
          setPrefs((p) => ({
            ...p,
            favouriteCuisines: toggleInList(
              p.favouriteCuisines,
              value as CuisineId,
            ) as CuisineId[],
          }))
        }
      />

      {/* Dietary preferences */}
      <PrefChipSection
        title="Dietary preferences"
        subtitle="Filters you care about on this device"
        options={[...DIETARY_PREF_OPTIONS]}
        selected={prefs.dietaryPreferences}
        onToggle={(value) =>
          setPrefs((p) => ({
            ...p,
            dietaryPreferences: toggleInList(p.dietaryPreferences, value),
          }))
        }
      />

      {/* Experience level */}
      <section className="space-y-3" id="experience">
        <SectionHeading
          title="Cooking experience"
          subtitle="How adventurous should suggestions feel?"
        />
        <div className="grid grid-cols-2 gap-2">
          {EXPERIENCE_LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={prefs.experienceLevel === level}
              onClick={() => setExperience(level)}
              className={cn(
                "rounded-card border px-3 py-3 text-left text-sm font-semibold tracking-tight transition-colors",
                prefs.experienceLevel === level
                  ? "border-accent/40 bg-accent/15 text-accent shadow-glow-sm"
                  : "border-border bg-surface text-fg-muted hover:border-accent/30 hover:text-fg",
              )}
            >
              {level}
            </button>
          ))}
        </div>
      </section>

      {/* Settings */}
      <section className="space-y-3" id="settings">
        <SectionHeading
          title="Settings"
          subtitle="Wired into Cooking Mode & completion on this device"
        />
        <Card className="divide-y divide-border p-0">
          <ToggleRow
            label="Show cooking tips"
            description="Hide or show tip cards in Cooking Mode"
            checked={prefs.settings.showCookingTips}
            onChange={(v) => patchSettings("showCookingTips", v)}
          />
          <ToggleRow
            label="Celebrate completions"
            description="Lime glow + “You made it!” after Finish"
            checked={prefs.settings.celebrateCompletions}
            onChange={(v) => patchSettings("celebrateCompletions", v)}
          />
          <ToggleRow
            label="Keep screen awake"
            description="Request Screen Wake Lock while cooking (when supported)"
            checked={prefs.settings.keepScreenAwakeHint}
            onChange={(v) => patchSettings("keepScreenAwakeHint", v)}
          />
        </Card>
        <p className="text-xs text-fg-subtle">
          Food, cuisine, dietary, and experience prefs also shape Home, Explore,
          and Kitchen suggestions. There is no login or cloud account — kitchen
          data, prefs, favourites, and history stay on this device only and do
          not sync across phones or browsers (localStorage on this browser).
        </p>
      </section>

      <Toast message={toast} onDismiss={dismissToast} />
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

function HistoryThumb({
  recipe,
  title,
}: {
  recipe: MockRecipe | null;
  title: string;
}) {
  if (!recipe) {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-raised text-lg">
        🍽
      </div>
    );
  }
  return (
    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-border">
      <Image
        src={recipe.image}
        alt={recipe.imageAlt || title}
        fill
        sizes="48px"
        className="object-cover"
      />
    </div>
  );
}

function PrefChipSection({
  title,
  subtitle,
  options,
  selected,
  onToggle,
}: {
  title: string;
  subtitle: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <section className="space-y-3">
      <SectionHeading title={title} subtitle={subtitle} />
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const on = selected.includes(opt);
          return (
            <button
              key={opt}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(opt)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                on
                  ? "border-accent/40 bg-accent/15 text-accent"
                  : "border-border bg-surface text-fg-muted hover:border-accent/30 hover:text-fg",
              )}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold tracking-tight">{label}</p>
        <p className="text-xs text-fg-subtle">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
          checked
            ? "border-accent/50 bg-accent"
            : "border-border bg-surface-raised",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-5 w-5 rounded-full transition-transform",
            checked ? "left-6 bg-ink" : "left-0.5 bg-fg-muted",
          )}
        />
      </button>
    </div>
  );
}
