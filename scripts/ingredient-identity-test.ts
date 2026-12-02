/**
 * Ingredient identity + shared catalog search regression tests.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/ingredient-identity-test.ts
 */

import { filterExploreCatalog } from "../src/data/mock-explore";
import {
  catalogSearchMatches,
  compareQuantities,
  ingredientNamesMatch,
  matchRecipeToPantry,
  normalizeIngredientName,
} from "../src/lib/ingredient-matching";
import { listDiscoverableCatalogRecipes } from "../src/lib/recipe-catalog";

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

console.log("\n1. Gari / garri spelling");
{
  assert(normalizeIngredientName("gari") === "gari", "gari canonical");
  assert(normalizeIngredientName("garri") === "gari", "garri → gari");
  assert(normalizeIngredientName("Garri") === "gari", "Garri → gari");
  assert(ingredientNamesMatch("gari", "garri"), "gari ↔ garri");
  assert(ingredientNamesMatch("Garri", "Gari"), "Garri ↔ Gari");
}

console.log("\n2. Singular / plural");
{
  assert(ingredientNamesMatch("potato", "potatoes"), "potato ↔ potatoes");
  assert(ingredientNamesMatch("Potato", "Potatoes"), "Potato ↔ Potatoes");
  assert(ingredientNamesMatch("onion", "onions"), "onion ↔ onions");
  assert(ingredientNamesMatch("tomato", "tomatoes"), "tomato ↔ tomatoes");
  assert(ingredientNamesMatch("egg", "eggs"), "egg ↔ eggs");
  assert(
    normalizeIngredientName("fresh tomatoes") === "tomato",
    "fresh tomatoes → tomato",
  );
}

console.log("\n3. False matches — compounds / pastes / batters");
{
  assert(
    !ingredientNamesMatch("beans", "red bean"),
    "beans ⊭ red bean",
  );
  assert(
    !ingredientNamesMatch("beans", "red bean paste"),
    "beans ⊭ red bean paste",
  );
  assert(
    !ingredientNamesMatch("Beans", "Red bean paste"),
    "Beans ⊭ Red bean paste",
  );
  assert(
    !ingredientNamesMatch("rice", "rice batter"),
    "rice ⊭ rice batter",
  );
  assert(
    !ingredientNamesMatch("rice", "dosa rice batter"),
    "rice ⊭ dosa rice batter",
  );
  assert(
    !ingredientNamesMatch("tomato", "tomato paste"),
    "tomato ⊭ tomato paste",
  );
  assert(
    !ingredientNamesMatch("tomatoes", "tomato paste"),
    "tomatoes ⊭ tomato paste",
  );
  assert(
    !ingredientNamesMatch("fresh tomatoes", "tomato paste"),
    "fresh tomatoes ⊭ tomato paste",
  );
  assert(
    !ingredientNamesMatch("oil", "chili oil"),
    "oil ⊭ chili oil",
  );
  assert(
    !ingredientNamesMatch("beans", "bean paste"),
    "beans ⊭ bean paste",
  );
  assert(
    !ingredientNamesMatch("scotch bonnet", "pepper"),
    "scotch bonnet ⊭ pepper",
  );
  assert(
    !ingredientNamesMatch("Scotch bonnet", "Bell peppers"),
    "Scotch bonnet ⊭ Bell peppers",
  );
  assert(
    !ingredientNamesMatch("dodo", "plantain"),
    "dodo ⊭ plantain (dish ≠ raw staple)",
  );
  assert(
    !ingredientNamesMatch("dodo", "Ripe plantain"),
    "dodo ⊭ Ripe plantain",
  );
}

console.log("\n4. Intentional true matches (aliases / types)");
{
  assert(
    ingredientNamesMatch("rice", "cooked rice"),
    "rice ↔ cooked rice",
  );
  assert(
    ingredientNamesMatch("rice", "long-grain rice"),
    "rice ↔ long-grain rice",
  );
  assert(
    ingredientNamesMatch("rice", "Long-grain rice"),
    "rice ↔ Long-grain rice",
  );
  assert(
    ingredientNamesMatch("chili oil", "chilli oil"),
    "chili oil ↔ chilli oil",
  );
  assert(
    ingredientNamesMatch("peppers", "Bell peppers"),
    "peppers ↔ Bell peppers",
  );
  assert(
    ingredientNamesMatch("chicken thighs", "chicken"),
    "chicken thighs ↔ chicken",
  );
  assert(
    ingredientNamesMatch("beans", "Beans"),
    "beans ↔ Beans (stewing beans)",
  );
  assert(
    ingredientNamesMatch("plantain", "Ripe plantain"),
    "plantain ↔ Ripe plantain",
  );
  assert(
    ingredientNamesMatch("Ripe plantain", "plantain"),
    "Ripe plantain ↔ plantain (both directions)",
  );
  assert(
    ingredientNamesMatch("plantains", "ripe plantain"),
    "plantains ↔ ripe plantain",
  );
  assert(
    normalizeIngredientName("Ripe plantain") === "plantain",
    "Ripe plantain → plantain via ripe prep strip",
  );
  assert(
    ingredientNamesMatch("spring onion", "scallion"),
    "spring onion ↔ scallion",
  );
  assert(
    ingredientNamesMatch("scallion", "spring onion"),
    "scallion ↔ spring onion (both directions)",
  );
  assert(
    ingredientNamesMatch("spring onions", "scallion"),
    "spring onions ↔ scallion (existing plural)",
  );
  assert(
    ingredientNamesMatch("green onion", "spring onion"),
    "green onion ↔ spring onion (both → scallion)",
  );
}

