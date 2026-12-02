/**
 * Duplicate recipe prevention for Home rails + Planner picker (Fix 2).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/duplicate-recipes-test.ts
 */

import {
  plannerCatalog,
  recipesForSlot,
} from "../src/data/mock-planner";
import { resolveRecipeId } from "../src/data/mock-recipe-details";
import { buildHomeRecommendations } from "../src/lib/preference-matching";

let passed = 0;
let failed = 0;

function assert(ok: boolean, name: string, detail?: string) {
  if (ok) {
    passed += 1;
    console.log(`  PASS ${name}`);
    return;
  }

  failed += 1;
  console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
}

function canonicalIds(ids: string[]): string[] {
  return ids.map((id) => resolveRecipeId(id));
}

function hasCanonicalDuplicates(ids: string[]): boolean {
  const seen = new Set<string>();
  for (const id of canonicalIds(ids)) {
    if (seen.has(id)) return true;
    seen.add(id);
  }
  return false;
}

const prefs = {
  foodPreferences: ["Spicy"],
  favouriteCuisines: ["Chinese", "Japanese"] as const,
  dietaryPreferences: [] as string[],
  experienceLevel: "Home cook" as const,
};

console.log("\n1. Home rails keep unique canonical recipes");
{
  const pantry = [
    { name: "Garlic" },
    { name: "Noodles" },
    { name: "Chili oil" },
    { name: "Soy sauce" },
    { name: "Eggs" },
    { name: "Rice" },
    { name: "Scallions" },
  ];

  const home = buildHomeRecommendations(prefs, {
    recommended: 6,
    somethingNew: 6,
    pantry,
  });

  const recommendedIds = home.recommended.map((row) => row.recipe.id);
  const somethingNewIds = home.somethingNew.map((row) => row.recipe.id);

  assert(
    !hasCanonicalDuplicates(recommendedIds),
    "recommended rail has no duplicate canonical recipes",
    recommendedIds.join(", "),
  );
  assert(
    !hasCanonicalDuplicates(somethingNewIds),
    "cook something new rail has no duplicate canonical recipes",
    somethingNewIds.join(", "),
  );
  assert(
    recommendedIds.includes("garlic-chili-noodles"),
    "recommended rail keeps canonical recipe id for aliased explore items",
    recommendedIds.join(", "),
  );
}

console.log("\n2. Planner picker catalog dedupes alias ids without dropping distinct recipes");
{
  const catalogIds = plannerCatalog().map((recipe) => recipe.id);
  assert(
    !hasCanonicalDuplicates(catalogIds),
    "planner catalog has no duplicate canonical recipes",
    catalogIds.join(", "),
  );
  assert(
    catalogIds.includes("garlic-chili-noodles"),
    "planner catalog keeps canonical id for garlic chili noodles",
    catalogIds.join(", "),
  );
  assert(
    catalogIds.includes("jollof-party-rice"),
    "planner catalog still keeps distinct explore-only recipes",
    catalogIds.join(", "),
  );
}

console.log("\n3. Slot picker lists stay unique after ranking and filtering");
for (const [slot, query] of [
  ["breakfast", ""],
  ["lunch", "rice"],
  ["dinner", "garlic"],
] as const) {
  const ids = recipesForSlot(slot, query).map((recipe) => recipe.id);
  assert(
    !hasCanonicalDuplicates(ids),
    `${slot} picker list has no duplicate canonical recipes`,
    ids.join(", "),
  );
}

console.log("");
if (failed > 0) {
  console.error(`Duplicate prevention tests failed: ${failed} failed, ${passed} passed.`);
  process.exit(1);
}
console.log(`Duplicate prevention tests passed: ${passed} passed.`);
