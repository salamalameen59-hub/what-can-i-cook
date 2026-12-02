"use client";

import { RecipeCard } from "@/components/home/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import {
  aroundTheWorld,
  exploreCookSomethingNew,
  featuredDiscovery,
  featuredDiscoveryHero,
  filterExploreCatalog,
  listedCuisineBrowseByDepth,
  listedCuisineRecipeCount,
  listedExploreCatalog,
  listedMealTypeBrowse,
  trendingMeals,
  type CuisineChip,
  type CuisineId,
  type ExploreRecipe,
  type MealTypeId,
} from "@/data/mock-explore";
import { cn } from "@/lib/cn";
import {
  orderCuisinesByPrefs,
  prioritiseExploreRecipes,
} from "@/lib/preference-matching";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  type ProfilePrefs,
} from "@/lib/profile-storage";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

function withPrefLabels(recipes: ExploreRecipe[], prefs: ProfilePrefs) {
  return prioritiseExploreRecipes(recipes, prefs).map(({ recipe, score }) => ({
    ...recipe,
    matchLabel: score.reasonLabel ?? recipe.matchLabel,
  }));
}

type ExploreScreenProps = {
  /** Pre-fill from My Kitchen / deep link — applied once on mount. */
  initialQuery?: string;
  fromKitchen?: boolean;
};

/** Reads `/explore?q=&from=` inside a Suspense boundary. */
export function ExploreScreenFromUrl() {
  const searchParams = useSearchParams();
  const initialQuery = (searchParams.get("q") ?? "").trim();
  const fromKitchen = searchParams.get("from") === "kitchen";
  return (
    <ExploreScreen initialQuery={initialQuery} fromKitchen={fromKitchen} />
  );
}

