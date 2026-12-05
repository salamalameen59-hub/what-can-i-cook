import {
  type CuisineId,
  type ExploreRecipe,
} from "@/data/mock-explore";
import { type MockRecipe } from "@/data/mock-recipes";
import {
  type PantryLike,
  type RecipePantryMatch,
} from "@/lib/ingredient-matching";
import {
  assessPantryRecommendation,
  matchRecipeIdToPantry,
} from "@/lib/pantry-match";
import {
  cuisineForRecipeId,
  listDiscoverableCatalogRecipes,
} from "@/lib/recipe-catalog";
import { resolveRecipeId } from "@/data/mock-recipe-details";
import type {
  CookingExperience,
  ProfilePrefs,
} from "@/lib/profile-storage";

/** Soft dietary signals — never treated as certified allergen / medical claims. */
export type DietaryFit =
  | "compatible"
  | "likely_conflict"
  | "unknown";

export type PrefScoreBreakdown = {
  food: number;
  cuisine: number;
  dietary: number;
  experience: number;
  total: number;
  dietaryFit: DietaryFit;
  /** Honest label — only set when we have real signal; never invents a match. */
  reasonLabel: string | null;
};

export type RankedRecipe<T extends MockRecipe = MockRecipe> = {
  recipe: T;
  score: PrefScoreBreakdown;
  /** Live pantry overlap — set when pantry was passed to ranking. */
  pantry?: RecipePantryMatch;
};

const MEAT_TOKENS = [
  "chicken",
  "beef",
  "pork",
  "lamb",
  "bacon",
  "sausage",
  "suya",
  "pepperoni",
  "ham",
];

const FISH_TOKENS = [
  "salmon",
  "fish",
  "tuna",
  "shrimp",
  "prawn",
  "seafood",
  "stockfish",
  "anchovy",
];

const DAIRY_TOKENS = [
  "cream",
  "milk",
  "butter",
  "cheese",
  "parmesan",
  "feta",
  "yogurt",
  "yoghurt",
  "mascarpone",
];

const GLUTEN_TOKENS = [
  "pasta",
  "noodles",
  "flour",
  "bread",
  "tortilla",
  "naan",
  "pastry",
  "wheat",
  "bun",
  "flatbread",
];

const NUT_TOKENS = ["peanut", "almond", "cashew", "walnut", "nut", "pistachio"];

const FOOD_TAG_ALIASES: Record<string, string[]> = {
  Spicy: ["spicy", "chili", "chilli", "harissa", "suya", "pepper"],
  Comfort: ["comfort", "hearty", "creamy", "rich"],
  Quick: ["quick", "weeknight", "no-cook"],
  "Fresh & light": ["fresh", "salad", "light", "no-cook"],
  Hearty: ["hearty", "rich", "comfort", "one-pot"],
  "Sweet tooth": ["sweet", "dessert", "chewy", "fried"],
  Umami: ["umami", "miso", "soy", "seafood"],
  "One-pan": ["one-pan", "one-pot", "skillet"],
};

function haystack(recipe: MockRecipe): string {
  return [
    recipe.title,
    ...recipe.tags,
    ...recipe.ingredients,
    recipe.difficulty ?? "",
  ]
    .join(" ")
    .toLowerCase();
}

function hasAnyToken(text: string, tokens: string[]): boolean {
  return tokens.some((t) => text.includes(t));
}

function looksVegetarianFriendly(recipe: MockRecipe): boolean {
  const tags = recipe.tags.map((t) => t.toLowerCase());
  if (tags.some((t) => t === "vegetarian" || t === "veggie")) return true;
  const text = haystack(recipe);
  if (hasAnyToken(text, MEAT_TOKENS) || hasAnyToken(text, FISH_TOKENS)) {
    return false;
  }
  return tags.includes("fresh") || tags.includes("no-cook");
}

function looksVeganFriendly(recipe: MockRecipe): boolean {
  if (!looksVegetarianFriendly(recipe)) return false;
  const text = haystack(recipe);
  if (hasAnyToken(text, DAIRY_TOKENS)) return false;
  if (/\begg\b|\beggs\b/.test(text)) return false;
  const tags = recipe.tags.map((t) => t.toLowerCase());
  return tags.includes("vegan") || tags.includes("veggie");
}

