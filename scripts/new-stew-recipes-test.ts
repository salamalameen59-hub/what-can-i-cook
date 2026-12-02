/**
 * Authoring checks for Basic Nigerian Tomato Stew + Eba with Tomato Stew.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/new-stew-recipes-test.ts
 */

import {
  exploreCatalog,
  filterExploreCatalog,
  listedExploreCatalog,
} from "../src/data/mock-explore";
import { mealsFromPantry, type PantryIngredient } from "../src/data/mock-kitchen";
import { plannerCatalog, recipesForSlot } from "../src/data/mock-planner";
import {
  getRecipeDetail,
  isDiscoverableRecipe,
  isRecipeAvailable,
  isRecipeHidden,
} from "../src/data/mock-recipe-details";
import type { PantryLike } from "../src/lib/ingredient-matching";
import { matchRecipeIdToPantry } from "../src/lib/pantry-match";
import { buildHomeRecommendations } from "../src/lib/preference-matching";
import { findRecipeById } from "../src/lib/recipe-catalog";

const IMG =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=200&q=60";

function pantryItem(
  id: string,
  name: string,
  quantity: string,
  category: PantryIngredient["category"] = "Grains and staples",
): PantryIngredient {
  return {
    id,
    name,
    quantity,
    category,
    image: IMG,
    imageAlt: name,
  };
}

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail = "") {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const NEW_IDS = ["nigerian-tomato-stew", "eba-tomato-stew"] as const;
const GENERATED_STEP =
  "Heat your pan or oven and cook the aromatics until fragrant.";

const emptyPrefs = {
  foodPreferences: [] as string[],
  favouriteCuisines: [] as never[],
  dietaryPreferences: [] as string[],
  experienceLevel: "Home cook" as const,
};

console.log("\n1. Complete, discoverable, not hidden");
for (const id of NEW_IDS) {
  const card = exploreCatalog.find((r) => r.id === id);
  const detail = getRecipeDetail(id);
  assert(!!card, `${id} exists in exploreCatalog`);
  assert(card ? isDiscoverableRecipe(card) : false, `${id} card is discoverable`);
  assert(
    listedExploreCatalog.some((r) => r.id === id),
    `${id} is in listedExploreCatalog`,
  );
  assert(detail !== null, `${id} has detail`);
  assert(detail?.status === "complete", `${id} status is complete`);
  assert(isRecipeAvailable(id), `${id} isRecipeAvailable`);
  assert(!isRecipeHidden(id), `${id} is not hidden`);
  assert(
    detail !== null && !detail.steps.includes(GENERATED_STEP),
    `${id} steps are hand-written`,
  );
  assert((detail?.steps.length ?? 0) >= 5, `${id} has enough steps`);
  assert(findRecipeById(id)?.id === id, `${id} resolves in recipe catalog`);
}

console.log("\n2. Required content — tomato stew");
{
  const d = getRecipeDetail("nigerian-tomato-stew")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const need of [
    "tomatoes",
    "peppers",
    "onion",
    "neutral oil",
    "salt",
    "stock cube",
  ]) {
    assert(
      names.some((n) => n.includes(need.split(" ")[0]!) || n === need),
      `stew includes ${need}`,
      names.join(", "),
    );
  }
  assert(
    names.some((n) => n.includes("optional") && n.includes("protein")),
    "stew marks protein as optional",
  );
  assert(d.prepMinutes >= 10 && d.cookMinutes >= 25, "stew has realistic times");
  assert(d.baseServings >= 2, "stew has servings");
  assert(d.equipment.length >= 3, "stew lists equipment");
  assert(
    d.steps.some((s) => /oil rises|oil pools|oil rising/i.test(s)),
    "stew explains oil-rising consistency",
  );
  assert(
    d.steps.some((s) => /optional/i.test(s)),
    "stew steps mention optional protein",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "stew pairings only link complete recipes",
  );
}

