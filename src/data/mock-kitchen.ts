import {
  exploreCatalog,
  type ExploreRecipe,
} from "@/data/mock-explore";
import { isDiscoverableRecipe } from "@/data/mock-recipe-details";
import { mockRecipes, type MockRecipe } from "@/data/mock-recipes";
import type { RecipePantryMatch } from "@/lib/ingredient-matching";
import {
  assessPantryRecommendation,
  matchRecipeIdToPantry,
} from "@/lib/pantry-match";
import { dietaryFitForRecipe } from "@/lib/preference-matching";

export const KITCHEN_STORAGE_KEY = "wcic-kitchen-pantry-v1";

export const kitchenCategories = [
  "Vegetables",
  "Fruits",
  "Proteins",
  "Grains and staples",
  "Dairy",
  "Spices and seasonings",
] as const;

export type KitchenCategory = (typeof kitchenCategories)[number];

export type PantryIngredient = {
  id: string;
  name: string;
  quantity: string;
  category: KitchenCategory;
  image: string;
  imageAlt: string;
  /** ISO date (YYYY-MM-DD) — mock expiry for reminders */
  expiresOn?: string;
};

type SeedIngredient = Omit<PantryIngredient, "expiresOn"> & {
  /** Relative mock expiry — resolved to ISO only on the client. */
  expiresInDays?: number;
};

