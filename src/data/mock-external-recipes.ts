/**
 * Offline mock fixtures for external discovery.
 * Not part of exploreCatalog / CURATED / mockRecipes.
 *
 * `availableIngredients` / `missingIngredients` on fixtures are SAMPLE
 * provider-shaped fields for demos/tests only. Home overlays live My Kitchen
 * via `withExternalPantryMatch` — never show these fixture lists as pantry truth.
 *
 * Publisher `url` is null on mock fixtures — no fabricated example.com links.
 * Open original stays disabled until a real provider supplies a validated https URL.
 */

import {
  EXTERNAL_ATTRIBUTION_LABEL,
  type ExternalRecipeRef,
} from "@/lib/external-recipe-types";

function mockRef(
  partial: Omit<ExternalRecipeRef, "provider" | "attributionLabel" | "id"> & {
    slug: string;
  },
): ExternalRecipeRef {
  const { slug, ...rest } = partial;
  return {
    id: `ext:mock:${slug}`,
    provider: "mock",
    attributionLabel: EXTERNAL_ATTRIBUTION_LABEL,
    ...rest,
  };
}

/** Hand-written mock external discoveries for Home search demos. */
export const MOCK_EXTERNAL_RECIPES: readonly ExternalRecipeRef[] = [
  mockRef({
    slug: "garlic-butter-shrimp",
    providerRecipeId: "mock-1001",
    title: "Garlic butter shrimp",
    description:
      "Quick skillet shrimp with garlic and butter — sample external listing for demo only.",
    imageUrl:
      "https://images.unsplash.com/photo-1599084993091-1cb5c0721cc6?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Garlic shrimp in a skillet",
    ingredients: ["shrimp", "garlic", "butter", "lemon", "parsley", "salt"],
    availableIngredients: ["garlic", "butter", "lemon"],
    missingIngredients: ["shrimp", "parsley", "salt"],
    timeMinutes: 20,
    cuisine: "Mediterranean",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "egg-fried-rice-bowl",
    providerRecipeId: "mock-1002",
    title: "Simple egg fried rice",
    description:
      "Day-old rice stir-fried with egg and soy — external sample, not a WCIC recipe.",
    imageUrl:
      "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Bowl of egg fried rice",
    ingredients: ["rice", "eggs", "soy sauce", "spring onion", "oil"],
    availableIngredients: ["rice", "eggs"],
    missingIngredients: ["soy sauce", "spring onion", "oil"],
    timeMinutes: 15,
    cuisine: "Chinese",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "tomato-egg-drop",
    providerRecipeId: "mock-1003",
    title: "Tomato and egg stir",
    description:
      "Soft scrambled eggs with tomatoes — publisher sample for ingredient search demos.",
    imageUrl:
      "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Tomato and egg style plate",
    ingredients: ["eggs", "tomatoes", "oil", "salt", "sugar"],
    availableIngredients: ["eggs", "tomatoes"],
    missingIngredients: ["oil", "salt", "sugar"],
    timeMinutes: 15,
    cuisine: "Chinese",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "creamy-mushroom-farfalle",
    providerRecipeId: "mock-1004",
    title: "Farfalle with creamy mushrooms",
    description:
      "Pasta and mushrooms in a cream sauce — external discovery mock only.",
    imageUrl:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Pasta_with_cream_sauce_bacon_and_mushroom.jpg/960px-Pasta_with_cream_sauce_bacon_and_mushroom.jpg",
    imageAlt: "Pasta with cream and mushrooms",
    ingredients: ["pasta", "mushrooms", "cream", "garlic", "parmesan"],
    availableIngredients: ["pasta", "mushrooms", "garlic"],
    missingIngredients: ["cream", "parmesan"],
    timeMinutes: 30,
    cuisine: "Italian",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "sheet-pan-chicken-veg",
    providerRecipeId: "mock-1005",
    title: "Sheet-pan chicken and veg",
    description:
      "Oven chicken with mixed vegetables — not authored by What Can I Cook?.",
    imageUrl:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Roasted_chicken_and_potatoes.JPG/960px-Roasted_chicken_and_potatoes.JPG",
    imageAlt: "Roasted chicken with vegetables on a tray",
    ingredients: ["chicken", "potatoes", "carrot", "onion", "olive oil"],
    availableIngredients: ["chicken", "potatoes", "onion"],
    missingIngredients: ["carrot", "olive oil"],
    timeMinutes: 45,
    cuisine: "Mediterranean",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "banana-oat-flapjacks",
    providerRecipeId: "mock-1006",
    title: "Banana oat flapjacks",
    description:
      "Mashed banana and oats griddled into soft cakes — external mock listing.",
    imageUrl:
      "https://upload.wikimedia.org/wikipedia/commons/e/e5/Banana_Pancakes_Pk021.jpg",
    imageAlt: "Banana oat pancakes on a plate",
    ingredients: ["banana", "oats", "egg", "milk", "cinnamon"],
    availableIngredients: ["banana", "egg", "milk"],
    missingIngredients: ["oats", "cinnamon"],
    timeMinutes: 20,
    cuisine: null,
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "salmon-soy-glaze",
    providerRecipeId: "mock-1007",
    title: "Soy-glazed salmon",
    description:
      "Oven salmon with soy and ginger — sample publisher page for demos.",
    imageUrl:
      "https://images.unsplash.com/photo-1467003909585-2f8a72700288?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Glazed salmon fillet on a plate",
    ingredients: ["salmon", "soy sauce", "ginger", "garlic", "honey"],
    availableIngredients: ["salmon", "garlic"],
    missingIngredients: ["soy sauce", "ginger", "honey"],
    timeMinutes: 25,
    cuisine: "Japanese",
    publisher: {
      name: "",
      url: null,
    },
  }),
  mockRef({
    slug: "chickpea-spinach-skillet",
    providerRecipeId: "mock-1008",
    title: "Skillet chickpeas with spinach",
    description:
      "One-pan chickpeas and greens — external discovery fixture only.",
    imageUrl:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Spinach-Chickpea_Curry_%283117324894%29.jpg/960px-Spinach-Chickpea_Curry_%283117324894%29.jpg",
    imageAlt: "Chickpeas with spinach in a pan",
    ingredients: ["chickpeas", "spinach", "onion", "garlic", "cumin"],
    availableIngredients: ["chickpeas", "spinach", "onion"],
    missingIngredients: ["garlic", "cumin"],
    timeMinutes: 25,
    cuisine: "Indian",
    publisher: {
      name: "",
      url: null,
    },
  }),
];
