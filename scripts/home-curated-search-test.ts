/**
 * Home curated ingredient search uses the full discoverable catalogue
 * (Batches 1–3 + Explore), not mockRecipes alone.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/home-curated-search-test.ts
 */
import { listedExploreCatalog } from "../src/data/mock-explore";
import { mockRecipes } from "../src/data/mock-recipes";
import {
  isDiscoverableRecipe,
  isRecipeHidden,
  listHiddenRecipeIds,
} from "../src/data/mock-recipe-details";
import { catalogSearchMatches } from "../src/lib/ingredient-matching";
import { searchCuratedRecipesForHome } from "../src/lib/home-curated-search";
import { listDiscoverableCatalogRecipes } from "../src/lib/recipe-catalog";
import { isExternalRecipeId } from "../src/lib/external-recipe-types";
import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";

let passed = 0;
let failed = 0;

function assert(cond: boolean, msg: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${msg}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${msg}`);
  }
}

/** Mirrors HomeScreen curated search (ranked). */
function homeCuratedSearch(q: string) {
  return searchCuratedRecipesForHome(q).map((h) => h.recipe);
}

const BATCH_IDS = [
  "rice-egg-tomato-stir-fry",
  "nigerian-okra-soup-eba",
  "chickpea-spinach-curry",
  "creamy-mushroom-pasta",
  "ghanaian-waakye",
  "vegetable-fried-rice",
  "chicken-potato-tray-bake",
  "banana-pancakes",
  "vegetable-samosas",
] as const;

const BATCH_QUERIES: { q: string; id: (typeof BATCH_IDS)[number] }[] = [
  { q: "chickpea", id: "chickpea-spinach-curry" },
  { q: "okra", id: "nigerian-okra-soup-eba" },
  { q: "waakye", id: "ghanaian-waakye" },
  { q: "mushrooms", id: "creamy-mushroom-pasta" },
  { q: "samosa", id: "vegetable-samosas" },
  { q: "banana", id: "banana-pancakes" },
  { q: "potatoes", id: "chicken-potato-tray-bake" },
];

console.log("1. Catalogue wider than mockRecipes");
{
  const pool = listDiscoverableCatalogRecipes();
  assert(pool.length > mockRecipes.length, "discoverable pool > mockRecipes");
  for (const id of BATCH_IDS) {
    assert(
      pool.some((r) => r.id === id),
      `pool includes ${id}`,
    );
    assert(
      !mockRecipes.some((r) => r.id === id),
      `${id} is not in mockRecipes alone (regression: must come from Explore)`,
    );
  }
}

console.log("\n2. Batch ingredient searches hit Home curated results");
{
  for (const { q, id } of BATCH_QUERIES) {
    const hits = homeCuratedSearch(q);
    assert(
      hits.some((r) => r.id === id),
      `Home search “${q}” includes ${id}`,
    );
  }
}

console.log("\n3. Hidden recipes never appear");
{
  const hidden = listHiddenRecipeIds();
  const pool = listDiscoverableCatalogRecipes();
  for (const id of hidden) {
    assert(!pool.some((r) => r.id === id), `pool excludes hidden ${id}`);
  }
  assert(isRecipeHidden("samosa-crisps"), "samosa-crisps is hidden");
  assert(isRecipeHidden("waakye-breakfast"), "waakye-breakfast is hidden");
  assert(
    !homeCuratedSearch("samosa").some((r) => r.id === "samosa-crisps"),
    "samosa → no samosa-crisps",
  );
  assert(
    !homeCuratedSearch("waakye").some((r) => r.id === "waakye-breakfast"),
    "waakye → no waakye-breakfast",
  );
  assert(
    pool.every((r) => isDiscoverableRecipe(r)),
    "every pool recipe isDiscoverableRecipe",
  );
}

console.log("\n4. No duplicates");
{
  const pool = listDiscoverableCatalogRecipes();
  const ids = pool.map((r) => r.id);
  assert(ids.length === new Set(ids).size, "pool ids unique");
  const garlic = homeCuratedSearch("garlic");
  assert(
    garlic.map((r) => r.id).length === new Set(garlic.map((r) => r.id)).size,
    "garlic search results unique",
  );
}

console.log("\n5. Ingredient matching protections still apply");
{
  assert(
    !homeCuratedSearch("beans").some((r) => /mochi|matcha/i.test(r.title)),
    "beans does not hit dessert red-bean style titles in Home pool",
  );
  // banana should find pancakes; oat-only false positives guarded by matcher length rules
  const banana = homeCuratedSearch("banana");
  assert(
    banana.some((r) => r.id === "banana-pancakes"),
    "banana finds banana-pancakes",
  );
  assert(
    catalogSearchMatches("potatoes", {
      title: "Chicken and potato tray bake",
      ingredients: ["chicken", "potatoes"],
    }),
    "plural potatoes still matches",
  );
}

console.log("\n6. External stays separate");
{
  const pool = listDiscoverableCatalogRecipes();
  assert(
    pool.every((r) => !isExternalRecipeId(r.id)),
    "no ext: ids in curated pool",
  );
  for (const ext of MOCK_EXTERNAL_RECIPES) {
    assert(
      !pool.some((r) => r.id === ext.id),
      `external ${ext.id} not in curated pool`,
    );
  }
  assert(
    listedExploreCatalog.every((r) => !isExternalRecipeId(r.id)),
    "explore listing has no external ids",
  );
}

console.log("\n7. Existing Home mockRecipes still searchable");
{
  const garlic = homeCuratedSearch("garlic");
  assert(
    garlic.some((r) => r.id === "garlic-chili-noodles"),
    "garlic still finds garlic-chili-noodles",
  );
}

console.log(`\nhome-curated-search-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
