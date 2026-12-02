/**
 * Mock external discovery — separation and search helper checks.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/external-discovery-mock-test.ts
 */

import { exploreCatalog, listedExploreCatalog } from "../src/data/mock-explore";
import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import { mockRecipes } from "../src/data/mock-recipes";
import {
  getRecipeDetail,
  isRecipeAvailable,
} from "../src/data/mock-recipe-details";
import { plannerCatalog } from "../src/data/mock-planner";
import {
  parseIngredientQuery,
  queryExternalDiscovery,
  searchExternalRecipes,
} from "../src/lib/external-discovery";
import {
  EXTERNAL_ATTRIBUTION_LABEL,
  isExternalRecipeId,
} from "../src/lib/external-recipe-types";
import { catalogSearchMatches } from "../src/lib/ingredient-matching";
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

console.log("\n1. Namespaced ids and separation from curated");
{
  assert(MOCK_EXTERNAL_RECIPES.length >= 4, "has mock fixtures");
  for (const r of MOCK_EXTERNAL_RECIPES) {
    assert(isExternalRecipeId(r.id), `${r.id} is ext:-namespaced`);
    assert(r.id.startsWith("ext:mock:"), `${r.id} uses mock provider prefix`);
    assert(
      !exploreCatalog.some((c) => c.id === r.id),
      `${r.id} not in exploreCatalog`,
    );
    assert(
      !mockRecipes.some((c) => c.id === r.id),
      `${r.id} not in mockRecipes`,
    );
    assert(
      findRecipeById(r.id) === null,
      `${r.id} does not resolve via findRecipeById`,
    );
    assert(
      getRecipeDetail(r.id) === null,
      `${r.id} has no CURATED/detail entry`,
    );
    assert(!isRecipeAvailable(r.id), `${r.id} is not cook-available`);
    assert(
      !plannerCatalog().some((p) => p.id === r.id),
      `${r.id} not in plannerCatalog`,
    );
    assert(
      r.attributionLabel === EXTERNAL_ATTRIBUTION_LABEL,
      `${r.id} has attribution label`,
    );
    assert(
      r.publisher.url == null || r.publisher.url === "",
      `${r.id} mock has no fabricated publisher url`,
    );
    assert(
      !String(r.publisher.url ?? "").includes("example.com"),
      `${r.id} not example.com`,
    );
    assert(
      Array.isArray(r.availableIngredients) &&
        Array.isArray(r.missingIngredients) &&
        Array.isArray(r.ingredients),
      `${r.id} has ingredient lists`,
    );
  }
}

console.log("\n2. searchExternalRecipes helper");
{
  assert(
    parseIngredientQuery("garlic, eggs").includes("garlic") &&
      parseIngredientQuery("garlic, eggs").includes("eggs"),
    "parses comma-separated ingredients",
  );
  const garlic = searchExternalRecipes("garlic");
  assert(garlic.length > 0, "garlic query returns external hits");
  assert(
    garlic.every((r) => isExternalRecipeId(r.id)),
    "garlic hits are all external ids",
  );
  assert(
    garlic.some((r) =>
      r.ingredients.some((i) => i.toLowerCase().includes("garlic")),
    ),
    "garlic hits relate to garlic",
  );
  const empty = searchExternalRecipes("   ");
  assert(empty.length === 0, "blank query returns no external hits");
  const nonsense = searchExternalRecipes("xyzzy-no-such-ingredient");
  assert(nonsense.length === 0, "unknown ingredient returns empty");
  const structured = queryExternalDiscovery({ ingredients: ["pasta", "mushrooms"] });
  assert(structured.ok === true, "queryExternalDiscovery ok for pasta+mushrooms");
  if (structured.ok) {
    assert(structured.recipes.length > 0, "pasta+mushrooms yields recipes");
  }
  const emptyQ = queryExternalDiscovery({ ingredients: [] });
  assert(emptyQ.ok === false && emptyQ.reason === "empty", "empty ingredients → empty result");
}

console.log("\n3. Home curated search stays separate");
{
  const q = "garlic";
  const curated = mockRecipes.filter(
    (r) =>
      r.id &&
      catalogSearchMatches(q, {
        title: r.title,
        tags: r.tags,
        ingredients: r.ingredients,
      }),
  );
  const external = searchExternalRecipes(q);
  const curatedIds = new Set(curated.map((r) => r.id));
  assert(
    external.every((r) => !curatedIds.has(r.id)),
    "external ids do not overlap curated Home search ids",
  );
  assert(
    listedExploreCatalog.every((r) => !isExternalRecipeId(r.id)),
    "listed explore has no external ids",
  );
}

console.log(`\nexternal-discovery-mock-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