console.log("\n3. Required content — eba with stew");
{
  const d = getRecipeDetail("eba-tomato-stew")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n === "garri"), "eba includes garri");
  assert(names.some((n) => n === "water"), "eba includes water");
  for (const need of ["tomatoes", "peppers", "onion", "neutral oil", "salt"]) {
    assert(
      names.some((n) => n.includes(need.split(" ")[0]!)),
      `eba stew list includes ${need}`,
    );
  }
  assert(d.prepMinutes >= 15 && d.cookMinutes >= 30, "eba has realistic times");
  assert(
    d.steps.some((s) => /garri/i.test(s)) &&
      d.steps.some((s) => /boil|boiling/i.test(s)),
    "eba steps cover garri with boiling water",
  );
  assert(
    d.steps.some((s) => /lump/i.test(s)) ||
      d.steps.some((s) => /smooth|mound|dough/i.test(s)),
    "eba steps describe consistency",
  );
  assert(
    d.steps.filter((s) => /stew/i.test(s)).length >= 2,
    "eba includes stew preparation stages",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "eba pairings only link complete recipes",
  );
}

console.log("\n4. Discovery surfaces");
{
  const home = buildHomeRecommendations(emptyPrefs);
  const homeIds = [
    home.discovery.recipe.id,
    ...home.recommended.map((r) => r.recipe.id),
    ...home.somethingNew.map((r) => r.recipe.id),
  ];
  // Pool includes explore recipes; at least searchable / catalogued
  const nigerianExplore = filterExploreCatalog("", "Nigerian", null).map(
    (r) => r.id,
  );
  assert(
    nigerianExplore.includes("nigerian-tomato-stew"),
    "Explore Nigerian filter includes tomato stew",
  );
  assert(
    nigerianExplore.includes("eba-tomato-stew"),
    "Explore Nigerian filter includes eba",
  );
  assert(
    filterExploreCatalog("garri", null, null).some(
      (r) => r.id === "eba-tomato-stew",
    ),
    "Explore search garri finds eba",
  );
  assert(
    filterExploreCatalog("stew", null, null).some(
      (r) => r.id === "nigerian-tomato-stew",
    ),
    "Explore search stew finds tomato stew",
  );
  assert(
    plannerCatalog().some((r) => r.id === "nigerian-tomato-stew"),
    "Planner catalog includes tomato stew",
  );
  assert(
    plannerCatalog().some((r) => r.id === "eba-tomato-stew"),
    "Planner catalog includes eba",
  );
  assert(
    recipesForSlot("dinner", "tomato").some(
      (r) => r.id === "nigerian-tomato-stew",
    ),
    "Planner dinner search finds tomato stew",
  );
  void homeIds;
}

console.log("\n5. Pantry matching (existing engine)");
{
  const stewPantry: PantryLike[] = [
    { name: "Tomatoes", quantity: "800 g" },
    { name: "Peppers", quantity: "3" },
    { name: "Onion", quantity: "2" },
    { name: "Oil", quantity: "200 ml" },
    { name: "Salt", quantity: "1 tsp" },
  ];
  const stewMatch = matchRecipeIdToPantry("nigerian-tomato-stew", stewPantry);
  assert(stewMatch.matchCount >= 4, "stew matches core pantry items", String(stewMatch.matchCount));
  assert(
    stewMatch.available.map((a) => a.toLowerCase()).some((a) => a.includes("tomato")),
    "stew marks tomatoes available",
  );

  const ebaPantryItems: PantryIngredient[] = [
    pantryItem("1", "Tomatoes", "800 g", "Vegetables"),
    pantryItem("2", "Peppers", "3", "Vegetables"),
    pantryItem("3", "Onion", "2", "Vegetables"),
    pantryItem("4", "Oil", "200 ml", "Spices and seasonings"),
    pantryItem("5", "Salt", "1 tsp", "Spices and seasonings"),
    pantryItem("6", "Garri", "500 g", "Grains and staples"),
  ];
  const ebaMatch = matchRecipeIdToPantry("eba-tomato-stew", ebaPantryItems);
  assert(
    ebaMatch.available.map((a) => a.toLowerCase()).some((a) => a.includes("garri")),
    "eba matches garri in pantry",
  );

  // Identity repair: gari and garri are equivalent spellings.
  const gariSpelling = matchRecipeIdToPantry("eba-tomato-stew", [
    { name: "Gari", quantity: "300 g" },
  ]);
  assert(
    gariSpelling.available
      .map((a) => a.toLowerCase())
      .some((a) => a.includes("garri")),
    "gari pantry matches recipe garri",
  );

  const suggestions = mealsFromPantry(ebaPantryItems, 8);
  assert(
    suggestions.some((s) => s.recipe.id === "eba-tomato-stew") ||
      suggestions.some((s) => s.recipe.id === "nigerian-tomato-stew"),
    "Kitchen suggestions can surface stew/eba with overlapping pantry",
  );
}

console.log(`\nnew-stew-recipes-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
