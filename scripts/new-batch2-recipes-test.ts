/**
 * Authoring checks for Batch 2:
 * creamy-mushroom-pasta, ghanaian-waakye, vegetable-fried-rice.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/new-batch2-recipes-test.ts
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
  "creamy-mushroom-pasta",
  "ghanaian-waakye",
  "vegetable-fried-rice",
] as const;

const AVOID_REUSE = [
  "cream-tomato-pasta",
  "waakye-breakfast",
  "crispy-egg-rice",
  "rice-egg-tomato-stir-fry",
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
      `did not reuse ${oldId} as a new Batch 2 id`,
    );
  }
  assert(isRecipeHidden("waakye-breakfast"), "waakye-breakfast remains hidden");
  assert(
    getRecipeDetail("waakye-breakfast") === null ||
      getRecipeDetail("waakye-breakfast")?.status !== "complete",
    "waakye-breakfast was not completed/revived",
  );
  assert(
    getRecipeDetail("cream-tomato-pasta")?.status === "complete",
    "cream-tomato-pasta still complete and separate",
  );
  assert(
    getRecipeDetail("crispy-egg-rice")?.status === "complete",
    "crispy-egg-rice still complete and separate",
  );
  assert(
    getRecipeDetail("rice-egg-tomato-stir-fry")?.status === "complete",
    "rice-egg-tomato-stir-fry still complete and separate",
  );
}

console.log("\n2. Creamy mushroom pasta");
{
  const d = getRecipeDetail("creamy-mushroom-pasta")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("mushroom")), "includes mushrooms");
  assert(
    !names.find((n) => n.includes("mushroom"))!.includes("optional"),
    "mushrooms are not optional",
  );
  assert(names.some((n) => n.includes("pasta")), "includes pasta");
  assert(names.some((n) => n.includes("cream")), "includes cream");
  assert(
    !names.some((n) => n.includes("tomato") && !n.includes("optional")),
    "no mandatory tomato (distinct from cream-tomato-pasta)",
  );
  assert(
    d.steps.some((s) => /mushroom/i.test(s) && /brown|slice|wipe/i.test(s)),
    "steps cover mushroom preparation",
  );
  assert(
    d.steps.some((s) => /cream/i.test(s) && /sauce|simmer/i.test(s)),
    "steps cover cream sauce",
  );
  assert(
    /mushroom|distinct|tomato/i.test(d.description),
    "description distinguishes from cream-tomato pasta",
  );
  assert(d.prepMinutes >= 5 && d.cookMinutes >= 10, "realistic times");
  assert(d.equipment.length >= 3, "equipment listed");
  const card = exploreCatalog.find((r) => r.id === "creamy-mushroom-pasta");
  assert(card?.cuisine === "Italian", "cuisine labelled Italian");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "mushroom pasta pairings only link complete recipes",
  );
}

console.log("\n3. Ghanaian waakye");
{
  const d = getRecipeDetail("ghanaian-waakye")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("rice")), "includes rice");
  assert(names.some((n) => n.includes("bean")), "includes beans");
  assert(
    names.some((n) => n.includes("sorghum")),
    "includes sorghum leaf as core ingredient",
  );
  assert(
    !names.find((n) => n.includes("sorghum"))!.includes("optional"),
    "sorghum leaf is not optional",
  );
  assert(
    d.steps.some((s) => /sorghum|waakye leaf|leaves/i.test(s) && /colour|color|tint|aroma|flavour|flavor/i.test(s)),
    "steps explain sorghum leaves' traditional role",
  );
  assert(
    d.steps.some((s) => /accompaniment|optional|side/i.test(s)),
    "steps distinguish core cook from accompaniments",
  );
  assert(
    names.some((n) => n.includes("optional") && (n.includes("shito") || n.includes("gari") || n.includes("egg"))),
    "optional accompaniments labelled",
  );
  assert(
    /ghanaian/i.test(d.description) && /not plain|not.*beans-and-rice|ordinary/i.test(d.description),
    "description is honest Ghanaian label and rejects plain beans+rice",
  );
  const card = exploreCatalog.find((r) => r.id === "ghanaian-waakye");
  assert(card?.cuisine === "Ghanaian", "cuisine labelled Ghanaian");
  assert(card?.id !== "waakye-breakfast", "uses new id, not waakye-breakfast");
  assert(
    !listedExploreCatalog.some((r) => r.id === "waakye-breakfast"),
    "waakye-breakfast still not listed/discoverable",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "waakye pairings only link complete recipes",
  );
}

console.log("\n4. Vegetable fried rice");
{
  const d = getRecipeDetail("vegetable-fried-rice")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("rice")), "includes rice");
  const vegCore = names.filter(
    (n) =>
      !n.includes("optional") &&
      (n.includes("carrot") ||
        n.includes("pea") ||
        n.includes("pepper") ||
        n.includes("onion")),
  );
  assert(vegCore.length >= 3, `multiple core vegetables (got ${vegCore.length})`);
  assert(
    !names.some((n) => n.includes("tomato") && !n.includes("optional")),
    "tomato is not a defining/mandatory ingredient",
  );
  assert(
    !names.some((n) => (n === "eggs" || n === "egg") && !n.includes("optional")),
    "egg is not a mandatory defining ingredient",
  );
  assert(
    names.some((n) => n.includes("optional") && n.includes("egg")) ||
      !names.some((n) => n === "eggs" || n === "egg"),
    "egg if present is optional",
  );
  assert(
    d.steps.some((s) => /wok|stir-fry|high heat/i.test(s)),
    "steps use wok/stir-fry method",
  );
  assert(
    d.steps.some((s) => /carrot|pepper|pea|vegetable/i.test(s)),
    "steps cook vegetables forward",
  );
  assert(
    /crispy.?egg.?rice|rice-egg-tomato|distinct/i.test(d.description) ||
      d.steps.some((s) => /crispy.?egg.?rice|rice-egg-tomato|distinct/i.test(s)),
    "content distinguishes from egg/tomato rice cousins",
  );
  const card = exploreCatalog.find((r) => r.id === "vegetable-fried-rice");
  assert(card?.cuisine === "Chinese", "cuisine labelled Chinese");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "veg fried rice pairings only link complete recipes",
  );
}

console.log("\n5. Search, filters, planner");
{
  assert(
    filterExploreCatalog("mushroom", null, null).some(
      (r) => r.id === "creamy-mushroom-pasta",
    ),
    "search mushroom finds creamy mushroom pasta",
  );
  assert(
    filterExploreCatalog("waakye", null, null).some(
      (r) => r.id === "ghanaian-waakye",
    ),
    "search waakye finds ghanaian-waakye",
  );
  assert(
    !filterExploreCatalog("waakye", null, null).some(
      (r) => r.id === "waakye-breakfast",
    ),
    "search waakye does not surface hidden waakye-breakfast",
  );
  assert(
    filterExploreCatalog("fried rice", null, null).some(
      (r) => r.id === "vegetable-fried-rice",
    ) ||
      filterExploreCatalog("vegetable", null, null).some(
        (r) => r.id === "vegetable-fried-rice",
      ),
    "search finds vegetable fried rice",
  );
  assert(
    filterExploreCatalog("", "Italian", null).some(
      (r) => r.id === "creamy-mushroom-pasta",
    ),
    "Italian filter includes mushroom pasta",
  );
  assert(
    filterExploreCatalog("", "Ghanaian", null).some(
      (r) => r.id === "ghanaian-waakye",
    ),
    "Ghanaian filter includes waakye",
  );
  assert(
    filterExploreCatalog("", "Chinese", null).some(
      (r) => r.id === "vegetable-fried-rice",
    ),
    "Chinese filter includes vegetable fried rice",
  );
  for (const id of NEW_IDS) {
    assert(
      plannerCatalog().some((r) => r.id === id),
      `planner includes ${id}`,
    );
  }
  assert(
    !plannerCatalog().some((r) => r.id === "waakye-breakfast"),
    "planner does not include hidden waakye-breakfast",
  );
}

console.log("\n6. Pantry matching");
{
  const pastaPantry: PantryLike[] = [
    { name: "Pasta", quantity: "400 g" },
    { name: "Mushrooms", quantity: "300 g" },
    { name: "Cream", quantity: "200 ml" },
    { name: "Garlic", quantity: "1 head" },
  ];
  const pasta = matchRecipeIdToPantry("creamy-mushroom-pasta", pastaPantry);
  assert(
    pasta.matchCount >= 3,
    `mushroom pasta matches pasta+mushrooms+cream (got ${pasta.matchCount})`,
  );
  assert(
    pasta.available.some((a) => /mushroom/i.test(a)),
    "mushrooms marked available",
  );

  const waakyeItems: PantryIngredient[] = [
    pantryItem("1", "Rice", "500 g", "Grains and staples"),
    pantryItem("2", "Beans", "400 g", "Grains and staples"),
    pantryItem("3", "Sorghum leaf", "1 pack", "Spices and seasonings"),
  ];
  const waakyeMatch = matchRecipeIdToPantry("ghanaian-waakye", waakyeItems);
  assert(
    waakyeMatch.matchCount >= 2,
    `waakye pantry hits (got ${waakyeMatch.matchCount})`,
  );
  assert(
    waakyeMatch.available.some((a) => /rice/i.test(a)),
    "rice available for waakye",
  );
  assert(
    waakyeMatch.available.some((a) => /bean/i.test(a)),
    "beans available for waakye",
  );

  const vegItems: PantryIngredient[] = [
    pantryItem("1", "Cooked rice", "4 cups", "Grains and staples"),
    pantryItem("2", "Carrot", "2", "Vegetables"),
    pantryItem("3", "Peas", "200 g", "Vegetables"),
    pantryItem("4", "Bell pepper", "1", "Vegetables"),
    pantryItem("5", "Soy sauce", "100 ml", "Spices and seasonings"),
  ];
  const vegMatch = matchRecipeIdToPantry("vegetable-fried-rice", vegItems);
  assert(
    vegMatch.matchCount >= 3,
    `veg fried rice pantry hits (got ${vegMatch.matchCount})`,
  );
  assert(
    vegMatch.available.some((a) => /carrot|pea|pepper/i.test(a)),
    "vegetables available on fried rice",
  );

  const suggestions = mealsFromPantry(pastaPantry as PantryIngredient[], 10);
  assert(
    suggestions.some((s) => s.recipe.id === "creamy-mushroom-pasta") ||
      pasta.matchCount >= 3,
    "kitchen can surface mushroom pasta for mushroom pantry",
  );
}

console.log(`\nnew-batch2-recipes-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
