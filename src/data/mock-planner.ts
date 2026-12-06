import {
  exploreCatalog,
  type ExploreRecipe,
  type MealTypeId,
} from "@/data/mock-explore";
import {
  getRecipeDetail,
  ingredientInPantry,
  isDiscoverableRecipe,
  isRecipeHidden,
  resolveRecipeId,
} from "@/data/mock-recipe-details";
import {
  cookSomethingNew,
  dailyDiscovery,
  mockRecipes,
  type MockRecipe,
} from "@/data/mock-recipes";
import type { PantryIngredient } from "@/data/mock-kitchen";
import { mealsFromPantry } from "@/data/mock-kitchen";
import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";

export const PLANNER_STORAGE_KEY = "wcic-meal-plan-v1";
export const SHOPPING_PURCHASED_KEY = "wcic-shopping-purchased-v1";

export const mealSlots = ["breakfast", "lunch", "dinner"] as const;
export type MealSlot = (typeof mealSlots)[number];

export const mealSlotLabels: Record<MealSlot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

/** date (YYYY-MM-DD) → slot → recipe id */
export type MealPlan = Record<string, Partial<Record<MealSlot, string>>>;

export type ShoppingLine = {
  key: string;
  name: string;
  amountLabel: string;
  recipeIds: string[];
  inPantry: boolean;
};

export type DaySummary = {
  date: string;
  label: string;
  shortLabel: string;
  weekday: string;
  isToday: boolean;
  mealCount: number;
  slots: Partial<Record<MealSlot, string>>;
};

const SLOT_TO_MEAL_TYPE: Record<MealSlot, MealTypeId> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

/** Monday-start week containing `anchor`. */
export function startOfWeek(anchor: Date): Date {
  const d = new Date(anchor);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay(); // 0 Sun … 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

export function toISODate(date: Date): string {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function weekDates(weekStart: Date): string[] {
  const start = startOfWeek(weekStart);
  return Array.from({ length: 7 }, (_, i) => toISODate(addDays(start, i)));
}

export function formatWeekRange(weekStart: Date): string {
  const start = startOfWeek(weekStart);
  const end = addDays(start, 6);
  const opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };
  const a = start.toLocaleDateString(undefined, opts);
  const b = end.toLocaleDateString(undefined, {
    ...opts,
    year: start.getFullYear() === end.getFullYear() ? undefined : "numeric",
  });
  return `${a} – ${b}`;
}

export function dayParts(
  iso: string,
  todayIso: string,
): Omit<DaySummary, "mealCount" | "slots"> {
  const d = parseISODate(iso);
  return {
    date: iso,
    label: d.toLocaleDateString(undefined, {
      weekday: "long",
      month: "short",
      day: "numeric",
    }),
    shortLabel: d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    }),
    weekday: d.toLocaleDateString(undefined, { weekday: "short" }),
    isToday: iso === todayIso,
  };
}

export function summarizeWeek(
  plan: MealPlan,
  weekStart: Date,
  todayIso: string,
): DaySummary[] {
  return weekDates(weekStart).map((date) => {
    const slots = plan[date] ?? {};
    const mealCount = mealSlots.filter((s) => Boolean(slots[s])).length;
    return {
      ...dayParts(date, todayIso),
      mealCount,
      slots,
    };
  });
}

/** Catalog used by the Add Meal picker. */
export function plannerCatalog(): (MockRecipe | ExploreRecipe)[] {
  const seen = new Set<string>();
  const out: (MockRecipe | ExploreRecipe)[] = [];
  const push = (r: MockRecipe | ExploreRecipe) => {
    if (!isDiscoverableRecipe(r)) return;
    const canonicalId = resolveRecipeId(r.id);
    if (seen.has(canonicalId)) return;
    seen.add(canonicalId);
    out.push(canonicalId === r.id ? r : { ...r, id: canonicalId });
  };
  for (const r of exploreCatalog) push(r);
  for (const r of mockRecipes) push(r);
  push(dailyDiscovery);
  for (const r of cookSomethingNew) push(r);
  return out;
}

export function recipesForSlot(
  slot: MealSlot,
  query = "",
): (MockRecipe | ExploreRecipe)[] {
  const q = query.trim().toLowerCase();
  const preferred = SLOT_TO_MEAL_TYPE[slot];
  const all = plannerCatalog();

  const scored = all.map((r) => {
    const mealType =
      "mealType" in r && r.mealType ? r.mealType : ("Dinner" as MealTypeId);
    const preferredHit = mealType === preferred ? 1 : 0;
    const qHit =
      !q ||
      r.title.toLowerCase().includes(q) ||
      r.tags.some((t) => t.toLowerCase().includes(q)) ||
      r.ingredients.some((i) => i.toLowerCase().includes(q));
    return { r, preferredHit, qHit };
  });

  return scored
    .filter((s) => s.qHit)
    .sort((a, b) => b.preferredHit - a.preferredHit)
    .map((s) => s.r);
}

function ingredientKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Build shopping lines for every planned meal in the given week. */
export function buildShoppingList(
  plan: MealPlan,
  weekStart: Date,
  pantry: PantryIngredient[],
): ShoppingLine[] {
  const pantryNames = pantry.map((p) => p.name);
  const dates = weekDates(weekStart);
  const byKey = new Map<string, ShoppingLine>();

  for (const date of dates) {
    const slots = plan[date];
    if (!slots) continue;
    for (const slot of mealSlots) {
      const recipeId = slots[slot];
      if (!recipeId) continue;
      // Generated placeholder amounts ("1 egusi") are not real shopping data.
      if (isRecipeHidden(recipeId)) continue;
      const detail = getRecipeDetail(recipeId);
      if (detail) {
        for (const line of detail.ingredients) {
          const key = ingredientKey(line.name);
          const amountLabel =
            line.unit === "count" || line.unit === "to taste"
              ? `${line.amount} ${line.unit === "count" ? "" : line.unit}`.trim()
              : `${line.amount} ${line.unit}`.trim();
          const existing = byKey.get(key);
          if (existing) {
            if (!existing.recipeIds.includes(recipeId)) {
              existing.recipeIds.push(recipeId);
            }
          } else {
            byKey.set(key, {
              key,
              name: line.name,
              amountLabel,
              recipeIds: [recipeId],
              inPantry: ingredientInPantry(line.name, pantryNames),
            });
          }
        }
      } else {
        const card = plannerCatalog().find((r) => r.id === recipeId);
        if (!card) continue;
        for (const name of card.ingredients) {
          const key = ingredientKey(name);
          const existing = byKey.get(key);
          if (existing) {
            if (!existing.recipeIds.includes(recipeId)) {
              existing.recipeIds.push(recipeId);
            }
          } else {
            byKey.set(key, {
              key,
              name,
              amountLabel: "as needed",
              recipeIds: [recipeId],
              inPantry: ingredientInPantry(name, pantryNames),
            });
          }
        }
      }
    }
  }

  return [...byKey.values()].sort((a, b) => {
    if (a.inPantry !== b.inPantry) return a.inPantry ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
}

/** Distinct planned recipe ids in the week that are hidden (left out of the shopping list). */
export function hiddenPlannedRecipeIds(
  plan: MealPlan,
  weekStart: Date,
): string[] {
  const out = new Set<string>();
  for (const date of weekDates(weekStart)) {
    const slots = plan[date];
    if (!slots) continue;
    for (const slot of mealSlots) {
      const id = slots[slot];
      if (id && isRecipeHidden(id)) out.add(id);
    }
  }
  return [...out];
}

/** Suggested meals you can cook from the current pantry. */
export function suggestedFromKitchen(pantry: PantryIngredient[], limit = 4) {
  return mealsFromPantry(pantry, limit);
}

/**
 * Realistic seed for the week containing `anchor`.
 * Call only on the client so dates match the user's local calendar.
 */
export function seedMealPlan(anchor = new Date()): MealPlan {
  return withoutHiddenRecipes(seedMealPlanDraft(anchor));
}

function withoutHiddenRecipes(plan: MealPlan): MealPlan {
  const out: MealPlan = {};
  for (const [date, slots] of Object.entries(plan)) {
    const kept: Partial<Record<MealSlot, string>> = {};
    for (const slot of mealSlots) {
      const id = slots[slot];
      if (id && !isRecipeHidden(id)) kept[slot] = id;
    }
    if (Object.keys(kept).length > 0) out[date] = kept;
  }
  return out;
}

function seedMealPlanDraft(anchor: Date): MealPlan {
  const start = startOfWeek(anchor);
  const mon = toISODate(start);
  const tue = toISODate(addDays(start, 1));
  const wed = toISODate(addDays(start, 2));
  const thu = toISODate(addDays(start, 3));
  const fri = toISODate(addDays(start, 4));
  const sat = toISODate(addDays(start, 5));

  return {
    [mon]: {
      breakfast: "shakshuka-skillet",
      lunch: "garlic-chili-noodles",
      dinner: "lemon-herb-chicken",
    },
    [tue]: {
      breakfast: "masala-dosa-morning",
      dinner: "miso-glazed-salmon",
    },
    [wed]: {
      lunch: "crispy-egg-rice",
      dinner: "cream-tomato-pasta",
    },
    [thu]: {
      breakfast: "waakye-breakfast",
    },
    [fri]: {
      lunch: "roasted-veg-tacos",
      dinner: "harissa-roast-chicken",
    },
    [sat]: {
      dinner: "salmon-nigiri-plate",
    },
  };
}

export function countPlannedMeals(plan: MealPlan, weekStart: Date): number {
  return weekDates(weekStart).reduce((n, date) => {
    const slots = plan[date];
    if (!slots) return n;
    return n + mealSlots.filter((s) => Boolean(slots[s])).length;
  }, 0);
}

export function setSlot(
  plan: MealPlan,
  date: string,
  slot: MealSlot,
  recipeId: string | null,
): MealPlan {
  // Hidden recipes can stay where they already are, but never be newly placed.
  if (recipeId && isRecipeHidden(recipeId)) return plan;
  // Temporary suggestions are never plannable.
  if (recipeId && isRecipeSuggestionId(recipeId)) return plan;
  const next: MealPlan = { ...plan };
  const day = { ...(next[date] ?? {}) };
  if (recipeId) {
    day[slot] = recipeId;
  } else {
    delete day[slot];
  }
  if (Object.keys(day).length === 0) {
    delete next[date];
  } else {
    next[date] = day;
  }
  return next;
}
