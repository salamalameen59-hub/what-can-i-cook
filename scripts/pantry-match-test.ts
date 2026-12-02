/**
 * Automated Home ↔ My Kitchen pantry match tests (Repair 6).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/pantry-match-test.ts
 *
 * In-memory localStorage mock — not a browser UI inspection.
 */

import {
  materializeSeedPantry,
  mealsFromPantry,
  type PantryIngredient,
} from "../src/data/mock-kitchen";
import { mockRecipes } from "../src/data/mock-recipes";
import { getRecipeDetail } from "../src/data/mock-recipe-details";
import {
  compareQuantities,
  formatPantryMatchLabel,
  ingredientNamesMatch,
  matchIngredientToPantry,
  matchRecipeToPantry,
  normalizeIngredientName,
  pantryAvailabilitySummary,
  parseQuantity,
} from "../src/lib/ingredient-matching";
import { loadPantry, savePantry } from "../src/lib/kitchen-storage";
import {
  formatPantryCountLine,
  matchRecipeIdToPantry,
} from "../src/lib/pantry-match";
import { buildHomeRecommendations } from "../src/lib/preference-matching";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  PROFILE_STORAGE_KEY,
} from "../src/lib/profile-storage";
import { KITCHEN_STORAGE_KEY } from "../src/data/mock-kitchen";

type StoreMap = Map<string, string>;

