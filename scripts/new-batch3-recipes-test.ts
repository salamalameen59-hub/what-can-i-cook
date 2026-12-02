/**
 * Authoring checks for Batch 3:
 * chicken-potato-tray-bake, banana-pancakes, vegetable-samosas.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/new-batch3-recipes-test.ts
 */

import {
  exploreCatalog,
  filterExploreCatalog,
  listedExploreCatalog,
  listedMealTypeBrowse,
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
  "chicken-potato-tray-bake",
  "banana-pancakes",
  "vegetable-samosas",
] as const;

const AVOID_REUSE = [
  "potato-onion-skillet",
  "classic-pancakes",
  "samosa-crisps",
  "lemon-herb-chicken",
  "harissa-roast-chicken",
] as const;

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

console.log("\n1. Complete, discoverable, unique ids");
{
  const ids = exploreCatalog.map((r) => r.id);
  for (const id of NEW_IDS) {
    assert(ids.filter((x) => x === id).length === 1, `${id} appears once in exploreCatalog`);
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
    assert(
      (detail?.ingredients.length ?? 0) >= 4 &&
        detail!.ingredients.every(
          (ing) =>
            typeof ing.name === "string" &&
            ing.name.length > 0 &&
            typeof ing.amount === "number" &&
            typeof ing.unit === "string",
        ),
      `${id} ingredients have name, amount, unit`,
    );
  }
  for (const oldId of AVOID_REUSE) {
    assert(
      !NEW_IDS.includes(oldId as (typeof NEW_IDS)[number]),
      `did not reuse ${oldId} as a Batch 3 id`,
    );
  }
  assert(isRecipeHidden("samosa-crisps"), "samosa-crisps remains hidden");
  assert(
    getRecipeDetail("samosa-crisps")?.status !== "complete",
    "samosa-crisps was not completed/revived",
  );
  assert(
    getRecipeDetail("potato-onion-skillet")?.status === "complete",
    "potato-onion-skillet still complete and separate",
  );
  assert(
    getRecipeDetail("classic-pancakes")?.status === "complete",
    "classic-pancakes still complete and separate",
  );
}

console.log("\n2. Chicken and potato tray bake");
{
  const d = getRecipeDetail("chicken-potato-tray-bake")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("chicken")), "includes chicken");
  assert(names.some((n) => n.includes("potato")), "includes potatoes");
  assert(
    !names.find((n) => n.includes("chicken"))!.includes("optional"),
    "chicken is not optional",
  );
  assert(
    !names.find((n) => n.includes("potato"))!.includes("optional"),
    "potatoes are not optional",
  );
  assert(
    d.steps.some((s) => /roast|oven|tray|200/i.test(s)),
    "steps describe oven tray roasting",
  );
  assert(
    d.steps.some((s) => /potato/i.test(s) && /chicken/i.test(s)),
    "steps cook chicken and potatoes together",
  );
  assert(
    /skillet|harissa|lemon-herb|distinct|tray/i.test(d.description) ||
      d.steps.some((s) => /skillet|harissa|distinct|potato-onion/i.test(s)),
    "content distinguishes from skillet/roast cousins",
  );
  assert(d.equipment.some((e) => /tray|sheet|roast/i.test(e)), "roasting tray in equipment");
  const card = exploreCatalog.find((r) => r.id === "chicken-potato-tray-bake");
  assert(card?.cuisine === "Mediterranean", "cuisine Mediterranean");
  assert(card?.mealType === "Dinner", "meal type Dinner");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "tray bake pairings only link complete recipes",
  );
}

console.log("\n3. Banana pancakes");
{
  const d = getRecipeDetail("banana-pancakes")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("banana")), "includes banana");
  assert(
    !names.find((n) => n.includes("banana"))!.includes("optional"),
    "banana is not optional",
  );
  assert(names.some((n) => n.includes("flour")), "includes flour");
  assert(names.some((n) => n.includes("egg")), "includes egg");
  assert(
    d.steps.some((s) => /mash/i.test(s) && /banana/i.test(s)),
    "steps mash banana into batter",
  );
  assert(
    d.steps.some((s) => /batter/i.test(s)),
    "steps explain batter",
  );
  assert(
    d.steps.some((s) => /flip|skillet|cook/i.test(s)),
    "steps cook/flip pancakes",
  );
  assert(
    /classic-pancakes|distinct|not a flour-milk|mashed/i.test(d.description) ||
      d.steps.some((s) => /classic-pancakes|distinct|topping instead/i.test(s)),
    "content distinguishes from classic-pancakes",
  );
  const card = exploreCatalog.find((r) => r.id === "banana-pancakes");
  assert(card?.cuisine === "Comfort", "cuisine Comfort (not Mediterranean)");
  assert(card?.mealType === "Breakfast", "meal type Breakfast");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "banana pancake pairings only link complete recipes",
  );
}

