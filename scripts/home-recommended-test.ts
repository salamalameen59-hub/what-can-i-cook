/**
 * Home Recommended pantry honesty — no 0% fillers.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/home-recommended-test.ts
 */

import {
  buildHomeRecommendations,
  isHomePantryRecommendation,
} from "../src/lib/preference-matching";
import type { PantryIngredient } from "../src/data/mock-kitchen";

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

function pantryItem(name: string, quantity = "1"): PantryIngredient {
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

console.log("\n1. Empty pantry — no fake Recommended");
{
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry: [],
    recommended: 4,
    somethingNew: 3,
  });
  assert(home.pantryEmpty === true, "pantryEmpty");
  assert(home.recommended.length === 0, "Recommended empty (no fillers)");
  assert(home.bestPantryPercent === 0, "bestPantryPercent is 0");
  assert(home.somethingNew.length > 0, "Something new discovery still filled");
  assert(home.discovery?.recipe != null, "Daily discovery still present");
}

console.log("\n2. Non-empty pantry with zero overlaps — honest empty Recommended");
{
  const pantry = [
    pantryItem("Dragon fruit"),
    pantryItem("Quinoa flour"),
    pantryItem("Wasabi powder"),
  ];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
    somethingNew: 3,
  });
  assert(home.pantryEmpty === false, "pantry not empty");
  assert(home.recommended.length === 0, "Recommended not padded with 0%");
  assert(home.bestPantryPercent === 0, "best % is 0");
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "every recommended row would be a genuine match (vacuous)",
  );
  assert(home.somethingNew.length > 0, "discovery rail Something new kept");
  assert(home.discovery?.recipe != null, "discovery hero kept");
}

console.log("\n3. Weak pantry matches (single-ingredient hits)");
{
  const pantry = [pantryItem("Garri", "500 g")];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(home.recommended.length > 0, "weak overlaps still appear in Recommended");
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "every Recommended row has matchCount ≥ 1 and % > 0",
  );
  assert(
    home.recommended.every((r) => (r.pantry?.matchCount ?? 0) >= 1),
    "no zero-hit rows",
  );
  assert(
    (home.bestPantryPercent ?? 0) > 0,
    `bestPantryPercent > 0 (got ${home.bestPantryPercent})`,
  );
  assert(
    home.recommended.length <= 4,
    "does not exceed requested limit",
  );
}

console.log("\n4. Genuine multi-ingredient matches");
{
  const pantry = [
    pantryItem("Rice"),
    pantryItem("Eggs", "6"),
    pantryItem("Tomatoes"),
  ];
  const home = buildHomeRecommendations(emptyPrefs, {
    pantry,
    recommended: 4,
  });
  assert(home.recommended.length > 0, "genuine matches returned");
  assert(
    home.recommended.every(isHomePantryRecommendation),
    "all Recommended are genuine pantry matches",
  );
  assert(
    home.recommended.some((r) => (r.pantry?.matchCount ?? 0) >= 2),
    "at least one strong (≥2) pantry match when available",
  );
  const percents = home.recommended.map((r) => r.pantry!.percent ?? 0);
  assert(
    percents.every((p, i) => i === 0 || percents[i - 1]! >= p),
    `sorted by pantry % desc (${percents.join(", ")})`,
  );
  assert(
    (home.bestPantryPercent ?? 0) >= 30,
    `best % meaningful (got ${home.bestPantryPercent})`,
  );
  assert(
    !home.recommended.some((r) => (r.pantry?.percent ?? 0) === 0),
    "no 0% recipes in Recommended",
  );
}

console.log("\n5. Prefs-only (no pantry arg) still fills Recommended");
{
  const home = buildHomeRecommendations(emptyPrefs, { recommended: 4 });
  assert(home.bestPantryPercent === null, "bestPantryPercent null without pantry");
  assert(home.recommended.length === 4, "prefs-only still fills slots");
  assert(home.pantryEmpty === false, "pantryEmpty false when pantry omitted");
}

console.log(`\nHome Recommended tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
