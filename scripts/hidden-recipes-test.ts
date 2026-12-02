/**
 * Recipe Catalogue Repair step 1 — incomplete (generated) recipes are hidden
 * from discovery, the Planner and Cooking Mode; stored data stays intact.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/hidden-recipes-test.ts
 *
 * In-memory localStorage mock — not a real browser.
 */

import {
  aroundTheWorld,
  cuisineBrowse,
  exploreCatalog,
  exploreCookSomethingNew,
  featuredDiscovery,
  filterExploreCatalog,
  listedCuisineBrowse,
  listedExploreCatalog,
  listedMealTypeBrowse,
  mealTypeBrowse,
  trendingMeals,
} from "../src/data/mock-explore";
import { mealsFromPantry, type PantryIngredient } from "../src/data/mock-kitchen";
import {
  PLANNER_STORAGE_KEY,
  buildShoppingList,
  hiddenPlannedRecipeIds,
  mealSlots,
  plannerCatalog,
  recipesForSlot,
  seedMealPlan,
  setSlot,
  startOfWeek,
  suggestedFromKitchen,
  toISODate,
  addDays,
  type MealPlan,
} from "../src/data/mock-planner";
import {
  getRecipeDetail,
  isDiscoverableRecipe,
  isRecipeAvailable,
  isRecipeHidden,
  listHiddenRecipeIds,
  listHiddenRecipeIdsWithAliases,
  listRecipeDetailIds,
  resolveRecipeId,
} from "../src/data/mock-recipe-details";
import {
  cookSomethingNew,
  dailyDiscovery,
  mockRecipes,
  surprisePool,
} from "../src/data/mock-recipes";
import {
  commitCookCompletion,
  loadCookingHistory,
  validateSessionForCompletion,
  type CookingHistoryEntry,
} from "../src/lib/cooking-history-storage";
import {
  COOK_SESSION_KEY,
  createDefaultSession,
  loadAllCookSessions,
  loadCookSession,
  saveCookSession,
  type CookSession,
} from "../src/lib/cook-session-storage";
import { getCookSteps } from "../src/lib/cook-steps";
import { loadFavourites } from "../src/lib/favourites-storage";
import { loadMealPlan } from "../src/lib/planner-storage";
import {
  buildHomeRecommendations,
  prioritiseExploreRecipes,
} from "../src/lib/preference-matching";
import {
  cuisineForRecipeId,
  findRecipeById,
  listDiscoverableCatalogRecipes,
} from "../src/lib/recipe-catalog";

class MemoryStorage {
  store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
}

function installWindow() {
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  (globalThis as unknown as { window: unknown }).window = {
    localStorage: local,
    sessionStorage: session,
  };
  return { local, session };
}

function uninstallWindow() {
  delete (globalThis as unknown as { window?: unknown }).window;
}

let passed = 0;
let failed = 0;

