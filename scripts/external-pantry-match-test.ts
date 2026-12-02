/**
 * External discovery available/missing from live My Kitchen pantry.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/external-pantry-match-test.ts
 */

import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import type { PantryIngredient } from "../src/data/mock-kitchen";
import { searchExternalRecipes } from "../src/lib/external-discovery";
import {
  mapExternalRecipesWithPantry,
  withExternalPantryMatch,
} from "../src/lib/external-pantry-match";
import { isExternalRecipeId } from "../src/lib/external-recipe-types";
import {
  catalogSearchMatches,
  ingredientNamesMatch,
} from "../src/lib/ingredient-matching";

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
    id: `test-${name}`,
    name,
    quantity: "1",
    category: "Vegetables",
    image: "https://example.com/x.jpg",
    imageAlt: name,
  };
}

const shrimp = MOCK_EXTERNAL_RECIPES.find(
  (r) => r.id === "ext:mock:garlic-butter-shrimp",
)!;
const bananaOat = MOCK_EXTERNAL_RECIPES.find(
  (r) => r.id === "ext:mock:banana-oat-flapjacks",
)!;
const chickpea = MOCK_EXTERNAL_RECIPES.find(
  (r) => r.id === "ext:mock:chickpea-spinach-skillet",
)!;

console.log("\n1. Pending pantry — no misleading fixture counts");
{
  const pending = withExternalPantryMatch(shrimp, null);
  assert(pending.pantryMatchStatus === "pending", "status pending");
  assert(pending.pantryMatch === null, "no pantryMatch object");
  assert(
    pending.availableIngredients.length === 0 &&
      pending.missingIngredients.length === 0,
    "clears fixture available/missing while pending",
  );
  assert(
    shrimp.availableIngredients.length > 0,
    "fixture still has sample available list (unchanged source)",
  );
  assert(pending.id === shrimp.id, "id preserved");
  assert(
    pending.publisher.url === shrimp.publisher.url,
    "publisher url preserved",
  );
  assert(
    pending.attributionLabel === shrimp.attributionLabel,
    "attribution preserved",
  );
}

console.log("\n2. Empty pantry — everything missing");
{
  const empty = withExternalPantryMatch(shrimp, []);
  assert(empty.pantryMatchStatus === "ready", "empty pantry is ready");
  assert(empty.availableIngredients.length === 0, "available empty");
  assert(
    empty.missingIngredients.length === shrimp.ingredients.length,
    "all ingredients missing",
  );
  assert(
    empty.pantryMatch?.emptyPantry === true,
    "match flags emptyPantry",
  );
  assert(
    empty.pantryMatch?.percent === 0,
    "0% pantry match with empty kitchen",
  );
}

console.log("\n3. Live pantry matches against recipe.ingredients");
{
  const pantry = [
    pantryItem("Garlic"),
    pantryItem("Butter"),
    pantryItem("Lemon"),
  ];
  const matched = withExternalPantryMatch(shrimp, pantry);
  assert(matched.pantryMatchStatus === "ready", "ready with pantry");
  assert(
    matched.availableIngredients.some((n) => /garlic/i.test(n)),
    "garlic available",
  );
  assert(
    matched.availableIngredients.some((n) => /butter/i.test(n)),
    "butter available",
  );
  assert(
    matched.availableIngredients.some((n) => /lemon/i.test(n)),
    "lemon available",
  );
  assert(
    matched.missingIngredients.some((n) => /shrimp/i.test(n)),
    "shrimp missing",
  );
  assert(
    matched.availableIngredients.length === 3,
    `3 available (got ${matched.availableIngredients.length})`,
  );
  // Must not echo fixture sample lists blindly
  assert(
    JSON.stringify(matched.availableIngredients) !==
      JSON.stringify(shrimp.availableIngredients) ||
      matched.missingIngredients.some((n) => /shrimp/i.test(n)),
    "derived from pantry + ingredients, not fixture-only",
  );
}

console.log("\n4. Normalisation + false-match protections");
{
  assert(
    ingredientNamesMatch("tomatoes", "tomato"),
    "plural tomato normalisation intact",
  );
  assert(
    !ingredientNamesMatch("beans", "red bean paste"),
    "beans ⊭ red bean paste",
  );
  const pantry = [pantryItem("Oats"), pantryItem("Banana")];
  const oatHit = withExternalPantryMatch(bananaOat, pantry);
  assert(
    oatHit.availableIngredients.some((n) => /banana/i.test(n)),
    "banana pantry hits banana ingredient",
  );
  assert(
    oatHit.availableIngredients.some((n) => /oat/i.test(n)),
    "oats pantry hits oats ingredient",
  );
  // Short token / cuisine false match guard still lives in curated search;
  // external overlay only uses matchRecipeToPantry on ingredient names.
  const beansPantry = [pantryItem("Beans")];
  const noFalse = withExternalPantryMatch(
    {
      ...chickpea,
      ingredients: ["red bean paste", "sugar", "matcha"],
    },
    beansPantry,
  );
  assert(
    noFalse.availableIngredients.length === 0,
    "beans pantry does not match red bean paste on external card",
  );
  assert(
    catalogSearchMatches("garlic", {
      title: shrimp.title,
      ingredients: shrimp.ingredients,
    }),
    "catalogSearchMatches still works alongside overlay",
  );
}

console.log("\n5. Batch map + external separation");
{
  const hits = searchExternalRecipes("garlic");
  assert(hits.length > 0, "garlic external search hits");
  const overlaid = mapExternalRecipesWithPantry(hits, [
    pantryItem("Garlic"),
  ]);
  assert(
    overlaid.every((r) => isExternalRecipeId(r.id)),
    "all remain ext: ids",
  );
  assert(
    overlaid.every((r) => r.pantryMatchStatus === "ready"),
    "all ready",
  );
  assert(
    overlaid.every((r) =>
      r.availableIngredients.some((n) => /garlic/i.test(n)),
    ),
    "each garlic hit lists garlic available when pantry has garlic",
  );
  assert(
    overlaid.every((r) => r.provider === "mock"),
    "mock provider preserved (sample discoveries)",
  );
}

console.log("\n6. Fixture sample lists differ from empty-pantry overlay");
{
  for (const fixture of MOCK_EXTERNAL_RECIPES) {
    const overlaid = withExternalPantryMatch(fixture, []);
    assert(
      overlaid.availableIngredients.length === 0,
      `${fixture.id} empty pantry → 0 available`,
    );
    if (fixture.availableIngredients.length > 0) {
      assert(
        overlaid.availableIngredients.length !==
          fixture.availableIngredients.length ||
          overlaid.missingIngredients.length === fixture.ingredients.length,
        `${fixture.id} overlay does not keep sample available counts on empty pantry`,
      );
    }
  }
}

console.log(`\nexternal-pantry-match-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
