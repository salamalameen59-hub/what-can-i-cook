/**
 * Recipe-suggestion classifier (Milestone 1, offline — no provider calls).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/recipe-suggestion-classifier-test.ts
 */

import {
  FIXTURE_PANTRY,
  FIXTURE_PANTRY_VARIANTS,
  SUGGESTION_FIXTURES as F,
} from "../src/data/mock-recipe-suggestions";
import {
  ingredientNamesMatch,
  normalizeIngredientName,
} from "../src/lib/ingredient-matching";
import { classifyRecipeSuggestion } from "../src/lib/recipe-suggestion-classifier";
import type { ValidatedRecipeSuggestion } from "../src/lib/recipe-suggestion-types";

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function extraNames(v: ValidatedRecipeSuggestion): string[] {
  return v.extra_ingredients_needed.map((e) => e.name);
}

function importanceOf(v: ValidatedRecipeSuggestion, name: string) {
  return v.extra_ingredients_needed.find((e) => e.name === name)?.importance;
}

console.log("\n1. Normalization of pantry egg / plantain / onion / pepper");
{
  assert(normalizeIngredientName("Eggs") === "egg", "Eggs → egg");
  assert(normalizeIngredientName("Ripe plantain") === "plantain", "Ripe plantain → plantain");
  assert(normalizeIngredientName("ripe plantains") === "plantain", "ripe plantains → plantain");
  assert(normalizeIngredientName("onions") === "onion", "onions → onion");
  assert(normalizeIngredientName("bell pepper") === "pepper", "bell pepper → pepper");
  assert(normalizeIngredientName("Bell Peppers") === "pepper", "Bell Peppers → pepper");
  assert(normalizeIngredientName("beans") === "bean", "beans → bean");
  for (let i = 0; i < FIXTURE_PANTRY.length; i++) {
    assert(
      ingredientNamesMatch(FIXTURE_PANTRY[i]!, FIXTURE_PANTRY_VARIANTS[i]!),
      `${FIXTURE_PANTRY[i]} ↔ ${FIXTURE_PANTRY_VARIANTS[i]}`,
    );
  }
}

console.log("\n2. False matches stay false");
{
  const falsePairs: Array<[string, string]> = [
    ["scotch bonnet", "pepper"],
    ["black pepper", "pepper"],
    ["red pepper flakes", "pepper"],
    ["pepper sauce", "pepper"],
    ["spring onion", "onion"],
    ["onion powder", "onion"],
    ["egg noodles", "egg"],
    ["plantain chips", "plantain"],
    ["dodo", "plantain"],
    ["black-eyed beans", "beans"],
    ["bean paste", "beans"],
    ["eggplant", "egg"],
  ];
  for (const [a, b] of falsePairs) {
    assert(!ingredientNamesMatch(a, b), `${a} ≠ ${b}`);
  }
}

console.log("\n3. Exact Match — only user ingredients + allowed basics");
{
  const v = classifyRecipeSuggestion(F.exactFrittata, FIXTURE_PANTRY);
  assert(v.match_tier === "exact_match", "tier exact_match", v.match_tier);
  assert(v.match_label === "Exact Match", "label Exact Match");
  assert(v.matched_user_ingredients.length === 4, "4 user ingredients matched");
  assert(v.assumed_pantry_basics.join() === "salt,vegetable oil", "basics salt + vegetable oil");
  assert(v.extra_ingredients_needed.length === 0, "no extras");
  assert(v.corrections.length === 0, "no corrections needed");
  assert(v.summary === F.exactFrittata.summary, "summary preserved");

  const variants = classifyRecipeSuggestion(F.exactFrittata, FIXTURE_PANTRY_VARIANTS);
  assert(variants.match_tier === "exact_match", "exact with Eggs / Ripe plantain / onions / bell pepper input");

  const g = classifyRecipeSuggestion(F.exactWithGarnish, FIXTURE_PANTRY);
  assert(g.match_tier === "exact_match", "optional garnish does not block Exact", g.match_tier);
  assert(importanceOf(g, "parsley") === "optional_garnish", "parsley stays optional_garnish");
}

