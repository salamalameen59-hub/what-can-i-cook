/**
 * Home curated + external search relevance and tip honesty.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/search-relevance-test.ts
 */

import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import type { PantryIngredient } from "../src/data/mock-kitchen";
import {
  scoreExternalRecipeAgainstTokens,
  searchExternalRecipes,
  parseIngredientQuery,
} from "../src/lib/external-discovery";
import {
  catalogueSearchTipIngredients,
  emptyCuratedSearchTip,
  emptySearchToastTip,
  scoreCuratedRecipeForQuery,
  searchCuratedRecipesForHome,
} from "../src/lib/home-curated-search";
import { ingredientNamesMatch } from "../src/lib/ingredient-matching";
import { isExternalRecipeId } from "../src/lib/external-recipe-types";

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

function pantryItem(name: string): PantryIngredient {
  return {
    id: `p-${name}`,
    name,
    quantity: "1",
    category: "Vegetables",
    image: "https://images.unsplash.com/photo-1?auto=format&fit=crop&w=80&q=80",
    imageAlt: name,
  };
}

console.log("\n1. Multi-ingredient curated query prefers more ingredient hits");
{
  const hits = searchCuratedRecipesForHome("chickpea spinach");
  assert(hits.length > 0, "chickpea spinach returns curated hits");
  assert(
    hits[0]!.recipe.id === "chickpea-spinach-curry",
    `top hit is chickpea-spinach-curry (got ${hits[0]?.recipe.id})`,
  );
  const curry = hits.find((h) => h.recipe.id === "chickpea-spinach-curry");
  assert(
    (curry?.queryScore ?? 0) >= 8,
    `curry has strong queryScore (got ${curry?.queryScore})`,
  );
}

console.log("\n2. Pantry boost elevates recipes using more kitchen items");
{
  const pantry = [
    pantryItem("Chicken"),
    pantryItem("Potatoes"),
    pantryItem("Onion"),
    pantryItem("Garlic"),
  ];
  const withPantry = searchCuratedRecipesForHome("potato", { pantry });
  const without = searchCuratedRecipesForHome("potato", { pantry: null });
  assert(withPantry.length > 0 && without.length > 0, "potato hits both modes");
  const tray = withPantry.find((h) => h.recipe.id === "chicken-potato-tray-bake");
  assert(!!tray, "tray bake in potato results");
  assert(
    (tray?.pantryHits ?? 0) >= 3,
    `tray bake pantryHits ≥ 3 (got ${tray?.pantryHits})`,
  );
  // Among potato hits, higher pantryHits should not sit below lower ones
  for (let i = 1; i < withPantry.length; i++) {
    const prev = withPantry[i - 1]!;
    const cur = withPantry[i]!;
    if (prev.queryScore === cur.queryScore) {
      assert(
        prev.pantryHits >= cur.pantryHits,
        `pantry order at ${i}: ${prev.recipe.id} (${prev.pantryHits}) ≥ ${cur.recipe.id} (${cur.pantryHits})`,
      );
    }
  }
}

console.log("\n3. Weak title-only should not outrank ingredient hits");
{
  const garlicHits = searchCuratedRecipesForHome("garlic");
  assert(garlicHits.length > 0, "garlic curated hits");
  const top = garlicHits[0]!;
  assert(
    top.recipe.ingredients.some((ing) => ingredientNamesMatch(ing, "garlic")),
    `top garlic hit lists garlic as ingredient (${top.recipe.id})`,
  );
}

console.log("\n4. External ranking: ingredient beats soft title; false matches blocked");
{
  const tokens = parseIngredientQuery("garlic butter");
  const shrimp = MOCK_EXTERNAL_RECIPES.find(
    (r) => r.id === "ext:mock:garlic-butter-shrimp",
  )!;
  const scored = scoreExternalRecipeAgainstTokens(shrimp, tokens);
  assert(!!scored && scored.ingredientScore >= 2, "shrimp scores 2 ingredient hits");

  const garlic = searchExternalRecipes("garlic");
  assert(garlic.length > 0, "external garlic hits");
  assert(
    garlic.every((r) => isExternalRecipeId(r.id)),
    "external ids only",
  );
  assert(
    garlic[0]!.ingredients.some((ing) =>
      ingredientNamesMatch(ing, "garlic"),
    ),
    "top external garlic hit has garlic ingredient",
  );

  // beans must not elevate red-bean-style false matches via identity
  assert(
    !ingredientNamesMatch("beans", "red bean paste"),
    "identity false-match guard intact",
  );
  const beanHits = searchExternalRecipes("beans");
  assert(
    beanHits.every(
      (r) =>
        r.ingredients.some((ing) => ingredientNamesMatch(ing, "beans")) ||
        scoreExternalRecipeAgainstTokens(r, ["beans"]) != null,
    ),
    "bean external hits use identity (or none)",
  );
}

console.log("\n5. Tips reflect catalogue and avoid guarantees");
{
  const tips = catalogueSearchTipIngredients(5);
  assert(tips.length >= 3, `tip list has ≥3 (got ${tips.length})`);
  const empty = emptyCuratedSearchTip("xyzzy-no-match");
  assert(/catalogue/i.test(empty), "empty curated tip mentions catalogue");
  assert(!/guarantees? a recipe|will find|always get/i.test(empty), "no guarantee");
  assert(/not a guarantee/i.test(empty), "states not a guarantee");
  const toast = emptySearchToastTip("xyzzy-no-match");
  assert(/depend/i.test(toast), "toast says results depend");
  assert(!/try .+ to get a recipe/i.test(toast), "toast not promissory");
}

console.log("\n6. Empty pantry does not invent pantry relevance");
{
  const hits = searchCuratedRecipesForHome("garlic", { pantry: [] });
  assert(hits.every((h) => h.pantryHits === 0), "empty pantry → 0 pantryHits");
  assert(
    hits.every((h) => h.pantryPercent === 0),
    "empty pantry → 0% pantry",
  );
}

console.log("\n7. scoreCuratedRecipeForQuery null when irrelevant");
{
  assert(
    scoreCuratedRecipeForQuery("xyzzy-no-match", {
      id: "x",
      title: "Plain toast",
      tags: ["Breakfast"],
      ingredients: ["bread", "butter"],
    }) === null,
    "irrelevant query → null",
  );
}

console.log(`\nsearch-relevance-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
