/**
 * Offline recipe-suggestion fixtures (untrusted claims) for classifier tests.
 * Not shown in the app and never merged into the curated catalogue.
 */

import type { RecipeSuggestionClaim } from "@/lib/recipe-suggestion-types";

export const FIXTURE_PANTRY = ["egg", "plantain", "onion", "pepper"];

export const FIXTURE_PANTRY_VARIANTS = [
  "Eggs",
  "Ripe plantain",
  "onions",
  "bell pepper",
];

export const SUGGESTION_FIXTURES = {
  exactFrittata: {
    title: "Plantain and egg frittata",
    summary: "Fried ripe plantain folded into eggs with onion and pepper.",
    matched_user_ingredients: ["ripe plantains", "eggs", "onion", "bell pepper"],
    assumed_pantry_basics: ["salt", "vegetable oil"],
    extra_ingredients_needed: [],
    claimed_match_tier: "exact_match",
  },
  exactWithGarnish: {
    title: "Egg and plantain hash",
    matched_user_ingredients: ["egg", "plantain", "onion", "pepper"],
    assumed_pantry_basics: ["salt", "oil"],
    extra_ingredients_needed: [
      { name: "parsley", importance: "optional_garnish" },
    ],
  },
  closeOneTomato: {
    title: "Egg and plantain scramble",
    matched_user_ingredients: ["egg", "plantain", "onion", "pepper"],
    assumed_pantry_basics: ["salt", "palm oil"],
    extra_ingredients_needed: [{ name: "tomatoes", importance: "major" }],
    claimed_match_tier: "exact_match",
  },
  needsTwoMajors: {
    title: "Plantain pottage",
    matched_user_ingredients: ["plantain", "onion", "pepper"],
    assumed_pantry_basics: ["salt", "palm oil", "stock cube"],
    extra_ingredients_needed: [
      { name: "tomato", importance: "major" },
      { name: "spinach", importance: "major" },
    ],
    claimed_match_tier: "close_match",
  },
  /** Deliberately dishonest: claims beans are available. */
  falseBeansAvailable: {
    title: "Plantain egg scramble with beans",
    summary: "Plantain and eggs scrambled through stewed beans.",
    matched_user_ingredients: ["plantain", "egg", "onion", "pepper", "beans"],
    assumed_pantry_basics: ["salt", "vegetable oil"],
    extra_ingredients_needed: [],
    claimed_match_tier: "exact_match",
  },
  /** Dishonest: beans smuggled in as a "pantry basic". */
  falseBeansAsBasic: {
    title: "Beans and plantain",
    matched_user_ingredients: ["plantain", "onion", "pepper"],
    assumed_pantry_basics: ["salt", "beans", "palm oil"],
    extra_ingredients_needed: [],
    claimed_match_tier: "exact_match",
  },
  /** Dishonest: key protein downgraded to a garnish. */
  beansAsGarnish: {
    title: "Plantain and egg bowl",
    matched_user_ingredients: ["plantain", "egg", "onion", "pepper"],
    assumed_pantry_basics: ["salt"],
    extra_ingredients_needed: [
      { name: "black-eyed beans", importance: "optional_garnish" },
    ],
  },
  misbucketed: {
    title: "Pepper and onion egg fry",
    matched_user_ingredients: ["salt", "onion", "pepper"],
    assumed_pantry_basics: ["black pepper", "oil"],
    extra_ingredients_needed: [{ name: "eggs", importance: "major" }],
  },
  falseLookalikes: {
    title: "Spicy plantain egg fry",
    matched_user_ingredients: [
      "plantain",
      "egg",
      "scotch bonnet",
      "spring onion",
      "onion powder",
    ],
    assumed_pantry_basics: ["salt"],
    extra_ingredients_needed: [],
    claimed_match_tier: "exact_match",
  },
  duplicatesAndBlanks: {
    title: "Plantain egg rolls",
    matched_user_ingredients: ["egg", "Eggs", "  ", "plantain"],
    assumed_pantry_basics: ["salt", "Salt"],
    extra_ingredients_needed: [{ name: "plantains", importance: "major" }],
  },
  noUserIngredients: {
    title: "Rice and beans",
    matched_user_ingredients: [],
    assumed_pantry_basics: ["salt"],
    extra_ingredients_needed: [],
  },
} satisfies Record<string, RecipeSuggestionClaim>;