/** Days ahead from “today” — call only in client effects / event handlers. */
export function daysFromToday(days: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Realistic pantry seed — written once on first visit. */
export const seedPantryIngredients: SeedIngredient[] = [
  {
    id: "veg-tomato",
    name: "Tomatoes",
    quantity: "4",
    category: "Vegetables",
    image:
      "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Fresh red tomatoes",
    expiresInDays: 3,
  },
  {
    id: "veg-onion",
    name: "Onion",
    quantity: "3",
    category: "Vegetables",
    image:
      "https://images.unsplash.com/photo-1518977956812-cd3dbadaaf31?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Yellow onions",
    expiresInDays: 10,
  },
  {
    id: "veg-pepper",
    name: "Bell peppers",
    quantity: "2",
    category: "Vegetables",
    image:
      "https://images.unsplash.com/photo-1563565375-f3fdfdbefa83?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Colourful bell peppers",
    expiresInDays: 5,
  },
  {
    id: "veg-spinach",
    name: "Spinach",
    quantity: "1 bag",
    category: "Vegetables",
    image:
      "https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Fresh spinach leaves",
    expiresInDays: 2,
  },
  {
    id: "veg-garlic",
    name: "Garlic",
    quantity: "1 head",
    category: "Vegetables",
    image:
      "https://live.staticflickr.com/2363/2237741437_ee49217202.jpg",
    imageAlt: "Garlic bulbs",
    expiresInDays: 21,
  },
  {
    id: "fruit-lemon",
    name: "Lemon",
    quantity: "3",
    category: "Fruits",
    image:
      "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Bright yellow lemons",
    expiresInDays: 8,
  },
  {
    id: "fruit-lime",
    name: "Lime",
    quantity: "4",
    category: "Fruits",
    image:
      "https://images.unsplash.com/photo-1582979512210-99b6a53386f9?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Green limes",
    expiresInDays: 7,
  },
  {
    id: "fruit-avocado",
    name: "Avocado",
    quantity: "2",
    category: "Fruits",
    image:
      "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Ripe avocados",
    expiresInDays: 1,
  },
  {
    id: "prot-eggs",
    name: "Eggs",
    quantity: "6",
    category: "Proteins",
    image:
      "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Carton of eggs",
    expiresInDays: 12,
  },
  {
    id: "prot-chicken",
    name: "Chicken thighs",
    quantity: "4",
    category: "Proteins",
    image:
      "https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Raw chicken thighs",
    expiresInDays: 2,
  },
  {
    id: "prot-salmon",
    name: "Salmon",
    quantity: "2 fillets",
    category: "Proteins",
    image:
      "https://images.unsplash.com/photo-1519708227418-c8fd9a32b7a2?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Fresh salmon fillet",
    expiresInDays: 1,
  },
  {
    id: "grain-rice",
    name: "Rice",
    quantity: "2 cups",
    category: "Grains and staples",
    image:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Bowl of uncooked rice",
  },
  {
    id: "grain-pasta",
    name: "Pasta",
    quantity: "1 box",
    category: "Grains and staples",
    image:
      "https://live.staticflickr.com/4009/4254774689_a2f7b7ea8d_b.jpg",
    imageAlt: "Dry pasta nests",
  },
  {
    id: "dairy-feta",
    name: "Feta",
    quantity: "200 g",
    category: "Dairy",
    image:
      "https://images.unsplash.com/photo-1486297678162-eb2a19b0a32d?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Block of feta cheese",
    expiresInDays: 6,
  },
  {
    id: "dairy-cream",
    name: "Cream",
    quantity: "½ pint",
    category: "Dairy",
    image:
      "https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Pouring cream",
    expiresInDays: 4,
  },
  {
    id: "spice-cumin",
    name: "Cumin",
    quantity: "1 jar",
    category: "Spices and seasonings",
    image:
      "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Ground cumin spice",
  },
  {
    id: "spice-chili",
    name: "Chili oil",
    quantity: "½ jar",
    category: "Spices and seasonings",
    image:
      "https://images.unsplash.com/photo-1506368249639-73a05d6f6488?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Jar of chili oil",
  },
  {
    id: "spice-soy",
    name: "Soy sauce",
    quantity: "1 bottle",
    category: "Spices and seasonings",
    image:
      "https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=200&q=80",
    imageAlt: "Bottle of soy sauce",
  },
];

/** Resolve seed items to pantry rows (client-only — uses Date). */
export function materializeSeedPantry(): PantryIngredient[] {
  return seedPantryIngredients.map(({ expiresInDays, ...rest }) => ({
    ...rest,
    expiresOn:
      typeof expiresInDays === "number"
        ? daysFromToday(expiresInDays)
        : undefined,
  }));
}

/** Static SSR-safe snapshot (no expiry dates) for first paint. */
export function seedPantryWithoutDates(): PantryIngredient[] {
  return seedPantryIngredients.map(({ expiresInDays: _omit, ...rest }) => ({
    ...rest,
  }));
}

export type ExpiryStatus = "ok" | "soon" | "today" | "expired";

export function expiryStatus(
  expiresOn: string | undefined,
  todayMs: number,
): ExpiryStatus {
  if (!expiresOn) return "ok";
  const today = new Date(todayMs);
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${expiresOn}T00:00:00`);
  const diff = Math.round(
    (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (diff < 0) return "expired";
  if (diff === 0) return "today";
  if (diff <= 3) return "soon";
  return "ok";
}

export function expiryLabel(
  expiresOn: string | undefined,
  todayMs: number,
): string | null {
  if (!expiresOn) return null;
  const status = expiryStatus(expiresOn, todayMs);
  const exp = new Date(`${expiresOn}T00:00:00`);
  const today = new Date(todayMs);
  today.setHours(0, 0, 0, 0);
  const diff = Math.round(
    (exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (status === "expired") {
    return diff === -1 ? "Expired yesterday" : `Expired ${Math.abs(diff)}d ago`;
  }
  if (status === "today") return "Use today";
  if (status === "soon") {
    return diff === 1 ? "Expires tomorrow" : `Expires in ${diff}d`;
  }
  return null;
}

export function filterPantry(
  items: PantryIngredient[],
  query: string,
  category: KitchenCategory | "All",
): PantryIngredient[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== "All" && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.quantity.toLowerCase().includes(q)
    );
  });
}

export type PantryMatch = {
  recipe: ExploreRecipe | MockRecipe;
  matchCount: number;
  total: number;
  matchLabel: string;
  percent: number | null;
  available: string[];
  missing: string[];
  /** Full shared match — same object cards / detail / history should use. */
  pantryMatch: RecipePantryMatch;
};

export type MealsFromPantryOptions = {
  /** Soft dietary ranking only — never invents certified matches. */
  dietaryPreferences?: string[];
};

type RankedPantryMeal = PantryMatch & {
  fit: ReturnType<typeof dietaryFitForRecipe>;
};

function rankMealsAgainstPantry(
  pantry: PantryIngredient[],
  options: MealsFromPantryOptions = {},
): RankedPantryMeal[] {
  if (pantry.length === 0) return [];

  const catalog: (ExploreRecipe | MockRecipe)[] = [
    ...exploreCatalog,
    ...mockRecipes.filter(
      (r) => !exploreCatalog.some((e) => e.title === r.title),
    ),
  ].filter(isDiscoverableRecipe);

  const dietary = options.dietaryPreferences ?? [];

  return catalog
    .map((recipe) => {
      const match = matchRecipeIdToPantry(
        recipe.id,
        pantry,
        recipe.ingredients,
      );
      const fit = dietaryFitForRecipe(recipe, dietary);
      // Pantry overlap labels stay honest — never claim dietary "match"
      return {
        recipe,
        matchCount: match.matchCount,
        total: match.total,
        matchLabel: match.matchLabel,
        percent: match.percent,
        available: match.available,
        missing: match.missing,
        pantryMatch: match,
        fit,
      };
    })
    .sort((a, b) => {
      // Soft: demote likely dietary conflicts; boost soft-compatible
      const aConflict = a.fit === "likely_conflict" ? 1 : 0;
      const bConflict = b.fit === "likely_conflict" ? 1 : 0;
      if (aConflict !== bConflict) return aConflict - bConflict;
      const aBoost = a.fit === "compatible" ? 1 : 0;
      const bBoost = b.fit === "compatible" ? 1 : 0;
      if (bBoost !== aBoost) return bBoost - aBoost;
      const ra = (a.percent ?? 0) / 100;
      const rb = (b.percent ?? 0) / 100;
      if (rb !== ra) return rb - ra;
      return b.matchCount - a.matchCount;
    });
}

function stripFit(rows: RankedPantryMeal[]): PantryMatch[] {
  return rows.map(({ fit: _fit, ...rest }) => rest);
}

function isStrongPantryMeal(m: PantryMatch): boolean {
  return assessPantryRecommendation(m.recipe, m.pantryMatch).strong;
}

/** Near-complete pantry meals (shared strong rule with Home Recommended). */
export function mealsFromPantry(
  pantry: PantryIngredient[],
  limit = 6,
  options: MealsFromPantryOptions = {},
): PantryMatch[] {
  return stripFit(
    rankMealsAgainstPantry(pantry, options)
      .filter(isStrongPantryMeal)
      .slice(0, limit),
  );
}

export type KitchenMealSuggestions = {
  /** True when My Kitchen has no saved ingredients. */
  emptyPantry: boolean;
  /** Near-complete matches per `assessPantryRecommendation`. */
  strong: PantryMatch[];
  /**
   * Closest overlaps (≥1 hit, still missing key ingredients) — only populated
   * when `strong` is empty and the pantry is non-empty (never invents matches).
   */
  partial: PantryMatch[];
};

/**
 * Kitchen meal-suggestion lists: strong (near-complete) first; if none, partial (≥1).
 * Does not change matching identity — only how results are grouped for UI.
 */
export function kitchenMealSuggestions(
  pantry: PantryIngredient[],
  limit = 6,
  options: MealsFromPantryOptions = {},
): KitchenMealSuggestions {
  if (pantry.length === 0) {
    return { emptyPantry: true, strong: [], partial: [] };
  }

  const ranked = rankMealsAgainstPantry(pantry, options);
  const strong = stripFit(
    ranked.filter(isStrongPantryMeal).slice(0, limit),
  );
  if (strong.length > 0) {
    return { emptyPantry: false, strong, partial: [] };
  }

  const partial = stripFit(
    ranked.filter((m) => m.matchCount >= 1).slice(0, limit),
  );
  return { emptyPantry: false, strong: [], partial };
}

/** Build an Explore search query from pantry names (top staples). */
export function pantryExploreQuery(pantry: PantryIngredient[]): string {
  const preferred = ["eggs", "garlic", "chicken", "rice", "tomato", "salmon"];
  const names = pantry.map((p) => p.name.toLowerCase());
  const hit = preferred.find((p) => names.some((n) => n.includes(p)));
  if (hit) return hit;
  return pantry[0]?.name.split(" ")[0]?.toLowerCase() ?? "";
}

export function createIngredientId(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24);
  return `custom-${slug || "item"}-${Date.now().toString(36)}`;
}

/** Default circular thumb when user adds without a photo. */
export const defaultIngredientImage =
  "https://images.unsplash.com/photo-1490818387583-1baba5e638af?auto=format&fit=crop&w=200&q=80";
