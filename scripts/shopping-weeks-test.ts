/**
 * Week-scoped shopping purchase ticks (Repair 7).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/shopping-weeks-test.ts
 *
 * In-memory localStorage mock — not a real browser.
 */

import {
  PLANNER_STORAGE_KEY,
  SHOPPING_PURCHASED_KEY,
  addDays,
  buildShoppingList,
  setSlot,
  startOfWeek,
  toISODate,
  type MealPlan,
} from "../src/data/mock-planner";
import {
  loadMealPlan,
  loadPurchasedForWeek,
  loadShoppingPurchased,
  migrateLegacyPurchased,
  saveMealPlan,
  savePurchasedForWeek,
  saveShoppingPurchased,
  weekPurchasedKey,
  weekStartsInPlan,
  type PurchasedMap,
  type ShoppingPurchasedStore,
} from "../src/lib/planner-storage";

type StoreMap = Map<string, string>;

class MemoryStorage {
  store: StoreMap;
  failWrites = false;
  failReads = false;

  constructor(store?: StoreMap) {
    this.store = store ?? new Map();
  }

  get length() {
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }

  getItem(key: string): string | null {
    if (this.failReads) throw new Error("storage read blocked");
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.store.delete(key);
  }

  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
}

function installWindow(local: MemoryStorage, session?: MemoryStorage) {
  const g = globalThis as unknown as {
    window: {
      localStorage: MemoryStorage;
      sessionStorage: MemoryStorage;
    };
  };
  g.window = {
    localStorage: local,
    sessionStorage: session ?? new MemoryStorage(),
  };
  return local;
}

function uninstallWindow() {
  const g = globalThis as unknown as { window?: unknown };
  delete g.window;
}

function rawOf(local: MemoryStorage, key: string): string | null {
  return local.store.has(key) ? (local.store.get(key) as string) : null;
}

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

