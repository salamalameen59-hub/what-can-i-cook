/**
 * Home Recommended pantry honesty — no 0% fillers.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/home-recommended-test.ts
 */

import {
  buildHomeRecommendations,
  isHomePantryRecommendation,
} from "../src/lib/preference-matching";
import {
  kitchenMealSuggestions,
  mealsFromPantry,
  type PantryIngredient,
} from "../src/data/mock-kitchen";
import {
  assessPantryRecommendation,
  matchRecipeIdToPantry,
  stillNeedIngredients,
} from "../src/lib/pantry-match";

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

function pantryItem(name: string, quantity = "1"): PantryIngredient {
  return {
    id: `t-${name.toLowerCase().replace(/\s+/g, "-")}`,
    name,
    quantity,
    category: "Vegetables",
    image: "",
    imageAlt: "",
  };
}

const emptyPrefs = {
  foodPreferences: [] as string[],
  favouriteCuisines: [] as never[],
  dietaryPreferences: [] as string[],
  experienceLevel: "Home cook" as const,
};

console.log("\n1. Empty pantry — no fake Recommended");
{
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry: [],
    recommended: 4,
    somethingNew: 3,
  });
  assert(home.pantryEmpty === true, "pantryEmpty");
  assert(home.recommended.length === 0, "Recommended empty (no fillers)");
  assert(home.bestPantryPercent === 0, "bestPantryPercent is 0");
  assert(home.somethingNew.length > 0, "Something new discovery still filled");
  assert(home.discovery?.recipe != null, "Daily discovery still present");
}

console.log("\n2. Non-empty pantry with zero overlaps — honest empty Recommended");
{
  const pantry = [
    pantryItem("Dragon fruit"),
    pantryItem("Quinoa flour"),
    pantryItem("Wasabi powder"),
  ];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
    somethingNew: 3,
  });
  assert(home.pantryEmpty === false, "pantry not empty");
  assert(home.recommended.length === 0, "Recommended not padded with 0%");
  assert(home.bestPantryPercent === 0, "best % is 0");
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "every recommended row would be a genuine match (vacuous)",
  );
  assert(home.somethingNew.length > 0, "discovery rail Something new kept");
  assert(home.discovery?.recipe != null, "discovery hero kept");
}

console.log("\n3. Weak pantry matches (single-ingredient hits)");
{
  const pantry = [pantryItem("Garri", "500 g")];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(
    home.recommended.length === 0,
    "weak overlaps are not presented as Recommended",
  );
  assert(home.closest.length > 0, "weak overlaps move to closest ideas");
  assert(
    home.closest.every((r) => (r.pantry?.matchCount ?? 0) >= 1),
    "closest rows are real overlaps (no zero-hit rows)",
  );
  assert(
    home.closest.every((r) => !isHomePantryRecommendation(r)),
    "closest rows are not strong matches",
  );
  assert(home.closest.length <= 4, "closest does not exceed requested limit");
  assert(home.bestPantryPercent === 0, "bestPantryPercent reflects empty Recommended");
}

console.log("\n4. Genuine multi-ingredient matches");
{
  const pantry = [
    pantryItem("Rice"),
    pantryItem("Eggs", "6"),
    pantryItem("Tomatoes"),
  ];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(home.recommended.length > 0, "genuine matches returned");
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "all Recommended are genuine pantry matches",
  );
  assert(
    home.recommended.some((r) => (r.pantry?.matchCount ?? 0) >= 2),
    "at least one strong (≥2) pantry match when available",
  );
  const percents = home.recommended.map((r) => r.pantry!.percent ?? 0);
  assert(
    percents.every((p, i) => i === 0 || percents[i - 1]! >= p),
    `sorted by pantry % desc (${percents.join(", ")})`,
  );
  assert(
    (home.bestPantryPercent ?? 0) >= 30,
    `best % meaningful (got ${home.bestPantryPercent})`,
  );
  assert(
    !home.recommended.some((r) => (r.pantry?.percent ?? 0) === 0),
    "no 0% recipes in Recommended",
  );
}

console.log("\n5. Prefs-only (no pantry arg) still fills Recommended");
{
  const home = buildHomeRecommendations(emptyPrefs, { recommended: 4 });
  assert(home.bestPantryPercent === null, "bestPantryPercent null without pantry");
  assert(home.recommended.length === 4, "prefs-only still fills slots");
  assert(home.pantryEmpty === false, "pantryEmpty false when pantry omitted");
}

console.log("\n6. Tester pantry: egg, plantain, onion, pepper");
{
  const pantry = ["egg", "plantain", "onion", "pepper"].map((n) => pantryItem(n));
  const beans = matchRecipeIdToPantry("beans-ripe-plantain", pantry);
  assert(beans.percent === 30, `beans-ripe-plantain raw match ~30% (got ${beans.percent})`);
  assert(beans.missing.includes("Beans"), "Beans is missing");
  assert(
    !beans.available.some((n) => /egg/i.test(n)),
    "egg is not used by beans-ripe-plantain",
  );
  const beansAssess = assessPantryRecommendation(
    { id: "beans-ripe-plantain", title: "Nigerian beans and ripe plantain" },
    beans,
  );
  assert(!beansAssess.strong, "beans-ripe-plantain is not a strong match");
  assert(
    beansAssess.keyMissing.includes("Beans"),
    "Beans flagged as a key missing ingredient",
    beansAssess.keyMissing.join(", "),
  );
  const beansNeed = stillNeedIngredients(beans);
  assert(beansNeed.includes("Beans"), "card Still need lists Beans");
  assert(
    !beansNeed.some((n) => /salt|water|stock cube|oil|optional/i.test(n)),
    "Still need omits staples and optional lines",
    beansNeed.join(", "),
  );

  const home = buildHomeRecommendations(emptyPrefs, { pantry, recommended: 10 });
  const homeIds = home.recommended.map((r) => r.recipe.id);
  assert(
    !homeIds.includes("beans-ripe-plantain"),
    "beans-ripe-plantain not in Home Recommended",
    homeIds.join(", "),
  );
  assert(
    homeIds.includes("shakshuka-skillet"),
    "shakshuka-skillet stays in Home Recommended",
    homeIds.join(", "),
  );
  const shak = home.recommended.find((r) => r.recipe.id === "shakshuka-skillet");
  assert(
    (shak?.pantry?.percent ?? 0) >= 50 &&
      (shak?.pantry?.available ?? []).some((n) => /egg/i.test(n)),
    "shakshuka ~50% with egg used",
  );
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "every Home Recommended row passes the shared strong rule",
  );

  const kitchen = kitchenMealSuggestions(pantry, 10);
  const strongIds = kitchen.strong.map((m) => m.recipe.title);
  assert(
    !kitchen.strong.some(
      (m) =>
        m.recipe.id === "beans-ripe-plantain" ||
        /beans and ripe plantain/i.test(m.recipe.title),
    ),
    "beans-ripe-plantain not in Kitchen strong",
    strongIds.join(", "),
  );
  assert(
    kitchen.strong.some((m) => /shakshuka/i.test(m.recipe.title)),
    "shakshuka stays in Kitchen strong",
    strongIds.join(", "),
  );
  assert(
    mealsFromPantry(pantry, 10).length === kitchen.strong.length,
    "mealsFromPantry agrees with Kitchen strong",
  );
}

console.log(`\nHome Recommended tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
