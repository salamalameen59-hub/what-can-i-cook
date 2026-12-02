/**
 * Automated storage recovery + cook-session isolation tests.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/storage-recovery-test.ts
 *
 * Uses an in-memory localStorage mock on globalThis.window (not a real browser).
 * “Refresh recovery” = clear in-memory JS state and re-call load* against the same mock store.
 */

import { KITCHEN_STORAGE_KEY } from "../src/data/mock-kitchen";
import {
  PLANNER_STORAGE_KEY,
  SHOPPING_PURCHASED_KEY,
} from "../src/data/mock-planner";
import {
  clearCookSession,
  COOK_SESSION_KEY,
  createDefaultSession,
  expireStepTimer,
  idleStepTimer,
  loadActiveCookSession,
  loadAllCookSessions,
  loadCookSession,
  pauseStepTimer,
  resetStepTimer,
  resolveTimerRemaining,
  saveCookSession,
  startStepTimer,
  type CookSession,
} from "../src/lib/cook-session-storage";
import { loadFavourites, saveFavourites } from "../src/lib/favourites-storage";
import { loadPantry, savePantry } from "../src/lib/kitchen-storage";
import {
  loadMealPlan,
  loadPurchased,
  saveMealPlan,
} from "../src/lib/planner-storage";
import {
  loadProfilePrefs,
  PROFILE_STORAGE_KEY,
  saveProfilePrefs,
} from "../src/lib/profile-storage";
import {
  loadCookingHistory,
  saveCookingHistory,
} from "../src/lib/cooking-history-storage";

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

function currentLocal(): MemoryStorage {
  return (globalThis as unknown as { window: { localStorage: MemoryStorage } })
    .window.localStorage;
}

type Result = { name: string; ok: boolean; detail: string };

const results: Result[] = [];

function assert(name: string, cond: boolean, detail: string) {
  results.push({ name, ok: cond, detail });
  const mark = cond ? "PASS" : "FAIL";
  console.log(`${mark}  ${name} — ${detail}`);
}

function rawOf(local: MemoryStorage, key: string): string | null {
  return local.store.has(key) ? (local.store.get(key) as string) : null;
}

// --- Tests ---

function testFirstTimeInit() {
  const local = installWindow(new MemoryStorage());
  assert(
    "first-time pantry seeds",
    loadPantry().length > 0 && rawOf(local, KITCHEN_STORAGE_KEY) !== null,
    `items=${loadPantry().length}`,
  );
  const plan = loadMealPlan();
  assert(
    "first-time meal plan seeds",
    Object.keys(plan).length > 0 && rawOf(local, PLANNER_STORAGE_KEY) !== null,
    `days=${Object.keys(plan).length}`,
  );
  const prefs = loadProfilePrefs();
  assert(
    "first-time profile seeds",
    prefs.displayName.length > 0 &&
      rawOf(local, PROFILE_STORAGE_KEY) !== null,
    `name=${prefs.displayName}`,
  );
  assert(
    "first-time favourites empty",
    loadFavourites().length === 0,
    `n=${loadFavourites().length}`,
  );
  assert(
    "first-time cook sessions empty",
    loadAllCookSessions().length === 0,
    `n=${loadAllCookSessions().length}`,
  );
  assert(
    "first-time history empty",
    loadCookingHistory().length === 0,
    `n=${loadCookingHistory().length}`,
  );
  uninstallWindow();
}

