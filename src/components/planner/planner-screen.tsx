"use client";

import { RecipeCard } from "@/components/home/recipe-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toast } from "@/components/ui/toast";
import {
  seedPantryWithoutDates,
  type PantryIngredient,
} from "@/data/mock-kitchen";
import {
  buildShoppingList,
  countPlannedMeals,
  formatWeekRange,
  hiddenPlannedRecipeIds,
  mealSlotLabels,
  mealSlots,
  recipesForSlot,
  setSlot,
  startOfWeek,
  suggestedFromKitchen,
  summarizeWeek,
  toISODate,
  type MealPlan,
  type MealSlot,
} from "@/data/mock-planner";
import { isRecipeHidden } from "@/data/mock-recipe-details";
import { findRecipeById } from "@/lib/recipe-catalog";
import { loadPantry } from "@/lib/kitchen-storage";
import {
  loadMealPlan,
  loadShoppingPurchased,
  saveMealPlan,
  saveShoppingPurchased,
  weekPurchasedKey,
  type PurchasedByWeek,
  type PurchasedMap,
  type ShoppingPurchasedStore,
} from "@/lib/planner-storage";
import { cn } from "@/lib/cn";
import { recipeDetailHref } from "@/lib/recipe-routes";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type PickerState = {
  date: string;
  slot: MealSlot;
  /** When set, picking replaces this recipe */
  replacing?: boolean;
} | null;

