/**
 * Authoring checks for Yam Pottage (Asaro) + Beans and Ripe Plantain.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/new-yam-beans-recipes-test.ts
 */

import {
  exploreCatalog,
  filterExploreCatalog,
  listedExploreCatalog,
} from "../src/data/mock-explore";
import { mealsFromPantry, type PantryIngredient } from "../src/data/mock-kitchen";
import { plannerCatalog } from "../src/data/mock-planner";
import {
  getRecipeDetail,
  isDiscoverableRecipe,
  isRecipeAvailable,
  isRecipeHidden,
} from "../src/data/mock-recipe-details";
import type { PantryLike } from "../src/lib/ingredient-matching";
import { matchRecipeIdToPantry } from "../src/lib/pantry-match";
import { findRecipeById } from "../src/lib/recipe-catalog";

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

const NEW_IDS = ["nigerian-yam-pottage", "beans-ripe-plantain"] as const;
const GENERATED_STEP =
  "Heat your pan or oven and cook the aromatics until fragrant.";

const IMG =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=200&q=60";

function pantryItem(
  id: string,
  name: string,
  quantity: string,
  category: PantryIngredient["category"] = "Grains and staples",
): PantryIngredient {
  return { id, name, quantity, category, image: IMG, imageAlt: name };
}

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
  assert(detail?.status === "complete", `${id} status is complete`);
  assert(isRecipeAvailable(id) && !isRecipeHidden(id), `${id} available`);
  assert(
    detail !== null && !detail.steps.includes(GENERATED_STEP),
    `${id} steps are hand-written`,
  );
  assert((detail?.steps.length ?? 0) >= 4, `${id} has enough steps`);
  assert(findRecipeById(id)?.id === id, `${id} resolves in catalog`);
}

console.log("\n2. Yam pottage content");
{
  const d = getRecipeDetail("nigerian-yam-pottage")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const need of ["yam", "palm oil", "onion", "pepper", "salt"]) {
    assert(
      names.some((n) => n.includes(need.split(" ")[0]!) || n === need),
      `yam pottage includes ${need}`,
    );
  }
  assert(
    names.some((n) => n.includes("water") || n.includes("stock")),
    "yam pottage includes water or stock",
  );
  assert(
    names.some((n) => n.includes("optional") && n.includes("fish")),
    "smoked fish marked optional",
  );
  assert(
    names.some((n) => n.includes("optional") && n.includes("leaf")),
    "leafy greens marked optional",
  );
  assert(
    d.steps.some((s) => /tender|fork|soft/i.test(s)),
    "explains cooking yam until tender",
  );
  assert(
    d.steps.some((s) => /porridge|mound|mash|thick/i.test(s)),
    "explains porridge consistency",
  );
  assert(d.prepMinutes >= 10 && d.cookMinutes >= 25, "realistic times");
  assert(d.baseServings >= 2 && d.equipment.length >= 3, "servings + equipment");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "yam pairings only link complete recipes",
  );
}

console.log("\n3. Beans and plantain content");
{
  const d = getRecipeDetail("beans-ripe-plantain")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const need of ["beans", "plantain", "onion", "pepper", "salt"]) {
    assert(
      names.some((n) => n.includes(need)),
      `beans plate includes ${need}`,
    );
  }
  assert(
    d.steps.some((s) => /simmer|soft|boil/i.test(s) && /bean/i.test(s)),
    "explains cooking beans until tender",
  );
  assert(
    d.steps.some((s) => /fry/i.test(s) && /plantain/i.test(s)),
    "plantain method is frying",
  );
  assert(
    d.steps.some((s) => /not boil|do not boil|fried — not boiled|fry only/i.test(s)) ||
      /fried ripe plantain/i.test(d.description),
    "makes clear plantain is fried, not boiled/steamed",
  );
  assert(
    !/\bsteam(?:ed|ing)?\b(?!.*\bnot\b)/i.test(
      d.steps.filter((s) => !/do not|not boil|not steamed|fry only/i.test(s)).join(" "),
    ),
    "does not instruct steaming the plantain",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "beans pairings only link complete recipes",
  );
}

console.log("\n4. Discovery");
{
  const nigerian = filterExploreCatalog("", "Nigerian", null).map((r) => r.id);
  assert(nigerian.includes("nigerian-yam-pottage"), "Nigerian filter includes yam pottage");
  assert(nigerian.includes("beans-ripe-plantain"), "Nigerian filter includes beans");
  assert(
    filterExploreCatalog("yam", null, null).some((r) => r.id === "nigerian-yam-pottage"),
    "search yam finds pottage",
  );
  assert(
    filterExploreCatalog("plantain", null, null).some(
      (r) => r.id === "beans-ripe-plantain",
    ),
    "search plantain finds beans plate",
  );
  assert(
    plannerCatalog().some((r) => r.id === "nigerian-yam-pottage"),
    "planner includes yam pottage",
  );
  assert(
    plannerCatalog().some((r) => r.id === "beans-ripe-plantain"),
    "planner includes beans plate",
  );
}

console.log("\n5. Pantry matching");
{
  const yamPantry: PantryLike[] = [
    { name: "Yam", quantity: "1 kg" },
    { name: "Palm oil", quantity: "100 ml" },
    { name: "Onion", quantity: "2" },
    { name: "Pepper", quantity: "3" },
    { name: "Salt", quantity: "1 tsp" },
  ];
  const yamMatch = matchRecipeIdToPantry("nigerian-yam-pottage", yamPantry);
  assert(yamMatch.matchCount >= 4, "yam matches core pantry", String(yamMatch.matchCount));

  const beansItems: PantryIngredient[] = [
    pantryItem("1", "Beans", "500 g", "Grains and staples"),
    pantryItem("2", "Ripe plantain", "4", "Fruits"),
    pantryItem("3", "Onion", "2", "Vegetables"),
    pantryItem("4", "Pepper", "3", "Vegetables"),
    pantryItem("5", "Palm oil", "100 ml", "Spices and seasonings"),
    pantryItem("6", "Salt", "1 tsp", "Spices and seasonings"),
  ];
  const beansMatch = matchRecipeIdToPantry("beans-ripe-plantain", beansItems);
  assert(
    beansMatch.available.map((a) => a.toLowerCase()).some((a) => a.includes("bean")),
    "beans marked available",
  );
  assert(
    beansMatch.available.map((a) => a.toLowerCase()).some((a) => a.includes("plantain")),
    "plantain marked available",
  );
  const suggestions = mealsFromPantry(beansItems, 8);
  assert(
    suggestions.some((s) => NEW_IDS.includes(s.recipe.id as (typeof NEW_IDS)[number])) ||
      suggestions.some((s) => s.recipe.id === "nigerian-tomato-stew"),
    "kitchen can suggest overlapping Nigerian staples",
  );
}

console.log(`\nnew-yam-beans-recipes-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