function testValidDataRoundTrip() {
  const local = installWindow(new MemoryStorage());
  // Seed then overwrite with known values
  loadPantry();
  const pantry = [
    {
      id: "t1",
      name: "Tomato",
      quantity: "2",
      category: "Vegetables" as const,
      image: "https://example.com/t.jpg",
      imageAlt: "Tomato",
    },
  ];
  savePantry(pantry);
  assert(
    "valid pantry load",
    loadPantry().length === 1 && loadPantry()[0].id === "t1",
    JSON.stringify(loadPantry().map((p) => p.id)),
  );

  saveMealPlan({ "2026-11-29": { breakfast: "garlic-chili-noodles" } });
  const plan = loadMealPlan();
  assert(
    "valid meal plan load",
    plan["2026-11-29"]?.breakfast === "garlic-chili-noodles",
    JSON.stringify(plan),
  );

  const prefs = loadProfilePrefs();
  prefs.displayName = "Test Cook";
  prefs.settings.showCookingTips = false;
  saveProfilePrefs(prefs);
  assert(
    "valid profile load",
    loadProfilePrefs().displayName === "Test Cook" &&
      loadProfilePrefs().settings.showCookingTips === false,
    loadProfilePrefs().displayName,
  );

  saveFavourites(["a", "b"]);
  assert(
    "valid favourites load",
    loadFavourites().join(",") === "a,b",
    loadFavourites().join(","),
  );

  saveCookingHistory([
    {
      id: "h1",
      recipeId: "garlic-chili-noodles",
      completedAt: 1,
      totalMinutes: 20,
    },
  ]);
  assert(
    "valid history load",
    loadCookingHistory().length === 1 &&
      loadCookingHistory()[0].id === "h1",
    `n=${loadCookingHistory().length}`,
  );

  const s = createDefaultSession("garlic-chili-noodles");
  s.stepIndex = 2;
  saveCookSession(s);
  assert(
    "valid cook session load",
    loadCookSession("garlic-chili-noodles")?.stepIndex === 2,
    JSON.stringify(loadCookSession("garlic-chili-noodles")),
  );
  uninstallWindow();
}

function testMissingKeys() {
  const local = installWindow(new MemoryStorage());
  // Explicitly no keys — pantry/plan/profile seed; others empty
  assert("missing pantry seeds", loadPantry().length > 0, "seeded");
  assert(
    "missing purchased empty",
    Object.keys(loadPurchased()).length === 0,
    "ok",
  );
  // Favourites key absent
  local.store.delete("wcic-favourites-v1");
  assert("missing favourites empty", loadFavourites().length === 0, "ok");
  local.store.delete(COOK_SESSION_KEY);
  assert("missing cook sessions empty", loadAllCookSessions().length === 0, "ok");
  uninstallWindow();
}

function testMalformedJson() {
  const local = installWindow(new MemoryStorage());
  local.setItem(KITCHEN_STORAGE_KEY, "{not-json");
  local.setItem(PLANNER_STORAGE_KEY, "[[[");
  local.setItem(PROFILE_STORAGE_KEY, "undefined");
  local.setItem(COOK_SESSION_KEY, "{broken");
  local.setItem("wcic-favourites-v1", "not-an-array");
  local.setItem("wcic-cooking-history-v1", "{");

  const pantryBefore = rawOf(local, KITCHEN_STORAGE_KEY);
  const planBefore = rawOf(local, PLANNER_STORAGE_KEY);
  const profileBefore = rawOf(local, PROFILE_STORAGE_KEY);
  const cookBefore = rawOf(local, COOK_SESSION_KEY);

  const pantry = loadPantry();
  const plan = loadMealPlan();
  const prefs = loadProfilePrefs();
  const sessions = loadAllCookSessions();
  const favs = loadFavourites();
  const hist = loadCookingHistory();

  assert(
    "malformed pantry → empty, no reseed wipe",
    pantry.length === 0 && rawOf(local, KITCHEN_STORAGE_KEY) === pantryBefore,
    `raw kept=${rawOf(local, KITCHEN_STORAGE_KEY) === pantryBefore}`,
  );
  assert(
    "malformed meal plan → {}, no reseed wipe",
    Object.keys(plan).length === 0 &&
      rawOf(local, PLANNER_STORAGE_KEY) === planBefore,
    `raw kept=${rawOf(local, PLANNER_STORAGE_KEY) === planBefore}`,
  );
  assert(
    "malformed profile → in-memory seed, no wipe",
    prefs.displayName.length > 0 &&
      rawOf(local, PROFILE_STORAGE_KEY) === profileBefore,
    `raw kept=${rawOf(local, PROFILE_STORAGE_KEY) === profileBefore}`,
  );
  assert(
    "malformed cook sessions → [], no wipe",
    sessions.length === 0 && rawOf(local, COOK_SESSION_KEY) === cookBefore,
    `raw kept=${rawOf(local, COOK_SESSION_KEY) === cookBefore}`,
  );
  assert("malformed favourites → []", favs.length === 0, "ok");
  assert("malformed history → []", hist.length === 0, "ok");
  uninstallWindow();
}