export function PlannerScreen() {
  const router = useRouter();
  const [plan, setPlan] = useState<MealPlan>({});
  /** Ingredient ticks keyed by week Monday (YYYY-MM-DD). */
  const [purchasedByWeek, setPurchasedByWeek] = useState<PurchasedByWeek>({});
  /** Preserve unassigned legacy ticks across saves (never silently drop). */
  const legacyUnassignedRef = useRef<PurchasedMap | undefined>(undefined);
  const [pantry, setPantry] = useState<PantryIngredient[]>(
    seedPantryWithoutDates,
  );
  const [hydrated, setHydrated] = useState(false);
  /** Placeholder until client hydrate — avoids prerender `new Date()` bailout. */
  const [todayIso, setTodayIso] = useState("");
  const [weekStart, setWeekStart] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [picker, setPicker] = useState<PickerState>(null);
  const [pickerQuery, setPickerQuery] = useState("");

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    const now = new Date();
    const iso = toISODate(now);
    setTodayIso(iso);
    setWeekStart(startOfWeek(now));
    setSelectedDate(iso);
    setPlan(loadMealPlan());
    const purchasedStore = loadShoppingPurchased({ today: now });
    setPurchasedByWeek(purchasedStore.byWeek);
    legacyUnassignedRef.current = purchasedStore.legacyUnassigned;
    setPantry(loadPantry());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveMealPlan(plan);
  }, [plan, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const next: ShoppingPurchasedStore = { byWeek: purchasedByWeek };
    if (
      legacyUnassignedRef.current &&
      Object.keys(legacyUnassignedRef.current).length > 0
    ) {
      next.legacyUnassigned = legacyUnassignedRef.current;
    }
    saveShoppingPurchased(next);
  }, [purchasedByWeek, hydrated]);

  useEffect(() => {
    if (!picker) return;

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = overflow;
    };
  }, [picker]);

  const days = useMemo(
    () =>
      weekStart ? summarizeWeek(plan, weekStart, todayIso) : [],
    [plan, weekStart, todayIso],
  );

  const selectedDay = useMemo(
    () => days.find((d) => d.date === selectedDate) ?? days[0],
    [days, selectedDate],
  );

  const weekMealCount = useMemo(
    () => (weekStart ? countPlannedMeals(plan, weekStart) : 0),
    [plan, weekStart],
  );

  const shopping = useMemo(
    () =>
      weekStart ? buildShoppingList(plan, weekStart, pantry) : [],
    [plan, weekStart, pantry],
  );

  const hiddenPlanned = useMemo(
    () => (weekStart ? hiddenPlannedRecipeIds(plan, weekStart) : []),
    [plan, weekStart],
  );

  const weekKey = weekStart ? weekPurchasedKey(weekStart) : "";
  const purchased: PurchasedMap = weekKey
    ? (purchasedByWeek[weekKey] ?? {})
    : {};

  const needed = useMemo(
    () => shopping.filter((l) => !l.inPantry),
    [shopping],
  );
  const available = useMemo(
    () => shopping.filter((l) => l.inPantry),
    [shopping],
  );

  const suggestions = useMemo(
    () => suggestedFromKitchen(pantry, 4),
    [pantry],
  );

  const pickerRecipes = useMemo(() => {
    if (!picker) return [];
    return recipesForSlot(picker.slot, pickerQuery);
  }, [picker, pickerQuery]);

  const shiftWeek = (delta: number) => {
    if (!weekStart) return;
    const next = new Date(weekStart);
    next.setDate(next.getDate() + delta * 7);
    const start = startOfWeek(next);
    setWeekStart(start);
    const dates = summarizeWeek(plan, start, todayIso);
    const stillInWeek = dates.some((d) => d.date === selectedDate);
    if (!stillInWeek) {
      const preferToday = dates.find((d) => d.isToday);
      setSelectedDate(preferToday?.date ?? dates[0]?.date ?? selectedDate);
    }
  };

  const openPicker = (date: string, slot: MealSlot, replacing = false) => {
    setPickerQuery("");
    setPicker({ date, slot, replacing });
  };

  const assignRecipe = (recipeId: string) => {
    if (!picker) return;
    if (isRecipeHidden(recipeId)) {
      setToast("This recipe isn't available yet");
      setPicker(null);
      return;
    }
    setPlan((prev) => setSlot(prev, picker.date, picker.slot, recipeId));
    setToast(
      picker.replacing
        ? `Replaced ${mealSlotLabels[picker.slot].toLowerCase()}`
        : `Added to ${mealSlotLabels[picker.slot].toLowerCase()}`,
    );
    setPicker(null);
  };

  const removeMeal = (date: string, slot: MealSlot) => {
    setPlan((prev) => setSlot(prev, date, slot, null));
    setToast(`Removed ${mealSlotLabels[slot].toLowerCase()}`);
  };

  const togglePurchased = (ingredientKey: string) => {
    if (!weekKey) return;
    setPurchasedByWeek((prev) => {
      const current = prev[weekKey] ?? {};
      return {
        ...prev,
        [weekKey]: { ...current, [ingredientKey]: !current[ingredientKey] },
      };
    });
  };

  const openRecipe = useCallback(
    (id: string) => {
      const href = recipeDetailHref(id);
      if (href) router.push(href);
    },
    [router],
  );

  const weekBadge = useMemo(() => {
    if (!weekStart || !todayIso) return "Meal week";
    const currentStart = toISODate(
      startOfWeek(new Date(`${todayIso}T12:00:00`)),
    );
    const viewing = toISODate(weekStart);
    if (viewing === currentStart) return "This week";
    if (viewing > currentStart) return "Next week";
    return "Earlier week";
  }, [weekStart, todayIso]);

  return (
    <div className="animate-rise space-y-8 pb-2">
      {/* 1. Header */}
      <header className="space-y-2">
        <Badge tone="accent">{weekBadge}</Badge>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance">
          Your Meal Planner
        </h1>
        <p className="max-w-md text-sm leading-relaxed text-fg-muted sm:text-base">
          Map breakfast, lunch, and dinner — then shop only what My Kitchen
          doesn&apos;t already cover.
        </p>
      </header>

      {/* 2. Weekly calendar + prev/next */}
      <section className="space-y-3" aria-label="Week calendar">
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="secondary"
            size="md"
            className="h-10 px-3"
            onClick={() => shiftWeek(-1)}
            aria-label="Previous week"
          >
            ←
          </Button>
          <div className="min-w-0 text-center">
            <p className="font-display text-base font-bold tracking-tight sm:text-lg">
              {weekStart ? formatWeekRange(weekStart) : "Loading week…"}
            </p>
            <p className="text-xs text-fg-muted">
              {weekMealCount} meal{weekMealCount === 1 ? "" : "s"} planned
            </p>
          </div>
          <Button
            variant="secondary"
            size="md"
            className="h-10 px-3"
            onClick={() => shiftWeek(1)}
            aria-label="Next week"
          >
            →
          </Button>
        </div>

        <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {days.map((day) => {
            const selected = day.date === selectedDate;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className={cn(
                  "flex min-w-[3.35rem] flex-col items-center rounded-2xl border px-2 py-2.5 transition-colors",
                  selected
                    ? "border-accent/50 bg-accent/15 text-accent shadow-glow-sm"
                    : "border-border bg-surface text-fg-muted hover:border-accent/30 hover:text-fg",
                  day.isToday && !selected && "border-accent/25",
                )}
              >
                <span className="text-[10px] font-medium uppercase tracking-wide">
                  {day.weekday}
                </span>
                <span className="font-display text-lg font-bold leading-tight">
                  {parseInt(day.date.slice(8), 10)}
                </span>
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 rounded-full",
                    day.mealCount > 0
                      ? selected
                        ? "bg-accent"
                        : "bg-accent/70"
                      : "bg-transparent",
                  )}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
      </section>

      {/* 3–6. Seven-day meal schedule for selected day */}
      <section className="space-y-3" aria-labelledby="day-schedule-title">
        <div>
          <h2
            id="day-schedule-title"
            className="font-display text-xl font-bold tracking-tight"
          >
            {selectedDay?.label ?? "Today"}
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {selectedDay?.mealCount
              ? `${selectedDay.mealCount} of 3 slots filled`
              : "No meals yet — add breakfast, lunch, or dinner"}
          </p>
        </div>

        {selectedDay && selectedDay.mealCount === 0 ? (
          <Card className="border-dashed text-center">
            <p className="font-display text-lg font-bold tracking-tight">
              Empty day
            </p>
            <p className="mt-1 text-sm text-fg-muted">
              Tap Add Meal on a slot below to start planning.
            </p>
          </Card>
        ) : null}

        <div className="space-y-4">
          {mealSlots.map((slot) => {
            const recipeId = selectedDay?.slots[slot];
            const recipe = recipeId ? findRecipeById(recipeId) : null;
            return (
              <div key={slot} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold tracking-tight">
                    {mealSlotLabels[slot]}
                  </h3>
                  {recipeId ? (
                    <div className="flex gap-2 text-[11px] font-medium">
                      <button
                        type="button"
                        className="text-accent hover:text-accent-bright"
                        onClick={() =>
                          openPicker(selectedDay.date, slot, true)
                        }
                      >
                        Replace
                      </button>
                      <span className="text-fg-subtle" aria-hidden>
                        ·
                      </span>
                      <button
                        type="button"
                        className="text-fg-muted hover:text-fg"
                        onClick={() => removeMeal(selectedDay.date, slot)}
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}
                </div>

                {recipe ? (
                  <PlannedMealCard
                    recipeId={recipe.id}
                    title={recipe.title}
                    image={recipe.image}
                    imageAlt={recipe.imageAlt}
                    timeMinutes={recipe.timeMinutes}
                    unavailable={isRecipeHidden(recipe.id)}
                    onOpen={() => openRecipe(recipe.id)}
                  />
                ) : (
                  <Card className="flex flex-col items-start gap-3 border-dashed py-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-fg-muted">
                      Nothing planned for {mealSlotLabels[slot].toLowerCase()}.
                    </p>
                    <Button
                      size="md"
                      className="h-10"
                      onClick={() =>
                        openPicker(selectedDay?.date ?? selectedDate, slot)
                      }
                    >
                      Add Meal
                    </Button>
                  </Card>
                )}

                {recipe ? (
                  <Button
                    variant="ghost"
                    size="md"
                    className="h-9 w-full text-xs"
                    onClick={() =>
                      openPicker(selectedDay.date, slot, true)
                    }
                  >
                    Edit / replace meal
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* 7. Weekly meal overview */}
      <section className="space-y-3" aria-labelledby="week-overview-title">
        <div>
          <h2
            id="week-overview-title"
            className="font-display text-xl font-bold tracking-tight"
          >
            Weekly meal overview
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            Jump to any day — dots mean something&apos;s planned
          </p>
        </div>

        {weekMealCount === 0 ? (
          <Card className="border-dashed">
            <p className="text-sm text-fg-muted">
              This meal week is clear. Pick a day above and add your first meal.
            </p>
          </Card>
        ) : (
          <ul className="space-y-2">
            {days.map((day) => (
              <li key={day.date}>
                <button
                  type="button"
                  onClick={() => setSelectedDate(day.date)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors",
                    day.date === selectedDate
                      ? "border-accent/40 bg-accent/10"
                      : "border-border bg-surface hover:border-accent/25",
                  )}
                >
                  <div className="w-14 shrink-0">
                    <p className="text-xs font-medium uppercase text-fg-subtle">
                      {day.weekday}
                    </p>
                    <p className="font-display text-sm font-bold">
                      {day.shortLabel}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    {day.mealCount === 0 ? (
                      <p className="text-sm text-fg-muted">Empty</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {mealSlots.map((slot) => {
                          const id = day.slots[slot];
                          if (!id) return null;
                          const r = findRecipeById(id);
                          return (
                            <Badge key={slot} tone="neutral">
                              {mealSlotLabels[slot].slice(0, 1)} ·{" "}
                              {r?.title ?? "Meal"}
                              {isRecipeHidden(id) ? " · not available yet" : ""}
                            </Badge>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-fg-subtle">
                    {day.mealCount}/3
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 8. Shopping list */}
      <section className="space-y-3" aria-labelledby="shopping-title">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2
              id="shopping-title"
              className="font-display text-xl font-bold tracking-tight"
            >
              Shopping List
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              From this week&apos;s plan · compared to My Kitchen
            </p>
          </div>
          <Link
            href="/kitchen"
            className="shrink-0 text-sm font-medium text-accent hover:text-accent-bright"
          >
            Kitchen →
          </Link>
        </div>

        {hiddenPlanned.length > 0 ? (
          <p className="text-xs text-fg-subtle">
            {hiddenPlanned.length === 1
              ? "1 planned recipe isn't available yet, so its ingredients aren't listed."
              : `${hiddenPlanned.length} planned recipes aren't available yet, so their ingredients aren't listed.`}
          </p>
        ) : null}

        {shopping.length === 0 ? (
          <Card className="border-dashed">
            <p className="text-sm text-fg-muted">
              Plan a few meals and we&apos;ll build your grocery list here.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone="accent">{needed.length} needed</Badge>
              <Badge tone="neutral">{available.length} in pantry</Badge>
            </div>

            {needed.length > 0 ? (
              <ShoppingGroup title="Needed">
                {needed.map((line) => (
                  <ShoppingRow
                    key={line.key}
                    name={line.name}
                    amountLabel={line.amountLabel}
                    checked={Boolean(purchased[line.key])}
                    tone="needed"
                    onToggle={() => togglePurchased(line.key)}
                  />
                ))}
              </ShoppingGroup>
            ) : (
              <Card glow>
                <p className="text-sm text-fg">
                  You already have everything for this week&apos;s plan.
                </p>
              </Card>
            )}

            {available.length > 0 ? (
              <ShoppingGroup title="Already in My Kitchen">
                {available.map((line) => (
                  <ShoppingRow
                    key={line.key}
                    name={line.name}
                    amountLabel={line.amountLabel}
                    checked={Boolean(purchased[line.key])}
                    tone="available"
                    onToggle={() => togglePurchased(line.key)}
                  />
                ))}
              </ShoppingGroup>
            ) : null}
          </div>
        )}
      </section>

      {/* 9. Suggested meals from pantry */}
      <section className="space-y-3" aria-labelledby="suggest-title">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2
              id="suggest-title"
              className="font-display text-xl font-bold tracking-tight"
            >
              Suggested from My Kitchen
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              Meals you can cook with what&apos;s already stocked
            </p>
          </div>
        </div>

        {suggestions.length === 0 ? (
          <Card className="border-dashed">
            <p className="text-sm text-fg-muted">
              Add staples in My Kitchen to unlock suggestions.
            </p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {suggestions.map(({ recipe, matchLabel, pantryMatch }, index) => (
              <li key={recipe.id}>
                <RecipeCard
                  recipe={{ ...recipe, matchLabel }}
                  pantryMatch={pantryMatch}
                  glow={index === 0}
                  compact
                  onSelect={() => openRecipe(recipe.id)}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {mealSlots.map((slot) => (
                    <Button
                      key={slot}
                      variant="secondary"
                      size="md"
                      className="h-9 px-3 text-xs"
                      onClick={() => {
                        setPlan((prev) =>
                          setSlot(prev, selectedDate, slot, recipe.id),
                        );
                        setToast(
                          `Added to ${mealSlotLabels[slot].toLowerCase()} · ${selectedDay?.shortLabel ?? "selected day"}`,
                        );
                      }}
                    >
                      + {mealSlotLabels[slot]}
                    </Button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Add / replace meal picker */}
      <MealPickerDialog
        picker={picker}
        pickerQuery={pickerQuery}
        pickerRecipes={pickerRecipes}
        onClose={() => setPicker(null)}
        onQueryChange={setPickerQuery}
        onAssign={assignRecipe}
      />

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

function MealPickerDialog({
  picker,
  pickerQuery,
  pickerRecipes,
  onClose,
  onQueryChange,
  onAssign,
}: {
  picker: PickerState;
  pickerQuery: string;
  pickerRecipes: ReturnType<typeof recipesForSlot>;
  onClose: () => void;
  onQueryChange: (value: string) => void;
  onAssign: (recipeId: string) => void;
}) {
  if (!picker || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-hidden bg-bg/70 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)] backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meal-picker-title"
      onClick={onClose}
    >
      <Card
        className="flex max-h-[min(85vh,calc(100dvh-7rem-env(safe-area-inset-bottom)))] w-full max-w-md flex-col overflow-hidden p-0 shadow-glow-sm sm:max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 space-y-3 border-b border-border p-4">
          <h2
            id="meal-picker-title"
            className="font-display text-xl font-bold tracking-tight"
          >
            {picker.replacing ? "Replace" : "Add"} {mealSlotLabels[picker.slot]}
          </h2>
          <input
            type="search"
            value={pickerQuery}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search recipes…"
            className="h-11 w-full rounded-2xl border border-border bg-surface-raised px-3 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-accent/40 focus:ring-2 focus:ring-accent/30"
            autoFocus
          />
        </div>
        <ul className="scrollbar-none min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3 overscroll-contain">
          {pickerRecipes.length === 0 ? (
            <li>
              <p className="py-6 text-center text-sm text-fg-muted">
                No recipes match that search.
              </p>
            </li>
          ) : (
            pickerRecipes.slice(0, 24).map((recipe) => (
              <li key={recipe.id}>
                <button
                  type="button"
                  onClick={() => onAssign(recipe.id)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface-raised/60 p-2 text-left transition-colors hover:border-accent/35"
                >
                  <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl">
                    <Image
                      src={recipe.image}
                      alt={recipe.imageAlt}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold tracking-tight">
                      {recipe.title}
                    </p>
                    <p className="text-xs text-fg-muted">
                      {recipe.timeMinutes} min
                      {"mealType" in recipe && recipe.mealType
                        ? ` · ${recipe.mealType}`
                        : ""}
                    </p>
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
        <div className="shrink-0 border-t border-border p-3">
          <Button variant="ghost" className="w-full" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </Card>
    </div>,
    document.body,
  );
}

function PlannedMealCard({
  recipeId,
  title,
  image,
  imageAlt,
  timeMinutes,
  unavailable = false,
  onOpen,
}: {
  recipeId: string;
  title: string;
  image: string;
  imageAlt: string;
  timeMinutes: number;
  unavailable?: boolean;
  onOpen: () => void;
}) {
  return (
    <Card as="article" className="overflow-hidden p-0">
      <Link
        href={`/recipe/${recipeId}`}
        onClick={(e) => {
          e.preventDefault();
          onOpen();
        }}
        className="flex gap-3 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-inset"
      >
        <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl sm:h-24 sm:w-28">
          <Image
            src={image}
            alt={imageAlt}
            fill
            sizes="112px"
            className="object-cover"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
          <h4 className="font-display text-base font-bold leading-snug tracking-tight">
            {title}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {unavailable ? (
              <Badge tone="muted">Not available yet</Badge>
            ) : (
              <>
                <Badge tone="accent">{timeMinutes} min</Badge>
                <Badge tone="muted">Open recipe</Badge>
              </>
            )}
          </div>
        </div>
      </Link>
    </Card>
  );
}

function ShoppingGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">
        {title}
      </h3>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  );
}

function ShoppingRow({
  name,
  amountLabel,
  checked,
  tone,
  onToggle,
}: {
  name: string;
  amountLabel: string;
  checked: boolean;
  tone: "needed" | "available";
  onToggle: () => void;
}) {
  return (
    <li>
      <label
        className={cn(
          "flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 transition-colors",
          checked
            ? "border-border/60 bg-surface/60 opacity-70"
            : tone === "needed"
              ? "border-border bg-surface hover:border-accent/30"
              : "border-accent/20 bg-accent/5 hover:border-accent/35",
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="h-4 w-4 shrink-0 accent-[var(--accent)]"
        />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block truncate text-sm font-medium",
              checked && "line-through text-fg-muted",
            )}
          >
            {name}
          </span>
          <span className="text-xs text-fg-subtle">{amountLabel}</span>
        </span>
        {tone === "available" && !checked ? (
          <Badge tone="accent" className="shrink-0">
            Have
          </Badge>
        ) : null}
      </label>
    </li>
  );
}