console.log("\n4. Close Match — one non-key major extra");
{
  const v = classifyRecipeSuggestion(F.closeOneTomato, FIXTURE_PANTRY);
  assert(v.match_tier === "close_match", "tier close_match (claimed exact ignored)", v.match_tier);
  assert(v.match_label === "Close Match", "label Close Match");
  assert(extraNames(v).join() === "tomatoes", "tomatoes in extras");
  assert(importanceOf(v, "tomatoes") === "major", "tomatoes major");

  const sauce = classifyRecipeSuggestion(
    { ...F.closeOneTomato, title: "Egg and plantain sauce" },
    FIXTURE_PANTRY,
  );
  assert(sauce.match_tier === "needs_extra_items", "tomatoes as the sauce base are key → needs_extra_items", sauce.match_tier);
}

console.log("\n5. Needs Extra Items — two major extras");
{
  const v = classifyRecipeSuggestion(F.needsTwoMajors, FIXTURE_PANTRY);
  assert(v.match_tier === "needs_extra_items", "tier needs_extra_items (claimed close ignored)", v.match_tier);
  assert(v.match_label === "Needs Extra Items", "label Needs Extra Items");
  assert(v.assumed_pantry_basics.join() === "salt,palm oil,stock cube", "palm oil + stock cube are basics");
}

console.log("\n6. Deliberately incorrect fixture: beans claimed available");
{
  const v = classifyRecipeSuggestion(F.falseBeansAvailable, FIXTURE_PANTRY);
  assert(v.match_tier !== "exact_match", "NOT Exact Match", v.match_tier);
  assert(v.match_tier === "needs_extra_items", "tier needs_extra_items (beans are key)", v.match_tier);
  assert(
    !v.matched_user_ingredients.some((n) => ingredientNamesMatch(n, "beans")),
    "beans removed from matched_user_ingredients",
  );
  assert(extraNames(v).includes("beans"), "beans moved to extras");
  assert(importanceOf(v, "beans") === "major", "beans marked major");
  assert(
    v.corrections.some(
      (c) =>
        c.name === "beans" &&
        c.from === "matched_user_ingredients" &&
        c.to === "extra_ingredients_needed" &&
        c.reason === "not_in_user_ingredients",
    ),
    "correction recorded for beans",
  );
  assert(v.matched_user_ingredients.length === 4, "real user ingredients still matched");

  const variants = classifyRecipeSuggestion(F.falseBeansAvailable, FIXTURE_PANTRY_VARIANTS);
  assert(variants.match_tier !== "exact_match", "NOT Exact with variant pantry spelling either");
  assert(extraNames(variants).includes("beans"), "beans in extras with variant pantry");

  const withBeans = classifyRecipeSuggestion(F.falseBeansAvailable, [...FIXTURE_PANTRY, "Beans"]);
  assert(withBeans.match_tier === "exact_match", "control: Exact when the user really submitted beans", withBeans.match_tier);
}

console.log("\n7. Beans smuggled as basic or garnish");
{
  const basic = classifyRecipeSuggestion(F.falseBeansAsBasic, FIXTURE_PANTRY);
  assert(!basic.assumed_pantry_basics.includes("beans"), "beans not an assumed basic");
  assert(importanceOf(basic, "beans") === "major", "beans → major extra");
  assert(basic.match_tier === "needs_extra_items", "Beans and plantain → needs_extra_items", basic.match_tier);
  assert(
    basic.corrections.some((c) => c.name === "beans" && c.reason === "not_an_allowed_basic"),
    "not_an_allowed_basic correction",
  );

  const garnish = classifyRecipeSuggestion(F.beansAsGarnish, FIXTURE_PANTRY);
  assert(importanceOf(garnish, "black-eyed beans") === "major", "black-eyed beans garnish upgraded to major");
  assert(garnish.match_tier === "needs_extra_items", "key protein extra blocks Close", garnish.match_tier);
}