class MemoryStorage {
  store: StoreMap;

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

function installWindow(store: StoreMap) {
  const local = new MemoryStorage(store);
  const session = new MemoryStorage();
  (globalThis as { window?: unknown }).window = {
    localStorage: local,
    sessionStorage: session,
  };
  return local;
}

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function pantryItem(
  partial: Partial<PantryIngredient> & Pick<PantryIngredient, "id" | "name">,
): PantryIngredient {
  return {
    quantity: "1",
    category: "Vegetables",
    image: "",
    imageAlt: "",
    ...partial,
  };
}

const emptyPrefs = {
  foodPreferences: [] as string[],
  favouriteCuisines: [] as never[],
  dietaryPreferences: [] as string[],
  experienceLevel: "Home cook" as const,
};

console.log("\n1. Name normalisation + variants");
{
  assert(
    normalizeIngredientName("Tomatoes") === "tomato",
    "Tomatoes → tomato",
  );
  assert(
    normalizeIngredientName("Bell peppers") === "pepper",
    "Bell peppers → pepper",
  );
  assert(
    normalizeIngredientName("Chicken thighs") === "chicken",
    "Chicken thighs → chicken",
  );
  assert(
    ingredientNamesMatch("eggs", "Eggs"),
    "eggs ↔ Eggs (case)",
  );
  assert(
    ingredientNamesMatch("peppers", "Bell peppers"),
    "peppers ↔ Bell peppers",
  );
  assert(
    ingredientNamesMatch("salmon fillets", "Salmon"),
    "salmon fillets ↔ Salmon",
  );
  assert(
    ingredientNamesMatch("chili oil", "Chilli oil"),
    "chili ↔ chilli oil",
  );
  assert(
    !ingredientNamesMatch("oil", "chili oil"),
    "short 'oil' does not false-match chili oil via containment alone",
  );
  // "oil" normalises to "oil"; "chili oil" → "chili oil"; shorter "oil" length 3 < 4 so no containment
  assert(
    ingredientNamesMatch("Garlic", "garlic"),
    "Garlic ↔ garlic",
  );
  assert(
    ingredientNamesMatch("gari", "garri"),
    "gari ↔ garri",
  );
  assert(
    ingredientNamesMatch("potato", "potatoes"),
    "potato ↔ potatoes",
  );
  assert(
    !ingredientNamesMatch("beans", "red bean paste"),
    "beans does not match red bean paste",
  );
  assert(
    !ingredientNamesMatch("rice", "rice batter"),
    "rice does not match rice batter",
  );
}

console.log("\n2. Empty / full / partial / none pantry");
{
  const noodles = mockRecipes.find((r) => r.id === "garlic-chili-noodles")!;
  // ingredients: noodles, garlic, chili oil, soy sauce

  const empty = matchRecipeToPantry(noodles.ingredients, []);
  assert(empty.emptyPantry === true, "empty pantry flagged");
  assert(empty.percent === 0, "empty pantry → 0% (not invent 100%)");
  assert(empty.matchCount === 0, "empty → no available");
  assert(
    empty.missing.length === noodles.ingredients.length,
    "empty → all missing",
  );
  assert(
    /Add pantry items/i.test(empty.matchLabel),
    "empty pantry graceful label",
    empty.matchLabel,
  );

  const fullPantry = [
    pantryItem({ id: "1", name: "Noodles", quantity: "200 g" }),
    pantryItem({ id: "2", name: "Garlic", quantity: "1 head" }),
    pantryItem({ id: "3", name: "Chili oil", quantity: "½ jar" }),
    pantryItem({ id: "4", name: "Soy sauce", quantity: "1 bottle" }),
  ];
  const full = matchRecipeToPantry(noodles.ingredients, fullPantry);
  assert(full.percent === 100, "full pantry → 100%");
  assert(full.missing.length === 0, "full → no missing");
  assert(full.available.length === 4, "full → 4 available");
  assert(/100% pantry match/i.test(full.matchLabel), "full label honest");

  const partialPantry = [
    pantryItem({ id: "1", name: "Garlic" }),
    pantryItem({ id: "2", name: "Soy sauce" }),
  ];
  const partial = matchRecipeToPantry(noodles.ingredients, partialPantry);
  assert(partial.percent === 50, `partial → 50% (got ${partial.percent})`);
  assert(partial.matchCount === 2, "partial → 2 available");
  assert(partial.missing.length === 2, "partial → 2 missing");
  assert(
    /50% pantry match/i.test(partial.matchLabel),
    "partial label has %",
    partial.matchLabel,
  );

  const nonePantry = [
    pantryItem({ id: "1", name: "Avocado" }),
    pantryItem({ id: "2", name: "Lime" }),
  ];
  const none = matchRecipeToPantry(noodles.ingredients, nonePantry);
  assert(none.percent === 0, "none overlap → 0%");
  assert(none.matchCount === 0, "none → 0 available");
  assert(/0% pantry match/i.test(none.matchLabel), "none label");
}

console.log("\n3. Incomplete data — never invent full-available");
{
  const incomplete = matchRecipeToPantry([], [
    pantryItem({ id: "1", name: "Garlic" }),
  ]);
  assert(incomplete.incomplete === true, "empty ingredient list incomplete");
  assert(incomplete.percent === null, "incomplete → percent null (not 100%)");
  assert(
    /Ingredients unknown/i.test(incomplete.matchLabel),
    "incomplete honest label",
  );
  assert(
    formatPantryMatchLabel({
      matchCount: 0,
      total: 0,
      percent: null,
      emptyPantry: false,
      incomplete: true,
    }) !== "Ready with what you have",
    "no static ready invent on incomplete",
  );
}

console.log("\n4. Quantity checks where reliable");
{
  const ok = compareQuantities("4", { amount: 2, unit: "" });
  assert(ok.status === "sufficient", "count 4 ≥ 2 sufficient");

  const low = compareQuantities("1", { amount: 3, unit: "" });
  assert(low.status === "insufficient", "count 1 < 3 insufficient");

  const grams = compareQuantities("500 g", { amount: 200, unit: "g" });
  assert(grams.status === "sufficient", "500g ≥ 200g");

  const jar = compareQuantities("½ jar", { amount: 2, unit: "tbsp" });
  assert(jar.status === "unknown", "jar vs tbsp → unknown (not false claim)");

  const bottle = compareQuantities("1 bottle", { amount: 2, unit: "tbsp" });
  assert(bottle.status === "unknown", "bottle vs tbsp → unknown");

  const parsed = parseQuantity("½ jar");
  assert(parsed?.amount === 0.5 && parsed.unit === "jar", "parse ½ jar");

  const hit = matchIngredientToPantry(
    "Eggs",
    [pantryItem({ id: "1", name: "Eggs", quantity: "6" })],
    { amount: 2, unit: "" },
  );
  assert(hit.available && hit.qty === "sufficient", "eggs qty sufficient");

  const short = matchIngredientToPantry(
    "Eggs",
    [pantryItem({ id: "1", name: "Eggs", quantity: "1" })],
    { amount: 4, unit: "" },
  );
  assert(
    short.available && short.qty === "insufficient",
    "name available but qty insufficient still flagged",
  );
}

console.log("\n5. Home rails prioritise pantry match (no static invent)");
{
  const store = new Map<string, string>();
  installWindow(store);
  store.set(PROFILE_STORAGE_KEY, JSON.stringify(PROFILE_SEED));

  const rich: PantryIngredient[] = [
    pantryItem({ id: "1", name: "Garlic" }),
    pantryItem({ id: "2", name: "Chili oil" }),
    pantryItem({ id: "3", name: "Soy sauce" }),
    pantryItem({ id: "4", name: "Noodles", quantity: "400 g" }),
    pantryItem({ id: "5", name: "Rice" }),
    pantryItem({ id: "6", name: "Eggs", quantity: "6" }),
    pantryItem({ id: "7", name: "Scallions" }),
  ];

  const withPantry = buildHomeRecommendations(emptyPrefs, {
    recommended: 4,
    somethingNew: 3,
    pantry: rich,
  });
  assert(
    withPantry.recommended.every((r) => r.pantry != null),
    "recommended rows carry pantry match",
  );
  assert(
    withPantry.recommended.every(
      (r) =>
        r.pantry != null &&
        !/Matches your preferences|Based on your likes|2 pantry staples left/i.test(
          r.pantry.matchLabel,
        ),
    ),
    "Home does not invent static catalog matchLabel as pantry claim",
  );

  // Top recommended should have highest pantry % among rails
  const percents = withPantry.recommended.map((r) => r.pantry!.percent ?? 0);
  assert(
    percents.every((p, i) => i === 0 || percents[i - 1]! >= p),
    `recommended sorted by pantry % desc (${percents.join(", ")})`,
  );

  const emptyHome = buildHomeRecommendations(emptyPrefs, {
    pantry: [],
  });
  assert(
    emptyHome.recommended.length === 0,
    "empty pantry Home Recommended is empty (no 0% fillers)",
  );
  assert(emptyHome.pantryEmpty === true, "empty pantry flagged on Home result");
  assert(
    emptyHome.somethingNew.length > 0 && emptyHome.discovery?.recipe != null,
    "discovery rails remain when Recommended is empty",
  );

  // Dietary reason stays separate from pantry label
  const dietaryHome = buildHomeRecommendations(
    {
      ...emptyPrefs,
      dietaryPreferences: ["Vegetarian"],
    },
    { pantry: rich },
  );
  assert(
    dietaryHome.recommended.every((r) =>
      /pantry match|Add pantry|Ingredients unknown/i.test(
        r.pantry?.matchLabel ?? "",
      ),
    ),
    "pantry matchLabel never becomes dietary claim",
  );
}

console.log("\n6. Add / remove pantry updates match %");
{
  const store = new Map<string, string>();
  installWindow(store);

  const recipe = mockRecipes.find((r) => r.id === "crispy-egg-rice")!;
  // Detail list (canonical): cooked rice, eggs, scallions, soy sauce, neutral oil (5)
  const detailTotal =
    getRecipeDetail(recipe.id)?.ingredients.length ?? recipe.ingredients.length;

  let pantry: PantryIngredient[] = [
    pantryItem({ id: "1", name: "Rice" }),
  ];
  savePantry(pantry);
  let loaded = loadPantry();
  let match = matchRecipeIdToPantry(recipe.id, loaded, recipe.ingredients);
  assert(match.total === detailTotal, `canonical total ${detailTotal}`);
  assert(
    match.percent === Math.round((1 / detailTotal) * 100),
    `after add rice → ${Math.round((1 / detailTotal) * 100)}% (got ${match.percent})`,
  );

  pantry = [
    ...pantry,
    pantryItem({ id: "2", name: "Eggs", quantity: "4" }),
    pantryItem({ id: "3", name: "Soy sauce" }),
  ];
  savePantry(pantry);
  loaded = loadPantry();
  match = matchRecipeIdToPantry(recipe.id, loaded, recipe.ingredients);
  assert(
    match.percent === Math.round((3 / detailTotal) * 100),
    `after add eggs+soy → ${Math.round((3 / detailTotal) * 100)}% (got ${match.percent})`,
  );

  pantry = pantry.filter((p) => p.id !== "2");
  savePantry(pantry);
  loaded = loadPantry();
  match = matchRecipeIdToPantry(recipe.id, loaded, recipe.ingredients);
  assert(
    match.percent === Math.round((2 / detailTotal) * 100),
    `after remove eggs → ${Math.round((2 / detailTotal) * 100)}% (got ${match.percent})`,
  );
  assert(
    match.missing.map((n) => n.toLowerCase()).includes("eggs") ||
      match.missing.map((n) => n.toLowerCase()).includes("egg"),
    "eggs listed missing after remove",
  );
}

console.log("\n7. Refresh preserves accuracy (storage round-trip)");
{
  const shared = new Map<string, string>();
  installWindow(shared);
  const seed = materializeSeedPantry();
  savePantry(seed);

  const before = buildHomeRecommendations(emptyPrefs, {
    pantry: loadPantry(),
  });
  const beforeIds = before.recommended.map((r) => r.recipe.id).join("|");
  const beforePct = before.recommended
    .map((r) => r.pantry?.percent)
    .join("|");

  // Simulate refresh: new window object, same underlying store Map
  installWindow(shared);
  const after = buildHomeRecommendations(emptyPrefs, {
    pantry: loadPantry(),
  });
  assert(
    after.recommended.map((r) => r.recipe.id).join("|") === beforeIds,
    "refresh keeps recommended order",
  );
  assert(
    after.recommended.map((r) => r.pantry?.percent).join("|") === beforePct,
    "refresh keeps match % accuracy",
  );
  assert(
    shared.has(KITCHEN_STORAGE_KEY),
    "pantry key wcic-kitchen-pantry-v1 preserved",
  );
}

console.log("\n8. mealsFromPantry reuses shared matcher");
{
  const pantry = [
    pantryItem({ id: "1", name: "Garlic" }),
    pantryItem({ id: "2", name: "Eggs" }),
    pantryItem({ id: "3", name: "Rice" }),
    pantryItem({ id: "4", name: "Soy sauce" }),
    pantryItem({ id: "5", name: "Tomato" }),
    pantryItem({ id: "6", name: "Pasta" }),
    pantryItem({ id: "7", name: "Cream" }),
    pantryItem({ id: "8", name: "Onion" }),
  ];
  const meals = mealsFromPantry(pantry, 4);
  assert(meals.length > 0, "mealsFromPantry returns rows");
  assert(
    meals.every((m) => typeof m.percent === "number" && m.available && m.missing),
    "mealsFromPantry exposes percent/available/missing",
  );
  assert(
    meals.every(
      (m) =>
        m.pantryMatch != null &&
        m.pantryMatch.matchCount === m.matchCount &&
        m.pantryMatch.total === m.total,
    ),
    "mealsFromPantry carries full shared pantryMatch",
  );
  assert(
    meals.every((m) => /pantry match/i.test(m.matchLabel)),
    "kitchen suggestions use shared pantry labels",
  );
  const rates = meals.map((m) => (m.percent ?? 0) / 100);
  assert(
    rates.every((r, i) => i === 0 || rates[i - 1]! >= r - 1e-9),
    "mealsFromPantry sorted by match ratio",
  );
}

console.log("\n10. Card / detail / history share the same counts");
{
  // Seed-like pantry that reproduces the QA mismatch case before this fix:
  // catalog short list → 3/4; detail long list → 3/6. Both must now use detail.
  const pantry = [
    pantryItem({ id: "1", name: "Garlic", quantity: "1 head" }),
    pantryItem({ id: "2", name: "Chili oil", quantity: "½ jar" }),
    pantryItem({ id: "3", name: "Soy sauce", quantity: "1 bottle" }),
  ];
  const id = "garlic-chili-noodles";
  const card = mockRecipes.find((r) => r.id === id)!;
  const detail = getRecipeDetail(id)!;
  assert(detail.ingredients.length > card.ingredients.length, "detail longer than card catalog");

  const viaId = matchRecipeIdToPantry(id, pantry, card.ingredients);
  const viaDetail = matchRecipeToPantry(detail.ingredients, pantry);
  const viaHome = buildHomeRecommendations(emptyPrefs, {
    recommended: 6,
    pantry,
  }).recommended.find((r) => r.recipe.id === id || r.recipe.id.startsWith(id));

  assert(viaId.total === detail.ingredients.length, "shared total = detail length");
  assert(viaId.matchCount === viaDetail.matchCount, "id matcher = detail matcher available");
  assert(viaId.missing.length === viaDetail.missing.length, "id matcher = detail matcher missing");
  assert(viaId.percent === viaDetail.percent, "id matcher = detail matcher %");
  assert(
    formatPantryCountLine(viaId) ===
      `${viaDetail.matchCount} in kitchen · ${viaDetail.missing.length} missing`,
    "detail count line uses shared numbers",
  );
  const summary = pantryAvailabilitySummary(viaId);
  assert(
    summary.availableText === `Available ${viaId.matchCount}` &&
      summary.missingText === `Missing ${viaId.missing.length}`,
    "card summary uses shared numbers",
  );
  assert(viaId.matchCount === 3 && viaId.missing.length === 3, "QA case: 3 available · 3 missing");
  assert(viaId.percent === 50, "QA case: 50% (not false 75% from short catalog)");

  if (viaHome?.pantry) {
    assert(
      viaHome.pantry.matchCount === viaId.matchCount &&
        viaHome.pantry.total === viaId.total &&
        viaHome.pantry.percent === viaId.percent,
      "Home rail match agrees with detail",
    );
  }

  // Partial / none / all for detail list
  const none = matchRecipeIdToPantry(id, [
    pantryItem({ id: "x", name: "Avocado" }),
  ]);
  assert(none.matchCount === 0 && none.percent === 0, "none available on detail list");

  const allPantry = [
    ...pantry,
    pantryItem({ id: "4", name: "Noodles", quantity: "200 g" }),
    pantryItem({ id: "5", name: "Scallions" }),
    pantryItem({ id: "6", name: "Sesame oil", quantity: "1 bottle" }),
  ];
  const all = matchRecipeIdToPantry(id, allPantry);
  assert(
    all.matchCount === all.total && all.percent === 100 && all.missing.length === 0,
    "full detail pantry → 100% without invent",
  );

  // Qty-aware still runs when units comparable; jars stay unknown (not false insufficient)
  const qtyRow = all.ingredients.find((i) => /garlic/i.test(i.name));
  assert(qtyRow?.available === true, "garlic name-available on full pantry");
  assert(
    qtyRow?.qty === "unknown" || qtyRow?.qty === "sufficient" || qtyRow?.qty === "insufficient",
    "qty reliability reported",
  );
}

console.log("\n9. Prefs load still works alongside pantry key");
{
  const store = new Map<string, string>();
  installWindow(store);
  const prefs = loadProfilePrefs();
  assert(prefs.displayName === PROFILE_SEED.displayName, "profile seed intact");
  savePantry([pantryItem({ id: "1", name: "Garlic" })]);
  assert(loadPantry().length === 1, "pantry save/load");
  assert(
    store.has(PROFILE_STORAGE_KEY) && store.has(KITCHEN_STORAGE_KEY),
    "both keys coexist",
  );
}

console.log(`\nPantry match tests: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