export function ExploreScreen({
  initialQuery = "",
  fromKitchen = false,
}: ExploreScreenProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [cuisine, setCuisine] = useState<CuisineId | null>(null);
  const [mealType, setMealType] = useState<MealTypeId | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ProfilePrefs>(PROFILE_SEED);

  const dismissToast = useCallback(() => setToast(null), []);

  const openRecipe = useCallback(
    (id: string) => {
      router.push(`/recipe/${id}`);
    },
    [router],
  );

  useEffect(() => {
    setPrefs(loadProfilePrefs());
  }, []);

  useEffect(() => {
    if (!initialQuery && !fromKitchen) return;
    if (initialQuery) {
      setToast(
        fromKitchen
          ? `From My Kitchen — meals matching “${initialQuery}”.`
          : `Searching “${initialQuery}”.`,
      );
      requestAnimationFrame(() => {
        document.getElementById("explore-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    } else if (fromKitchen) {
      setToast("Browse ideas that fit your pantry.");
    }
    // URL handoff toast once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const base = filterExploreCatalog(query, cuisine, mealType);
    // Prioritise preferred cuisines / dietary soft signals — never drop the rest
    return withPrefLabels(base, prefs);
  }, [query, cuisine, mealType, prefs]);

  const orderedCuisineBrowse = useMemo(() => {
    const { primary, sparse } = listedCuisineBrowseByDepth();
    const sortGroup = (tiles: CuisineChip[]) => {
      const order = orderCuisinesByPrefs(
        tiles.map((c) => c.id),
        prefs.favouriteCuisines,
      );
      const byId = new Map(tiles.map((c) => [c.id, c]));
      return order.map((id) => byId.get(id)!);
    };
    return {
      primary: sortGroup(primary),
      sparse: sortGroup(sparse),
    };
  }, [prefs.favouriteCuisines]);

  const featured = useMemo(() => {
    const ranked = prioritiseExploreRecipes(
      [featuredDiscovery, ...listedExploreCatalog],
      prefs,
    );
    return ranked[0]?.recipe ?? featuredDiscovery;
  }, [prefs]);

  const aroundWorldSorted = useMemo(
    () => withPrefLabels(aroundTheWorld, prefs),
    [prefs],
  );
  const trendingSorted = useMemo(
    () => withPrefLabels(trendingMeals, prefs),
    [prefs],
  );
  const somethingNewSorted = useMemo(
    () => withPrefLabels(exploreCookSomethingNew, prefs),
    [prefs],
  );

  const isFiltering =
    query.trim().length > 0 || cuisine !== null || mealType !== null;

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q && !cuisine && !mealType) {
      setToast("Try a meal, ingredient, or cuisine — jollof, garlic, Italian…");
      return;
    }
    if (filtered.length === 0) {
      setToast(
        q
          ? `No matches for “${q}” — try jollof, pasta, or Japanese.`
          : "Nothing in this filter yet — clear and browse again.",
      );
      return;
    }
    setToast(
      `Found ${filtered.length} idea${filtered.length === 1 ? "" : "s"}${
        q ? ` for “${q}”` : ""
      }.`,
    );
    document.getElementById("explore-results")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function scrollToResults() {
    requestAnimationFrame(() => {
      document.getElementById("explore-results")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function toggleCuisine(id: CuisineId) {
    setCuisine((prev) => {
      const next = prev === id ? null : id;
      setToast(next ? `Browsing ${next} meals` : "Cuisine filter cleared");
      if (next) scrollToResults();
      return next;
    });
  }

  function toggleMealType(id: MealTypeId) {
    setMealType((prev) => {
      const next = prev === id ? null : id;
      setToast(next ? `Browsing ${next}` : "Meal type cleared");
      if (next) scrollToResults();
      return next;
    });
  }

  function clearFilters() {
    setQuery("");
    setCuisine(null);
    setMealType(null);
    setToast("Filters cleared");
  }

  return (
    <div className="flex flex-col gap-8 pb-2">
      {/* 1. Header */}
      <section className="animate-rise space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          Discover
        </p>
        <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-fg sm:text-4xl">
          Explore
        </h1>
        <p className="max-w-md text-base leading-relaxed text-fg-muted">
          {prefs.favouriteCuisines.length
            ? `Favourite cuisines float first (${prefs.favouriteCuisines.join(", ")}) — everything else stays browseable.`
            : "Wander cuisines, meal types, and editor picks — then cook something that sparks curiosity."}
        </p>
      </section>

      {/* 2. Search */}
      <section className="animate-rise-delay space-y-3">
        <form onSubmit={handleSearch} className="space-y-3">
          <label htmlFor="explore-search" className="sr-only">
            Search meals, ingredients, or cuisines
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle"
            >
              <SearchIcon />
            </span>
            <input
              id="explore-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Meals, ingredients, cuisines…"
              autoComplete="off"
              className={cn(
                "h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-4",
                "text-base text-fg placeholder:text-fg-subtle",
                "shadow-card transition-[border-color,box-shadow] duration-200",
                "focus:border-accent/50 focus:shadow-glow-sm focus:outline-none",
              )}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" className="flex-1 sm:flex-none">
              Search
            </Button>
            {isFiltering ? (
              <Button
                type="button"
                size="lg"
                variant="ghost"
                onClick={clearFilters}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </form>

        {(cuisine || mealType) && (
          <div className="flex flex-wrap gap-1.5">
            {cuisine ? (
              <Badge tone="accent">Cuisine · {cuisine}</Badge>
            ) : null}
            {mealType ? (
              <Badge tone="accent">Type · {mealType}</Badge>
            ) : null}
          </div>
        )}

        {isFiltering ? (
          <div id="explore-results" className="space-y-3 pt-1">
            <div className="flex items-end justify-between gap-3">
              <h2 className="font-display text-lg font-bold tracking-tight">
                Results
              </h2>
              <span className="text-xs text-fg-subtle">
                {filtered.length} of {listedExploreCatalog.length}
              </span>
            </div>
            {filtered.length === 0 ? (
              <Card className="space-y-2">
                <p className="font-display text-base font-bold tracking-tight">
                  No matches yet
                </p>
                <p className="text-sm text-fg-muted">
                  Try another cuisine, meal type, or ingredient — or clear
                  filters to browse again.
                </p>
                <Button variant="secondary" size="md" onClick={clearFilters}>
                  Clear filters
                </Button>
              </Card>
            ) : (
              <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
                {filtered.map((recipe) => (
                  <li key={recipe.id}>
                    <RecipeCard
                      recipe={recipe}
                      onSelect={() => openRecipe(recipe.id)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </section>

      {/* 3. Featured discovery — hidden while filtering */}
      {!isFiltering ? (
        <section className="space-y-3" id="featured">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-xl font-bold tracking-tight">
              Featured discovery
            </h2>
            <Badge tone="accent">Pick</Badge>
          </div>
          <Card glow className="animate-pulse-glow overflow-hidden p-0">
            <button
              type="button"
              onClick={() => openRecipe(featured.id)}
              className="relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
            >
              <div className="relative aspect-[5/4] w-full sm:aspect-[16/10]">
                <Image
                  src={
                    featured.id === featuredDiscovery.id
                      ? featuredDiscoveryHero
                      : featured.image
                  }
                  alt={featured.imageAlt}
                  fill
                  priority
                  sizes="(max-width: 512px) 100vw, 480px"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 sm:p-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                    {featured.cuisine} · {featured.mealType}
                  </p>
                  <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight">
                    {featured.title}
                  </h3>
                  <p className="text-sm text-fg-muted">
                    {featured.timeMinutes} min · {featured.tags.join(" · ")}
                  </p>
                </div>
              </div>
            </button>
          </Card>
        </section>
      ) : null}

      {/* 4. Browse by cuisine — always available to refine */}
      <section className="space-y-3" id="cuisines">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Browse by cuisine
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {prefs.favouriteCuisines.length
              ? "Your favourites appear first — tile counts show how many listed recipes are ready now"
              : "Tile counts show how many listed recipes are ready now — tap to filter"}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {orderedCuisineBrowse.primary.map((c) => (
            <li key={c.id}>
              <CuisineTile
                chip={c}
                count={listedCuisineRecipeCount(c.id)}
                active={cuisine === c.id}
                onToggle={() => toggleCuisine(c.id)}
              />
            </li>
          ))}
        </ul>
        {orderedCuisineBrowse.sparse.length > 0 ? (
          <div className="space-y-2 pt-1">
            <p className="text-sm text-fg-muted">
              Smaller picks — only one listed recipe each right now
            </p>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {orderedCuisineBrowse.sparse.map((c) => (
                <li key={c.id}>
                  <CuisineTile
                    chip={c}
                    count={listedCuisineRecipeCount(c.id)}
                    active={cuisine === c.id}
                    onToggle={() => toggleCuisine(c.id)}
                    sparse
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* 5. Browse by meal type */}
      <section className="space-y-3" id="meal-types">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Browse by meal type
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Breakfast, lunch, dinner, and snacks when recipes are ready
          </p>
        </div>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none">
          {listedMealTypeBrowse().map((m) => {
            const active = mealType === m.id;
            return (
              <li key={m.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => toggleMealType(m.id)}
                  aria-pressed={active}
                  className={cn(
                    "rounded-2xl border px-4 py-3 text-left transition-[border-color,background-color,box-shadow]",
                    active
                      ? "border-accent/50 bg-accent/15 shadow-glow-sm"
                      : "border-border bg-surface hover:border-accent/30",
                  )}
                >
                  <p className="font-display text-sm font-bold tracking-tight">
                    {m.label}
                  </p>
                  <p className="text-xs text-fg-muted">{m.hint}</p>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {!isFiltering ? (
        <>
          {/* 6. Around the World */}
          <section className="space-y-3" id="around-world">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight">
                Around the World
              </h2>
              <p className="mt-1 text-sm text-fg-muted">
                A short sampler from the listed catalog
              </p>
            </div>
            <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none">
              {aroundWorldSorted.map((recipe, index) => (
                <li key={recipe.id} className="w-[72%] shrink-0 sm:w-[58%]">
                  <RecipeCard
                    recipe={recipe}
                    compact
                    glow={index === 0}
                    onSelect={() => openRecipe(recipe.id)}
                  />
                </li>
              ))}
            </ul>
          </section>

          {/* 7. Editor picks (honest — not live popularity) */}
          <section className="space-y-3" id="editor-picks">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight">
                  Editor picks
                </h2>
                <p className="mt-1 text-sm text-fg-muted">
                  Curated ideas from this catalog — not live popularity
                </p>
              </div>
              <Badge>Picks</Badge>
            </div>
            <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
              {trendingSorted.map((recipe, index) => (
                <li key={recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    glow={index === 0}
                    onSelect={() => openRecipe(recipe.id)}
                  />
                </li>
              ))}
            </ul>
          </section>

          {/* 8. Cook Something New */}
          <section className="space-y-3" id="something-new">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight">
                Cook Something New
              </h2>
              <p className="mt-1 text-sm text-fg-muted">
                Stretch plates kept separate from editor picks
              </p>
            </div>
            <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
              {somethingNewSorted.map((recipe, index) => (
                <li key={recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    glow={index === 0}
                    onSelect={() => openRecipe(recipe.id)}
                  />
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

function CuisineTile({
  chip,
  count,
  active,
  onToggle,
  sparse,
}: {
  chip: CuisineChip;
  count: number;
  active: boolean;
  onToggle: () => void;
  sparse?: boolean;
}) {
  const countLabel = `${count} recipe${count === 1 ? "" : "s"}`;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={`${chip.label}, ${countLabel}`}
      className={cn(
        "group relative block w-full overflow-hidden rounded-card border text-left shadow-card transition-[border-color,box-shadow,transform] active:scale-[0.98]",
        active
          ? "border-accent/50 shadow-glow-sm"
          : sparse
            ? "border-border/70 hover:border-accent/25"
            : "border-border hover:border-accent/30",
      )}
    >
      <div className="relative aspect-[4/3] w-full">
        <Image
          src={chip.image}
          alt={chip.imageAlt}
          fill
          sizes="(max-width: 512px) 45vw, 120px"
          className={cn(
            "object-cover transition-transform duration-300 group-hover:scale-105",
            sparse && "opacity-90",
          )}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
        <span className="absolute inset-x-0 bottom-0 space-y-0.5 p-2.5">
          <span className="block font-display text-sm font-bold tracking-tight sm:text-base">
            {chip.label}
          </span>
          <span className="block text-[11px] font-medium text-fg-subtle">
            {countLabel}
          </span>
        </span>
      </div>
    </button>
  );
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle
        cx="11"
        cy="11"
        r="6.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m16 16 3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