function testInvalidStructures() {
  const local = installWindow(new MemoryStorage());

  // Pantry: array with one good + one bad row
  local.setItem(
    KITCHEN_STORAGE_KEY,
    JSON.stringify([
      {
        id: "good",
        name: "Onion",
        quantity: "1",
        category: "Vegetables",
        image: "x",
        imageAlt: "Onion",
      },
      { id: 99, name: "bad" },
      null,
    ]),
  );
  const pantry = loadPantry();
  assert(
    "invalid pantry preserves good rows",
    pantry.length === 1 && pantry[0].id === "good",
    JSON.stringify(pantry.map((p) => p.id)),
  );
  // Should rewrite cleaned list
  assert(
    "invalid pantry rewrite cleaned",
    (JSON.parse(rawOf(local, KITCHEN_STORAGE_KEY)!) as unknown[]).length === 1,
    rawOf(local, KITCHEN_STORAGE_KEY)!.slice(0, 80),
  );

  // Pantry wrong top-level type — leave raw
  local.setItem(KITCHEN_STORAGE_KEY, JSON.stringify({ nope: true }));
  const wrong = loadPantry();
  assert(
    "pantry object shape → [] keep raw",
    wrong.length === 0 &&
      rawOf(local, KITCHEN_STORAGE_KEY) === JSON.stringify({ nope: true }),
    "kept",
  );

  // Meal plan: keep valid day, drop bad
  local.setItem(
    PLANNER_STORAGE_KEY,
    JSON.stringify({
      "2026-11-29": { breakfast: "garlic-chili-noodles", snack: "x" },
      badDate: { lunch: "y" },
      "2026-11-30": "nope",
    }),
  );
  const plan = loadMealPlan();
  assert(
    "invalid meal plan keeps valid day/slot",
    plan["2026-11-29"]?.breakfast === "garlic-chili-noodles" &&
      (plan["2026-11-29"] as Record<string, string> | undefined)?.snack ===
        undefined &&
      plan.badDate === undefined,
    JSON.stringify(plan),
  );

  // Profile partial recovery
  local.setItem(
    PROFILE_STORAGE_KEY,
    JSON.stringify({
      displayName: "Keeper",
      favouriteCuisines: ["Italian", "NotACuisine"],
      settings: { showCookingTips: false },
    }),
  );
  const prefs = loadProfilePrefs();
  assert(
    "invalid profile recovers displayName + settings",
    prefs.displayName === "Keeper" &&
      prefs.settings.showCookingTips === false &&
      prefs.favouriteCuisines.includes("Italian") &&
      !prefs.favouriteCuisines.includes("NotACuisine" as never),
    JSON.stringify({
      name: prefs.displayName,
      tips: prefs.settings.showCookingTips,
      cuisines: prefs.favouriteCuisines,
    }),
  );

  // Favourites mixed types
  local.setItem("wcic-favourites-v1", JSON.stringify(["ok", 3, "yes"]));
  assert(
    "invalid favourites keeps strings",
    loadFavourites().join(",") === "ok,yes",
    loadFavourites().join(","),
  );

  uninstallWindow();
}

