import {
  PLANNER_STORAGE_KEY,
  SHOPPING_PURCHASED_KEY,
  buildShoppingList,
  mealSlots,
  parseISODate,
  seedMealPlan,
  startOfWeek,
  toISODate,
  type MealPlan,
  type MealSlot,
} from "@/data/mock-planner";
import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";
import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";

function isMealSlot(value: unknown): value is MealSlot {
  return value === "breakfast" || value === "lunch" || value === "dinner";
}

/** Recover valid date→slot entries; drop bad days/slots. null = not an object map. */
export function recoverMealPlan(value: unknown): MealPlan | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: MealPlan = {};
  let any = false;
  for (const [date, day] of Object.entries(value as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    if (!day || typeof day !== "object" || Array.isArray(day)) continue;
    const slots: Partial<Record<MealSlot, string>> = {};
    for (const [slot, recipeId] of Object.entries(
      day as Record<string, unknown>,
    )) {
      if (!isMealSlot(slot)) continue;
      if (typeof recipeId !== "string" || !recipeId) continue;
      if (isRecipeSuggestionId(recipeId)) continue;
      slots[slot] = recipeId;
    }
    if (Object.keys(slots).length === 0) continue;
    // Only known slots already filtered.
    for (const slot of mealSlots) {
      if (slots[slot] === undefined) continue;
    }
    out[date] = slots;
    any = true;
  }
  // Empty object after filtering is still a valid recovered plan (all days bad).
  void any;
  return out;
}

/**
 * Load meal plan.
 * - Missing → seed demo week once (first visit).
 * - Corrupt JSON / non-object → leave raw; return {} (no silent reseed).
 * - Partial bad days → keep valid days only.
 */
export function loadMealPlan(): MealPlan {
  const storage = getLocalStorage();
  if (!storage) return {};

  const raw = readRaw(storage, PLANNER_STORAGE_KEY);
  const parsed = parseJson(raw);

  if (parsed.status === "empty") {
    const seed = seedMealPlan();
    writeRaw(storage, PLANNER_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  if (parsed.status === "corrupt") {
    return {};
  }

  const recovered = recoverMealPlan(parsed.value);
  if (recovered === null) {
    return {};
  }

  // Rewrite only when we dropped invalid days/slots vs original object entries.
  if (
    parsed.value &&
    typeof parsed.value === "object" &&
    !Array.isArray(parsed.value)
  ) {
    const original = JSON.stringify(parsed.value);
    const next = JSON.stringify(recovered);
    if (original !== next) {
      writeRaw(storage, PLANNER_STORAGE_KEY, next);
    }
  }

  return recovered;
}

/** Persist the plan. Slots holding a temporary `suggest:` id are dropped. */
export function saveMealPlan(plan: MealPlan): void {
  writeRaw(
    getLocalStorage(),
    PLANNER_STORAGE_KEY,
    JSON.stringify(recoverMealPlan(plan) ?? {}),
  );
}

export type PurchasedMap = Record<string, boolean>;

/** Monday YYYY-MM-DD → ingredient key → purchased */
export type PurchasedByWeek = Record<string, PurchasedMap>;

/**
 * Week-scoped shopping ticks under the same key `wcic-shopping-purchased-v1`.
 * Legacy flat maps migrate into `byWeek` or `legacyUnassigned` (never silently deleted).
 */
export type ShoppingPurchasedStore = {
  byWeek: PurchasedByWeek;
  /**
   * Legacy global ticks that could not be assigned to exactly one week.
   * Preserved for honesty; not applied across weeks (would reintroduce the bug).
   */
  legacyUnassigned?: PurchasedMap;
};

export function isPurchasedMap(value: unknown): value is PurchasedMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value as Record<string, unknown>).every(
    (v) => typeof v === "boolean",
  );
}

/** Storage key for a week: Monday of that week as YYYY-MM-DD. */
export function weekPurchasedKey(weekStart: Date | string): string {
  const d =
    typeof weekStart === "string" ? parseISODate(weekStart) : weekStart;
  return toISODate(startOfWeek(d));
}

function recoverPurchasedMap(value: unknown): PurchasedMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: PurchasedMap = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "boolean") out[k] = v;
  }
  return out;
}

function isWeekScopedShape(value: unknown): value is {
  byWeek: unknown;
  legacyUnassigned?: unknown;
} {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return "byWeek" in (value as object);
}

function recoverShoppingPurchasedStore(
  value: unknown,
): ShoppingPurchasedStore | null {
  if (!isWeekScopedShape(value)) return null;
  if (
    !value.byWeek ||
    typeof value.byWeek !== "object" ||
    Array.isArray(value.byWeek)
  ) {
    return null;
  }
  const byWeek: PurchasedByWeek = {};
  for (const [week, map] of Object.entries(
    value.byWeek as Record<string, unknown>,
  )) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) continue;
    byWeek[week] = recoverPurchasedMap(map);
  }
  const store: ShoppingPurchasedStore = { byWeek };
  if (value.legacyUnassigned !== undefined) {
    const legacy = recoverPurchasedMap(value.legacyUnassigned);
    if (Object.keys(legacy).length > 0) store.legacyUnassigned = legacy;
  }
  return store;
}

/** Monday ISO dates that have at least one planned meal. */
export function weekStartsInPlan(plan: MealPlan): string[] {
  const starts = new Set<string>();
  for (const date of Object.keys(plan)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    starts.add(weekPurchasedKey(date));
  }
  return [...starts].sort();
}

