/**
 * Authoring checks: French toast, classic pancakes, potato-onion skillet.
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

const NEW_IDS = [
  "classic-french-toast",
  "classic-pancakes",
  "potato-onion-skillet",
] as const;

const GENERATED_STEP =
  "Heat your pan or oven and cook the aromatics until fragrant.";

const IMG =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=200&q=60";

function pantryItem(
  id: string,
  name: string,
  quantity: string,
  category: PantryIngredient["category"],
): PantryIngredient {
  return { id, name, quantity, category, image: IMG, imageAlt: name };
}

console.log("\n1. Complete & discoverable");
for (const id of NEW_IDS) {
  const card = exploreCatalog.find((r) => r.id === id);
  const detail = getRecipeDetail(id);
  assert(!!card && isDiscoverableRecipe(card!), `${id} discoverable card`);
  assert(listedExploreCatalog.some((r) => r.id === id), `${id} listed`);
  assert(detail?.status === "complete", `${id} complete`);
  assert(isRecipeAvailable(id) && !isRecipeHidden(id), `${id} available`);
  assert(
    !!detail && !detail.steps.includes(GENERATED_STEP),
    `${id} hand-written steps`,
  );
  assert(findRecipeById(id)?.id === id, `${id} catalog resolve`);
  assert(
    !!detail &&
      detail.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    `${id} pairings complete-only`,
  );
}

console.log("\n2. French toast");
{
  const d = getRecipeDetail("classic-french-toast")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const n of ["bread", "egg", "milk", "cinnamon"]) {
    assert(names.some((x) => x.includes(n)), `french toast has ${n}`);
  }
  assert(
    names.filter((n) => n.includes("optional")).length >= 2,
    "optional toppings listed separately",
  );
  assert(d.steps.some((s) => /whisk|custard|egg/i.test(s)), "egg mixture step");
  assert(d.steps.some((s) => /dip|soak|coat/i.test(s)), "coat bread step");
  assert(d.steps.some((s) => /flip|golden/i.test(s)), "cook/flip step");
  assert(d.steps.some((s) => /optional topping/i.test(s)), "toppings after cooking");
  assert(d.prepMinutes >= 5 && d.cookMinutes >= 10, "realistic times");
}

console.log("\n3. Pancakes");
{
  const d = getRecipeDetail("classic-pancakes")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const n of ["flour", "milk", "egg", "baking powder", "sugar", "salt"]) {
    assert(names.some((x) => x.includes(n.split(" ")[0]!)), `pancakes have ${n}`);
  }
  assert(d.steps.some((s) => /lump|thick cream|batter/i.test(s)), "batter consistency");
  assert(d.steps.some((s) => /pan|skillet|butter|heat/i.test(s)), "pan preparation");
  assert(
    d.steps.some((s) => /bubble/i.test(s) && /flip/i.test(s)),
    "flip when bubbles set",
  );
}

console.log("\n4. Potato skillet");
{
  const d = getRecipeDetail("potato-onion-skillet")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  for (const n of ["potato", "onion", "oil", "salt", "pepper"]) {
    assert(names.some((x) => x.includes(n)), `skillet has ${n}`);
  }
  assert(
    d.steps.some((s) => /tender|brown|crust|crisp/i.test(s)),
    "tender + browned exterior",
  );
  assert(
    d.steps.some((s) => /refrigerat|food safety|2 hours|wash/i.test(s)),
    "food-safety guidance",
  );
}

console.log("\n5. Discovery & pantry");
{
  assert(
    filterExploreCatalog("french toast", null, null).some(
      (r) => r.id === "classic-french-toast",
    ),
    "search french toast",
  );
  assert(
    filterExploreCatalog("pancake", null, null).some(
      (r) => r.id === "classic-pancakes",
    ),
    "search pancake",
  );
  assert(
    filterExploreCatalog("potato", null, null).some(
      (r) => r.id === "potato-onion-skillet",
    ),
    "search potato",
  );
  assert(
    filterExploreCatalog("", null, "Breakfast").some((r) =>
      NEW_IDS.includes(r.id as (typeof NEW_IDS)[number]),
    ),
    "Breakfast meal type lists new breakfasts",
  );
  for (const id of NEW_IDS) {
    assert(plannerCatalog().some((r) => r.id === id), `planner has ${id}`);
  }

  const toastPantry: PantryLike[] = [
    { name: "Bread", quantity: "1 loaf" },
    { name: "Eggs", quantity: "6" },
    { name: "Milk", quantity: "1 l" },
  ];
  const toastMatch = matchRecipeIdToPantry("classic-french-toast", toastPantry);
  assert(toastMatch.matchCount >= 3, "french toast pantry match", String(toastMatch.matchCount));

  const pancakePantry: PantryLike[] = [
    { name: "Flour", quantity: "500 g" },
    { name: "Milk", quantity: "1 l" },
    { name: "Egg", quantity: "6" },
    { name: "Sugar", quantity: "200 g" },
  ];
  assert(
    matchRecipeIdToPantry("classic-pancakes", pancakePantry).matchCount >= 3,
    "pancakes pantry match",
  );

  const potatoItems: PantryIngredient[] = [
    pantryItem("1", "Potatoes", "6", "Vegetables"),
    pantryItem("2", "Onion", "3", "Vegetables"),
    pantryItem("3", "Oil", "200 ml", "Spices and seasonings"),
    pantryItem("4", "Salt", "1 tsp", "Spices and seasonings"),
  ];
  const potMatch = matchRecipeIdToPantry("potato-onion-skillet", potatoItems);
  assert(potMatch.matchCount >= 3, "potato skillet pantry match", String(potMatch.matchCount));
  assert(
    mealsFromPantry(potatoItems, 8).some(
      (s) => s.recipe.id === "potato-onion-skillet",
    ),
    "kitchen suggests potato skillet",
  );
}

console.log(
  `\nnew-breakfast-skillet-recipes-test: ${passed} passed, ${failed} failed`,
);
if (failed > 0) process.exit(1);