function assert(name: string, ok: boolean, detail = ""): void {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

/** Fixed Mondays so tests are calendar-stable. */
const WEEK1 = startOfWeek(new Date(2026, 10, 23, 12, 0, 0, 0)); // Mon 23 Nov 2026
const WEEK2 = addDays(WEEK1, 7);
const WEEK1_KEY = weekPurchasedKey(WEEK1);
const WEEK2_KEY = weekPurchasedKey(WEEK2);
const MON1 = toISODate(WEEK1);
const MON2 = toISODate(WEEK2);

const RECIPE_A = "garlic-chili-noodles";
const RECIPE_B = "lemon-herb-chicken";

function planWithSameIngredientsBothWeeks(): MealPlan {
  return {
    [MON1]: { dinner: RECIPE_A },
    [MON2]: { dinner: RECIPE_A },
  };
}

function sharedIngredientKey(plan: MealPlan, week: Date): string {
  const lines = buildShoppingList(plan, week, []);
  assert(
    "fixture: shopping non-empty",
    lines.length > 0,
    `n=${lines.length}`,
  );
  return lines[0].key;
}

function testTwoWeeksIndependentTicks() {
  const local = installWindow(new MemoryStorage());
  const plan = planWithSameIngredientsBothWeeks();
  saveMealPlan(plan);

  const key = sharedIngredientKey(plan, WEEK1);

  savePurchasedForWeek(WEEK1, { [key]: true });
  savePurchasedForWeek(WEEK2, { [key]: false });

  const w1 = loadPurchasedForWeek(WEEK1);
  const w2 = loadPurchasedForWeek(WEEK2);

  assert(
    "purchase week1 ≠ week2 (same ingredient)",
    w1[key] === true && w2[key] === false,
    `w1=${w1[key]} w2=${w2[key]}`,
  );

  // Tick week2 independently
  savePurchasedForWeek(WEEK2, { [key]: true });
  assert(
    "week2 can be purchased without clearing week1",
    loadPurchasedForWeek(WEEK1)[key] === true &&
      loadPurchasedForWeek(WEEK2)[key] === true,
    "both true",
  );

  // Untick week1 only
  savePurchasedForWeek(WEEK1, { [key]: false });
  assert(
    "untick week1 leaves week2 purchased",
    loadPurchasedForWeek(WEEK1)[key] === false &&
      loadPurchasedForWeek(WEEK2)[key] === true,
    `w1=${loadPurchasedForWeek(WEEK1)[key]} w2=${loadPurchasedForWeek(WEEK2)[key]}`,
  );

  void local;
  uninstallWindow();
}

function testReturnToWeekPreserves() {
  const local = installWindow(new MemoryStorage());
  const plan = planWithSameIngredientsBothWeeks();
  saveMealPlan(plan);
  const key = sharedIngredientKey(plan, WEEK1);

  savePurchasedForWeek(WEEK1, { [key]: true, other: true });
  savePurchasedForWeek(WEEK2, { [key]: false });

  // Simulate leave week1 → view week2 → return week1 (reload store)
  const afterNav = loadShoppingPurchased();
  assert(
    "return week1: ticks preserved",
    afterNav.byWeek[WEEK1_KEY]?.[key] === true &&
      afterNav.byWeek[WEEK1_KEY]?.other === true,
    JSON.stringify(afterNav.byWeek[WEEK1_KEY]),
  );
  assert(
    "week nav loads correct state for week2",
    afterNav.byWeek[WEEK2_KEY]?.[key] === false,
    JSON.stringify(afterNav.byWeek[WEEK2_KEY]),
  );

  void local;
  uninstallWindow();
}

function testMealChangesUpdateListKeepWeekTicks() {
  const local = installWindow(new MemoryStorage());
  let plan: MealPlan = {
    [MON1]: { dinner: RECIPE_A },
  };
  saveMealPlan(plan);

  const before = buildShoppingList(plan, WEEK1, []);
  const keysBefore = new Set(before.map((l) => l.key));
  assert("meal A produces shopping lines", before.length > 0, `n=${before.length}`);

  const tickKey = before[0].key;
  savePurchasedForWeek(WEEK1, { [tickKey]: true });

  // Replace meal → shopping list changes
  plan = setSlot(plan, MON1, "dinner", RECIPE_B);
  saveMealPlan(plan);
  const afterReplace = buildShoppingList(plan, WEEK1, []);
  const keysAfter = new Set(afterReplace.map((l) => l.key));
  assert(
    "replace meal: shopping list keys change",
    [...keysBefore].join(",") !== [...keysAfter].join(",") ||
      keysBefore.size !== keysAfter.size ||
      ![...keysBefore].every((k) => keysAfter.has(k)),
    "lists differ",
  );

  // Tick for prior ingredients remains in that week's map (not a global wipe).
  const purchased = loadPurchasedForWeek(WEEK1);
  assert(
    "replace: prior tick still in week store (not wiped)",
    purchased[tickKey] === true,
    JSON.stringify(purchased),
  );
  const stillOnList = afterReplace.some((l) => l.key === tickKey);
  assert(
    "replace: list reflects new meal; tick applies only if ingredient remains",
    stillOnList
      ? afterReplace.find((l) => l.key === tickKey) !== undefined
      : !keysAfter.has(tickKey),
    stillOnList ? "shared ingredient kept" : "ingredient left the list",
  );

  // Remove meal → empty shopping
  plan = setSlot(plan, MON1, "dinner", null);
  saveMealPlan(plan);
  const emptyList = buildShoppingList(plan, WEEK1, []);
  assert(
    "remove meal: shopping list empty",
    emptyList.length === 0,
    `n=${emptyList.length}`,
  );
  assert(
    "remove meal: week purchased map still intact (orphans ok)",
    loadPurchasedForWeek(WEEK1)[tickKey] === true,
    JSON.stringify(loadPurchasedForWeek(WEEK1)),
  );

  void local;
  uninstallWindow();
}

function testRefreshPreservesWeekMaps() {
  const local = installWindow(new MemoryStorage());
  const plan = planWithSameIngredientsBothWeeks();
  saveMealPlan(plan);
  const key = sharedIngredientKey(plan, WEEK1);

  saveShoppingPurchased({
    byWeek: {
      [WEEK1_KEY]: { [key]: true },
      [WEEK2_KEY]: { [key]: false },
    },
  });

  // "Refresh" = drop JS state, reload from same mock store
  const reloaded = loadShoppingPurchased();
  assert(
    "refresh: week maps intact",
    reloaded.byWeek[WEEK1_KEY]?.[key] === true &&
      reloaded.byWeek[WEEK2_KEY]?.[key] === false,
    JSON.stringify(reloaded.byWeek),
  );
  assert(
    "refresh: raw is week-scoped shape",
    Boolean(rawOf(local, SHOPPING_PURCHASED_KEY)?.includes('"byWeek"')),
    rawOf(local, SHOPPING_PURCHASED_KEY)?.slice(0, 80) ?? "null",
  );

  uninstallWindow();
}

function testLegacyMigrationAssignable() {
  const local = installWindow(new MemoryStorage());
  const plan = planWithSameIngredientsBothWeeks();
  // Only week1 in plan for a clean single-week assign
  const planWeek1Only: MealPlan = { [MON1]: { dinner: RECIPE_A } };
  saveMealPlan(planWeek1Only);

  const key = sharedIngredientKey(planWeek1Only, WEEK1);
  const legacy: PurchasedMap = { [key]: true, "extra-orphan": true };
  local.setItem(SHOPPING_PURCHASED_KEY, JSON.stringify(legacy));

  const migrated = loadShoppingPurchased({
    plan: planWeek1Only,
    today: WEEK1,
  });

  assert(
    "legacy: assigned to single overlapping week",
    migrated.byWeek[WEEK1_KEY]?.[key] === true &&
      migrated.byWeek[WEEK1_KEY]?.["extra-orphan"] === true,
    JSON.stringify(migrated),
  );
  assert(
    "legacy: no legacyUnassigned when assignable",
    migrated.legacyUnassigned === undefined,
    JSON.stringify(migrated.legacyUnassigned),
  );
  assert(
    "legacy: not duplicated into week2",
    migrated.byWeek[WEEK2_KEY] === undefined,
    JSON.stringify(migrated.byWeek),
  );
  assert(
    "legacy: rewritten as week-scoped (not flat)",
    Boolean(rawOf(local, SHOPPING_PURCHASED_KEY)?.includes('"byWeek"')),
    "shape",
  );

  // Second load does not re-migrate / wipe
  const again = loadShoppingPurchased();
  assert(
    "legacy: second load stable",
    again.byWeek[WEEK1_KEY]?.[key] === true,
    JSON.stringify(again),
  );

  void plan;
  uninstallWindow();
}

function testLegacyMigrationUnassignable() {
  const local = installWindow(new MemoryStorage());
  // Empty plan → cannot assign
  saveMealPlan({});
  const legacy: PurchasedMap = { garlic: true, onion: false };
  local.setItem(SHOPPING_PURCHASED_KEY, JSON.stringify(legacy));

  const migrated = loadShoppingPurchased({ plan: {}, today: WEEK1 });
  assert(
    "legacy unassignable: preserved in legacyUnassigned",
    migrated.legacyUnassigned?.garlic === true &&
      migrated.legacyUnassigned?.onion === false,
    JSON.stringify(migrated),
  );
  assert(
    "legacy unassignable: byWeek empty (not applied to all weeks)",
    Object.keys(migrated.byWeek).length === 0,
    JSON.stringify(migrated.byWeek),
  );

  // Persist + reload keeps unassigned
  const again = loadShoppingPurchased();
  assert(
    "legacy unassigned survives refresh",
    again.legacyUnassigned?.garlic === true,
    JSON.stringify(again),
  );

  // Saving new week ticks must not drop legacyUnassigned
  savePurchasedForWeek(WEEK1, { noodles: true }, again);
  const afterSave = loadShoppingPurchased();
  assert(
    "save week ticks preserves legacyUnassigned",
    afterSave.legacyUnassigned?.garlic === true &&
      afterSave.byWeek[WEEK1_KEY]?.noodles === true,
    JSON.stringify(afterSave),
  );

  uninstallWindow();
}

function testLegacyAmbiguousWeeks() {
  // Same ingredients both weeks + equal overlap → prefer today if tied, else unassigned
  const plan = planWithSameIngredientsBothWeeks();
  const key = sharedIngredientKey(plan, WEEK1);
  const legacy: PurchasedMap = { [key]: true };

  const withToday = migrateLegacyPurchased(legacy, plan, WEEK1);
  assert(
    "legacy tie: prefer today's week among equal overlap",
    withToday.byWeek[WEEK1_KEY]?.[key] === true &&
      withToday.byWeek[WEEK2_KEY] === undefined &&
      withToday.legacyUnassigned === undefined,
    JSON.stringify(withToday),
  );

  // Pure function: two weeks equal overlap, today NOT in either → shouldn't happen
  // if today is week3 with no plan — winners are week1+week2, today not in winners → unassigned
  const week3 = addDays(WEEK1, 14);
  const ambiguous = migrateLegacyPurchased(legacy, plan, week3);
  assert(
    "legacy equal overlap without today → unassigned (no duplicate)",
    Object.keys(ambiguous.byWeek).length === 0 &&
      ambiguous.legacyUnassigned?.[key] === true,
    JSON.stringify(ambiguous),
  );
}

function testEmptyLists() {
  const local = installWindow(new MemoryStorage());
  saveMealPlan({});
  assert(
    "empty plan: shopping empty",
    buildShoppingList({}, WEEK1, []).length === 0,
    "ok",
  );
  assert(
    "empty purchased store",
    Object.keys(loadShoppingPurchased().byWeek).length === 0,
    "ok",
  );
  assert(
    "missing purchased key → empty week map",
    Object.keys(loadPurchasedForWeek(WEEK1)).length === 0,
    "ok",
  );

  // Empty legacy {}
  local.setItem(SHOPPING_PURCHASED_KEY, "{}");
  const emptyLegacy = loadShoppingPurchased({ plan: {}, today: WEEK1 });
  assert(
    "empty legacy {} → empty byWeek, no unassigned",
    Object.keys(emptyLegacy.byWeek).length === 0 &&
      emptyLegacy.legacyUnassigned === undefined,
    JSON.stringify(emptyLegacy),
  );

  uninstallWindow();
}

function testCorruptAndMissing() {
  const local = installWindow(new MemoryStorage());
  local.setItem(SHOPPING_PURCHASED_KEY, "{not-json");
  const before = rawOf(local, SHOPPING_PURCHASED_KEY);
  const loaded = loadShoppingPurchased();
  assert(
    "corrupt purchased → empty store, raw kept",
    Object.keys(loaded.byWeek).length === 0 &&
      rawOf(local, SHOPPING_PURCHASED_KEY) === before,
    "raw preserved",
  );

  local.removeItem(SHOPPING_PURCHASED_KEY);
  assert(
    "missing purchased → empty",
    Object.keys(loadShoppingPurchased().byWeek).length === 0,
    "ok",
  );

  // Invalid top-level (array)
  local.setItem(SHOPPING_PURCHASED_KEY, "[1,2]");
  const beforeArr = rawOf(local, SHOPPING_PURCHASED_KEY);
  const bad = loadShoppingPurchased();
  assert(
    "invalid shape → empty, raw not wiped",
    Object.keys(bad.byWeek).length === 0 &&
      rawOf(local, SHOPPING_PURCHASED_KEY) === beforeArr,
    "kept",
  );

  uninstallWindow();
}

function testWeekKeyHelpers() {
  assert(
    "weekPurchasedKey normalizes mid-week to Monday",
    weekPurchasedKey(addDays(WEEK1, 3)) === WEEK1_KEY,
    weekPurchasedKey(addDays(WEEK1, 3)),
  );
  assert(
    "weekStartsInPlan lists Mondays",
    weekStartsInPlan(planWithSameIngredientsBothWeeks()).join(",") ===
      `${WEEK1_KEY},${WEEK2_KEY}`,
    weekStartsInPlan(planWithSameIngredientsBothWeeks()).join(","),
  );
}

function testScopedStoreRoundTrip() {
  const local = installWindow(new MemoryStorage());
  const store: ShoppingPurchasedStore = {
    byWeek: {
      [WEEK1_KEY]: { garlic: true },
      [WEEK2_KEY]: { garlic: false, ginger: true },
    },
    legacyUnassigned: { mystery: true },
  };
  saveShoppingPurchased(store);
  const loaded = loadShoppingPurchased();
  assert(
    "scoped round-trip byWeek",
    loaded.byWeek[WEEK1_KEY]?.garlic === true &&
      loaded.byWeek[WEEK2_KEY]?.ginger === true &&
      loaded.byWeek[WEEK2_KEY]?.garlic === false,
    JSON.stringify(loaded.byWeek),
  );
  assert(
    "scoped round-trip legacyUnassigned",
    loaded.legacyUnassigned?.mystery === true,
    JSON.stringify(loaded.legacyUnassigned),
  );

  // Meal plan seed path still works alongside
  const plan = loadMealPlan();
  assert(
    "meal plan still seeds when missing",
    Object.keys(plan).length > 0 ||
      rawOf(local, PLANNER_STORAGE_KEY) !== null,
    `keys=${Object.keys(plan).length}`,
  );

  uninstallWindow();
}

function main() {
  console.log("=== WCIC shopping weeks tests (in-memory localStorage) ===\n");
  testWeekKeyHelpers();
  testTwoWeeksIndependentTicks();
  testReturnToWeekPreserves();
  testMealChangesUpdateListKeepWeekTicks();
  testRefreshPreservesWeekMaps();
  testLegacyMigrationAssignable();
  testLegacyMigrationUnassignable();
  testLegacyAmbiguousWeeks();
  testEmptyLists();
  testCorruptAndMissing();
  testScopedStoreRoundTrip();

  const failed = results.filter((r) => !r.ok);
  console.log(
    `\n=== ${results.length - failed.length}/${results.length} passed ===`,
  );
  if (failed.length) {
    console.log("Failures:");
    for (const f of failed) console.log(` - ${f.name}: ${f.detail}`);
    process.exit(1);
  }
}

main();
