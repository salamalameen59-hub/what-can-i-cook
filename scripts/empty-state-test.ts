/**
 * Home + My Kitchen empty-state regression tests.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/empty-state-test.ts
 */

import {
  kitchenMealSuggestions,
  mealsFromPantry,
  type PantryIngredient,
} from "../src/data/mock-kitchen";
import { buildHomeRecommendations } from "../src/lib/preference-matching";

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

function pantryItem(
  name: string,
  quantity = "1",
): PantryIngredient {
  return {
    id: `t-${name.toLowerCase().replace(/\s+/g, "-")}`,
    name,
    quantity,
    category: "Vegetables",
    image: "",
    imageAlt: "",
  };
}

const emptyPrefs = {
  foodPreferences: [] as string[],
  favouriteCuisines: [] as never[],
  dietaryPreferences: [] as string[],
  experienceLevel: "Home cook" as const,
};

/** Mirrors Home `recSubtitle` rules for pantry-ready state. */
function homeRecSubtitle(home: ReturnType<typeof buildHomeRecommendations>): string {
  if (home.pantryEmpty) {
    return "Add items in My Kitchen to see live pantry match";
  }
  if (home.recommended.length === 0 || home.bestPantryPercent === 0) {
    return home.closest.length > 0
      ? "No near-complete matches yet — closest ideas still need key ingredients"
      : "No pantry matches in the catalogue yet";
  }
  if (home.prefsApplied) {
    return "Prioritised by My Kitchen overlap · tastes from Profile";
  }
  return "Prioritised by My Kitchen pantry overlap";
}

console.log("\n1. Empty pantry");
{
  const kitchen = kitchenMealSuggestions([]);
  assert(kitchen.emptyPantry === true, "Kitchen flags empty pantry");
  assert(kitchen.strong.length === 0, "Kitchen strong empty");
  assert(kitchen.partial.length === 0, "Kitchen partial empty");
  assert(mealsFromPantry([]).length === 0, "mealsFromPantry still empty");

  const home = buildHomeRecommendations(emptyPrefs, {
    pantry: [],
    recommended: 4,
  });
  assert(home.pantryEmpty === true, "Home pantryEmpty");
  assert(home.bestPantryPercent === 0, "Home best % is 0 when empty pantry");
  assert(home.recommended.length === 0, "Home Recommended empty when pantry empty");
  assert(
    homeRecSubtitle(home).includes("Add items in My Kitchen"),
    "Home empty-pantry subtitle",
    homeRecSubtitle(home),
  );
  assert(
    !homeRecSubtitle(home).includes("Prioritised by My Kitchen"),
    "Empty pantry does not claim pantry prioritisation",
  );
  assert(home.somethingNew.length > 0, "Discovery Something new still available");
}

console.log("\n2. Pantry with ingredients but zero recipe matches");
{
  const pantry = [
    pantryItem("Dragon fruit"),
    pantryItem("Quinoa flour"),
    pantryItem("Durian"),
  ];
  const kitchen = kitchenMealSuggestions(pantry);
  assert(kitchen.emptyPantry === false, "Not empty pantry");
  assert(kitchen.strong.length === 0, "No strong matches");
  assert(kitchen.partial.length === 0, "No partial matches either");

  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(home.pantryEmpty === false, "Home not pantryEmpty");
  assert(home.bestPantryPercent === 0, "Home best % is 0");
  assert(home.recommended.length === 0, "Home does not pad Recommended with 0%");
  assert(
    homeRecSubtitle(home) === "No pantry matches in the catalogue yet",
    "Home honest empty subtitle when best is 0%",
    homeRecSubtitle(home),
  );
  assert(
    !homeRecSubtitle(home).toLowerCase().includes("prioritised by my kitchen"),
    "Does not claim pantry overlap prioritisation at 0%",
  );
  assert(home.somethingNew.length > 0, "Discovery rails still filled");
}