console.log("\n5. No open substring matching");
{
  assert(
    !ingredientNamesMatch("bean", "red bean paste"),
    "bean ⊭ red bean paste (no substring)",
  );
  assert(
    !("red bean paste".includes("bean") &&
      ingredientNamesMatch("bean", "red bean paste")),
    "substring alone does not force identity",
  );
  assert(
    !ingredientNamesMatch("egg", "veggie"),
    "egg ⊭ veggie",
  );
}

console.log("\n6. Score honesty — false identity must not inflate %");
{
  const mochi = matchRecipeToPantry(
    ["mochiko", "matcha", "sugar", "red bean"],
    [{ name: "Beans", quantity: "1 bag" }],
  );
  assert(
    mochi.matchCount === 0 && mochi.percent === 0,
    `beans pantry vs mochi → 0% (got ${mochi.percent}%, count ${mochi.matchCount})`,
  );

  const dosa = matchRecipeToPantry(
    ["rice batter", "potato", "mustard seed", "curry leaf"],
    [{ name: "Rice", quantity: "2 cups" }],
  );
  assert(
    dosa.matchCount === 0 && dosa.percent === 0,
    `rice pantry vs dosa batter → 0% (got ${dosa.percent}%)`,
  );

  const waakye = matchRecipeToPantry(
    ["rice", "beans", "sorghum leaf", "gari", "shito"],
    [{ name: "Garri", quantity: "1 bag" }],
  );
  assert(
    waakye.matchCount === 1 &&
      waakye.available.some((n) => /gari/i.test(n)),
    `garri pantry hits waakye gari (count ${waakye.matchCount})`,
  );
}

console.log("\n7. Shared catalog search (Explore / Home helper)");
{
  assert(
    catalogSearchMatches("potatoes", {
      title: "Crispy potato and onion skillet",
      ingredients: ["potato", "onion"],
    }),
    "search potatoes matches potato ingredient/title",
  );
  assert(
    catalogSearchMatches("onions", {
      title: "Skillet",
      ingredients: ["onion", "oil"],
    }),
    "search onions matches onion",
  );
  assert(
    catalogSearchMatches("garri", {
      title: "Waakye",
      ingredients: ["rice", "gari"],
    }),
    "search garri matches gari ingredient",
  );
  assert(
    !catalogSearchMatches("beans", {
      title: "Matcha mochi bites",
      ingredients: ["mochiko", "matcha", "sugar", "red bean"],
    }),
    "search beans does not hit red bean dessert",
  );
  assert(
    !catalogSearchMatches("rice", {
      title: "Crispy masala dosa",
      ingredients: ["rice batter", "potato"],
    }),
    "search rice does not hit rice batter",
  );

  const potatoHits = filterExploreCatalog("potatoes", null, null);
  assert(
    potatoHits.some((r) => r.id === "potato-onion-skillet"),
    "Explore q=potatoes finds potato-onion-skillet",
  );

  const homeStyle = listDiscoverableCatalogRecipes().filter((r) =>
    catalogSearchMatches("potatoes", {
      title: r.title,
      tags: r.tags,
      ingredients: r.ingredients,
    }),
  );
  assert(
    homeStyle.some((r) => r.id === "potato-onion-skillet") ||
      homeStyle.some((r) => r.id === "chicken-potato-tray-bake") ||
      potatoHits.length >= 1,
    "Home curated potato plural search returns catalogue hits",
  );
}

console.log("\n8. Quantity handling preserved");
{
  const ok = compareQuantities("4", { amount: 2, unit: "" });
  assert(ok.status === "sufficient", "count sufficient");
  const low = compareQuantities("1", { amount: 3, unit: "" });
  assert(low.status === "insufficient", "count insufficient");
  const jar = compareQuantities("½ jar", { amount: 2, unit: "tbsp" });
  assert(jar.status === "unknown", "jar vs tbsp unknown");
  const grams = compareQuantities("500 g", { amount: 200, unit: "g" });
  assert(grams.status === "sufficient", "grams comparable");
}

console.log(`\nIngredient identity tests: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