function looksPescatarianFriendly(recipe: MockRecipe): boolean {
  const text = haystack(recipe);
  if (hasAnyToken(text, ["chicken", "beef", "pork", "lamb", "bacon", "suya"])) {
    return false;
  }
  return true;
}

/**
 * Soft dietary fit from mock tags/ingredients only.
 * Returns "unknown" when we cannot honestly assert compatibility.
 */
export function dietaryFitForRecipe(
  recipe: MockRecipe,
  dietaryPreferences: string[],
): DietaryFit {
  if (!dietaryPreferences.length) return "unknown";

  let sawConflict = false;
  let sawCompatible = false;

  for (const pref of dietaryPreferences) {
    const text = haystack(recipe);
    switch (pref) {
      case "Vegetarian": {
        if (hasAnyToken(text, MEAT_TOKENS) || hasAnyToken(text, FISH_TOKENS)) {
          sawConflict = true;
        } else if (looksVegetarianFriendly(recipe)) {
          sawCompatible = true;
        }
        break;
      }
      case "Vegan": {
        if (
          hasAnyToken(text, MEAT_TOKENS) ||
          hasAnyToken(text, FISH_TOKENS) ||
          hasAnyToken(text, DAIRY_TOKENS) ||
          /\begg\b|\beggs\b/.test(text)
        ) {
          sawConflict = true;
        } else if (looksVeganFriendly(recipe)) {
          sawCompatible = true;
        }
        break;
      }
      case "Pescatarian": {
        if (!looksPescatarianFriendly(recipe)) sawConflict = true;
        else if (hasAnyToken(text, FISH_TOKENS)) sawCompatible = true;
        break;
      }
      case "Gluten-free": {
        if (hasAnyToken(text, GLUTEN_TOKENS)) sawConflict = true;
        break;
      }
      case "Dairy-free": {
        if (hasAnyToken(text, DAIRY_TOKENS)) sawConflict = true;
        break;
      }
      case "Nut-free": {
        if (hasAnyToken(text, NUT_TOKENS)) sawConflict = true;
        break;
      }
      case "Low carb": {
        if (
          hasAnyToken(text, [
            "rice",
            "pasta",
            "noodles",
            "bread",
            "potato",
            "plantain",
            "tortilla",
          ])
        ) {
          sawConflict = true;
        }
        break;
      }
      case "Halal-friendly": {
        if (hasAnyToken(text, ["pork", "bacon", "ham", "lard"])) {
          sawConflict = true;
        }
        break;
      }
      default:
        break;
    }
  }

  if (sawConflict) return "likely_conflict";
  if (sawCompatible) return "compatible";
  return "unknown";
}

function foodPreferenceScore(
  recipe: MockRecipe,
  foodPreferences: string[],
): number {
  if (!foodPreferences.length) return 0;
  const text = haystack(recipe);
  let hits = 0;
  for (const pref of foodPreferences) {
    const aliases = FOOD_TAG_ALIASES[pref] ?? [pref.toLowerCase()];
    if (aliases.some((a) => text.includes(a))) hits += 1;
  }
  return hits;
}

function cuisineScore(
  recipe: MockRecipe,
  favouriteCuisines: CuisineId[],
): number {
  if (!favouriteCuisines.length) return 0;
  const cuisine =
    "cuisine" in recipe && typeof (recipe as ExploreRecipe).cuisine === "string"
      ? (recipe as ExploreRecipe).cuisine
      : cuisineForRecipeId(recipe.id);
  if (!cuisine) return 0;
  return favouriteCuisines.includes(cuisine) ? 3 : 0;
}

function dietaryScore(
  fit: DietaryFit,
): { score: number; labelHint: string | null } {
  if (fit === "likely_conflict") return { score: -4, labelHint: null };
  if (fit === "compatible") {
    // Soft boost only — copy must not claim certified match
    return { score: 2, labelHint: "Fits your dietary prefs (mock signal)" };
  }
  return { score: 0, labelHint: null };
}

function experienceScore(
  recipe: MockRecipe,
  experienceLevel: CookingExperience,
): number {
  const diff = recipe.difficulty ?? "Medium";
  switch (experienceLevel) {
    case "Beginner":
      if (diff === "Easy") return 1;
      if (diff === "Chef") return -1;
      return 0;
    case "Home cook":
      return 0;
    case "Confident":
      if (diff === "Medium" || diff === "Chef") return 1;
      return 0;
    case "Chef-curious":
      if (diff === "Chef") return 2;
      if (diff === "Medium") return 1;
      return 0;
    default:
      return 0;
  }
}