console.log("\n3. Pantry with only one-ingredient matches");
{
  const pantry = [pantryItem("Garri", "500 g")];
  const kitchen = kitchenMealSuggestions(pantry);
  assert(kitchen.emptyPantry === false, "Garri pantry not empty");
  assert(kitchen.strong.length === 0, "Garri alone has no ≥2-hit recipes");
  assert(kitchen.partial.length > 0, "Shows closest one-ingredient matches");
  assert(
    kitchen.partial.every((m) => m.matchCount === 1),
    "Partial rows are exactly one-ingredient hits",
  );
  assert(
    kitchen.partial.some((m) => m.recipe.id === "eba-tomato-stew"),
    "Eba appears as a partial for garri",
  );
  assert(
    mealsFromPantry(pantry).length === 0,
    "mealsFromPantry (≥2) still empty for garri-only",
  );

  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(
    home.recommended.length === 0,
    "Home Recommended empty — garri alone is not near-complete",
  );
  assert(home.closest.length > 0, "Home shows closest garri overlaps instead");
  assert(
    !homeRecSubtitle(home).includes("Prioritised by My Kitchen"),
    "Home does not claim pantry priority for weak overlaps",
    homeRecSubtitle(home),
  );
  assert(
    homeRecSubtitle(home).includes("still need"),
    "Home subtitle says closest ideas still need ingredients",
    homeRecSubtitle(home),
  );
}

console.log("\n4. Pantry with meaningful multi-ingredient matches");
{
  const pantry = [
    pantryItem("Rice"),
    pantryItem("Eggs", "6"),
    pantryItem("Tomatoes"),
  ];
  const kitchen = kitchenMealSuggestions(pantry);
  assert(kitchen.emptyPantry === false, "Multi pantry not empty");
  assert(kitchen.strong.length > 0, "Strong ≥2 matches present");
  assert(kitchen.partial.length === 0, "Partial suppressed when strong exists");
  assert(
    kitchen.strong.every((m) => m.matchCount >= 2),
    "Strong rows have ≥2 hits",
  );
  assert(
    mealsFromPantry(pantry).length === kitchen.strong.length,
    "mealsFromPantry agrees with strong list size",
  );

  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(
    (home.bestPantryPercent ?? 0) >= 30,
    `Home best % meaningful (got ${home.bestPantryPercent})`,
  );
  assert(home.recommended.length > 0, "Home Recommended has genuine matches");
  assert(
    home.recommended.length <= 4,
    "Home Recommended respects max slots",
  );
  assert(
    home.recommended.every(
      (r) => (r.pantry?.matchCount ?? 0) >= 1 && (r.pantry?.percent ?? 0) > 0,
    ),
    "No 0% fillers in Recommended when matches exist",
  );
  assert(
    homeRecSubtitle(home).includes("Prioritised by My Kitchen"),
    "Home pantry-priority subtitle when matches exist",
  );
  assert(
    !homeRecSubtitle(home).includes("catalogue yet"),
    "Not empty-fallback subtitle when matches exist",
  );
}

console.log("\n5. Home with best match of 0% (non-empty pantry)");
{
  const pantry = [pantryItem("Wasabi powder")];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
    somethingNew: 3,
  });
  assert(home.bestPantryPercent === 0, "bestPantryPercent is 0");
  assert(home.pantryEmpty === false, "pantry not empty");
  assert(home.recommended.length === 0, "Recommended empty — no 0% padding");
  assert(home.somethingNew.length > 0, "Something new discovery preserved");
  assert(home.discovery?.recipe != null, "Daily discovery preserved");
  const sub = homeRecSubtitle(home);
  assert(
    sub === "No pantry matches in the catalogue yet",
    "Honest empty Recommended subtitle",
    sub,
  );
  assert(!/prioritised by my kitchen/i.test(sub), "No false pantry-priority claim");
}

console.log(`\nEmpty-state tests: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