function testMultiCookSessions() {
  const local = installWindow(new MemoryStorage());
  const a: CookSession = {
    ...createDefaultSession("recipe-a"),
    stepIndex: 1,
    completedSteps: [0],
    updatedAt: 100,
  };
  const b: CookSession = {
    ...createDefaultSession("recipe-b"),
    stepIndex: 3,
    paused: true,
    updatedAt: 200,
  };
  saveCookSession(a);
  // Force updatedAt ordering by saving b after and patching store if needed
  saveCookSession(b);

  assert(
    "multi: both sessions stored",
    loadCookSession("recipe-a")?.stepIndex === 1 &&
      loadCookSession("recipe-b")?.stepIndex === 3,
    JSON.stringify(loadAllCookSessions().map((s) => s.recipeId)),
  );

  // Completing B clears only B
  clearCookSession("recipe-b");
  assert(
    "multi: clear B keeps A",
    loadCookSession("recipe-b") === null &&
      loadCookSession("recipe-a")?.stepIndex === 1,
    JSON.stringify(loadAllCookSessions().map((s) => [s.recipeId, s.stepIndex])),
  );

  // Resume A still at step 1
  assert(
    "multi: resume A at correct step",
    loadCookSession("recipe-a")?.stepIndex === 1,
    String(loadCookSession("recipe-a")?.stepIndex),
  );

  // Starting C does not wipe A
  saveCookSession({
    ...createDefaultSession("recipe-c"),
    stepIndex: 0,
  });
  assert(
    "multi: start C keeps A",
    loadCookSession("recipe-a")?.stepIndex === 1 &&
      loadCookSession("recipe-c")?.stepIndex === 0 &&
      loadAllCookSessions().length === 2,
    JSON.stringify(loadAllCookSessions().map((s) => s.recipeId)),
  );

  // Active = most recently updated (pin explicit timestamps so order is deterministic)
  const pinned = JSON.parse(rawOf(local, COOK_SESSION_KEY)!) as Record<
    string,
    CookSession
  >;
  pinned["recipe-a"] = { ...pinned["recipe-a"], updatedAt: 1000 };
  pinned["recipe-c"] = { ...pinned["recipe-c"], updatedAt: 9000 };
  local.setItem(COOK_SESSION_KEY, JSON.stringify(pinned));
  const active = loadActiveCookSession();
  assert(
    "multi: active is newest",
    active?.recipeId === "recipe-c",
    active?.recipeId ?? "null",
  );

  // Legacy single-session migration
  local.setItem(
    COOK_SESSION_KEY,
    JSON.stringify({
      recipeId: "legacy-one",
      stepIndex: 4,
      paused: false,
      checkedIngredients: ["salt"],
      completedSteps: [0, 1],
      updatedAt: 50,
    }),
  );
  assert(
    "legacy single session migrates",
    loadCookSession("legacy-one")?.stepIndex === 4,
    JSON.stringify(loadCookSession("legacy-one")),
  );
  // After load, rewritten as map
  const rewritten = JSON.parse(rawOf(local, COOK_SESSION_KEY)!);
  assert(
    "legacy rewritten to map",
    rewritten["legacy-one"]?.stepIndex === 4 &&
      rewritten.recipeId === undefined,
    JSON.stringify(rewritten).slice(0, 120),
  );

  // Corrupt entry in map: keep good ones
  local.setItem(
    COOK_SESSION_KEY,
    JSON.stringify({
      good: {
        recipeId: "good",
        stepIndex: 2,
        paused: false,
        checkedIngredients: [],
        completedSteps: [],
        updatedAt: 1,
      },
      bad: { recipeId: "bad" },
    }),
  );
  assert(
    "map with bad entry keeps good",
    loadAllCookSessions().length === 1 &&
      loadCookSession("good")?.stepIndex === 2,
    JSON.stringify(loadAllCookSessions().map((s) => s.recipeId)),
  );

  uninstallWindow();
}