/**
 * Assign a legacy flat purchased map to at most one week.
 * - Prefer the unique best-overlap week among planned weeks (true ticks vs shopping keys).
 * - Tie → prefer today's week if it is among the tied winners.
 * - Still ambiguous / no overlap → `legacyUnassigned` (raw ticks kept; not deleted).
 * Never copies the same legacy map into multiple weeks.
 */
export function migrateLegacyPurchased(
  legacy: PurchasedMap,
  plan: MealPlan,
  today: Date = new Date(),
): ShoppingPurchasedStore {
  const trueKeys = Object.entries(legacy)
    .filter(([, v]) => v)
    .map(([k]) => k);
  const allKeys = Object.keys(legacy);

  if (allKeys.length === 0) {
    return { byWeek: {} };
  }

  const weeks = weekStartsInPlan(plan);
  if (weeks.length === 0) {
    return { byWeek: {}, legacyUnassigned: { ...legacy } };
  }

  const todayWeek = weekPurchasedKey(today);
  const scores: { week: string; overlap: number }[] = [];

  for (const week of weeks) {
    const lines = buildShoppingList(plan, parseISODate(week), []);
    const shoppingKeys = new Set(lines.map((l) => l.key));
    const overlapPool = trueKeys.length > 0 ? trueKeys : allKeys;
    const overlap = overlapPool.filter((k) => shoppingKeys.has(k)).length;
    if (overlap > 0) scores.push({ week, overlap });
  }

  if (scores.length === 0) {
    return { byWeek: {}, legacyUnassigned: { ...legacy } };
  }

  scores.sort((a, b) => b.overlap - a.overlap);
  const best = scores[0].overlap;
  const winners = scores.filter((s) => s.overlap === best).map((s) => s.week);

  let chosen: string | null = null;
  if (winners.length === 1) {
    chosen = winners[0];
  } else if (winners.includes(todayWeek)) {
    chosen = todayWeek;
  }

  if (!chosen) {
    return { byWeek: {}, legacyUnassigned: { ...legacy } };
  }

  return { byWeek: { [chosen]: { ...legacy } } };
}

/**
 * Load week-scoped shopping ticks.
 * Migrates legacy flat `Record<ingredient, boolean>` in place when possible.
 */
export function loadShoppingPurchased(
  options: { plan?: MealPlan; today?: Date } = {},
): ShoppingPurchasedStore {
  const empty: ShoppingPurchasedStore = { byWeek: {} };
  const storage = getLocalStorage();
  if (!storage) return empty;

  const raw = readRaw(storage, SHOPPING_PURCHASED_KEY);
  const parsed = parseJson(raw);
  if (parsed.status === "empty") return empty;
  if (parsed.status === "corrupt") return empty;

  const scoped = recoverShoppingPurchasedStore(parsed.value);
  if (scoped) return scoped;

  // Legacy flat map under the same key.
  if (isPurchasedMap(parsed.value)) {
    const plan = options.plan ?? loadMealPlan();
    const migrated = migrateLegacyPurchased(
      parsed.value,
      plan,
      options.today ?? new Date(),
    );
    // Persist migrated shape so we do not re-run assignment every load.
    writeRaw(storage, SHOPPING_PURCHASED_KEY, JSON.stringify(migrated));
    return migrated;
  }

  // Unknown shape — do not wipe raw.
  return empty;
}

export function saveShoppingPurchased(store: ShoppingPurchasedStore): void {
  const cleaned: ShoppingPurchasedStore = { byWeek: {} };
  for (const [week, map] of Object.entries(store.byWeek)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) continue;
    cleaned.byWeek[week] = recoverPurchasedMap(map);
  }
  if (store.legacyUnassigned) {
    const legacy = recoverPurchasedMap(store.legacyUnassigned);
    if (Object.keys(legacy).length > 0) cleaned.legacyUnassigned = legacy;
  }
  writeRaw(getLocalStorage(), SHOPPING_PURCHASED_KEY, JSON.stringify(cleaned));
}

/** Purchased map for one week (Monday key). */
export function loadPurchasedForWeek(weekStart: Date | string): PurchasedMap {
  const store = loadShoppingPurchased();
  const key = weekPurchasedKey(weekStart);
  return { ...(store.byWeek[key] ?? {}) };
}

export function savePurchasedForWeek(
  weekStart: Date | string,
  map: PurchasedMap,
  existing?: ShoppingPurchasedStore,
): ShoppingPurchasedStore {
  const store = existing ?? loadShoppingPurchased();
  const key = weekPurchasedKey(weekStart);
  const next: ShoppingPurchasedStore = {
    byWeek: { ...store.byWeek, [key]: recoverPurchasedMap(map) },
  };
  if (store.legacyUnassigned && Object.keys(store.legacyUnassigned).length > 0) {
    next.legacyUnassigned = { ...store.legacyUnassigned };
  }
  saveShoppingPurchased(next);
  return next;
}

/**
 * @deprecated Prefer loadPurchasedForWeek / loadShoppingPurchased.
 * Returns today's week map for callers that still expect a flat map.
 */
export function loadPurchased(): PurchasedMap {
  return loadPurchasedForWeek(new Date());
}

/** @deprecated Prefer savePurchasedForWeek / saveShoppingPurchased. */
export function savePurchased(map: PurchasedMap): void {
  savePurchasedForWeek(new Date(), map);
}