function buildReasonLabel(
  recipe: MockRecipe,
  prefs: Pick<
    ProfilePrefs,
    "foodPreferences" | "favouriteCuisines" | "dietaryPreferences"
  >,
  food: number,
  cuisine: number,
  dietaryFit: DietaryFit,
  dietaryLabel: string | null,
): string | null {
  const parts: string[] = [];
  const cuisineId =
    "cuisine" in recipe && typeof (recipe as ExploreRecipe).cuisine === "string"
      ? (recipe as ExploreRecipe).cuisine
      : cuisineForRecipeId(recipe.id);

  if (cuisine > 0 && cuisineId) {
    parts.push(`Favourite cuisine · ${cuisineId}`);
  }

  if (food > 0) {
    const matched = prefs.foodPreferences.filter((pref) => {
      const aliases = FOOD_TAG_ALIASES[pref] ?? [pref.toLowerCase()];
      const text = haystack(recipe);
      return aliases.some((a) => text.includes(a));
    });
    if (matched.length) {
      parts.push(`Taste · ${matched.slice(0, 2).join(", ")}`);
    }
  }

  // Dietary: only mention soft signal / demotion — never "perfect match"
  if (dietaryFit === "compatible" && dietaryLabel) {
    parts.push(dietaryLabel);
  } else if (dietaryFit === "likely_conflict" && prefs.dietaryPreferences.length) {
    parts.push("May conflict with dietary prefs");
  }

  if (!parts.length) return null;
  return parts.join(" · ");
}

/** Score one recipe against profile prefs. Pure — safe for tests. */
export function scoreRecipeAgainstPrefs(
  recipe: MockRecipe,
  prefs: Pick<
    ProfilePrefs,
    | "foodPreferences"
    | "favouriteCuisines"
    | "dietaryPreferences"
    | "experienceLevel"
  >,
): PrefScoreBreakdown {
  const food = foodPreferenceScore(recipe, prefs.foodPreferences);
  const cuisine = cuisineScore(recipe, prefs.favouriteCuisines);
  const fit = dietaryFitForRecipe(recipe, prefs.dietaryPreferences);
  const { score: dietary, labelHint } = dietaryScore(fit);
  const experience = experienceScore(recipe, prefs.experienceLevel);
  const total = food + cuisine + dietary + experience;
  const reasonLabel = buildReasonLabel(
    recipe,
    prefs,
    food,
    cuisine,
    fit,
    labelHint,
  );

  return {
    food,
    cuisine,
    dietary,
    experience,
    total,
    dietaryFit: fit,
    reasonLabel,
  };
}

function stableTieBreak(a: MockRecipe, b: MockRecipe): number {
  return a.title.localeCompare(b.title);
}

/** Rank recipes by preference score (desc). Does not drop non-matching recipes. */
export function rankRecipesByPrefs<T extends MockRecipe>(
  recipes: T[],
  prefs: Pick<
    ProfilePrefs,
    | "foodPreferences"
    | "favouriteCuisines"
    | "dietaryPreferences"
    | "experienceLevel"
  >,
): RankedRecipe<T>[] {
  return recipes
    .map((recipe) => ({
      recipe,
      score: scoreRecipeAgainstPrefs(recipe, prefs),
    }))
    .sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      return stableTieBreak(a.recipe, b.recipe);
    });
}

/** Same discoverable curated catalogue as Home ingredient search. */
const HOME_POOL: MockRecipe[] = listDiscoverableCatalogRecipes();

export type HomeRecommendations = {
  /**
   * Pantry-backed recommendations only when a pantry was supplied:
   * near-complete matches per `assessPantryRecommendation` (never padded
   * with weak overlaps or 0% fillers). Empty when the pantry is empty or
   * nothing is near-complete. Without a pantry (prefs-only / still loading),
   * soft preference ranking fills as before.
   */
  recommended: RankedRecipe[];
  /**
   * Closest partial overlaps (≥1 hit) — only when a non-empty pantry has no
   * near-complete match. UI must frame these as needing more ingredients.
   */
  closest: RankedRecipe[];
  discovery: RankedRecipe;
  somethingNew: RankedRecipe[];
  /** True when prefs actually changed ranking vs a neutral empty prefs baseline. */
  prefsApplied: boolean;
  /**
   * Best pantry % among Recommended when a pantry was supplied.
   * `null` when pantry was not passed (still loading / not attached).
   * `0` when pantry was supplied but Recommended is empty.
   */
  bestPantryPercent: number | null;
  /** True when pantry was supplied and has zero items. */
  pantryEmpty: boolean;
};

