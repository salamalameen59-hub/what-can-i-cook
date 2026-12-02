/**
 * "complete" — hand-written ingredients, amounts and steps.
 * "incomplete" — card data only; detail would be auto-generated placeholder
 * content, so the recipe is kept out of discovery, the Planner and Cooking Mode.
 */
export type RecipeStatus = "complete" | "incomplete";

export type MockRecipe = {
  id: string;
  title: string;
  timeMinutes: number;
  tags: string[];
  matchLabel: string;
  image: string;
  imageAlt: string;
  ingredients: string[];
  difficulty?: "Easy" | "Medium" | "Chef";
  /** Omitted means "complete". */
  status?: RecipeStatus;
};

/** False for recipes flagged incomplete — use before showing a recipe in any discovery list. */
export function isListedRecipe(recipe: Pick<MockRecipe, "status">): boolean {
  return recipe.status !== "incomplete";
}

export type MealPairing = {
  id: string;
  mealTitle: string;
  mealImage: string;
  pairWith: string;
  pairNote: string;
  pairImage: string;
};

export type KitchenItem = {
  id: string;
  name: string;
  qty: string;
  category: string;
};

/** High-quality Unsplash food photography (free hotlinks). */
export const mockRecipes: MockRecipe[] = [
  {
    id: "garlic-chili-noodles",
    title: "Garlic chili noodles",
    timeMinutes: 18,
    tags: ["Pantry", "Spicy"],
    matchLabel: "3 of 4 ingredients",
    image:
      "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Bowl of spicy chili noodles with chopsticks",
    ingredients: ["noodles", "garlic", "chili oil", "soy sauce"],
    difficulty: "Easy",
  },
  {
    id: "crispy-egg-rice",
    title: "Crispy egg rice bowl",
    timeMinutes: 22,
    tags: ["Quick", "Comfort"],
    matchLabel: "Ready with what you have",
    image:
      "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Crispy fried egg over rice bowl",
    ingredients: ["rice", "eggs", "scallions", "soy sauce"],
    difficulty: "Easy",
  },
  {
    id: "lemon-herb-chicken",
    title: "Lemon herb skillet chicken",
    timeMinutes: 35,
    tags: ["Protein", "Weeknight"],
    matchLabel: "Almost there — 1 missing",
    image:
      "https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Lemon herb chicken in a skillet",
    ingredients: ["chicken", "lemon", "garlic", "thyme", "olive oil"],
    difficulty: "Medium",
  },
  {
    id: "miso-glazed-salmon",
    title: "Miso-glazed salmon",
    timeMinutes: 28,
    tags: ["Seafood", "Umami"],
    matchLabel: "Matches your preferences",
    image:
      "https://images.unsplash.com/photo-1485921325833-c519f76c4927?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Miso glazed salmon fillet with greens",
    ingredients: ["salmon", "miso", "honey", "ginger"],
    difficulty: "Medium",
  },
  {
    id: "roasted-veg-tacos",
    title: "Charred veggie tacos",
    timeMinutes: 30,
    tags: ["Veggie", "Shareable"],
    matchLabel: "2 pantry staples left",
    image:
      "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Soft tacos with roasted vegetables",
    ingredients: ["tortillas", "peppers", "onion", "avocado", "lime"],
    difficulty: "Easy",
  },
  {
    id: "cream-tomato-pasta",
    title: "Creamy tomato basil pasta",
    timeMinutes: 25,
    tags: ["Comfort", "Vegetarian"],
    matchLabel: "Based on your likes",
    image:
      "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Creamy tomato pasta with basil",
    ingredients: ["pasta", "tomato", "cream", "basil", "parmesan"],
    difficulty: "Easy",
  },
];

export const dailyDiscovery: MockRecipe = {
  id: "harissa-roast-chicken",
  title: "Harissa roast chicken & citrus",
  timeMinutes: 45,
  tags: ["Weekend", "Bold"],
  matchLabel: "Daily Discovery",
  image:
    "https://images.unsplash.com/photo-1598103442097-8b74394b95c6?auto=format&fit=crop&w=1200&q=80",
  imageAlt: "Golden roast chicken with citrus and herbs",
  ingredients: ["chicken", "harissa", "orange", "garlic", "olive oil"],
  difficulty: "Medium",
};

/** Prefer a distinct hero shot for discovery when available. */
export const dailyDiscoveryHero =
  "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1200&q=80";

export const recommendedMeals: MockRecipe[] = [
  mockRecipes[0],
  mockRecipes[3],
  mockRecipes[5],
  mockRecipes[1],
];

export const cookSomethingNew: MockRecipe[] = [
  mockRecipes[4],
  mockRecipes[2],
  {
    id: "shakshuka-skillet",
    title: "Smoky shakshuka",
    timeMinutes: 32,
    tags: ["Brunch", "One-pan"],
    matchLabel: "Try something new",
    image:
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Shakshuka eggs in tomato sauce",
    ingredients: ["eggs", "tomatoes", "peppers", "cumin", "feta"],
    difficulty: "Medium",
  },
];

export const mealPairings: MealPairing[] = [
  {
    id: "noodles-cucumber",
    mealTitle: "Garlic chili noodles",
    mealImage: mockRecipes[0].image,
    pairWith: "Chilled cucumber salad",
    pairNote: "Cools the heat · 8 min",
    pairImage:
      "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "salmon-rice",
    mealTitle: "Miso-glazed salmon",
    mealImage: mockRecipes[3].image,
    pairWith: "Sesame ginger rice",
    pairNote: "Same pan glaze · 12 min",
    pairImage:
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80",
  },
  {
    id: "tacos-agua",
    mealTitle: "Charred veggie tacos",
    mealImage: mockRecipes[4].image,
    pairWith: "Lime agua fresca",
    pairNote: "Bright & refreshing",
    pairImage:
      "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
  },
];

export const kitchenShortcutItems: KitchenItem[] = [
  { id: "k1", name: "Eggs", qty: "6", category: "Dairy & eggs" },
  { id: "k2", name: "Garlic", qty: "1 head", category: "Produce" },
  { id: "k3", name: "Rice", qty: "2 cups", category: "Pantry" },
  { id: "k4", name: "Chicken thighs", qty: "4", category: "Protein" },
  { id: "k5", name: "Chili oil", qty: "½ jar", category: "Condiments" },
];

export const surprisePool = mockRecipes.filter(isListedRecipe);