console.log("\n8. Re-bucketing misplaced claims");
{
  const v = classifyRecipeSuggestion(F.misbucketed, FIXTURE_PANTRY);
  assert(v.assumed_pantry_basics.includes("salt"), "salt moved from user bucket to basics");
  assert(!v.matched_user_ingredients.includes("salt"), "salt not counted as user ingredient");
  assert(v.matched_user_ingredients.includes("eggs"), "eggs moved from extras to user bucket");
  assert(v.assumed_pantry_basics.includes("black pepper"), "black pepper is a basic");
  assert(!v.matched_user_ingredients.includes("black pepper"), "black pepper not the user's pepper");
  assert(v.extra_ingredients_needed.length === 0, "no extras left");
  assert(v.match_tier === "exact_match", "exact after re-bucketing", v.match_tier);

  const userHasSalt = classifyRecipeSuggestion(F.misbucketed, [...FIXTURE_PANTRY, "salt"]);
  assert(userHasSalt.matched_user_ingredients.includes("salt"), "salt stays user ingredient when submitted");
}

console.log("\n9. Look-alike claims are not the user's ingredients");
{
  const v = classifyRecipeSuggestion(F.falseLookalikes, FIXTURE_PANTRY);
  for (const n of ["scotch bonnet", "spring onion", "onion powder"]) {
    assert(extraNames(v).includes(n), `${n} → extras`);
    assert(importanceOf(v, n) === "major", `${n} major`);
  }
  assert(v.matched_user_ingredients.join() === "plantain,egg", "only plantain + egg matched");
  assert(v.match_tier === "needs_extra_items", "needs_extra_items", v.match_tier);
}

console.log("\n10. Duplicates, blanks, and empty use of the pantry");
{
  const v = classifyRecipeSuggestion(F.duplicatesAndBlanks, FIXTURE_PANTRY);
  assert(v.matched_user_ingredients.join() === "egg,plantain", "duplicates collapsed", v.matched_user_ingredients.join());
  assert(v.assumed_pantry_basics.join() === "salt", "Salt duplicate dropped");
  assert(v.extra_ingredients_needed.length === 0, "plantains extra dropped as duplicate of user plantain");
  assert(v.corrections.filter((c) => c.reason === "duplicate").length === 3, "3 duplicate corrections");
  assert(v.corrections.filter((c) => c.reason === "empty").length === 1, "1 empty correction");

  const none = classifyRecipeSuggestion(F.noUserIngredients, FIXTURE_PANTRY);
  assert(none.match_tier === "needs_extra_items", "no user ingredients used → not Exact", none.match_tier);

  const blankPantry = classifyRecipeSuggestion(F.exactFrittata, ["", "  "]);
  assert(blankPantry.match_tier === "needs_extra_items", "blank submission → needs_extra_items");
  assert(blankPantry.matched_user_ingredients.length === 0, "nothing matched for blank submission");
}

console.log("\n11. Explicit allowed-basics override");
{
  const strict = classifyRecipeSuggestion(F.needsTwoMajors, FIXTURE_PANTRY, {
    allowedPantryBasics: ["salt"],
  });
  assert(strict.assumed_pantry_basics.join() === "salt", "only salt allowed");
  assert(importanceOf(strict, "palm oil") === "major", "palm oil → major extra under strict list");
  assert(importanceOf(strict, "stock cube") === "major", "stock cube → major extra under strict list");
}

console.log("\n12. Input claim is not mutated");
{
  const before = JSON.stringify(F.falseBeansAvailable);
  classifyRecipeSuggestion(F.falseBeansAvailable, FIXTURE_PANTRY);
  assert(JSON.stringify(F.falseBeansAvailable) === before, "fixture unchanged");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