function testRefreshRecovery() {
  // Simulate refresh: keep the same MemoryStorage Map, reinstall window, reload.
  const shared = new Map<string, string>();
  const local = installWindow(new MemoryStorage(shared));
  saveCookSession({
    ...createDefaultSession("refresh-me"),
    stepIndex: 5,
    checkedIngredients: ["oil"],
    completedSteps: [0, 1, 2],
  });
  savePantry([
    {
      id: "p1",
      name: "Pasta",
      quantity: "1 box",
      category: "Grains and staples",
      image: "x",
      imageAlt: "Pasta",
    },
  ]);
  const snapSession = rawOf(local, COOK_SESSION_KEY);
  const snapPantry = rawOf(local, KITCHEN_STORAGE_KEY);

  // “Unload” JS by wiping window binding, then reattach same store Map
  uninstallWindow();
  installWindow(new MemoryStorage(shared));

  assert(
    "refresh: cook session restored",
    loadCookSession("refresh-me")?.stepIndex === 5 &&
      loadCookSession("refresh-me")?.checkedIngredients[0] === "oil",
    JSON.stringify(loadCookSession("refresh-me")),
  );
  assert(
    "refresh: pantry restored",
    loadPantry()[0]?.id === "p1",
    JSON.stringify(loadPantry().map((p) => p.id)),
  );
  assert(
    "refresh: raw unchanged by reload",
    rawOf(currentLocal(), COOK_SESSION_KEY) === snapSession &&
      rawOf(currentLocal(), KITCHEN_STORAGE_KEY) === snapPantry,
    "raw stable",
  );
  uninstallWindow();
}

function testTimerPersistenceHelpers() {
  const local = installWindow(new MemoryStorage());
  const now = 1_700_000_000_000;
  const idle = idleStepTimer(0, 90);
  assert(
    "timer idle ready",
    idle.remainingSeconds === 90 && idle.running === false && idle.endsAt === null,
    JSON.stringify(idle),
  );

  const started = startStepTimer(idle, now);
  assert(
    "timer start sets endsAt",
    started.running === true &&
      started.endsAt === now + 90_000 &&
      started.remainingSeconds === 90,
    JSON.stringify(started),
  );

  // Elapsed 30s while running
  const mid = resolveTimerRemaining(started, now + 30_000);
  assert(
    "timer elapsed correct while running",
    mid.remainingSeconds === 60 && mid.running === true && mid.expired === false,
    JSON.stringify(mid),
  );

  const paused = pauseStepTimer(started, now + 30_000);
  assert(
    "timer pause freezes remaining",
    paused.running === false &&
      paused.endsAt === null &&
      paused.remainingSeconds === 60,
    JSON.stringify(paused),
  );

  const resumed = startStepTimer(paused, now + 100_000);
  assert(
    "timer resume from frozen remaining",
    resumed.running === true &&
      resumed.endsAt === now + 100_000 + 60_000 &&
      resumed.remainingSeconds === 60,
    JSON.stringify(resumed),
  );

  const reset = resetStepTimer(resumed);
  assert(
    "timer reset does not auto-run",
    reset.running === false &&
      reset.endsAt === null &&
      reset.remainingSeconds === 90,
    JSON.stringify(reset),
  );

  const expired = resolveTimerRemaining(started, now + 120_000);
  assert(
    "timer expired safe",
    expired.remainingSeconds === 0 &&
      expired.running === false &&
      expired.expired === true,
    JSON.stringify(expired),
  );
  const expiredPersisted = expireStepTimer(started);
  assert(
    "timer expire persist shape",
    expiredPersisted.remainingSeconds === 0 &&
      expiredPersisted.running === false &&
      expiredPersisted.endsAt === null,
    JSON.stringify(expiredPersisted),
  );

  // Persist running timer on session A; session B untouched
  const storeMap = local.store;
  const a: CookSession = {
    ...createDefaultSession("timer-a"),
    stepIndex: 0,
    timer: started,
    updatedAt: 1,
  };
  const b: CookSession = {
    ...createDefaultSession("timer-b"),
    stepIndex: 2,
    updatedAt: 2,
  };
  saveCookSession(a);
  saveCookSession(b);

  // Simulate refresh: reinstall same store Map
  uninstallWindow();
  installWindow(new MemoryStorage(storeMap));

  const restored = loadCookSession("timer-a");
  const resolvedAfterRefresh = resolveTimerRemaining(
    restored!.timer!,
    now + 45_000,
  );
  assert(
    "timer refresh restores endsAt / elapsed",
    restored?.timer?.endsAt === now + 90_000 &&
      resolvedAfterRefresh.remainingSeconds === 45 &&
      resolvedAfterRefresh.running === true,
    JSON.stringify({ timer: restored?.timer, resolvedAfterRefresh }),
  );
  assert(
    "timer refresh keeps sibling session",
    loadCookSession("timer-b")?.stepIndex === 2 &&
      loadCookSession("timer-b")?.timer === undefined,
    JSON.stringify(loadCookSession("timer-b")),
  );

  // Invalid timer on otherwise-good session → strip timer, keep session
  uninstallWindow();
  const afterBad = new MemoryStorage();
  afterBad.setItem(
    COOK_SESSION_KEY,
    JSON.stringify({
      "timer-a": {
        recipeId: "timer-a",
        stepIndex: 1,
        paused: false,
        checkedIngredients: [],
        completedSteps: [],
        updatedAt: 9,
        timer: { broken: true },
      },
      "timer-b": {
        recipeId: "timer-b",
        stepIndex: 2,
        paused: false,
        checkedIngredients: [],
        completedSteps: [],
        updatedAt: 8,
      },
    }),
  );
  installWindow(afterBad);
  const cleanedA = loadCookSession("timer-a");
  assert(
    "bad timer stripped; session kept",
    cleanedA?.stepIndex === 1 && cleanedA.timer === undefined,
    JSON.stringify(cleanedA),
  );
  assert(
    "bad timer cleanup keeps B",
    loadCookSession("timer-b")?.stepIndex === 2,
    JSON.stringify(loadCookSession("timer-b")),
  );

  uninstallWindow();
}

