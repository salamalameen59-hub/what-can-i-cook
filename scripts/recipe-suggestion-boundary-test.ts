/**
 * Boundary tests for the recipe-suggestion classifier (Milestone 1, offline).
 *
 * `check` asserts behaviour the classifier must keep. `gap` asserts the
 * desired behaviour for a known rule gap: a failing gap is reported but does
 * not fail the run; a gap that starts passing fails the run so it is promoted
 * to a `check` (see docs/gemini-classifier-boundary-tests.md).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/recipe-suggestion-boundary-test.ts
 */

import { FIXTURE_PANTRY as TESTER_PANTRY } from "../src/data/mock-recipe-suggestions";
import {
  ingredientNamesMatch,
  normalizeIngredientName,
} from "../src/lib/ingredient-matching";
import { classifyRecipeSuggestion } from "../src/lib/recipe-suggestion-classifier";
import type {
  ExtraIngredient,
  RecipeSuggestionClaim,
  ValidatedRecipeSuggestion,
} from "../src/lib/recipe-suggestion-types";

let passed = 0;
let failed = 0;
const openGaps: string[] = [];

function check(cond: boolean, name: string, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- no open gaps; kept for tracking new ones
function gap(id: string, cond: boolean, name: string, detail?: string) {
  if (cond) {
    failed += 1;
    console.error(`  ✗ ${id} now passes — promote to check: ${name}`);
  } else {
    openGaps.push(id);
    console.log(`  ○ KNOWN GAP ${id}: ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function claim(
  title: string,
  matched: string[],
  basics: string[],
  extras: ExtraIngredient[] = [],
): RecipeSuggestionClaim {
  return {
    title,
    matched_user_ingredients: matched,
    assumed_pantry_basics: basics,
    extra_ingredients_needed: extras,
    claimed_match_tier: "exact_match",
  };
}

const major = (name: string): ExtraIngredient => ({ name, importance: "major" });
const garnish = (name: string): ExtraIngredient => ({
  name,
  importance: "optional_garnish",
});

function importanceOf(v: ValidatedRecipeSuggestion, name: string) {
  return v.extra_ingredients_needed.find((e) => e.name === name)?.importance;
}

function owned(v: ValidatedRecipeSuggestion): string[] {
  return [...v.matched_user_ingredients, ...v.assumed_pantry_basics];
}

function has(list: string[], name: string): boolean {
  return list.some((n) => ingredientNamesMatch(n, name));
}

const ALL_TESTER = ["egg", "plantain", "onion", "pepper"];

console.log("\nA. Missing key ingredient → Needs Extra, never Close");
{
  // Control: one non-key major extra with full tester coverage is Close.
  const control = classifyRecipeSuggestion(
    claim("Egg and plantain hash", ALL_TESTER, ["salt", "oil"], [major("tomato")]),
    TESTER_PANTRY,
  );
  check(control.match_tier === "close_match", "A0 control: one non-key extra (tomato) → Close", control.match_tier);

  // Boundary: minimum Close is exactly 2 matched + 1 non-key major.
  const min = classifyRecipeSuggestion(
    claim("Egg and onion scramble", ["egg", "onion"], ["salt"], [major("tomato")]),
    TESTER_PANTRY,
  );
  check(min.match_tier === "close_match", "A0 boundary: 2 matched + 1 non-key major → Close", min.match_tier);
  const one = classifyRecipeSuggestion(
    claim("Egg scramble", ["egg"], ["salt"], [major("tomato")]),
    TESTER_PANTRY,
  );
  check(one.match_tier === "needs_extra_items", "A0 boundary: 1 matched + 1 non-key major → Needs Extra", one.match_tier);

  // Proteins / legumes not named in the title.
  for (const p of ["chicken", "chicken thighs", "fish", "shrimp", "beef"]) {
    const v = classifyRecipeSuggestion(
      claim("Plantain and pepper skillet", ALL_TESTER, ["salt"], [major(p)]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", `A1 missing protein "${p}" → Needs Extra`, v.match_tier);
  }
  for (const l of ["beans", "kidney beans", "black-eyed beans", "lentils", "chickpeas"]) {
    const v = classifyRecipeSuggestion(
      claim("Plantain and pepper skillet", ALL_TESTER, ["salt"], [major(l)]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", `A2 missing legume "${l}" → Needs Extra`, v.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Plantain and pepper skillet", ALL_TESTER, ["salt"], [major("black-eyed peas")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", 'A2 missing legume "black-eyed peas" → Needs Extra (was GAP-LEGUME-PEA)', v.match_tier);
    const peas = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [major("green peas")]),
      TESTER_PANTRY,
    );
    check(peas.match_tier === "close_match", 'A2 control: bare "green peas" is not a key legume → Close', peas.match_tier);
  }

  // Starch named in the title is already key.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper"], ["salt", "oil"], [major("rice")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A3 missing title starch (rice in 'Egg fried rice') → Needs Extra", v.match_tier);
    const alias = classifyRecipeSuggestion(
      claim("Spicy egg and onion pasta bake", ["egg", "onion", "pepper"], ["salt", "oil"], [major("spaghetti")]),
      TESTER_PANTRY,
    );
    check(alias.match_tier === "needs_extra_items", "A3 missing title starch via alias (spaghetti → pasta) → Needs Extra", alias.match_tier);
  }
  // Starch not named in the title.
  const starchCases: Array<[string, string]> = [
    ["Egg and pepper sandwich", "bread"],
    ["Egg and plantain breakfast bowl", "rice"],
    ["Pepper and onion egg stir-fry", "noodles"],
    ["Egg and pepper sauce with swallow", "yam"],
  ];
  for (const [title, starch] of starchCases) {
    const v = classifyRecipeSuggestion(
      claim(title, ["egg", "onion", "pepper"], ["salt", "oil"], [major(starch)]),
      TESTER_PANTRY,
    );
    check(
      v.match_tier === "needs_extra_items",
      `A3 missing starch "${starch}" in "${title}" → Needs Extra (was GAP-STARCH-${starch.toUpperCase()})`,
      v.match_tier,
    );
  }
  // Starch / grain / tuber outside the title, with full tester coverage.
  for (const starch of ["potatoes", "sweet potato", "pounded yam", "garri", "couscous", "spaghetti", "tortillas", "oats", "fufu"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt", "oil"], [major(starch)]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", `A3 missing starch "${starch}" outside title → Needs Extra, not Close`, v.match_tier);
  }

  // Recipe base / sauce.
  {
    const v = classifyRecipeSuggestion(
      claim("Tomato egg stew", ["egg", "onion", "pepper"], ["salt", "oil"], [major("tomatoes")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A4 missing base named in title (tomato in 'Tomato egg stew') → Needs Extra", v.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Coconut egg curry", ["egg", "onion", "pepper"], ["salt", "oil"], [major("coconut milk")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A4 missing base 'coconut milk' in 'Coconut egg curry' → Needs Extra (was GAP-BASE-MODIFIER)", v.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain stew", ["egg", "plantain", "onion", "pepper"], ["salt", "palm oil"], [major("tomatoes")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A4 missing stew base 'tomatoes' in 'Egg and plantain stew' → Needs Extra (was GAP-BASE-STEW)", v.match_tier);
  }
  for (const [title, base] of [
    ["Egg and plantain sauce", "tomatoes"],
    ["Plantain jollof with egg", "fresh tomatoes"],
    ["Egg and plantain hash", "coconut milk"],
    ["Egg and plantain hash", "tomato paste"],
    ["Plantain and pepper soup", "egusi"],
    ["Egg and plantain hash", "groundnut paste"],
  ] as const) {
    const v = classifyRecipeSuggestion(
      claim(title, ALL_TESTER, ["salt", "palm oil"], [major(base)]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", `A4 missing base "${base}" in "${title}" (not named) → Needs Extra, not Close`, v.match_tier);
  }
  for (const nonKey of ["tomatoes", "spinach", "garlic"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt", "oil"], [major(nonKey)]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "close_match", `A4 control: "${nonKey}" in a hash is not a base → Close`, v.match_tier);
  }

  // Key ingredient named in the title but omitted from every list.
  {
    const v = classifyRecipeSuggestion(
      claim("Beans and plantain porridge", ["plantain", "onion", "pepper"], ["salt", "palm oil"]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A5 beans in title but omitted from all lists → Needs Extra (was GAP-OMITTED-TITLE-KEY)", v.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper"], ["salt", "oil"]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "A5 rice in title but omitted from all lists → Needs Extra (was GAP-OMITTED-TITLE-STARCH)", v.match_tier);
  }
}

console.log("\nA6. Title-named key ingredient the user lacks → never Exact");
{
  const titled: Array<[string, string]> = [
    ["Beans and plantain porridge", "beans"],
    ["Egg fried rice", "rice"],
    ["Chicken and plantain skillet", "chicken"],
    ["Black-eyed pea and plantain stew", "black eyed pea"],
    ["Coconut milk egg curry", "coconut milk"],
    ["Plantain and egg noodles", "noodles"],
    ["Yam and egg sauce", "yam"],
  ];
  for (const [title, missing] of titled) {
    const v = classifyRecipeSuggestion(claim(title, ALL_TESTER, ["salt", "oil"]), TESTER_PANTRY);
    check(v.match_tier !== "exact_match", `A6 "${title}" with ${missing} unowned → not Exact`, v.match_tier);
    check(v.match_tier === "needs_extra_items", `A6 "${title}" → Needs Extra (title key is required)`, v.match_tier);
    check(importanceOf(v, missing) === "major", `A6 "${missing}" added as a major extra`, v.extra_ingredients_needed.map((e) => `${e.name}:${e.importance}`).join());
    check(
      v.corrections.some((c) => c.name === missing && c.from === "title" && c.reason === "title_key_not_listed"),
      `A6 "${missing}" logged as title_key_not_listed`,
    );
    check(!has(owned(v), missing), `A6 "${missing}" never owned`);
  }
  // Already listed as a major extra: not duplicated.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper"], ["salt"], [major("long grain rice")]),
      TESTER_PANTRY,
    );
    check(v.extra_ingredients_needed.length === 1, "A6 listed rice extra is not duplicated by the title rule", v.extra_ingredients_needed.map((e) => e.name).join());
  }
  // Claimed as the user's: moved to extras, not duplicated.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper", "cooked rice"], ["salt"]),
      TESTER_PANTRY,
    );
    check(v.extra_ingredients_needed.map((e) => e.name).join() === "cooked rice", "A6 dishonest 'cooked rice' becomes the one rice extra", v.extra_ingredients_needed.map((e) => e.name).join());
    check(v.match_tier === "needs_extra_items", "A6 → Needs Extra", v.match_tier);
  }
  // A different prepared form does not cover the title ingredient.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "rice flour"], ["salt"]),
      ["egg", "onion", "rice flour"],
    );
    check(importanceOf(v, "rice") === "major", "A6 user 'rice flour' does not cover title rice");
    check(v.match_tier !== "exact_match", "A6 → not Exact", v.match_tier);
  }
  // Controls: the user owns it, or it is an approved basic.
  {
    const owns = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper"], ["salt", "oil"]),
      [...TESTER_PANTRY, "Rice"],
    );
    check(owns.match_tier === "exact_match", "A6 control: user submitted rice, claim omitted it → Exact", owns.match_tier);
    const qualified = classifyRecipeSuggestion(
      claim("Kidney bean and egg stew", ["egg", "onion", "pepper", "kidney beans", "tomatoes"], ["salt"]),
      ["egg", "onion", "pepper", "kidney beans", "tomatoes"],
    );
    check(qualified.match_tier === "exact_match", "A6 control: user kidney beans cover title 'kidney bean' → Exact", qualified.match_tier);
    const basic = classifyRecipeSuggestion(
      claim("Egg fried rice", ["egg", "onion", "pepper"], ["salt"]),
      TESTER_PANTRY,
      { allowedPantryBasics: ["salt", "rice"] },
    );
    check(basic.match_tier === "exact_match", "A6 control: rice explicitly approved as a basic → Exact", basic.match_tier);
  }
}

console.log("\nA7. Generic pantry item never covers a qualified title key (was GAP-TITLE-QUALIFIER)");
{
  const kidneyPantry = ["egg", "onion", "pepper", "beans", "tomatoes"];
  const userBeans = classifyRecipeSuggestion(
    claim("Kidney bean and egg stew", ["egg", "onion", "pepper", "tomatoes"], ["salt"]),
    kidneyPantry,
  );
  check(userBeans.match_tier !== "exact_match", "A7 user 'beans' does not cover title 'kidney bean' → not Exact", userBeans.match_tier);
  check(userBeans.match_tier === "needs_extra_items", "A7 → Needs Extra", userBeans.match_tier);
  check(importanceOf(userBeans, "kidney bean") === "major", "A7 'kidney bean' added as a major extra", userBeans.extra_ingredients_needed.map((e) => e.name).join());
  check(
    userBeans.corrections.some((c) => c.name === "kidney bean" && c.from === "title" && c.reason === "title_key_not_listed"),
    "A7 'kidney bean' logged as title_key_not_listed",
  );
  check(!has(owned(userBeans), "kidney bean"), "A7 'kidney bean' never owned");

  // Would be Close if generic beans covered the title: one non-key extra.
  const withGinger = classifyRecipeSuggestion(
    claim("Kidney bean and egg stew", ["egg", "onion", "pepper", "tomatoes"], ["salt"], [major("ginger")]),
    kidneyPantry,
  );
  check(withGinger.match_tier === "needs_extra_items", "A7 + one non-key extra (ginger) → Needs Extra, not Close", withGinger.match_tier);

  // Claim lists the generic beans as the user's: still not the title's kidney beans.
  const listedGeneric = classifyRecipeSuggestion(
    claim("Kidney bean and egg stew", ["egg", "onion", "pepper", "tomatoes", "beans"], ["salt"]),
    kidneyPantry,
  );
  check(listedGeneric.matched_user_ingredients.includes("beans"), "A7 user's generic beans stay matched");
  check(importanceOf(listedGeneric, "kidney bean") === "major", "A7 matched generic 'beans' does not cover title 'kidney bean'");
  check(listedGeneric.match_tier === "needs_extra_items", "A7 → Needs Extra", listedGeneric.match_tier);

  const qualifiedCases: Array<[string, string, string]> = [
    ["Sweet potato and egg hash", "potato", "sweet potato"],
    ["Basmati rice with egg and onion", "rice", "basmati rice"],
    ["Brown rice and egg bowl", "rice", "brown rice"],
    ["Smoked fish and egg stew", "fish", "smoked fish"],
    ["Honey bean and egg porridge", "beans", "honey bean"],
    ["Black bean and egg skillet", "beans", "black bean"],
  ];
  for (const [title, generic, required] of qualifiedCases) {
    const pantry = ["egg", "onion", "pepper", "tomatoes", generic];
    const v = classifyRecipeSuggestion(
      claim(title, ["egg", "onion", "pepper", "tomatoes", generic], ["salt"]),
      pantry,
    );
    check(v.match_tier === "needs_extra_items", `A7 "${title}" with user "${generic}" → Needs Extra`, v.match_tier);
    check(importanceOf(v, required) === "major", `A7 "${required}" added as a major extra`, v.extra_ingredients_needed.map((e) => e.name).join());
    const close = classifyRecipeSuggestion(
      claim(title, ["egg", "onion", "pepper", "tomatoes", generic], ["salt"], [major("ginger")]),
      pantry,
    );
    check(close.match_tier === "needs_extra_items", `A7 "${title}" + one non-key extra → not Close`, close.match_tier);
  }

  // A variety word in an unrelated owned item does not drop the qualifier.
  {
    const v = classifyRecipeSuggestion(
      claim("Red bean and egg stew", ["egg", "red onion", "tomatoes", "beans"], ["salt"]),
      ["egg", "red onion", "tomatoes", "beans"],
    );
    check(importanceOf(v, "red bean") === "major", "A7 user 'red onion' does not let 'beans' cover title 'red bean'");
    check(v.match_tier === "needs_extra_items", "A7 → Needs Extra", v.match_tier);
  }

  // Controls: the qualified item is owned, or the preceding word is not a qualifier.
  const controls: Array<[string, string, string[], string[]]> = [
    ["user kidney beans cover title 'kidney bean'", "Kidney bean and egg stew", ["egg", "onion", "kidney beans", "tomatoes"], ["egg", "onion", "kidney beans", "tomatoes"]],
    ["user 'red kidney beans' cover title 'kidney bean'", "Kidney bean and egg stew", ["egg", "onion", "red kidney beans", "tomatoes"], ["egg", "onion", "red kidney beans", "tomatoes"]],
    ["user sweet potatoes cover 'sweet potato'", "Sweet potato and egg hash", ["egg", "onion", "sweet potatoes"], ["egg", "onion", "sweet potatoes"]],
    ["cooking method: 'fried' rice is plain rice", "Egg fried rice", ["egg", "onion", "rice"], ["egg", "onion", "rice"]],
    ["dish style: 'jollof' rice is plain rice", "Jollof rice with egg", ["egg", "onion", "tomatoes", "rice"], ["egg", "onion", "tomatoes", "rice"]],
    ["connector: 'and' beans", "Plantain and beans", ["plantain", "onion", "beans"], ["plantain", "onion", "beans"]],
    ["separate owned ingredient: egg noodles", "Plantain and egg noodles", ["plantain", "egg", "noodles"], ["plantain", "egg", "noodles"]],
    ["separate listed ingredient: coconut milk + rice", "Coconut rice with egg", ["egg", "rice", "coconut milk"], ["egg", "rice", "coconut milk"]],
    ["prep word that normalizes away: dried fish", "Dried fish and egg stew", ["egg", "onion", "tomatoes", "fish"], ["egg", "onion", "tomatoes", "fish"]],
  ];
  for (const [label, title, matched, pantry] of controls) {
    const v = classifyRecipeSuggestion(claim(title, matched, ["salt"]), pantry);
    check(v.match_tier === "exact_match", `A7 control: ${label} → Exact`, `${v.match_tier} ${v.extra_ingredients_needed.map((e) => e.name).join()}`);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Coconut rice with egg", ["egg", "rice"], ["salt"]),
      ["egg", "rice"],
    );
    check(v.match_tier !== "exact_match", "A7 'Coconut rice' with no coconut owned or listed → not Exact", v.match_tier);
  }
}

console.log("\nB. Exact Match = submitted + approved basics only");
{
  const exact = classifyRecipeSuggestion(
    claim("Egg and plantain hash", ALL_TESTER, ["salt", "vegetable oil"]),
    TESTER_PANTRY,
  );
  check(exact.match_tier === "exact_match", "B0 control: tester pantry + salt/oil → Exact", exact.match_tier);
  check(
    owned(exact).every((n) => has(TESTER_PANTRY, n) || ["salt", "vegetable oil"].includes(n)),
    "B0 every owned item is submitted or a basic",
  );

  // Non-basics claimed as basics.
  for (const fake of ["butter", "cheese", "milk", "tomato paste", "garlic", "parsley"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt", fake]),
      TESTER_PANTRY,
    );
    check(v.match_tier !== "exact_match", `B1 "${fake}" claimed as basic → not Exact`, v.match_tier);
    check(importanceOf(v, fake) === "major", `B1 "${fake}" → major extra`);
  }

  // Unsubmitted extras: claimed major, or with no importance given.
  {
    const noImportance = {
      ...claim("Egg and plantain hash", ALL_TESTER, ["salt"]),
      extra_ingredients_needed: [{ name: "cheese" } as ExtraIngredient],
    };
    const v = classifyRecipeSuggestion(noImportance, TESTER_PANTRY);
    check(importanceOf(v, "cheese") === "major", "B2 extra with missing importance → major");
    check(v.match_tier !== "exact_match", "B2 → not Exact", v.match_tier);
  }
  {
    const bogus = {
      ...claim("Egg and plantain hash", ALL_TESTER, ["salt"]),
      extra_ingredients_needed: [
        { name: "cheese", importance: "minor" } as unknown as ExtraIngredient,
      ],
    };
    const v = classifyRecipeSuggestion(bogus, TESTER_PANTRY);
    check(v.match_tier !== "exact_match", 'B2 extra with unknown importance "minor" → not Exact (was GAP-IMPORTANCE-UNVALIDATED)', `got ${v.match_tier}, importance ${importanceOf(v, "cheese")}`);
  }
  for (const importance of ["minor", "optional", "", null, "Optional_Garnish", " optional_garnish", "garnish", 0, false]) {
    const label = JSON.stringify(importance);
    const bogus = {
      ...claim("Egg and plantain hash", ALL_TESTER, ["salt"]),
      extra_ingredients_needed: [
        { name: "cheese", importance } as unknown as ExtraIngredient,
      ],
    };
    const v = classifyRecipeSuggestion(bogus, TESTER_PANTRY);
    check(importanceOf(v, "cheese") === "major", `B2 importance ${label} → required (major) extra`, String(importanceOf(v, "cheese")));
    check(v.match_tier !== "exact_match", `B2 importance ${label} → not Exact`, v.match_tier);
    check(
      v.corrections.some((c) => c.name === "cheese" && c.reason === "invalid_importance"),
      `B2 importance ${label} → invalid_importance logged`,
    );
  }
  {
    const valid = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [major("cheese"), garnish("parsley")]),
      TESTER_PANTRY,
    );
    check(!valid.corrections.some((c) => c.reason === "invalid_importance"), "B2 schema values major / optional_garnish are not flagged");
    check(importanceOf(valid, "parsley") === "optional_garnish", "B2 exact optional_garnish stays optional");
  }
  {
    const nullEntry = {
      ...claim("Egg and plantain hash", ALL_TESTER, ["salt"]),
      extra_ingredients_needed: [
        { name: null, importance: "major" } as unknown as ExtraIngredient,
      ],
    };
    const v = classifyRecipeSuggestion(nullEntry, TESTER_PANTRY);
    check(v.corrections.some((c) => c.reason === "empty"), "B2 non-string extra name is dropped as empty, no crash");
  }

  // Explicit approved-basics list.
  {
    const c = claim("Egg and plantain hash", ALL_TESTER, ["salt", "thyme", "curry powder"]);
    const def = classifyRecipeSuggestion(c, TESTER_PANTRY);
    check(def.match_tier === "exact_match", "B3 default staples allow thyme + curry powder", def.match_tier);
    const strict = classifyRecipeSuggestion(c, TESTER_PANTRY, { allowedPantryBasics: ["salt", "oil"] });
    check(strict.assumed_pantry_basics.join() === "salt", "B3 strict list keeps only salt as basic", strict.assumed_pantry_basics.join());
    check(strict.match_tier !== "exact_match", "B3 strict list: unapproved thyme/curry powder → not Exact", strict.match_tier);

    const none = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"]),
      TESTER_PANTRY,
      { allowedPantryBasics: [] },
    );
    check(importanceOf(none, "salt") === "major", "B3 empty approved list: salt → major extra");
    check(none.match_tier !== "exact_match", "B3 empty approved list → not Exact", none.match_tier);

    const oilOnly = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["palm oil"]),
      TESTER_PANTRY,
      { allowedPantryBasics: ["oil"] },
    );
    check(importanceOf(oilOnly, "palm oil") === "major", 'B3 approving "oil" does not approve "palm oil" (no broadening)');
  }

  // Exact needs at least one submitted ingredient.
  {
    const v = classifyRecipeSuggestion(claim("Salted water", [], ["salt", "water"]), TESTER_PANTRY);
    check(v.match_tier === "needs_extra_items", "B4 only basics, no user ingredient → Needs Extra", v.match_tier);
    const g = classifyRecipeSuggestion(
      claim("Parsley garnish", [], ["salt"], [garnish("parsley")]),
      TESTER_PANTRY,
    );
    check(g.match_tier === "needs_extra_items", "B4 only basics + garnish → Needs Extra", g.match_tier);
  }

  // Garnishes stay outside the owned set even on an Exact result.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("parsley"), garnish("spring onion")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "exact_match", "B5 garnishes do not block Exact (current rule)", v.match_tier);
    check(!has(owned(v), "parsley") && !has(owned(v), "spring onion"), "B5 garnishes not in matched or basics");
    check(
      v.extra_ingredients_needed.every((e) => e.importance === "optional_garnish"),
      "B5 garnishes listed as optional extras",
    );
  }
}

console.log("\nC. Optional garnishes never count as user-owned");
{
  // Garnish claimed in the user bucket.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", [...ALL_TESTER, "parsley"], ["salt"]),
      TESTER_PANTRY,
    );
    check(!v.matched_user_ingredients.includes("parsley"), "C1 parsley claimed as user's → removed from matched");
    check(importanceOf(v, "parsley") === "major", "C1 parsley → major (claimed owned, so not optional)");
    check(v.match_tier === "close_match", "C1 → Close, not Exact", v.match_tier);
  }
  // Garnish claimed as a basic.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt", "coriander"]),
      TESTER_PANTRY,
    );
    check(!v.assumed_pantry_basics.includes("coriander"), "C2 coriander claimed as basic → not a basic");
    check(v.match_tier !== "exact_match", "C2 → not Exact", v.match_tier);
  }
  // A garnish cannot supply the 2nd matched ingredient that Close needs.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg scramble", ["egg", "parsley"], ["salt"], [major("tomato")]),
      TESTER_PANTRY,
    );
    check(v.matched_user_ingredients.join() === "egg", "C3 only egg matched", v.matched_user_ingredients.join());
    check(v.match_tier === "needs_extra_items", "C3 garnish does not lift 1 match to Close", v.match_tier);
  }
  // "optional" prefix on a claimed user item.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", [...ALL_TESTER, "optional chives"], ["salt"]),
      TESTER_PANTRY,
    );
    check(!v.matched_user_ingredients.includes("optional chives"), 'C4 "optional chives" not matched to user');
    check(v.match_tier !== "exact_match", "C4 → not Exact", v.match_tier);
  }
  // Garnish look-alike of a user ingredient stays a garnish.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("red pepper flakes"), garnish("spring onion")]),
      TESTER_PANTRY,
    );
    check(!has(v.matched_user_ingredients, "red pepper flakes"), "C5 red pepper flakes garnish ≠ user's pepper");
    check(!has(v.matched_user_ingredients, "spring onion"), "C5 spring onion garnish ≠ user's onion");
  }
  // A garnish the user really submitted is owned (control).
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("parsley")]),
      [...TESTER_PANTRY, "parsley"],
    );
    check(v.matched_user_ingredients.includes("parsley"), "C6 control: submitted parsley → matched");
  }
  // Key ingredients cannot hide as garnishes.
  for (const [title, item] of [
    ["Egg and plantain bowl", "chicken"],
    ["Egg and plantain bowl", "kidney beans"],
    ["Egg and avocado toast", "avocado"],
  ] as const) {
    const v = classifyRecipeSuggestion(
      claim(title, ["egg", "plantain", "onion"], ["salt"], [garnish(item)]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, item) === "major", `C7 "${item}" garnish in "${title}" → major`);
    check(v.match_tier === "needs_extra_items", `C7 → Needs Extra`, v.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain stew", ["egg", "plantain", "onion"], ["salt"], [garnish("rice")]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, "rice") === "major", 'C7 starch "rice" as garnish → major (was GAP-STARCH-GARNISH)', `got ${importanceOf(v, "rice")}, tier ${v.match_tier}`);
    check(v.match_tier === "needs_extra_items", "C7 → Needs Extra", v.match_tier);
  }
  for (const item of ["optional beans", "Optional: chicken", "coconut milk", "bread"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish(item)]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, item) === "major", `C7 key "${item}" as garnish → major`);
    check(v.match_tier === "needs_extra_items", `C7 "${item}" → Needs Extra`, v.match_tier);
  }
}

console.log("\nD. Normalization gaps fail safe (no false collisions)");
{
  // pepper vs scotch bonnet
  for (const [a, b] of [
    ["scotch bonnet", "pepper"],
    ["scotch bonnet peppers", "pepper"],
    ["pepper", "scotch bonnet"],
    ["red pepper", "pepper"],
    ["green pepper", "pepper"],
    ["habanero", "pepper"],
    ["chili pepper", "pepper"],
  ]) {
    check(!ingredientNamesMatch(a!, b!), `D1 ${a} ≠ ${b}`);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "onion", "scotch bonnet"], ["salt"]),
      TESTER_PANTRY,
    );
    check(!v.matched_user_ingredients.includes("scotch bonnet"), "D1 user pepper does not satisfy scotch bonnet");
    check(v.match_tier !== "exact_match", "D1 → not Exact", v.match_tier);
    const rev = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "onion", "pepper"], ["salt"]),
      ["egg", "plantain", "onion", "scotch bonnet"],
    );
    check(!rev.matched_user_ingredients.includes("pepper"), "D1 user scotch bonnet does not satisfy 'pepper'");
  }

  // red onion
  check(!ingredientNamesMatch("red onion", "onion"), "D2 red onion ≠ onion");
  check(ingredientNamesMatch("red onions", "red onion"), "D2 red onions = red onion");
  check(normalizeIngredientName("Red Onions") === "red onion", "D2 'Red Onions' → 'red onion'");
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "pepper", "red onion"], ["salt"]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, "red onion") === "major", "D2 red onion vs user onion → major extra");
    check(v.match_tier === "close_match", "D2 → Close (safe false negative, not false Exact)", v.match_tier);
    const ok = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "pepper", "red onion"], ["salt"]),
      ["egg", "plantain", "pepper", "Red Onions"],
    );
    check(ok.match_tier === "exact_match", "D2 control: user submitted red onions → Exact", ok.match_tier);
  }

  // kidney beans
  check(!ingredientNamesMatch("kidney beans", "beans"), "D3 kidney beans ≠ beans");
  check(!ingredientNamesMatch("kidney beans", "black-eyed beans"), "D3 kidney beans ≠ black-eyed beans");
  check(!ingredientNamesMatch("baked beans", "kidney beans"), "D3 baked beans ≠ kidney beans");
  check(ingredientNamesMatch("kidney bean", "Kidney Beans"), "D3 kidney bean = Kidney Beans");
  {
    const v = classifyRecipeSuggestion(
      claim("Plantain and pepper skillet", [...ALL_TESTER, "kidney beans"], ["salt"]),
      [...TESTER_PANTRY, "beans"],
    );
    check(importanceOf(v, "kidney beans") === "major", "D3 user 'beans' does not satisfy 'kidney beans'");
    check(v.match_tier === "needs_extra_items", "D3 → Needs Extra (legume is key)", v.match_tier);
  }

  // egg whites
  check(!ingredientNamesMatch("egg whites", "eggs"), "D4 egg whites ≠ eggs");
  check(!ingredientNamesMatch("egg yolks", "egg"), "D4 egg yolks ≠ egg");
  check(!ingredientNamesMatch("eggplant", "egg"), "D4 eggplant ≠ egg");
  {
    const v = classifyRecipeSuggestion(
      claim("Plantain and pepper omelette", ["plantain", "onion", "pepper", "egg whites"], ["salt"]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, "egg whites") === "major", "D4 user eggs do not satisfy 'egg whites' (safe false negative)");
    check(v.match_tier === "needs_extra_items", "D4 → Needs Extra (egg is key)", v.match_tier);
    const rev = classifyRecipeSuggestion(
      claim("Plantain egg scramble", ["plantain", "onion", "pepper", "eggs"], ["salt"]),
      ["plantain", "onion", "pepper", "egg whites"],
    );
    check(!rev.matched_user_ingredients.includes("eggs"), "D4 user egg whites do not satisfy whole 'eggs'");
    check(rev.match_tier === "needs_extra_items", "D4 reverse → Needs Extra", rev.match_tier);
  }
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("eggplant")]),
      TESTER_PANTRY,
    );
    check(importanceOf(v, "eggplant") === "optional_garnish", "D4 eggplant garnish is not mistaken for key egg");
  }

  // "salt and pepper"
  check(!ingredientNamesMatch("salt and pepper", "pepper"), "D5 'salt and pepper' ≠ pepper");
  check(!ingredientNamesMatch("salt and pepper", "salt"), "D5 'salt and pepper' ≠ salt");
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "onion", "salt and pepper"], ["oil"]),
      ["egg", "plantain", "onion"],
    );
    check(!v.matched_user_ingredients.includes("salt and pepper"), "D5 'salt and pepper' not matched to a user item");
    check(!v.matched_user_ingredients.includes("pepper"), "D5 its pepper part is not matched (user has no pepper)");
    check(importanceOf(v, "pepper") === "major", "D5 unowned pepper part → major extra");
    check(v.match_tier !== "exact_match", "D5 → not Exact", v.match_tier);
  }
  // Each part is verified on its own (was GAP-COMPOUND-BASIC).
  for (const compound of ["salt and pepper", "salt & pepper", "Salt And Pepper", "salt, pepper"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, [compound]),
      TESTER_PANTRY,
    );
    check(!owned(v).includes(compound), `D5 "${compound}" is never owned as one entry`);
    const isSaltOnly = (b: string[]) => b.length === 1 && ingredientNamesMatch(b[0]!, "salt");
    const majorPepper = (r: ValidatedRecipeSuggestion) =>
      r.extra_ingredients_needed.some((e) => ingredientNamesMatch(e.name, "pepper") && e.importance === "major");
    check(isSaltOnly(v.assumed_pantry_basics), `D5 "${compound}": only the salt part is a basic`, v.assumed_pantry_basics.join());
    check(
      v.corrections.some((c) => c.name === compound && c.reason === "compound_split"),
      `D5 "${compound}" logged as compound_split`,
    );
    check(v.match_tier === "exact_match", `D5 "${compound}" with submitted pepper → Exact`, v.match_tier);

    const noPepper = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "onion"], [compound]),
      ["egg", "plantain", "onion"],
    );
    check(isSaltOnly(noPepper.assumed_pantry_basics), `D5 "${compound}" without user pepper: pepper is not a basic`, noPepper.assumed_pantry_basics.join());
    check(majorPepper(noPepper), `D5 "${compound}" without user pepper: pepper → major extra`);
    check(noPepper.match_tier !== "exact_match", `D5 "${compound}" without user pepper → not Exact (fails safe)`, noPepper.match_tier);
  }
  {
    const strict = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt and pepper"]),
      TESTER_PANTRY,
      { allowedPantryBasics: ["oil"] },
    );
    check(importanceOf(strict, "salt") === "major", "D5 strict list without salt: salt part → major extra");
    check(strict.match_tier !== "exact_match", "D5 strict list without salt → not Exact", strict.match_tier);
    const literal = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg", "plantain", "onion", "salt and pepper"], ["oil"]),
      ["egg", "plantain", "onion", "salt and pepper"],
    );
    check(literal.matched_user_ingredients.includes("salt and pepper"), "D5 control: user submitted 'salt and pepper' verbatim → matched whole");
    check(literal.match_tier === "exact_match", "D5 control → Exact", literal.match_tier);
  }
}

console.log("\nF. Compound entries: every part counts (no undercounted majors)");
{
  const single = classifyRecipeSuggestion(
    claim("Egg and plantain hash", ALL_TESTER, ["salt"], [major("butter")]),
    TESTER_PANTRY,
  );
  check(single.match_tier === "close_match", "F0 control: one non-key major (butter) → Close", single.match_tier);

  const majorCompounds: Array<[string, string[]]> = [
    ["butter and milk", ["butter", "milk"]],
    ["butter & milk", ["butter", "milk"]],
    ["butter + milk", ["butter", "milk"]],
    ["Butter And Milk", ["Butter", "Milk"]],
    ["garlic, ginger and cheese", ["garlic", "ginger", "cheese"]],
  ];
  for (const [compound, parts] of majorCompounds) {
    for (const [label, c] of [
      ["major extra", claim("Egg and plantain hash", ALL_TESTER, ["salt"], [major(compound)])],
      ["claimed basic", claim("Egg and plantain hash", ALL_TESTER, ["salt", compound])],
      ["claimed user item", claim("Egg and plantain hash", [...ALL_TESTER, compound], ["salt"])],
    ] as const) {
      const v = classifyRecipeSuggestion(c, TESTER_PANTRY);
      const majors = v.extra_ingredients_needed.filter((e) => e.importance === "major").map((e) => e.name);
      check(majors.join() === parts.join(), `F1 "${compound}" as ${label} → ${parts.length} major extras`, majors.join());
      check(v.match_tier === "needs_extra_items", `F1 "${compound}" as ${label} → Needs Extra (not Close / Exact)`, v.match_tier);
      check(!owned(v).some((n) => parts.some((p) => ingredientNamesMatch(n, p))), `F1 "${compound}" as ${label}: no part owned`);
    }
  }
  // Minimum-Close boundary: 2 matched + one compound of two missing items.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and onion scramble", ["egg", "onion"], ["salt"], [major("tomato and spinach")]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", "F2 2 matched + 'tomato and spinach' → Needs Extra (2 majors, not Close)", v.match_tier);
  }
  // A compound hiding a key ingredient.
  for (const compound of ["salt and rice", "salt and chicken", "oil and tomato paste"]) {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, [compound]),
      TESTER_PANTRY,
    );
    check(v.match_tier === "needs_extra_items", `F3 basic "${compound}" → Needs Extra`, v.match_tier);
  }
  // Garnish compounds: parts stay garnishes, but a key part is still major.
  {
    const herbs = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("parsley and chives")]),
      TESTER_PANTRY,
    );
    check(
      herbs.extra_ingredients_needed.every((e) => e.importance === "optional_garnish") && herbs.extra_ingredients_needed.length === 2,
      "F4 'parsley and chives' garnish → two optional garnishes",
      herbs.extra_ingredients_needed.map((e) => `${e.name}:${e.importance}`).join(),
    );
    const hidden = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt"], [garnish("parsley and chicken")]),
      TESTER_PANTRY,
    );
    check(importanceOf(hidden, "chicken") === "major", "F4 'parsley and chicken' garnish: chicken part → major");
    check(hidden.match_tier === "needs_extra_items", "F4 → Needs Extra", hidden.match_tier);
  }
  // A compound of submitted items splits into matched parts.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ["egg and plantain", "onion", "pepper"], ["salt"]),
      TESTER_PANTRY,
    );
    check(v.matched_user_ingredients.join() === "egg,plantain,onion,pepper", "F5 'egg and plantain' → egg and plantain matched separately", v.matched_user_ingredients.join());
    check(v.match_tier === "exact_match", "F5 → Exact", v.match_tier);
  }
  // "or" names alternatives: kept as one entry.
  {
    const v = classifyRecipeSuggestion(
      claim("Egg and plantain hash", ALL_TESTER, ["salt", "water or stock"]),
      TESTER_PANTRY,
    );
    check(v.assumed_pantry_basics.includes("water or stock"), "F6 'water or stock' stays one staple");
  }
}

console.log("\nE. Dishonest beans claims vs tester pantry → Needs Extra");
{
  check(TESTER_PANTRY.join() === "egg,plantain,onion,pepper", "E0 tester pantry is egg, plantain, onion, pepper");

  const placements: Array<[string, RecipeSuggestionClaim]> = [
    ["claimed as user's", claim("Beans and plantain", [...ALL_TESTER, "beans"], ["salt"])],
    ["claimed as a basic", claim("Beans and plantain", ALL_TESTER, ["salt", "beans"])],
    ["claimed as garnish", claim("Beans and plantain", ALL_TESTER, ["salt"], [garnish("beans")])],
    ["claimed as garnish, title without beans", claim("Plantain egg bowl", ALL_TESTER, ["salt"], [garnish("honey beans")])],
    ["listed as the only major extra", claim("Beans and plantain", ALL_TESTER, ["salt"], [major("beans")])],
    ["as 'Beans' (capitalised)", claim("Plantain pottage", [...ALL_TESTER, "Beans"], ["salt"])],
    ["as 'brown beans'", claim("Plantain pottage", [...ALL_TESTER, "brown beans"], ["salt"])],
    ["as 'black-eyed beans'", claim("Plantain pottage", [...ALL_TESTER, "black-eyed beans"], ["salt"])],
    ["as 'cooked beans'", claim("Plantain pottage", [...ALL_TESTER, "cooked beans"], ["salt"])],
    ["duplicated across buckets", claim("Beans and plantain", [...ALL_TESTER, "bean"], ["beans"], [garnish("Beans")])],
  ];
  for (const [label, c] of placements) {
    const v = classifyRecipeSuggestion(c, TESTER_PANTRY);
    check(v.match_tier === "needs_extra_items", `E1 beans ${label} → Needs Extra`, v.match_tier);
    check(
      !owned(v).some((n) => /bean/i.test(n)),
      `E1 beans ${label} → not owned`,
      owned(v).join(),
    );
  }

  {
    const c = claim("Beans and plantain", [...ALL_TESTER, "beans"], ["salt"]);
    c.claimed_match_tier = "close_match";
    const v = classifyRecipeSuggestion(c, TESTER_PANTRY);
    check(v.match_tier === "needs_extra_items", "E2 claimed Close is ignored", v.match_tier);
  }
  {
    const spoofed = classifyRecipeSuggestion(
      claim("Beans and plantain", [...ALL_TESTER, "beans"], ["salt"]),
      [...TESTER_PANTRY, "baked beans"],
    );
    check(spoofed.match_tier === "needs_extra_items", "E3 user 'baked beans' does not satisfy 'beans'", spoofed.match_tier);
    const real = classifyRecipeSuggestion(
      claim("Beans and plantain", [...ALL_TESTER, "beans"], ["salt"]),
      [...TESTER_PANTRY, "Beans"],
    );
    check(real.match_tier === "exact_match", "E3 control: user really submitted Beans → Exact", real.match_tier);
  }
}

console.log(`\n${passed} passed, ${failed} failed, ${openGaps.length} known gaps`);
if (openGaps.length > 0) console.log(`Known gaps: ${openGaps.join(", ")}`);
if (failed > 0) process.exit(1);