/** Near-complete pantry match for Home Recommended (shared strong rule). */
export function isHomePantryRecommendation(row: RankedRecipe): boolean {
  if (!row.pantry) return false;
  return assessPantryRecommendation(row.recipe, row.pantry).strong;
}

function hasPantryOverlap(row: RankedRecipe): boolean {
  return (row.pantry?.matchCount ?? 0) >= 1 && (row.pantry?.percent ?? 0) > 0;
}

function emptyTastePrefs(): Pick<
  ProfilePrefs,
  | "foodPreferences"
  | "favouriteCuisines"
  | "dietaryPreferences"
  | "experienceLevel"
> {
  return {
    foodPreferences: [],
    favouriteCuisines: [],
    dietaryPreferences: [],
    experienceLevel: "Home cook",
  };
}

export type HomeRecOptions = {
  recommended?: number;
  somethingNew?: number;
  /** When set, Home rails prioritise live pantry overlap over static catalog labels. */
  pantry?: PantryLike[];
};

function attachPantryMatch<T extends MockRecipe>(
  ranked: RankedRecipe<T>[],
  pantry: PantryLike[] | undefined,
): RankedRecipe<T>[] {
  if (!pantry) return ranked;
  return ranked.map((r) => ({
    ...r,
    pantry: matchRecipeIdToPantry(
      r.recipe.id,
      pantry,
      r.recipe.ingredients,
    ),
  }));
}

function pantryPercent(r: RankedRecipe): number {
  return r.pantry?.percent ?? 0;
}

function takeUniqueRankedRecipes(
  ranked: RankedRecipe[],
  limit: number,
): RankedRecipe[] {
  const seen = new Set<string>();
  const out: RankedRecipe[] = [];

  for (const row of ranked) {
    const canonicalId = resolveRecipeId(row.recipe.id);
    if (seen.has(canonicalId)) continue;
    seen.add(canonicalId);
    out.push(row);
    if (out.length >= limit) break;
  }

  return out;
}

/**
 * Build Home recommendation rails from profile prefs + optional live pantry.
 * Soft rank, no hard filter. Pantry labels are never dietary claims;
 * static catalog `matchLabel` is never used as a pantry invent.
 */