function assert(ok: boolean, name: string, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`  PASS ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const EXPECTED_HIDDEN = [
  "egusi-soup-bowl",
  "waakye-breakfast",
  "peanut-soup-banku",
  "suya-skewers",
  "masala-dosa-morning",
  "samosa-crisps",
  "margherita-flatbread",
  "elote-street-snack",
  "salmon-nigiri-plate",
  "greek-chopped-salad",
  "churros-cinnamon",
  "matcha-mochi-bites",
  "tiramisu-cups",
].sort();

const VERIFIED = [
  "crispy-egg-rice",
  "shakshuka-skillet",
  "cream-tomato-pasta",
  "garlic-chili-noodles",
  "butter-chicken-skillet",
];

const OTHER_CURATED = [
  "lemon-herb-chicken",
  "miso-glazed-salmon",
  "roasted-veg-tacos",
  "harissa-roast-chicken",
  "jollof-party-rice",
  "featured-jollof-feast",
];

const ALIASES_OF_VISIBLE = [
  "garlic-chili-noodles-explore",
  "crispy-egg-rice-explore",
  "lemon-herb-chicken-explore",
  "miso-glazed-salmon-explore",
  "charred-veg-tacos-explore",
  "cream-tomato-pasta-explore",
  "shakshuka-explore",
];

const hiddenSet = new Set(EXPECTED_HIDDEN);
const GENERATED_STEP = "Heat your pan or oven and cook the aromatics until fragrant.";

function leaked(ids: string[]): string[] {
  return ids.filter((id) => hiddenSet.has(resolveRecipeId(id)) || isRecipeHidden(id));
}

function noneHidden(ids: string[], name: string) {
  const bad = leaked(ids);
  assert(bad.length === 0, name, bad.length ? `leaked: ${bad.join(", ")}` : "");
}

const PREF_SETS = [
  {
    foodPreferences: [] as string[],
    favouriteCuisines: [] as never[],
    dietaryPreferences: [] as string[],
    experienceLevel: "Home cook" as const,
  },
  {
    foodPreferences: ["Quick", "Comfort"],
    favouriteCuisines: ["Nigerian", "Italian"],
    dietaryPreferences: [],
    experienceLevel: "Home cook" as const,
  },
  {
    foodPreferences: ["Sweet tooth", "Fresh & light", "Spicy"],
    favouriteCuisines: ["Ghanaian", "Japanese", "Mexican", "Indian"],
    dietaryPreferences: ["Vegetarian"],
    experienceLevel: "Chef-curious" as const,
  },
];

function pantry(names: string[]): PantryIngredient[] {
  return names.map((name, i) => ({
    id: `p${i}`,
    name,
    quantity: "1",
    category: "Grains and staples",
    image: "",
  })) as unknown as PantryIngredient[];
}

const PANTRIES: { label: string; items: PantryIngredient[] | undefined }[] = [
  { label: "no pantry", items: undefined },
  { label: "empty pantry", items: [] },
  { label: "garri + stew", items: pantry(["Garri", "Stew"]) },
  { label: "rice + eggs + tomatoes", items: pantry(["Rice", "Eggs", "Tomatoes"]) },
  { label: "yam + palm oil", items: pantry(["Yam", "Palm oil"]) },
  { label: "potatoes + onions", items: pantry(["Potatoes", "Onions"]) },
  { label: "beans + plantain", items: pantry(["Beans", "Plantain"]) },
  { label: "flour + milk + sugar", items: pantry(["Flour", "Milk", "Sugar"]) },
  {
    label: "generated-recipe staples",
    items: pantry([
      "Flour", "Butter", "Cinnamon", "Sugar", "Chocolate", "Egusi", "Spinach",
      "Palm oil", "Pepper", "Tomato", "Cucumber", "Feta", "Olive", "Oregano",
      "Mascarpone", "Espresso", "Ladyfingers", "Cocoa", "Corn", "Lime", "Chili",
      "Beef", "Suya spice", "Onion", "Peanut", "Potato", "Peas", "Pastry",
      "Mochiko", "Matcha", "Red bean", "Sushi rice", "Salmon", "Nori",
    ]),
  },
];

// ---------------------------------------------------------------------------
console.log("\n1. Affected recipes are exactly the 13 generated ones");
{
  const hidden = listHiddenRecipeIds().sort();
  assert(
    JSON.stringify(hidden) === JSON.stringify(EXPECTED_HIDDEN),
    "registry marks exactly the 13 generated recipes incomplete",
    hidden.join(", "),
  );
  assert(
    JSON.stringify(listHiddenRecipeIdsWithAliases().sort()) ===
      JSON.stringify(EXPECTED_HIDDEN),
    "no alias id points to a hidden recipe",
  );
  const flagged = exploreCatalog.filter((r) => r.status === "incomplete").map((r) => r.id).sort();
  assert(
    JSON.stringify(flagged) === JSON.stringify(EXPECTED_HIDDEN),
    "explicit status flag on catalogue data matches the registry",
    flagged.join(", "),
  );
  for (const id of EXPECTED_HIDDEN) {
    const d = getRecipeDetail(id);
    assert(
      d !== null && d.status === "incomplete" && d.steps[1] === GENERATED_STEP,
      `${id} detail is generated placeholder and flagged incomplete`,
    );
  }
  const allSourceRecipes = [
    ...mockRecipes,
    dailyDiscovery,
    ...cookSomethingNew,
    ...exploreCatalog,
    featuredDiscovery,
  ];
  const mismatch = allSourceRecipes.filter(
    (r) => (r.status === "incomplete") !== isRecipeHidden(r.id),
  );
  assert(mismatch.length === 0, "data flag and registry status agree for every source recipe",
    mismatch.map((r) => r.id).join(", "));
  // Every id a user can open (canonical + alias) — getRecipeDetail resolves aliases.
  const unflaggedGenerated = listRecipeDetailIds().filter((id) => {
    const d = getRecipeDetail(id);
    return d?.steps[1] === GENERATED_STEP && d.status !== "incomplete";
  });
  assert(unflaggedGenerated.length === 0, "no recipe with generated steps is left complete",
    unflaggedGenerated.join(", "));
}

console.log("\n2. Verified and other hand-written recipes stay available");
for (const id of [...VERIFIED, ...OTHER_CURATED, ...ALIASES_OF_VISIBLE]) {
  const d = getRecipeDetail(id);
  assert(
    d !== null && d.status === "complete" && isRecipeAvailable(id) && !isRecipeHidden(id),
    `${id} is complete and available`,
  );
}
{
  const home = buildHomeRecommendations(PREF_SETS[0], { recommended: 50, somethingNew: 50 });
  const homeIds = new Set(home.recommended.map((r) => r.recipe.id));
  for (const id of VERIFIED) {
    assert(homeIds.has(id), `${id} still reachable in Home recommendations`);
  }
  const plannerIds = new Set(plannerCatalog().map((r) => r.id));
  // featured-jollof-feast has never been part of the Planner picker.
  for (const id of [...VERIFIED, ...OTHER_CURATED.filter((id) => id !== "featured-jollof-feast")]) {
    assert(plannerIds.has(id), `${id} still in Planner picker catalogue`);
  }
  const exploreIds = new Set(listedExploreCatalog.map((r) => resolveRecipeId(r.id)));
  for (const id of VERIFIED) {
    assert(exploreIds.has(id), `${id} still in Explore catalogue`);
  }
  assert(
    filterExploreCatalog("shakshuka", null, null).length > 0 &&
      filterExploreCatalog("butter chicken", null, null).length > 0,
    "verified recipes still found by Explore search",
  );
}

console.log("\n3. Home recommendations, Discovery and Cook Something New exclude hidden");
for (const prefs of PREF_SETS) {
  for (const p of PANTRIES) {
    const home = buildHomeRecommendations(prefs, {
      recommended: 50,
      somethingNew: 50,
      pantry: p.items,
    });
    noneHidden(
      [
        ...home.recommended.map((r) => r.recipe.id),
        home.discovery.recipe.id,
        ...home.somethingNew.map((r) => r.recipe.id),
      ],
      `Home rails · ${p.label} · cuisines=[${prefs.favouriteCuisines.join(",")}]`,
    );
  }
}

console.log("\n4. Explore catalogue, search, rails, tiles and chips exclude hidden");
{
  noneHidden(listedExploreCatalog.map((r) => r.id), "listedExploreCatalog");
  noneHidden(filterExploreCatalog("", null, null).map((r) => r.id), "Explore unfiltered results");
  for (const q of ["egusi", "waakye", "groundnut", "suya", "dosa", "samosa", "margherita",
    "corn", "nigiri", "greek", "churros", "mochi", "tiramisu", "sugar", "beans", "rice", "tomato"]) {
    noneHidden(filterExploreCatalog(q, null, null).map((r) => r.id), `Explore search "${q}"`);
  }
  for (const c of cuisineBrowse) {
    noneHidden(filterExploreCatalog("", c.id, null).map((r) => r.id), `Explore cuisine ${c.id}`);
  }
  for (const m of mealTypeBrowse) {
    noneHidden(filterExploreCatalog("", null, m.id).map((r) => r.id), `Explore meal type ${m.id}`);
  }
  noneHidden(aroundTheWorld.map((r) => r.id), "Around the World rail");
  noneHidden(trendingMeals.map((r) => r.id), "Editor picks rail");
  noneHidden(exploreCookSomethingNew.map((r) => r.id), "Explore Cook Something New rail");
  for (const prefs of PREF_SETS) {
    noneHidden(
      prioritiseExploreRecipes([featuredDiscovery, ...listedExploreCatalog], prefs).map((r) => r.recipe.id),
      `Featured discovery ranking · cuisines=[${prefs.favouriteCuisines.join(",")}]`,
    );
  }
  const tiles = listedCuisineBrowse().map((c) => c.id);
  assert(
    tiles.includes("Ghanaian"),
    "Ghanaian tile listed now that ghanaian-waakye is complete",
    tiles.join(", "),
  );
  assert(tiles.includes("Nigerian") && tiles.includes("Italian") && tiles.includes("Indian"),
    "tiles with complete recipes remain");
  for (const id of tiles) {
    assert(filterExploreCatalog("", id, null).length > 0, `cuisine tile ${id} opens a non-empty list`);
  }
  const chips = listedMealTypeBrowse().map((m) => m.id);
  assert(
    chips.includes("Snacks"),
    "Snacks chip listed now that vegetable-samosas is complete",
    chips.join(", "),
  );
  assert(
    !chips.includes("Desserts"),
    "Desserts chip still hidden (all generated)",
    chips.join(", "),
  );
  assert(
    filterExploreCatalog("", null, "Snacks").some((r) => r.id === "vegetable-samosas"),
    "Snacks filter surfaces vegetable-samosas",
  );
  assert(
    !filterExploreCatalog("", null, "Snacks").some((r) => r.id === "samosa-crisps"),
    "Snacks filter does not surface hidden samosa-crisps",
  );
  for (const id of chips) {
    assert(filterExploreCatalog("", null, id).length > 0, `meal-type chip ${id} opens a non-empty list`);
  }
}

console.log("\n5. Home search pool and Surprise Me exclude hidden");
{
  noneHidden(surprisePool.map((r) => r.id), "Surprise Me pool");
  noneHidden(listDiscoverableCatalogRecipes().map((r) => r.id), "Home search pool");
  assert(surprisePool.length === mockRecipes.length, "Surprise Me keeps all 6 hand-written Home recipes");
}

console.log("\n6. Planner picker and Kitchen suggestions exclude hidden");
{
  noneHidden(plannerCatalog().map((r) => r.id), "plannerCatalog");
  for (const slot of mealSlots) {
    for (const q of ["", "rice", "egusi", "sugar", "salad", "salmon"]) {
      noneHidden(recipesForSlot(slot, q).map((r) => r.id), `recipesForSlot(${slot}, "${q}")`);
    }
  }
  for (const p of PANTRIES) {
    if (!p.items) continue;
    noneHidden(mealsFromPantry(p.items, 50).map((m) => m.recipe.id), `Kitchen suggestions · ${p.label}`);
    noneHidden(
      mealsFromPantry(p.items, 50, { dietaryPreferences: ["Vegetarian"] }).map((m) => m.recipe.id),
      `Kitchen suggestions (vegetarian) · ${p.label}`,
    );
    noneHidden(suggestedFromKitchen(p.items, 50).map((m) => m.recipe.id), `Planner "Suggested from My Kitchen" · ${p.label}`);
  }
}

console.log("\n7. Pairing links never point at hidden recipes");
{
  const badLinks: string[] = [];
  for (const id of listRecipeDetailIds()) {
    for (const p of getRecipeDetail(id)?.pairings ?? []) {
      if (p.recipeId && !isRecipeAvailable(p.recipeId)) badLinks.push(`${id} → ${p.recipeId}`);
    }
  }
  assert(badLinks.length === 0, "no pairing links to hidden recipes", badLinks.join("; "));
  const lemon = getRecipeDetail("lemon-herb-chicken")!.pairings.find((p) => p.title.includes("Greek"));
  assert(lemon !== undefined && lemon.recipeId === undefined,
    "Lemon chicken's Greek salad pairing kept as text, link removed");
  const tacos = getRecipeDetail("roasted-veg-tacos")!.pairings.find((p) => p.title.includes("corn"));
  assert(tacos !== undefined && tacos.recipeId === undefined, "Tacos' street corn pairing link removed");
  const feastSuya = getRecipeDetail("featured-jollof-feast")!.pairings.find((p) =>
    /suya/i.test(p.title),
  );
  assert(
    feastSuya === undefined,
    "Jollof feast no longer pairs to hidden suya (pairing list retargeted to complete recipes)",
  );
  const egg = getRecipeDetail("crispy-egg-rice")!.pairings.find((p) => p.recipeId);
  assert(egg?.recipeId === "miso-glazed-salmon", "links to available recipes are kept");
}

console.log("\n8. Hidden recipes cannot enter the Planner");
{
  const date = "2026-11-30";
  const base: MealPlan = { [date]: { lunch: "crispy-egg-rice" } };
  for (const id of EXPECTED_HIDDEN) {
    const next = setSlot(base, date, "dinner", id);
    assert(next === base && next[date]?.dinner === undefined, `setSlot refuses ${id}`);
  }
  const replaced = setSlot(base, date, "lunch", "egusi-soup-bowl");
  assert(replaced[date]?.lunch === "crispy-egg-rice", "setSlot cannot replace a meal with a hidden recipe");
  for (const id of [...VERIFIED, "shakshuka-explore"]) {
    const next = setSlot(base, date, "dinner", id);
    assert(next[date]?.dinner === id, `setSlot still accepts ${id}`);
  }
  const seed = seedMealPlan(new Date(2026, 10, 30, 12));
  const seededIds = Object.values(seed).flatMap((d) => Object.values(d)) as string[];
  noneHidden(seededIds, "first-visit demo plan seeds no hidden recipes");
  assert(seededIds.includes("shakshuka-skillet") && seededIds.includes("crispy-egg-rice"),
    "demo plan keeps its hand-written meals");
}

console.log("\n9. Stored plan entries pointing to hidden recipes are kept and handled");
{
  const { local } = installWindow();
  const week = startOfWeek(new Date(2026, 10, 30, 12));
  const mon = toISODate(week);
  const tue = toISODate(addDays(week, 1));
  const stored: MealPlan = {
    [mon]: { breakfast: "masala-dosa-morning", lunch: "garlic-chili-noodles", dinner: "salmon-nigiri-plate" },
    [tue]: { breakfast: "waakye-breakfast" },
  };
  const raw = JSON.stringify(stored);
  local.setItem(PLANNER_STORAGE_KEY, raw);
  const loaded = loadMealPlan();
  assert(JSON.stringify(loaded) === raw, "loadMealPlan returns hidden entries unchanged");
  assert(local.getItem(PLANNER_STORAGE_KEY) === raw, "stored plan is not rewritten or pruned");

  const hiddenInWeek = hiddenPlannedRecipeIds(loaded, week).sort();
  assert(
    JSON.stringify(hiddenInWeek) ===
      JSON.stringify(["masala-dosa-morning", "salmon-nigiri-plate", "waakye-breakfast"]),
    "hiddenPlannedRecipeIds reports the hidden planned meals",
    hiddenInWeek.join(", "),
  );
  const shopping = buildShoppingList(loaded, week, []);
  const sources = new Set(shopping.flatMap((l) => l.recipeIds));
  noneHidden([...sources], "shopping list ignores placeholder ingredients of hidden meals");
  assert(sources.has("garlic-chili-noodles"), "shopping list still covers available planned meals");
  assert(!shopping.some((l) => /egusi|sushi rice|nori|gari|shito/i.test(l.name)),
    "no generated ingredient lines (nori, gari, shito…) in shopping list");

  const removed = setSlot(loaded, mon, "breakfast", null);
  assert(removed[mon]?.breakfast === undefined && removed[mon]?.dinner === "salmon-nigiri-plate",
    "a hidden entry can be removed; other hidden entries stay");
  const swapped = setSlot(loaded, mon, "dinner", "butter-chicken-skillet");
  assert(swapped[mon]?.dinner === "butter-chicken-skillet", "a hidden entry can be replaced with an available recipe");
  for (const id of ["masala-dosa-morning", "salmon-nigiri-plate", "waakye-breakfast"]) {
    assert(findRecipeById(id) !== null, `planner card data still resolves for ${id} (no crash)`);
  }
  uninstallWindow();
}

console.log("\n10. Hidden recipes cannot be cooked to completion; stored sessions are kept");
{
  const { local } = installWindow();
  for (const id of EXPECTED_HIDDEN) {
    const detail = getRecipeDetail(id)!;
    const total = getCookSteps(detail).length;
    const session: CookSession = {
      ...createDefaultSession(id),
      stepIndex: total - 1,
      completedSteps: Array.from({ length: total }, (_, i) => i),
    };
    const v = validateSessionForCompletion(id, total, session);
    assert(!v.ok && v.reason === "recipe-unavailable", `${id}: completion validation refused`);
  }

  const hiddenSession: CookSession = {
    ...createDefaultSession("churros-cinnamon"),
    stepIndex: 2,
    completedSteps: [0, 1],
  };
  saveCookSession(hiddenSession);
  const verified = getRecipeDetail("crispy-egg-rice")!;
  const vTotal = getCookSteps(verified).length;
  saveCookSession({
    ...createDefaultSession("crispy-egg-rice"),
    stepIndex: vTotal - 1,
    completedSteps: Array.from({ length: vTotal }, (_, i) => i),
  });
  const rawBefore = local.getItem(COOK_SESSION_KEY);
  const hiddenCommit = commitCookCompletion("churros-cinnamon", 5);
  assert(!hiddenCommit.ok, "commitCookCompletion refuses a hidden recipe");
  assert(local.getItem(COOK_SESSION_KEY) === rawBefore, "refused commit leaves stored sessions untouched");
  assert(loadCookSession("churros-cinnamon")?.stepIndex === 2, "hidden recipe's saved progress is kept");
  const ids = loadAllCookSessions().map((s) => s.recipeId).sort();
  assert(ids.includes("churros-cinnamon") && ids.includes("crispy-egg-rice"),
    "Cook hub session list still includes the hidden recipe's session", ids.join(", "));
  const okCommit = commitCookCompletion("crispy-egg-rice", vTotal);
  assert(okCommit.ok, "verified recipe still completes normally");
  assert(loadCookSession("churros-cinnamon") !== null, "completing another recipe keeps the hidden session");
  uninstallWindow();
}

console.log("\n11. Favourites and history pointing to hidden recipes stay intact");
{
  const { local } = installWindow();
  const favs = ["tiramisu-cups", "crispy-egg-rice", "egusi-soup-bowl", "shakshuka-explore"];
  local.setItem("wcic-favourites-v1", JSON.stringify(favs));
  const history: CookingHistoryEntry[] = [
    { id: "h1", recipeId: "suya-skewers", completedAt: 1_700_000_000_000, totalMinutes: 30, rating: 4 },
    { id: "h2", recipeId: "butter-chicken-skillet", completedAt: 1_700_000_100_000, totalMinutes: 40 },
    { id: "h3", recipeId: "waakye-breakfast", completedAt: 1_700_000_200_000, totalMinutes: 50 },
  ];
  local.setItem("wcic-cooking-history-v1", JSON.stringify(history));
  const favRaw = local.getItem("wcic-favourites-v1");
  const histRaw = local.getItem("wcic-cooking-history-v1");

  assert(JSON.stringify(loadFavourites()) === JSON.stringify(favs), "favourites with hidden ids load unchanged");
  assert(JSON.stringify(loadCookingHistory()) === JSON.stringify(history), "history with hidden ids loads unchanged");
  assert(local.getItem("wcic-favourites-v1") === favRaw, "favourites storage not rewritten");
  assert(local.getItem("wcic-cooking-history-v1") === histRaw, "history storage not rewritten");

  for (const id of [...favs, ...history.map((h) => h.recipeId)]) {
    const card = findRecipeById(id);
    assert(card !== null && typeof card.title === "string", `${id} still resolves to a card (title "${card?.title}")`);
  }
  assert(cuisineForRecipeId("suya-skewers") === "Nigerian" && cuisineForRecipeId("waakye-breakfast") === "Ghanaian",
    "cuisine stats still count cooks of hidden recipes");
  for (const id of ["tiramisu-cups", "egusi-soup-bowl", "suya-skewers", "waakye-breakfast"]) {
    const d = getRecipeDetail(id);
    assert(d !== null && d.status === "incomplete", `${id} direct link resolves to the unavailable state, not a crash`);
  }
  uninstallWindow();
}

console.log("");
if (failed > 0) {
  console.error(`Hidden recipe tests failed: ${failed} failed, ${passed} passed.`);
  process.exit(1);
}
console.log(`Hidden recipe tests passed: ${passed} passed.`);