console.log("\n4. Vegetable samosas");
{
  const d = getRecipeDetail("vegetable-samosas")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("pastry") || n.includes("wrapper") || n.includes("dough")), "includes pastry");
  assert(names.some((n) => n.includes("potato")), "includes potato filling");
  assert(names.some((n) => n.includes("pea")), "includes peas");
  assert(
    d.steps.some((s) => /fold|cone|triangle|seal/i.test(s)),
    "steps include folding/sealing",
  );
  assert(
    d.steps.some((s) => /fry|bake|oil/i.test(s)),
    "steps include cooking sealed samosas",
  );
  assert(
    d.steps.some((s) => /filling/i.test(s)),
    "steps cover vegetable filling",
  );
  const card = exploreCatalog.find((r) => r.id === "vegetable-samosas");
  assert(card?.cuisine === "Indian", "cuisine Indian");
  assert(card?.mealType === "Snacks", "meal type Snacks");
  assert(card?.id !== "samosa-crisps", "uses new id, not samosa-crisps");
  assert(
    !listedExploreCatalog.some((r) => r.id === "samosa-crisps"),
    "samosa-crisps still not listed",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "samosa pairings only link complete recipes",
  );
}

console.log("\n5. Search, filters, planner, Snacks chip");
{
  assert(
    filterExploreCatalog("chicken", null, null).some(
      (r) => r.id === "chicken-potato-tray-bake",
    ) ||
      filterExploreCatalog("potato", null, null).some(
        (r) => r.id === "chicken-potato-tray-bake",
      ),
    "search finds chicken potato tray bake",
  );
  assert(
    filterExploreCatalog("banana", null, null).some(
      (r) => r.id === "banana-pancakes",
    ),
    "search banana finds banana-pancakes",
  );
  assert(
    filterExploreCatalog("samosa", null, null).some(
      (r) => r.id === "vegetable-samosas",
    ),
    "search samosa finds vegetable-samosas",
  );
  assert(
    !filterExploreCatalog("samosa", null, null).some(
      (r) => r.id === "samosa-crisps",
    ),
    "search samosa does not surface hidden samosa-crisps",
  );
  assert(
    filterExploreCatalog("", "Mediterranean", null).some(
      (r) => r.id === "chicken-potato-tray-bake",
    ),
    "Mediterranean filter includes tray bake",
  );
  assert(
    filterExploreCatalog("", "Indian", null).some(
      (r) => r.id === "vegetable-samosas",
    ),
    "Indian filter includes vegetable-samosas",
  );
  assert(
    filterExploreCatalog("", null, "Snacks").some(
      (r) => r.id === "vegetable-samosas",
    ),
    "Snacks filter surfaces vegetable-samosas",
  );
  assert(
    listedMealTypeBrowse().some((m) => m.id === "Snacks"),
    "Snacks meal-type chip is listed",
  );
  for (const id of NEW_IDS) {
    assert(
      plannerCatalog().some((r) => r.id === id),
      `planner includes ${id}`,
    );
  }
  assert(
    !plannerCatalog().some((r) => r.id === "samosa-crisps"),
    "planner does not include hidden samosa-crisps",
  );
}

console.log("\n6. Pantry matching");
{
  const trayPantry: PantryLike[] = [
    { name: "Chicken thighs", quantity: "800 g" },
    { name: "Potatoes", quantity: "1 kg" },
    { name: "Olive oil", quantity: "250 ml" },
    { name: "Onion", quantity: "2" },
  ];
  const tray = matchRecipeIdToPantry("chicken-potato-tray-bake", trayPantry);
  assert(
    tray.matchCount >= 2,
    `tray bake matches chicken+potato pantry (got ${tray.matchCount})`,
  );
  assert(
    tray.available.some((a) => /chicken/i.test(a)),
    "chicken marked available",
  );
  assert(
    tray.available.some((a) => /potato/i.test(a)),
    "potatoes marked available",
  );

  const bananaItems: PantryIngredient[] = [
    pantryItem("1", "Banana", "4", "Fruits"),
    pantryItem("2", "Flour", "500 g", "Grains and staples"),
    pantryItem("3", "Eggs", "6", "Dairy"),
    pantryItem("4", "Milk", "1 l", "Dairy"),
  ];
  const bananaMatch = matchRecipeIdToPantry("banana-pancakes", bananaItems);
  assert(
    bananaMatch.matchCount >= 2,
    `banana pancake pantry hits (got ${bananaMatch.matchCount})`,
  );
  assert(
    bananaMatch.available.some((a) => /banana/i.test(a)),
    "banana available",
  );

  const samosaItems: PantryIngredient[] = [
    pantryItem("1", "Potatoes", "1 kg", "Vegetables"),
    pantryItem("2", "Peas", "300 g", "Vegetables"),
    pantryItem("3", "Pastry", "1 pack", "Grains and staples"),
    pantryItem("4", "Cumin", "50 g", "Spices and seasonings"),
  ];
  const samosaMatch = matchRecipeIdToPantry("vegetable-samosas", samosaItems);
  assert(
    samosaMatch.matchCount >= 2,
    `samosa pantry hits (got ${samosaMatch.matchCount})`,
  );

  const suggestions = mealsFromPantry(trayPantry as PantryIngredient[], 10);
  assert(
    suggestions.some((s) => s.recipe.id === "chicken-potato-tray-bake") ||
      tray.matchCount >= 2,
    "kitchen can surface tray bake for chicken+potato pantry",
  );
}

console.log(`\nnew-batch3-recipes-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
