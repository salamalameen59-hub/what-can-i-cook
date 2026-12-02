/**
 * Automated Profile preference wiring tests.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/preference-wiring-test.ts
 *
 * In-memory localStorage mock — not a browser UI inspection.
 */

import { mealsFromPantry, type PantryIngredient } from "../src/data/mock-kitchen";
import { exploreCatalog } from "../src/data/mock-explore";
import { mockRecipes } from "../src/data/mock-recipes";
import {
  adjustTipForExperience,
  buildHomeRecommendations,
  dietaryFitForRecipe,
  orderCuisinesByPrefs,
  prioritiseExploreRecipes,
  scoreRecipeAgainstPrefs,
} from "../src/lib/preference-matching";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  PROFILE_STORAGE_KEY,
  resetProfilePrefs,
  saveProfilePrefs,
  type ProfilePrefs,
} from "../src/lib/profile-storage";

type StoreMap = Map<string, string>;

class MemoryStorage {
  store: StoreMap;

  constructor(store?: StoreMap) {
    this.store = store ?? new Map();
  }

  get length() {
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
}

function installWindow(store: StoreMap) {
  const local = new MemoryStorage(store);
  const session = new MemoryStorage();
  (globalThis as { window?: unknown }).window = {
    localStorage: local,
    sessionStorage: session,
  };
  return local;
}

let passed = 0;
let failed = 0;

function assert( cond: boolean, name: string, detail?: string) {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function tasteSlice(p: ProfilePrefs) {
  return {
    foodPreferences: p.foodPreferences,
    favouriteCuisines: p.favouriteCuisines,
    dietaryPreferences: p.dietaryPreferences,
    experienceLevel: p.experienceLevel,
  };
}

console.log("\n=== Preference wiring tests ===\n");

// --- Persist / change / reset ---
console.log("1. Prefs change & persist");
{
  const store = new Map<string, string>();
  installWindow(store);

  const first = loadProfilePrefs();
  assert(first.displayName === PROFILE_SEED.displayName, "missing key seeds once");
  assert(store.has(PROFILE_STORAGE_KEY), "seed written to wcic-profile-v1");

  const updated: ProfilePrefs = {
    ...first,
    foodPreferences: ["Spicy", "Umami"],
    favouriteCuisines: ["Japanese", "Mexican"],
    dietaryPreferences: ["Vegetarian"],
    experienceLevel: "Beginner",
    settings: {
      showCookingTips: false,
      celebrateCompletions: false,
      keepScreenAwakeHint: true,
    },
  };
  saveProfilePrefs(updated);

  installWindow(store); // simulate remount
  const reloaded = loadProfilePrefs();
  assert(
    reloaded.foodPreferences.join() === "Spicy,Umami",
    "food prefs persist",
  );
  assert(
    reloaded.favouriteCuisines.join() === "Japanese,Mexican",
    "cuisine prefs persist",
  );
  assert(
    reloaded.dietaryPreferences.join() === "Vegetarian",
    "dietary prefs persist",
  );
  assert(reloaded.experienceLevel === "Beginner", "experience persists");
  assert(reloaded.settings.showCookingTips === false, "showCookingTips persists");
  assert(
    reloaded.settings.celebrateCompletions === false,
    "celebrateCompletions persists",
  );
  assert(
    reloaded.settings.keepScreenAwakeHint === true,
    "keepScreenAwakeHint persists",
  );
}

console.log("\n2. Reset + empty/missing");
{
  const store = new Map<string, string>();
  installWindow(store);
  saveProfilePrefs({
    ...PROFILE_SEED,
    foodPreferences: ["Spicy"],
    favouriteCuisines: ["Indian"],
    dietaryPreferences: ["Vegan"],
    experienceLevel: "Chef-curious",
  });

  const reset = resetProfilePrefs();
  assert(
    reset.foodPreferences.join() === PROFILE_SEED.foodPreferences.join(),
    "reset restores seed food prefs",
  );
  assert(
    reset.favouriteCuisines.join() === PROFILE_SEED.favouriteCuisines.join(),
    "reset restores seed cuisines",
  );
  assert(reset.dietaryPreferences.length === 0, "reset clears dietary");
  assert(reset.experienceLevel === PROFILE_SEED.experienceLevel, "reset experience");

  // Empty arrays are valid and must persist without inventing matches
  const emptyTaste: ProfilePrefs = {
    ...PROFILE_SEED,
    foodPreferences: [],
    favouriteCuisines: [],
    dietaryPreferences: [],
  };
  saveProfilePrefs(emptyTaste);
  installWindow(store);
  const emptyLoaded = loadProfilePrefs();
  assert(emptyLoaded.foodPreferences.length === 0, "empty food prefs survive");
  assert(emptyLoaded.favouriteCuisines.length === 0, "empty cuisines survive");
  assert(emptyLoaded.dietaryPreferences.length === 0, "empty dietary survive");

  // Missing key after clear
  store.delete(PROFILE_STORAGE_KEY);
  installWindow(store);
  const reseeds = loadProfilePrefs();
  assert(reseeds.displayName === PROFILE_SEED.displayName, "missing key re-seeds");
}

console.log("\n3. Recommendations after preference updates");
{
  const spicyJapanese: ProfilePrefs = {
    ...PROFILE_SEED,
    foodPreferences: ["Spicy", "Umami"],
    favouriteCuisines: ["Japanese", "Chinese"],
    dietaryPreferences: [],
    experienceLevel: "Home cook",
  };
  const vegItalian: ProfilePrefs = {
    ...PROFILE_SEED,
    foodPreferences: ["Comfort"],
    favouriteCuisines: ["Italian"],
    dietaryPreferences: ["Vegetarian"],
    experienceLevel: "Beginner",
  };

  const a = buildHomeRecommendations(tasteSlice(spicyJapanese));
  const b = buildHomeRecommendations(tasteSlice(vegItalian));

  assert(a.recommended.length >= 3, "home recommended returns items");
  assert(
    a.recommended.map((r) => r.recipe.id).join("|") !==
      b.recommended.map((r) => r.recipe.id).join("|"),
    "home ranking changes when prefs change",
  );

  assert(!!a.recommended[0], "scored recommendation produced");

  // Cuisine prioritisation on Explore
  const exploreA = prioritiseExploreRecipes(exploreCatalog, tasteSlice(spicyJapanese));
  const exploreB = prioritiseExploreRecipes(exploreCatalog, tasteSlice(vegItalian));
  assert(
    exploreA[0]!.recipe.id !== exploreB[0]!.recipe.id ||
      exploreA[0]!.score.cuisine !== exploreB[0]!.score.cuisine,
    "explore top shifts with cuisine prefs",
  );

  const ordered = orderCuisinesByPrefs(
    ["Nigerian", "Italian", "Chinese", "Japanese"],
    ["Japanese", "Italian"],
  );
  assert(
    ordered[0] === "Japanese" && ordered[1] === "Italian",
    "favourite cuisines ordered first",
  );
  assert(ordered.length === 4, "non-favourite cuisines still present");
}

console.log("\n4. Dietary + cuisine honesty");
{
  const pasta = mockRecipes.find((r) => r.id === "cream-tomato-pasta")!;
  const salmon = mockRecipes.find((r) => r.id === "miso-glazed-salmon")!;
  const chicken = mockRecipes.find((r) => r.id === "lemon-herb-chicken")!;

  assert(
    dietaryFitForRecipe(pasta, ["Vegetarian"]) === "compatible" ||
      dietaryFitForRecipe(pasta, ["Vegetarian"]) === "unknown",
    "vegetarian pasta is compatible or unknown (not false conflict)",
  );
  assert(
    dietaryFitForRecipe(salmon, ["Vegetarian"]) === "likely_conflict",
    "salmon conflicts with vegetarian",
  );
  assert(
    dietaryFitForRecipe(chicken, ["Vegetarian"]) === "likely_conflict",
    "chicken conflicts with vegetarian",
  );
  assert(
    dietaryFitForRecipe(pasta, ["Dairy-free"]) === "likely_conflict",
    "creamy pasta conflicts with dairy-free",
  );

  const vegScore = scoreRecipeAgainstPrefs(pasta, {
    foodPreferences: [],
    favouriteCuisines: ["Italian"],
    dietaryPreferences: ["Vegetarian"],
    experienceLevel: "Home cook",
  });
  assert(vegScore.cuisine > 0, "italian cuisine boosts pasta");
  assert(
    vegScore.reasonLabel === null ||
      !/perfect match|certified|guaranteed/i.test(vegScore.reasonLabel),
    "never claims certified/perfect dietary match",
  );

  // Soft demotion still leaves recipe discoverable (rank, not filter)
  const ranked = prioritiseExploreRecipes(exploreCatalog, {
    foodPreferences: [],
    favouriteCuisines: [],
    dietaryPreferences: ["Vegetarian"],
    experienceLevel: "Home cook",
  });
  assert(
    ranked.some((r) => r.recipe.id.includes("salmon") || r.score.dietaryFit === "likely_conflict"),
    "conflicting recipes still listed (not hard-filtered)",
  );
  assert(
    ranked.length === exploreCatalog.length,
    "explore prioritise keeps full catalog length",
  );
}

console.log("\n5. Ingredient discovery considers dietary");
{
  const pantry: PantryIngredient[] = [
    {
      id: "1",
      name: "Pasta",
      quantity: "1 pack",
      category: "Grains and staples",
      image: "",
      imageAlt: "",
    },
    {
      id: "2",
      name: "Tomato",
      quantity: "4",
      category: "Vegetables",
      image: "",
      imageAlt: "",
    },
    {
      id: "3",
      name: "Garlic",
      quantity: "1 head",
      category: "Vegetables",
      image: "",
      imageAlt: "",
    },
    {
      id: "4",
      name: "Salmon",
      quantity: "2 fillets",
      category: "Proteins",
      image: "",
      imageAlt: "",
    },
    {
      id: "5",
      name: "Miso",
      quantity: "1 jar",
      category: "Spices and seasonings",
      image: "",
      imageAlt: "",
    },
    {
      id: "6",
      name: "Honey",
      quantity: "1 jar",
      category: "Spices and seasonings",
      image: "",
      imageAlt: "",
    },
  ];

  const plain = mealsFromPantry(pantry, 6, { dietaryPreferences: [] });
  const veg = mealsFromPantry(pantry, 6, {
    dietaryPreferences: ["Vegetarian"],
  });
  assert(plain.length > 0, "pantry suggestions without dietary");
  assert(veg.length > 0, "pantry suggestions with dietary still return");
  // Vegetarian should not invent a dietary match label on pantry overlap
  assert(
    veg.every(
      (m) =>
        /pantry match|available|Ingredients unknown|Add pantry/i.test(
          m.matchLabel,
        ) &&
        !/dietary match|perfect for your diet/i.test(m.matchLabel),
    ),
    "pantry labels stay pantry-honest (no false dietary match claim)",
  );
}

console.log("\n6. Experience tip tone (steps unchanged)");
{
  const tip = "Keep heat medium; garlic turns bitter if it browns hard.";
  const beginner = adjustTipForExperience(tip, "Beginner");
  const chef = adjustTipForExperience(tip, "Chef-curious");
  const home = adjustTipForExperience(tip, "Home cook");
  assert(home === tip, "home cook leaves tip intact");
  assert(
    (beginner?.length ?? 0) > tip.length,
    "beginner tip is more verbose",
  );
  assert((chef?.length ?? 0) <= tip.length, "chef-curious tip is shorter or equal");
  assert(
    adjustTipForExperience(undefined, "Beginner") === undefined,
    "missing tip stays missing",
  );
}

console.log(
  `\n=== Results: ${passed} passed, ${failed} failed ===\n`,
);

if (failed > 0) {
  process.exit(1);
}
