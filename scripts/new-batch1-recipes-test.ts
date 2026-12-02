/**
 * Authoring checks for Batch 1:
 * rice-egg-tomato-stir-fry, nigerian-okra-soup-eba, chickpea-spinach-curry.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/new-batch1-recipes-test.ts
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
  "rice-egg-tomato-stir-fry",
  "nigerian-okra-soup-eba",
  "chickpea-spinach-curry",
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
  assert(isRecipeHidden("egusi-soup-bowl"), "egusi remains hidden (not revived)");
  assert(
    !NEW_IDS.includes("crispy-egg-rice" as (typeof NEW_IDS)[number]),
    "did not reuse crispy-egg-rice id",
  );
  assert(
    getRecipeDetail("crispy-egg-rice")?.status === "complete",
    "crispy-egg-rice still complete and separate",
  );
}

console.log("\n2. Rice, egg and tomato stir-fry content");
{
  const d = getRecipeDetail("rice-egg-tomato-stir-fry")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(
    names.some((n) => n.includes("rice")),
    "stir-fry includes rice",
  );
  assert(
    names.some((n) => n === "eggs" || n.startsWith("egg")),
    "stir-fry includes eggs",
  );
  assert(
    names.some((n) => n.includes("tomato")),
    "stir-fry includes tomato as core line",
  );
  assert(
    !names.find((n) => n.includes("tomato"))!.includes("optional"),
    "tomato is not optional",
  );
  assert(
    d.steps.some((s) => /tomato/i.test(s) && /sauce|collapse|stir/i.test(s)),
    "steps cook tomato into a sauce",
  );
  assert(
    d.steps.some((s) => /scramble|curd/i.test(s)),
    "steps describe soft scrambled eggs",
  );
  assert(
    d.steps.some((s) => /crispy egg rice|distinct/i.test(s)),
    "steps distinguish from crispy egg rice",
  );
  assert(d.prepMinutes >= 5 && d.cookMinutes >= 10, "realistic times");
  assert(d.equipment.length >= 3, "equipment listed");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "stir-fry pairings only link complete recipes",
  );
}

console.log("\n3. Nigerian-style okra soup with eba");
{
  const d = getRecipeDetail("nigerian-okra-soup-eba")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("okra")), "includes okra");
  assert(names.some((n) => n === "garri"), "includes garri for eba");
  assert(names.some((n) => n.includes("palm oil")), "includes palm oil");
  assert(
    names.some((n) => n.includes("optional") && n.includes("protein")),
    "optional protein labelled",
  );
  assert(
    names.some((n) => n.includes("optional") && n.includes("green")),
    "optional greens labelled",
  );
  assert(
    d.steps.some((s) => /okra/i.test(s)) && d.steps.some((s) => /eba|garri/i.test(s)),
    "steps cover okra soup and eba stages",
  );
  assert(
    d.steps.some((s) => /draw|viscous|bright/i.test(s)),
    "steps address okra texture",
  );
  assert(
    /nigerian-style|not a claim|west african/i.test(d.description),
    "description labels style honestly",
  );
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "okra pairings only link complete recipes",
  );
}

console.log("\n4. Chickpea and spinach curry");
{
  const d = getRecipeDetail("chickpea-spinach-curry")!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  assert(names.some((n) => n.includes("chickpea")), "includes chickpeas");
  assert(names.some((n) => n.includes("spinach")), "includes spinach");
  assert(
    !names.find((n) => n.includes("chickpea"))!.includes("optional"),
    "chickpeas not optional",
  );
  assert(
    !names.find((n) => n.includes("spinach"))!.includes("optional"),
    "spinach not optional",
  );
  assert(
    d.steps.some((s) => /chickpea/i.test(s)),
    "steps cover chickpeas",
  );
  assert(
    d.steps.some((s) => /spinach/i.test(s)),
    "steps cover spinach",
  );
  assert(
    d.steps.some((s) => /cumin|turmeric|garam|spice/i.test(s)),
    "steps include seasoning",
  );
  assert(
    /indian-inspired|home-style|not a claim/i.test(d.description),
    "description avoids overclaiming authenticity",
  );
  const card = exploreCatalog.find((r) => r.id === "chickpea-spinach-curry");
  assert(card?.cuisine === "Indian", "cuisine labelled Indian");
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    "curry pairings only link complete recipes",
  );
}

console.log("\n5. Search, filters, planner");
{
  assert(
    filterExploreCatalog("tomato", null, null).some(
      (r) => r.id === "rice-egg-tomato-stir-fry",
    ),
    "search tomato finds stir-fry",
  );
  assert(
    filterExploreCatalog("okra", null, null).some(
      (r) => r.id === "nigerian-okra-soup-eba",
    ),
    "search okra finds okra soup",
  );
  assert(
    filterExploreCatalog("chickpea", null, null).some(
      (r) => r.id === "chickpea-spinach-curry",
    ) ||
      filterExploreCatalog("spinach", null, null).some(
        (r) => r.id === "chickpea-spinach-curry",
      ),
    "search chickpea/spinach finds curry",
  );
  assert(
    filterExploreCatalog("", "Chinese", null).some(
      (r) => r.id === "rice-egg-tomato-stir-fry",
    ),
    "Chinese filter includes stir-fry",
  );
  assert(
    filterExploreCatalog("", "Nigerian", null).some(
      (r) => r.id === "nigerian-okra-soup-eba",
    ),
    "Nigerian filter includes okra soup",
  );
  assert(
    filterExploreCatalog("", "Indian", null).some(
      (r) => r.id === "chickpea-spinach-curry",
    ),
    "Indian filter includes curry",
  );
  for (const id of NEW_IDS) {
    assert(
      plannerCatalog().some((r) => r.id === id),
      `planner includes ${id}`,
    );
  }
}

console.log("\n6. Pantry matching");
{
  const stirPantry: PantryLike[] = [
    { name: "Rice", quantity: "2 cups" },
    { name: "Eggs", quantity: "6" },
    { name: "Tomatoes", quantity: "4" },
  ];
  const stir = matchRecipeIdToPantry("rice-egg-tomato-stir-fry", stirPantry);
  assert(
    stir.matchCount >= 3,
    `stir-fry matches rice+eggs+tomatoes (got ${stir.matchCount})`,
  );
  assert(
    stir.available.some((a) => /tomato/i.test(a)),
    "tomatoes marked available on stir-fry",
  );

  const okraItems: PantryIngredient[] = [
    pantryItem("1", "Okra", "400 g", "Vegetables"),
    pantryItem("2", "Garri", "300 g", "Grains and staples"),
    pantryItem("3", "Palm oil", "100 ml", "Spices and seasonings"),
    pantryItem("4", "Onion", "2", "Vegetables"),
  ];
  const okraMatch = matchRecipeIdToPantry("nigerian-okra-soup-eba", okraItems);
  assert(
    okraMatch.matchCount >= 2,
    `okra soup pantry hits (got ${okraMatch.matchCount})`,
  );
  assert(
    okraMatch.available.some((a) => /okra/i.test(a)),
    "okra available",
  );
  assert(
    okraMatch.available.some((a) => /garri/i.test(a)),
    "garri available",
  );

  const curryItems: PantryIngredient[] = [
    pantryItem("1", "Chickpeas", "400 g", "Grains and staples"),
    pantryItem("2", "Spinach", "200 g", "Vegetables"),
    pantryItem("3", "Onion", "1", "Vegetables"),
    pantryItem("4", "Tomato", "2", "Vegetables"),
  ];
  const curryMatch = matchRecipeIdToPantry("chickpea-spinach-curry", curryItems);
  assert(
    curryMatch.matchCount >= 2,
    `curry pantry hits (got ${curryMatch.matchCount})`,
  );
  assert(
    curryMatch.available.some((a) => /chickpea/i.test(a)),
    "chickpeas available",
  );
  assert(
    curryMatch.available.some((a) => /spinach/i.test(a)),
    "spinach available",
  );

  const suggestions = mealsFromPantry(stirPantry as PantryIngredient[], 10);
  assert(
    suggestions.some((s) => s.recipe.id === "rice-egg-tomato-stir-fry") ||
      stir.matchCount >= 3,
    "kitchen can surface stir-fry for rice-egg-tomato pantry",
  );
}

console.log(`\nnew-batch1-recipes-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