export function buildHomeRecommendations(
  prefs: Pick<
    ProfilePrefs,
    | "foodPreferences"
    | "favouriteCuisines"
    | "dietaryPreferences"
    | "experienceLevel"
  >,
  limits: HomeRecOptions = { recommended: 4, somethingNew: 3 },
): HomeRecommendations {
  const recLimit = limits.recommended ?? 4;
  const newLimit = limits.somethingNew ?? 3;
  const pantry = limits.pantry;

  const prefRanked = attachPantryMatch(
    rankRecipesByPrefs(HOME_POOL, prefs),
    pantry,
  );
  const baseline = rankRecipesByPrefs(HOME_POOL, emptyTastePrefs());
  const prefsApplied =
    prefRanked.map((r) => r.recipe.id).join("|") !==
      baseline.map((r) => r.recipe.id).join("|") ||
    prefs.foodPreferences.length > 0 ||
    prefs.favouriteCuisines.length > 0 ||
    prefs.dietaryPreferences.length > 0;

  // Full pool ranked for discovery rails (may include 0% when pantry attached)
  const ranked = [...prefRanked].sort((a, b) => {
    if (pantry) {
      const pa = pantryPercent(a);
      const pb = pantryPercent(b);
      if (pb !== pa) return pb - pa;
      const ca = a.pantry?.matchCount ?? 0;
      const cb = b.pantry?.matchCount ?? 0;
      if (cb !== ca) return cb - ca;
    }
    // Soft dietary demotion still applies
    const aConflict = a.score.dietaryFit === "likely_conflict" ? 1 : 0;
    const bConflict = b.score.dietaryFit === "likely_conflict" ? 1 : 0;
    if (aConflict !== bConflict) return aConflict - bConflict;
    if (b.score.total !== a.score.total) return b.score.total - a.score.total;
    return a.recipe.title.localeCompare(b.recipe.title);
  });

  // Recommended: with a pantry, only real overlaps — never pad with 0% fillers.
  // Empty pantry → empty list (honest empty state). No pantry arg → prefs fill.
  let recommended: RankedRecipe[];
  let closest: RankedRecipe[] = [];
  if (pantry == null) {
    recommended = takeUniqueRankedRecipes(ranked, recLimit);
  } else if (pantry.length === 0) {
    recommended = [];
  } else {
    recommended = takeUniqueRankedRecipes(
      ranked.filter(isHomePantryRecommendation),
      recLimit,
    );
    if (recommended.length === 0) {
      closest = takeUniqueRankedRecipes(ranked.filter(hasPantryOverlap), recLimit);
    }
  }

  // Discovery: stretch pick that isn't the top pantry recommendation
  const topPantryId = (recommended[0] ?? closest[0])?.recipe.id;
  const discovery =
    ranked.find((r) => r.recipe.id !== topPantryId) ?? ranked[0]!;

  // Something new: prefer stretch beyond favourite cuisines (discovery rail)
  const somethingNew = [...prefRanked].sort((a, b) => {
    const aFav = a.score.cuisine > 0 ? 0 : 1;
    const bFav = b.score.cuisine > 0 ? 0 : 1;
    if (bFav !== aFav) return bFav - aFav;
    const aConflict = a.score.dietaryFit === "likely_conflict" ? 1 : 0;
    const bConflict = b.score.dietaryFit === "likely_conflict" ? 1 : 0;
    if (aConflict !== bConflict) return aConflict - bConflict;
    if (pantry) {
      const pa = pantryPercent(a);
      const pb = pantryPercent(b);
      if (pb !== pa) return pb - pa;
    }
    return b.score.total - a.score.total;
  });

  const bestPantryPercent =
    pantry == null
      ? null
      : recommended.reduce(
          (best, row) => Math.max(best, row.pantry?.percent ?? 0),
          0,
        );

  return {
    recommended,
    closest,
    discovery,
    somethingNew: takeUniqueRankedRecipes(somethingNew, newLimit),
    prefsApplied,
    bestPantryPercent,
    pantryEmpty: pantry != null && pantry.length === 0,
  };
}

/** Prioritise Explore catalog / lists by favourite cuisines + dietary soft signals. */
export function prioritiseExploreRecipes(
  recipes: ExploreRecipe[],
  prefs: Pick<
    ProfilePrefs,
    | "foodPreferences"
    | "favouriteCuisines"
    | "dietaryPreferences"
    | "experienceLevel"
  >,
): RankedRecipe<ExploreRecipe>[] {
  return rankRecipesByPrefs(recipes, prefs);
}

/** Sort cuisine browse chips with favourite cuisines first (fav order preserved). */
export function orderCuisinesByPrefs(
  cuisines: CuisineId[],
  favouriteCuisines: CuisineId[],
): CuisineId[] {
  if (!favouriteCuisines.length) return [...cuisines];
  const available = new Set(cuisines);
  const favFirst = favouriteCuisines.filter((c) => available.has(c));
  const favSet = new Set(favFirst);
  return [...favFirst, ...cuisines.filter((c) => !favSet.has(c))];
}

/**
 * Adjust tip text clarity/verbosity for experience level.
 * Does NOT alter recipe steps, timers, or requirements.
 */
export function adjustTipForExperience(
  tip: string | undefined,
  experienceLevel: CookingExperience,
): string | undefined {
  if (!tip) return undefined;

  switch (experienceLevel) {
    case "Beginner":
      return `${tip} Take it slow — read once, then cook.`;
    case "Home cook":
      return tip;
    case "Confident":
      return tip.replace(/\s+/g, " ").trim();
    case "Chef-curious": {
      // Shorter, technique-leaning: keep first clause
      const clause = tip.split(/[.—]/)[0]?.trim();
      return clause && clause.length > 12 ? `${clause}.` : tip;
    }
    default:
      return tip;
  }
}

/** Extra beginner guidance line (not a step change). */
export function experienceGuidanceLine(
  experienceLevel: CookingExperience,
): string | null {
  switch (experienceLevel) {
    case "Beginner":
      return "Beginner mode — tips stay visible and a little more explicit.";
    case "Chef-curious":
      return "Chef-curious — tips stay short so the step stays front and centre.";
    default:
      return null;
  }
}
