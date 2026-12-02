/**
 * Completeness checks for existing Jollof recipes (no new IDs).
 */

import { exploreCatalog, featuredDiscovery } from "../src/data/mock-explore";
import {
  getRecipeDetail,
  isRecipeAvailable,
  isRecipeHidden,
  resolveRecipeId,
} from "../src/data/mock-recipe-details";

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

const JOLLOF_IDS = ["jollof-party-rice", "featured-jollof-feast"] as const;
const GENERATED_STEP =
  "Heat your pan or oven and cook the aromatics until fragrant.";

console.log("\n1. Only the existing two Jollof recipes (no duplicates)");
{
  const titles = [
    ...exploreCatalog.map((r) => r.title),
    featuredDiscovery.title,
  ].filter((t) => /jollof/i.test(t));
  assert(titles.length === 2, "exactly two jollof titles in explore/featured", titles.join("; "));
  for (const id of JOLLOF_IDS) {
    assert(resolveRecipeId(id) === id, `${id} has no alias remap`);
    assert(isRecipeAvailable(id) && !isRecipeHidden(id), `${id} available`);
  }
}

console.log("\n2. Essential ingredients + times");
for (const id of JOLLOF_IDS) {
  const d = getRecipeDetail(id)!;
  const names = d.ingredients.map((i) => i.name.toLowerCase());
  const need = ["rice", "tomato", "pepper", "onion", "oil", "salt"];
  for (const n of need) {
    assert(
      names.some((x) => x.includes(n)),
      `${id} includes ${n}`,
    );
  }
  assert(
    names.some((x) => x.includes("stock") || x.includes("water")),
    `${id} includes stock/water`,
  );
  assert(d.prepMinutes >= 20 && d.cookMinutes >= 35, `${id} realistic times`);
  assert(d.baseServings >= 4, `${id} servings`);
  assert(!d.steps.includes(GENERATED_STEP), `${id} not generated steps`);
  assert(d.steps.length >= 5, `${id} enough ordered steps`);
  assert(
    d.pairings.every((p) => !p.recipeId || isRecipeAvailable(p.recipeId)),
    `${id} pairings complete-only`,
  );
}

console.log("\n3. Party jollof method");
{
  const d = getRecipeDetail("jollof-party-rice")!;
  const text = d.steps.join(" ");
  assert(/blend/i.test(text), "blend tomato-pepper base");
  assert(/fry|oil rises|oil pools/i.test(text), "fry base until oil rises");
  assert(/stock|cover|low heat/i.test(text), "stock + covered low heat");
  assert(/peek|check|firm|dry|splash/i.test(text), "heat/rice check guidance");
  assert(
    d.ingredients.some((i) => /optional/i.test(i.name)),
    "optional ingredients labelled",
  );
  const card = exploreCatalog.find((r) => r.id === "jollof-party-rice")!;
  for (const key of ["rice", "tomato", "pepper", "onion", "oil", "salt", "stock"]) {
    assert(
      card.ingredients.some((i) => i.toLowerCase().includes(key === "oil" ? "oil" : key)),
      `party card lists ${key}`,
    );
  }
}

console.log("\n4. Feast jollof method");
{
  const d = getRecipeDetail("featured-jollof-feast")!;
  const text = d.steps.join(" ");
  assert(/blend|fry|oil rises/i.test(text), "feast builds same base");
  assert(/plantain/i.test(text) && /fry/i.test(text), "plantain fried");
  assert(
    d.ingredients.some((i) => /optional chicken/i.test(i.name)),
    "chicken marked optional",
  );
  assert(/optional chicken|skip entirely/i.test(text), "chicken optional in steps");
  assert(
    featuredDiscovery.ingredients.includes("onion") &&
      featuredDiscovery.ingredients.includes("salt") &&
      featuredDiscovery.ingredients.some((i) => i.includes("oil")),
    "feast card lists oil/onion/salt",
  );
}

console.log(`\njollof-complete-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