function testStorageUnavailableAndWriteFail() {
  // Unavailable: getItem throws
  const blocked = new MemoryStorage();
  blocked.failReads = true;
  installWindow(blocked);
  assert(
    "unavailable: pantry soft-fails to seed (no throw)",
    loadPantry().length > 0,
    `n=${loadPantry().length}`,
  );
  assert(
    "unavailable: cook sessions soft-fail to []",
    loadAllCookSessions().length === 0,
    "ok",
  );
  assert(
    "unavailable: meal plan soft-fails to {}",
    Object.keys(loadMealPlan()).length === 0,
    "ok",
  );
  uninstallWindow();

  // Write fail: reads work, writes throw
  const local = installWindow(new MemoryStorage());
  local.failWrites = true;
  let threw = false;
  try {
    savePantry([
      {
        id: "x",
        name: "X",
        quantity: "1",
        category: "Vegetables",
        image: "x",
        imageAlt: "X",
      },
    ]);
    saveCookSession(createDefaultSession("write-fail"));
  } catch {
    threw = true;
  }
  assert(
    "write-fail: save* does not throw",
    threw === false,
    `threw=${threw}`,
  );
  assert(
    "write-fail: nothing persisted",
    rawOf(local, KITCHEN_STORAGE_KEY) === null &&
      rawOf(local, COOK_SESSION_KEY) === null,
    "no keys written",
  );
  uninstallWindow();

  // First-time seed when writes fail: load returns seed in memory, may not persist
  const local2 = installWindow(new MemoryStorage());
  local2.failWrites = true;
  const seeded = loadPantry();
  assert(
    "write-fail first visit: in-memory seed still returned",
    seeded.length > 0,
    `n=${seeded.length}`,
  );
  assert(
    "write-fail first visit: key not forced if write fails",
    rawOf(local2, KITCHEN_STORAGE_KEY) === null,
    "unwritten",
  );
  uninstallWindow();

  void SHOPPING_PURCHASED_KEY;
}

function main() {
  console.log("=== WCIC storage recovery tests (in-memory localStorage) ===\n");
  testFirstTimeInit();
  testValidDataRoundTrip();
  testMissingKeys();
  testMalformedJson();
  testInvalidStructures();
  testMultiCookSessions();
  testRefreshRecovery();
  testTimerPersistenceHelpers();
  testStorageUnavailableAndWriteFail();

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
