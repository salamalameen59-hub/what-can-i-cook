"use client";

import { ExternalDiscoverySection } from "@/components/home/external-discovery-section";
import { RecipeCard } from "@/components/home/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import {
  dailyDiscoveryHero,
  mealPairings,
  surprisePool,
  type MockRecipe,
} from "@/data/mock-recipes";
import { cn } from "@/lib/cn";
import { fetchExternalDiscoveries } from "@/lib/external-discovery-client";
import {
  applyExternalDiscoveryResult,
  externalRecipesFromStatus,
  type ExternalDiscoveryStatus,
} from "@/lib/external-discovery-status";
import { loadPantry } from "@/lib/kitchen-storage";
import {
  emptyCuratedSearchTip,
  emptySearchToastTip,
  searchCuratedRecipesForHome,
} from "@/lib/home-curated-search";
import { matchRecipeIdToPantry } from "@/lib/pantry-match";
import { buildHomeRecommendations } from "@/lib/preference-matching";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  type ProfilePrefs,
} from "@/lib/profile-storage";
import type { PantryIngredient } from "@/data/mock-kitchen";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function HomeScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [surprise, setSurprise] = useState<MockRecipe | null>(null);
  // Neutral until client effect sets time-of-day (avoids prerender Date + no returning-user claim).
  const [greeting, setGreeting] = useState("Hello");
  const [externalStatus, setExternalStatus] =
    useState<ExternalDiscoveryStatus>({ kind: "idle" });
  const [externalRetryNonce, setExternalRetryNonce] = useState(0);
  const [prefs, setPrefs] = useState<ProfilePrefs>(PROFILE_SEED);
  const [pantry, setPantry] = useState<PantryIngredient[]>([]);
  const [pantryReady, setPantryReady] = useState(false);

  const openRecipe = useCallback(
    (id: string) => {
      router.push(`/recipe/${id}`);
    },
    [router],
  );

  const refreshLocalState = useCallback(() => {
    setGreeting(greetingForHour(new Date().getHours()));
    setPrefs(loadProfilePrefs());
    setPantry(loadPantry());
    setPantryReady(true);
  }, []);

  useEffect(() => {
    refreshLocalState();
    const onFocus = () => refreshLocalState();
    const onStorage = () => refreshLocalState();
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
    };
  }, [refreshLocalState]);

  const dismissToast = useCallback(() => setToast(null), []);

  const homeRecs = useMemo(
    () =>
      buildHomeRecommendations(prefs, {
        recommended: 4,
        somethingNew: 3,
        pantry: pantryReady ? pantry : undefined,
      }),
    [prefs, pantry, pantryReady],
  );

  const curatedHits = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return searchCuratedRecipesForHome(q, {
      pantry: pantryReady ? pantry : null,
    });
  }, [query, pantry, pantryReady]);

  const filtered = useMemo(
    () => curatedHits.map((hit) => hit.recipe),
    [curatedHits],
  );

  // External discoveries via server route — curated search stays local.
  // Loading starts only after debounce so typing does not flicker indicators.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setExternalStatus({ kind: "idle" });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setExternalStatus({ kind: "loading" });
      void fetchExternalDiscoveries(q, { signal: controller.signal }).then(
        (result) => {
          if (controller.signal.aborted) return;
          // Failures must not clear or block curated Matches.
          setExternalStatus((prev) => applyExternalDiscoveryResult(prev, result));
        },
      );
    }, 280);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, externalRetryNonce]);

  const retryExternalDiscoveries = useCallback(() => {
    setExternalRetryNonce((n) => n + 1);
  }, []);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setToast(
        "Add an ingredient to search — catalogue staples include garlic, rice, and chickpeas (not a guaranteed match).",
      );
      return;
    }
    const externalRecipes = externalRecipesFromStatus(externalStatus);
    if (externalStatus.kind === "error") {
      setToast(
        filtered.length > 0
          ? `Found ${filtered.length} curated idea${filtered.length === 1 ? "" : "s"} — external discovery unavailable.`
          : `External discovery unavailable for “${q}” — curated search still works.`,
      );
    } else if (filtered.length === 0 && externalRecipes.length === 0) {
      setToast(emptySearchToastTip(q));
    } else if (filtered.length === 0 && externalRecipes.length > 0) {
      setToast(
        `No curated matches — ${externalRecipes.length} external discovery${externalRecipes.length === 1 ? "" : "s"} for “${q}”.`,
      );
    } else if (externalRecipes.length > 0) {
      setToast(
        `Found ${filtered.length} curated · ${externalRecipes.length} external for “${q}”.`,
      );
    } else {
      setToast(
        `Found ${filtered.length} idea${filtered.length === 1 ? "" : "s"} for “${q}”.`,
      );
    }
    document.getElementById("search-results")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function handleSurprise() {
    // Soft-prefer profile tastes but still allow outside prefs
    const rankedIds = new Set(
      homeRecs.recommended.slice(0, 3).map((r) => r.recipe.id),
    );
    const preferred = surprisePool.filter(
      (r) => rankedIds.has(r.id) && r.id !== surprise?.id,
    );
    const pool =
      preferred.length > 0
        ? preferred
        : surprisePool.filter((r) => r.id !== surprise?.id);
    const next = pool[Math.floor(Math.random() * pool.length)] ?? surprisePool[0];
    setSurprise(next);
    setToast(`Surprise: ${next.title}`);
  }

  const dailyDiscovery = homeRecs.discovery.recipe;
  const discoveryPantry =
    homeRecs.discovery.pantry ??
    (pantryReady
      ? matchRecipeIdToPantry(
          dailyDiscovery.id,
          pantry,
          dailyDiscovery.ingredients,
        )
      : null);
  const recommendedRows = homeRecs.recommended;
  const cookSomethingNewRows = homeRecs.somethingNew;
  const hasPantryRecommendations = recommendedRows.length > 0;
  const closestRows = homeRecs.closest;
  const recSubtitle = pantryReady
    ? pantry.length === 0 || homeRecs.pantryEmpty
      ? "Add items in My Kitchen to see live pantry match"
      : !hasPantryRecommendations
        ? closestRows.length > 0
          ? "No near-complete matches yet — closest ideas still need key ingredients"
          : "No pantry matches in the catalogue yet"
        : homeRecs.prefsApplied
          ? "Prioritised by My Kitchen overlap · tastes from Profile"
          : "Prioritised by My Kitchen pantry overlap"
    : "Loading pantry match…";
  const discoverySubtitle = pantryReady
    ? hasPantryRecommendations
      ? "Ideas beyond your pantry matches"
      : "Ideas to explore — not based on pantry overlap"
    : "Today’s stretch pick";

  function closeScan() {
    // Closing Scan must not alter the ingredient search query.
    setScanOpen(false);
  }

  return (
    <div className="flex flex-col gap-8 pb-2">
      {/* 1. Greeting */}
      <section className="animate-rise space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-accent">
          {greeting}
        </p>
        <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-fg sm:text-4xl">
          What&apos;s cooking tonight
          <span className="text-accent">?</span>
        </h1>
        <p className="max-w-md text-base leading-relaxed text-fg-muted">
          Tell us what&apos;s in your kitchen — we&apos;ll surface meals that
          fit your ingredients, taste, and mood. Your pantry and prefs stay on
          this device; nothing syncs to a cloud account.
        </p>
      </section>

      {/* 2–4. Search + Camera + Surprise */}
      <section className="animate-rise-delay space-y-3">
        <form onSubmit={handleSearch} className="space-y-3">
          <label htmlFor="ingredient-search" className="sr-only">
            Search by ingredient
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-subtle"
            >
              <SearchIcon />
            </span>
            <input
              id="ingredient-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Garlic, eggs, leftover rice…"
              autoComplete="off"
              className={cn(
                "h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-4",
                "text-base text-fg placeholder:text-fg-subtle",
                "shadow-card transition-[border-color,box-shadow] duration-200",
                "focus:border-accent/50 focus:shadow-glow-sm focus:outline-none",
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Button type="submit" size="lg" className="col-span-2 sm:col-span-1">
              Find meals
            </Button>
            <Button
              type="button"
              size="lg"
              variant="secondary"
              onClick={() => setScanOpen(true)}
              aria-haspopup="dialog"
            >
              <CameraIcon />
              Scan
            </Button>
            <Button
              type="button"
              size="lg"
              variant="secondary"
              onClick={handleSurprise}
              className="col-span-2 sm:col-span-1"
            >
              Surprise Me
            </Button>
          </div>
        </form>

        {surprise ? (
          <Card glow className="animate-rise space-y-3 overflow-hidden p-0">
            <div className="relative aspect-[16/9] w-full">
              <Image
                src={surprise.image}
                alt={surprise.imageAlt}
                fill
                sizes="(max-width: 512px) 100vw, 480px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
              <Badge
                tone="accent"
                className="absolute left-3 top-3 shadow-glow-sm"
              >
                Surprise pick
              </Badge>
            </div>
            <div className="space-y-2 px-4 pb-4">
              <h3 className="font-display text-lg font-bold tracking-tight">
                {surprise.title}
              </h3>
              <p className="text-sm text-fg-muted">
                {surprise.timeMinutes} min · {surprise.tags.join(" · ")}
              </p>
              <Button
                size="md"
                onClick={() => openRecipe(surprise.id)}
                className="w-full sm:w-auto"
              >
                Cook this
              </Button>
            </div>
          </Card>
        ) : null}

        {query.trim() ? (
          <div id="search-results" className="space-y-4 pt-1">
            {filtered.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-end justify-between gap-3">
                  <h2 className="font-display text-lg font-bold tracking-tight">
                    Matches
                  </h2>
                  <span className="text-xs text-fg-subtle">
                    {filtered.length} recipe{filtered.length === 1 ? "" : "s"}
                  </span>
                </div>
                <ul className="flex flex-col gap-3">
                  {filtered.map((recipe) => (
                    <li key={recipe.id}>
                      <RecipeCard
                        recipe={recipe}
                        pantryMatch={
                          pantryReady
                            ? matchRecipeIdToPantry(
                                recipe.id,
                                pantry,
                                recipe.ingredients,
                              )
                            : null
                        }
                        onSelect={() => openRecipe(recipe.id)}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-fg-muted">
                {emptyCuratedSearchTip(query)}
              </p>
            )}
            <ExternalDiscoverySection
              status={externalStatus}
              query={query}
              pantry={pantryReady ? pantry : null}
              onRetry={retryExternalDiscoveries}
            />
          </div>
        ) : null}
      </section>

      {/* 5. My Kitchen shortcut */}
      <section className="space-y-3" id="kitchen">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-xl font-bold tracking-tight">
            My Kitchen
          </h2>
          <Link
            href="/kitchen"
            className="text-sm font-medium text-accent hover:text-accent-bright"
          >
            Open pantry
          </Link>
        </div>
        <Link href="/kitchen" className="block">
          <Card className="flex items-center gap-4 transition-colors hover:border-accent/30">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
              <PantryIcon />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="font-display text-base font-bold tracking-tight">
                {pantryReady
                  ? pantry.length === 0
                    ? "Pantry empty"
                    : `${pantry.length} staple${pantry.length === 1 ? "" : "s"} stocked`
                  : "My Kitchen"}
              </p>
              <p className="truncate text-sm text-fg-muted">
                {pantryReady
                  ? pantry.length === 0
                    ? "Add ingredients so Home can match meals"
                    : pantry.map((i) => i.name).join(" · ")
                  : "Loading pantry…"}
              </p>
            </div>
            <span className="text-fg-subtle" aria-hidden>
              →
            </span>
          </Card>
        </Link>
      </section>

      {/* 6. Daily Discovery */}
      <section className="space-y-3" id="discovery">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Daily Discovery
            </h2>
            <p className="mt-1 text-sm text-fg-muted">{discoverySubtitle}</p>
          </div>
          <Badge tone="accent">Discovery</Badge>
        </div>
        <Card glow className="animate-pulse-glow overflow-hidden p-0">
          <button
            type="button"
            onClick={() => openRecipe(dailyDiscovery.id)}
            className="relative block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
          >
            <div className="relative aspect-[5/4] w-full sm:aspect-[16/10]">
              <Image
                src={
                  dailyDiscovery.id === "harissa-roast-chicken"
                    ? dailyDiscoveryHero
                    : dailyDiscovery.image
                }
                alt={dailyDiscovery.imageAlt}
                fill
                priority
                sizes="(max-width: 512px) 100vw, 480px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 space-y-2 p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">
                  {discoveryPantry && !discoveryPantry.emptyPantry
                    ? `${discoveryPantry.percent ?? 0}% pantry match`
                    : homeRecs.discovery.score.reasonLabel
                      ? "For you"
                      : "Chef's pick"}
                </p>
                <h3 className="font-display text-2xl font-extrabold leading-tight tracking-tight">
                  {dailyDiscovery.title}
                </h3>
                <p className="text-sm text-fg-muted">
                  {dailyDiscovery.timeMinutes} min ·{" "}
                  {dailyDiscovery.tags.join(" · ")}
                </p>
                {discoveryPantry ? (
                  <p className="text-xs text-fg-subtle">
                    {discoveryPantry.matchLabel}
                    {homeRecs.discovery.score.reasonLabel
                      ? ` · ${homeRecs.discovery.score.reasonLabel}`
                      : ""}
                  </p>
                ) : null}
              </div>
            </div>
          </button>
        </Card>
      </section>

      {/* 7. Recommended — pantry matches only (never 0% fillers) */}
      <section className="space-y-3" id="recommended">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Recommended for you
            </h2>
            <p className="mt-1 text-sm text-fg-muted">{recSubtitle}</p>
          </div>
        </div>
        {pantryReady && !hasPantryRecommendations && closestRows.length > 0 ? (
          <div className="space-y-3">
            <Card>
              <p className="text-sm text-fg-muted">
                Nothing is close to cookable with your kitchen yet. These share
                some ingredients but still need key items — check “Still need”
                on each card.
              </p>
            </Card>
            <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
              {closestRows.map((row) => (
                <li
                  key={row.recipe.id}
                  className="w-[72%] shrink-0 sm:w-[58%] lg:w-auto"
                >
                  <RecipeCard
                    recipe={row.recipe}
                    compact
                    pantryMatch={row.pantry}
                    preferenceLabel={row.score.reasonLabel}
                    onSelect={() => openRecipe(row.recipe.id)}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : pantryReady && !hasPantryRecommendations ? (
          <Card>
            <p className="text-sm text-fg-muted">
              {homeRecs.pantryEmpty
                ? "Add staples in My Kitchen and we’ll recommend meals that use them."
                : "Nothing in the catalogue shares these ingredients yet. Daily Discovery and Cook Something New below are separate discovery ideas — not pantry matches."}
            </p>
            <p className="mt-3">
              <Link
                href="/kitchen"
                className="text-sm font-medium text-accent hover:text-accent-bright"
              >
                {homeRecs.pantryEmpty ? "Open My Kitchen →" : "Update My Kitchen →"}
              </Link>
            </p>
          </Card>
        ) : (
          <ul className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 scrollbar-none lg:mx-0 lg:grid lg:grid-cols-2 lg:overflow-visible lg:px-0">
            {recommendedRows.map((row) => (
              <li
                key={row.recipe.id}
                className="w-[72%] shrink-0 sm:w-[58%] lg:w-auto"
              >
                <RecipeCard
                  recipe={row.recipe}
                  compact
                  glow={row.recipe.id === recommendedRows[0]?.recipe.id}
                  pantryMatch={row.pantry}
                  preferenceLabel={row.score.reasonLabel}
                  onSelect={() => openRecipe(row.recipe.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 8. Meal pairings */}
      <section className="space-y-3" id="pairings">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight">
            Meal pairings
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Finish the plate with a side or sip
          </p>
        </div>
        <ul className="flex flex-col gap-3">
          {mealPairings.map((pair) => (
            <li key={pair.id}>
              <Card className="overflow-hidden p-0">
                <div className="flex">
                  <div className="relative h-28 w-24 shrink-0 sm:h-32 sm:w-28">
                    <Image
                      src={pair.mealImage}
                      alt=""
                      fill
                      sizes="112px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-3 py-3">
                    <p className="truncate text-xs font-medium uppercase tracking-wide text-fg-subtle">
                      With {pair.mealTitle}
                    </p>
                    <p className="font-display text-base font-bold leading-snug tracking-tight">
                      {pair.pairWith}
                    </p>
                    <p className="text-sm text-fg-muted">{pair.pairNote}</p>
                  </div>
                  <div className="relative hidden h-28 w-20 shrink-0 sm:block sm:h-32 sm:w-24">
                    <Image
                      src={pair.pairImage}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* 9. Cook Something New */}
      <section className="space-y-3" id="something-new">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Cook Something New
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              {pantryReady
                ? "Discovery ideas — separate from pantry recommendations"
                : "Stretch beyond the usual weeknight loop"}
            </p>
          </div>
          {pantryReady ? <Badge tone="muted">Discovery</Badge> : null}
        </div>
        <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
          {cookSomethingNewRows.map((row, index) => (
            <li key={row.recipe.id}>
              <RecipeCard
                recipe={row.recipe}
                glow={index === 0}
                pantryMatch={row.pantry}
                preferenceLabel={row.score.reasonLabel}
                onSelect={() => openRecipe(row.recipe.id)}
              />
            </li>
          ))}
        </ul>
      </section>

      {/* Scan unavailable — no camera permission, no fabricated results */}
      {scanOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-bg/70 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="scan-title"
          onClick={closeScan}
        >
          <Card
            className="w-full max-w-md animate-rise space-y-4 shadow-glow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2">
              <Badge tone="muted">Unavailable</Badge>
              <h2
                id="scan-title"
                className="font-display text-xl font-bold tracking-tight"
              >
                Ingredient scan isn&apos;t available yet
              </h2>
              <p className="text-sm leading-relaxed text-fg-muted">
                Camera-based recognition is not built into this app. We won&apos;t
                invent ingredients or ask for camera access. Type what you have
                in the search box instead — Find meals still works as usual.
              </p>
            </div>
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-surface-raised">
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-fg-muted">
                <CameraIcon />
                <span className="text-sm font-medium text-fg">Coming soon</span>
                <span className="text-xs leading-relaxed text-fg-subtle">
                  No viewfinder and no sample scan results in this build.
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={closeScan} className="flex-1">
                Back to typing
              </Button>
              <Button
                variant="ghost"
                onClick={closeScan}
                className="flex-1"
              >
                Close
              </Button>
            </div>
          </Card>
        </div>
      ) : null}

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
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

function CameraIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 8.5 9.2 6.8A1.5 1.5 0 0 1 10.45 6h3.1A1.5 1.5 0 0 1 14.8 6.8L16 8.5h2.25A1.75 1.75 0 0 1 20 10.25v7A1.75 1.75 0 0 1 18.25 19H5.75A1.75 1.75 0 0 1 4 17.25v-7A1.75 1.75 0 0 1 5.75 8.5H8Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13.5" r="3" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

function PantryIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 8h14v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V8Z"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M8 8V6a4 4 0 0 1 8 0v2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
