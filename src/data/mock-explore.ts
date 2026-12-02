import type { MockRecipe } from "@/data/mock-recipes";
import {
  cookSomethingNew,
  isListedRecipe,
  mockRecipes,
} from "@/data/mock-recipes";
import { catalogSearchMatches } from "@/lib/ingredient-matching";

export type CuisineId =
  | "Nigerian"
  | "Italian"
  | "Chinese"
  | "Indian"
  | "Mexican"
  | "Japanese"
  | "Ghanaian"
  | "Mediterranean"
  | "Comfort";

export type MealTypeId =
  | "Breakfast"
  | "Lunch"
  | "Dinner"
  | "Snacks"
  | "Desserts";

export type ExploreRecipe = MockRecipe & {
  cuisine: CuisineId;
  mealType: MealTypeId;
};

export type CuisineChip = {
  id: CuisineId;
  label: CuisineId;
  image: string;
  imageAlt: string;
};

export type MealTypeChip = {
  id: MealTypeId;
  label: MealTypeId;
  hint: string;
};

/** Browse-by cuisine tiles with appetising Unsplash photography. */
export const cuisineBrowse: CuisineChip[] = [
  {
    id: "Nigerian",
    label: "Nigerian",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Jollof_Rice_with_Stew.jpg/500px-Jollof_Rice_with_Stew.jpg",
    imageAlt: "Rich Nigerian stew with rice",
  },
  {
    id: "Italian",
    label: "Italian",
    image:
      "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Creamy Italian pasta plate",
  },
  {
    id: "Chinese",
    label: "Chinese",
    image:
      "https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Bowl of Chinese noodles",
  },
  {
    id: "Indian",
    label: "Indian",
    image:
      "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Indian curry with naan",
  },
  {
    id: "Mexican",
    label: "Mexican",
    image:
      "https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Mexican tacos on a plate",
  },
  {
    id: "Japanese",
    label: "Japanese",
    image:
      "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Japanese sushi platter",
  },
  {
    id: "Ghanaian",
    label: "Ghanaian",
    image:
      "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Hearty West African stew",
  },
  {
    id: "Mediterranean",
    label: "Mediterranean",
    image:
      "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Mediterranean salad bowl",
  },
  {
    id: "Comfort",
    label: "Comfort",
    image:
      "https://images.unsplash.com/photo-1506084868230-bb9d95c64120?auto=format&fit=crop&w=600&q=80",
    imageAlt: "Stack of pancakes on a plate",
  },
];

export const mealTypeBrowse: MealTypeChip[] = [
  { id: "Breakfast", label: "Breakfast", hint: "Morning fuel" },
  { id: "Lunch", label: "Lunch", hint: "Midday plates" },
  { id: "Dinner", label: "Dinner", hint: "Evening mains" },
  { id: "Snacks", label: "Snacks", hint: "Quick bites" },
  { id: "Desserts", label: "Desserts", hint: "Sweet finish" },
];

/** Full Explore catalog — searchable by title, ingredients, cuisine, meal type, tags. */
export const exploreCatalog: ExploreRecipe[] = [
  {
    id: "jollof-party-rice",
    title: "Party jollof rice",
    timeMinutes: 70,
    tags: ["One-pot", "Celebration"],
    matchLabel: "Nigerian classic",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Jollof_Rice_with_Stew.jpg/960px-Jollof_Rice_with_Stew.jpg",
    imageAlt: "Smoky red jollof rice in a pot",
    ingredients: [
      "rice",
      "tomato",
      "pepper",
      "onion",
      "neutral oil",
      "salt",
      "stock",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Dinner",
  },
  {
    id: "nigerian-tomato-stew",
    title: "Basic Nigerian tomato stew",
    timeMinutes: 55,
    tags: ["Pantry", "Vegetarian", "One-pot"],
    matchLabel: "Everyday stew base",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a6/Nigerian_Tomato_Stew.jpg/960px-Nigerian_Tomato_Stew.jpg",
    imageAlt: "Thick red Nigerian tomato stew in a pot",
    ingredients: [
      "tomatoes",
      "peppers",
      "onion",
      "neutral oil",
      "salt",
      "stock cube",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Dinner",
  },
  {
    id: "eba-tomato-stew",
    title: "Eba with tomato stew",
    timeMinutes: 65,
    tags: ["Comfort", "Staple", "Vegetarian"],
    matchLabel: "Garri and stew plate",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/2/29/Garri_%28Eba%29_and_Vegetable_soup.jpg",
    imageAlt: "Mounded eba (garri) served beside a bowl of stew",
    ingredients: [
      "garri",
      "water",
      "tomatoes",
      "peppers",
      "onion",
      "neutral oil",
      "salt",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Lunch",
  },
  {
    id: "nigerian-yam-pottage",
    title: "Nigerian yam pottage (asaro)",
    timeMinutes: 50,
    tags: ["Comfort", "One-pot", "Vegetarian"],
    matchLabel: "Soft yam porridge",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/7/74/Asaro_%28_Yam_Porridge%29.jpg/960px-Asaro_%28_Yam_Porridge%29.jpg",
    imageAlt: "Bowl of soft Nigerian yam pottage (asaro)",
    ingredients: [
      "yam",
      "palm oil",
      "onion",
      "pepper",
      "salt",
      "stock",
      "water",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Lunch",
  },
  {
    id: "beans-ripe-plantain",
    title: "Nigerian beans and ripe plantain",
    timeMinutes: 90,
    tags: ["Comfort", "Staple", "Vegetarian"],
    matchLabel: "Beans with fried dodo",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Beans_and_plantain.jpg/960px-Beans_and_plantain.jpg",
    imageAlt: "Plate of stewed beans with fried ripe plantain",
    ingredients: [
      "beans",
      "ripe plantain",
      "onion",
      "pepper",
      "salt",
      "palm oil",
      "stock cube",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Dinner",
  },
  {
    id: "rice-egg-tomato-stir-fry",
    title: "Rice, egg and tomato stir-fry",
    timeMinutes: 25,
    tags: ["Quick", "One-pan", "Vegetarian"],
    matchLabel: "Rice, eggs and tomatoes",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/d/dd/White_Rice_with_Egg_and_Tomato_Sauce.jpg",
    imageAlt: "White rice topped with egg and tomato sauce",
    ingredients: [
      "cooked rice",
      "eggs",
      "tomatoes",
      "onion",
      "garlic",
      "neutral oil",
      "salt",
      "soy sauce",
    ],
    difficulty: "Easy",
    cuisine: "Chinese",
    mealType: "Lunch",
  },
  {
    id: "nigerian-okra-soup-eba",
    title: "Nigerian-style okra soup with eba",
    timeMinutes: 55,
    tags: ["Comfort", "Staple", "One-pot"],
    matchLabel: "Okra soup and garri",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/01/Okro_Soup_and_Yellow_Gari.jpg/960px-Okro_Soup_and_Yellow_Gari.jpg",
    imageAlt: "Bowl of okro soup beside yellow garri (eba)",
    ingredients: [
      "okra",
      "garri",
      "palm oil",
      "onion",
      "pepper",
      "stock",
      "salt",
      "water",
    ],
    difficulty: "Medium",
    cuisine: "Nigerian",
    mealType: "Lunch",
  },
  {
    id: "chickpea-spinach-curry",
    title: "Chickpea and spinach curry",
    timeMinutes: 40,
    tags: ["Vegetarian", "One-pot", "Weeknight"],
    matchLabel: "Chickpeas and spinach",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Spinach-Chickpea_Curry_%283117324894%29.jpg/960px-Spinach-Chickpea_Curry_%283117324894%29.jpg",
    imageAlt: "Bowl of chickpea and spinach curry",
    ingredients: [
      "chickpeas",
      "spinach",
      "onion",
      "tomato",
      "garlic",
      "ginger",
      "cumin",
      "neutral oil",
      "salt",
    ],
    difficulty: "Easy",
    cuisine: "Indian",
    mealType: "Dinner",
  },
  {
    id: "creamy-mushroom-pasta",
    title: "Creamy mushroom pasta",
    timeMinutes: 30,
    tags: ["Comfort", "Vegetarian", "Weeknight"],
    matchLabel: "Pasta and mushrooms",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Pasta_with_cream_sauce_bacon_and_mushroom.jpg/960px-Pasta_with_cream_sauce_bacon_and_mushroom.jpg",
    imageAlt:
      "Cream sauce pasta with mushrooms (stock photo; recipe is mushroom-cream, no bacon required)",
    ingredients: [
      "pasta",
      "mushrooms",
      "cream",
      "garlic",
      "onion",
      "butter",
      "parmesan",
      "salt",
    ],
    difficulty: "Easy",
    cuisine: "Italian",
    mealType: "Dinner",
  },
  {
    id: "ghanaian-waakye",
    title: "Ghanaian waakye",
    timeMinutes: 75,
    tags: ["Staple", "One-pot", "Street"],
    matchLabel: "Rice, beans and sorghum leaf",
    image: "https://upload.wikimedia.org/wikipedia/commons/c/c9/Waakye_in_Ghana.jpg",
    imageAlt: "Plate of Ghanaian waakye rice and beans",
    ingredients: [
      "rice",
      "beans",
      "sorghum leaf",
      "salt",
      "water",
      "baking soda",
    ],
    difficulty: "Medium",
    cuisine: "Ghanaian",
    mealType: "Lunch",
  },
  {
    id: "vegetable-fried-rice",
    title: "Vegetable fried rice",
    timeMinutes: 25,
    tags: ["Quick", "Vegetarian", "One-pan"],
    matchLabel: "Rice with mixed vegetables",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/7/79/Vegetable_Fried_Rice.jpg/960px-Vegetable_Fried_Rice.jpg",
    imageAlt: "Plate of vegetable fried rice with mixed vegetables",
    ingredients: [
      "cooked rice",
      "carrot",
      "peas",
      "bell pepper",
      "onion",
      "garlic",
      "soy sauce",
      "neutral oil",
    ],
    difficulty: "Easy",
    cuisine: "Chinese",
    mealType: "Lunch",
  },
  {
    id: "chicken-potato-tray-bake",
    title: "Chicken and potato tray bake",
    timeMinutes: 55,
    tags: ["One-pan", "Oven", "Weeknight"],
    matchLabel: "Chicken and potatoes",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/c/cd/Roasted_chicken_and_potatoes.JPG/960px-Roasted_chicken_and_potatoes.JPG",
    imageAlt: "Roasted chicken and potatoes on a baking tray",
    ingredients: [
      "chicken",
      "potatoes",
      "onion",
      "garlic",
      "olive oil",
      "paprika",
      "salt",
      "black pepper",
    ],
    difficulty: "Easy",
    cuisine: "Mediterranean",
    mealType: "Dinner",
  },
  {
    id: "banana-pancakes",
    title: "Banana pancakes",
    timeMinutes: 25,
    tags: ["Breakfast", "Vegetarian", "Sweet"],
    matchLabel: "Banana, flour and eggs",
    image: "https://upload.wikimedia.org/wikipedia/commons/e/e5/Banana_Pancakes_Pk021.jpg",
    imageAlt: "Stack of banana pancakes",
    ingredients: [
      "banana",
      "flour",
      "egg",
      "milk",
      "baking powder",
      "butter",
      "salt",
    ],
    difficulty: "Easy",
    cuisine: "Comfort",
    mealType: "Breakfast",
  },
  {
    id: "vegetable-samosas",
    title: "Vegetable samosas",
    timeMinutes: 60,
    tags: ["Fried", "Snack", "Vegetarian"],
    matchLabel: "Pastry with spiced potato filling",
    image: "https://upload.wikimedia.org/wikipedia/commons/1/1a/Vegetable_Samosa.jpg",
    imageAlt: "Golden vegetable samosas",
    ingredients: [
      "pastry",
      "potato",
      "peas",
      "onion",
      "cumin",
      "garam masala",
      "chili",
      "oil",
    ],
    difficulty: "Medium",
    cuisine: "Indian",
    mealType: "Snacks",
  },
  {
    id: "classic-french-toast",
    title: "Classic French toast",
    timeMinutes: 25,
    tags: ["Breakfast", "Quick", "Vegetarian"],
    matchLabel: "Bread, eggs and milk",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/3/35/French_toast_001.jpg/960px-French_toast_001.jpg",
    imageAlt: "Golden French toast slices on a plate",
    ingredients: [
      "bread",
      "eggs",
      "milk",
      "cinnamon",
      "butter",
      "salt",
      "sugar",
    ],
    difficulty: "Easy",
    cuisine: "Comfort",
    mealType: "Breakfast",
  },
  {
    id: "classic-pancakes",
    title: "Classic pancakes",
    timeMinutes: 30,
    tags: ["Breakfast", "Vegetarian", "Comfort"],
    matchLabel: "Flour, milk and eggs",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0d/American_pancakes.jpg/960px-American_pancakes.jpg",
    imageAlt: "Stack of golden pancakes with butter",
    ingredients: [
      "flour",
      "milk",
      "egg",
      "baking powder",
      "sugar",
      "salt",
      "butter",
    ],
    difficulty: "Easy",
    cuisine: "Comfort",
    mealType: "Breakfast",
  },
  {
    id: "potato-onion-skillet",
    title: "Crispy potato and onion skillet",
    timeMinutes: 40,
    tags: ["One-pan", "Vegetarian", "Weeknight"],
    matchLabel: "Potatoes and onions",
    image:
      "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Potatoes_lyonnaise.JPG/960px-Potatoes_lyonnaise.JPG",
    imageAlt: "Skillet of browned potatoes with onions",
    ingredients: [
      "potatoes",
      "onion",
      "neutral oil",
      "salt",
      "black pepper",
      "garlic",
    ],
    difficulty: "Easy",
    cuisine: "Comfort",
    mealType: "Dinner",
  },
  {
    id: "egusi-soup-bowl",
    title: "Egusi soup with pounded yam",
    timeMinutes: 60,
    tags: ["Comfort", "Hearty"],
    matchLabel: "Weekend favourite",
    image:
      "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Thick West African soup with greens",
    ingredients: ["egusi", "spinach", "stockfish", "palm oil", "pepper"],
    difficulty: "Chef",
    cuisine: "Nigerian",
    mealType: "Lunch",
    status: "incomplete",
  },
  {
    id: "cream-tomato-pasta-explore",
    title: "Creamy tomato basil pasta",
    timeMinutes: 25,
    tags: ["Comfort", "Vegetarian"],
    matchLabel: "Italian weeknight",
    image: mockRecipes[5].image,
    imageAlt: mockRecipes[5].imageAlt,
    ingredients: mockRecipes[5].ingredients,
    difficulty: "Easy",
    cuisine: "Italian",
    mealType: "Dinner",
  },
  {
    id: "margherita-flatbread",
    title: "Blistered margherita flatbread",
    timeMinutes: 28,
    tags: ["Shareable", "Cheese"],
    matchLabel: "Wood-fire vibes",
    image:
      "https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Margherita pizza with fresh basil",
    ingredients: ["dough", "tomato", "mozzarella", "basil", "olive oil"],
    difficulty: "Easy",
    cuisine: "Italian",
    mealType: "Lunch",
    status: "incomplete",
  },
  {
    id: "garlic-chili-noodles-explore",
    title: "Garlic chili noodles",
    timeMinutes: 18,
    tags: ["Pantry", "Spicy"],
    matchLabel: "Chinese takeout energy",
    image: mockRecipes[0].image,
    imageAlt: mockRecipes[0].imageAlt,
    ingredients: mockRecipes[0].ingredients,
    difficulty: "Easy",
    cuisine: "Chinese",
    mealType: "Dinner",
  },
  {
    id: "crispy-egg-rice-explore",
    title: "Crispy egg rice bowl",
    timeMinutes: 22,
    tags: ["Quick", "Comfort"],
    matchLabel: "Lunchbox hero",
    image: mockRecipes[1].image,
    imageAlt: mockRecipes[1].imageAlt,
    ingredients: mockRecipes[1].ingredients,
    difficulty: "Easy",
    cuisine: "Chinese",
    mealType: "Lunch",
  },
  {
    id: "butter-chicken-skillet",
    title: "Weeknight butter chicken",
    timeMinutes: 40,
    tags: ["Creamy", "Spice"],
    matchLabel: "Indian comfort",
    image:
      "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Butter chicken curry in a bowl",
    ingredients: ["chicken", "tomato", "cream", "garam masala", "butter"],
    difficulty: "Medium",
    cuisine: "Indian",
    mealType: "Dinner",
  },
  {
    id: "masala-dosa-morning",
    title: "Crispy masala dosa",
    timeMinutes: 35,
    tags: ["Breakfast", "Crispy"],
    matchLabel: "South Indian morning",
    image:
      "https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Golden dosa with potato filling",
    ingredients: ["rice batter", "potato", "mustard seed", "curry leaf"],
    difficulty: "Medium",
    cuisine: "Indian",
    mealType: "Breakfast",
    status: "incomplete",
  },
  {
    id: "charred-veg-tacos-explore",
    title: "Charred veggie tacos",
    timeMinutes: 30,
    tags: ["Veggie", "Shareable"],
    matchLabel: "Mexican street night",
    image: mockRecipes[4].image,
    imageAlt: mockRecipes[4].imageAlt,
    ingredients: mockRecipes[4].ingredients,
    difficulty: "Easy",
    cuisine: "Mexican",
    mealType: "Dinner",
  },
  {
    id: "elote-street-snack",
    title: "Chili-lime street corn",
    timeMinutes: 15,
    tags: ["Street", "Snack"],
    matchLabel: "Market snack",
    image:
      "https://images.unsplash.com/photo-1551754655-cd27e38d2076?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Grilled corn with chili and lime",
    ingredients: ["corn", "mayo", "chili", "lime", "cotija"],
    difficulty: "Easy",
    cuisine: "Mexican",
    mealType: "Snacks",
    status: "incomplete",
  },
  {
    id: "miso-glazed-salmon-explore",
    title: "Miso-glazed salmon",
    timeMinutes: 28,
    tags: ["Seafood", "Umami"],
    matchLabel: "Japanese dinner",
    image: mockRecipes[3].image,
    imageAlt: mockRecipes[3].imageAlt,
    ingredients: mockRecipes[3].ingredients,
    difficulty: "Medium",
    cuisine: "Japanese",
    mealType: "Dinner",
  },
  {
    id: "salmon-nigiri-plate",
    title: "Home nigiri sampler",
    timeMinutes: 45,
    tags: ["Seafood", "Special"],
    matchLabel: "Sushi night in",
    image:
      "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Assorted nigiri sushi on a wooden board",
    ingredients: ["sushi rice", "salmon", "nori", "wasabi", "soy sauce"],
    difficulty: "Chef",
    cuisine: "Japanese",
    mealType: "Dinner",
    status: "incomplete",
  },
  {
    id: "waakye-breakfast",
    title: "Waakye breakfast plate",
    timeMinutes: 50,
    tags: ["Hearty", "Street"],
    matchLabel: "Ghanaian morning",
    image:
      "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Rice and beans breakfast plate",
    ingredients: ["rice", "beans", "sorghum leaf", "gari", "shito"],
    difficulty: "Medium",
    cuisine: "Ghanaian",
    mealType: "Breakfast",
    status: "incomplete",
  },
  {
    id: "peanut-soup-banku",
    title: "Groundnut soup with banku",
    timeMinutes: 55,
    tags: ["Comfort", "Rich"],
    matchLabel: "Ghanaian classic",
    image:
      "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Peanut soup with dumplings",
    ingredients: ["peanut butter", "chicken", "tomato", "ginger", "banku"],
    difficulty: "Medium",
    cuisine: "Ghanaian",
    mealType: "Lunch",
    status: "incomplete",
  },
  {
    id: "lemon-herb-chicken-explore",
    title: "Lemon herb skillet chicken",
    timeMinutes: 35,
    tags: ["Protein", "Weeknight"],
    matchLabel: "Mediterranean table",
    image: mockRecipes[2].image,
    imageAlt: mockRecipes[2].imageAlt,
    ingredients: mockRecipes[2].ingredients,
    difficulty: "Medium",
    cuisine: "Mediterranean",
    mealType: "Dinner",
  },
  {
    id: "greek-chopped-salad",
    title: "Herb-heavy Greek salad",
    timeMinutes: 15,
    tags: ["Fresh", "No-cook"],
    matchLabel: "Light lunch",
    image:
      "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Colourful Mediterranean salad bowl",
    ingredients: ["tomato", "cucumber", "feta", "olive", "oregano"],
    difficulty: "Easy",
    cuisine: "Mediterranean",
    mealType: "Lunch",
    status: "incomplete",
  },
  {
    id: "shakshuka-explore",
    title: "Smoky shakshuka",
    timeMinutes: 32,
    tags: ["Brunch", "One-pan"],
    matchLabel: "Mediterranean breakfast",
    image:
      "https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Shakshuka eggs in tomato sauce",
    ingredients: ["eggs", "tomatoes", "peppers", "cumin", "feta"],
    difficulty: "Medium",
    cuisine: "Mediterranean",
    mealType: "Breakfast",
  },
  {
    id: "churros-cinnamon",
    title: "Cinnamon sugar churros",
    timeMinutes: 35,
    tags: ["Sweet", "Fried"],
    matchLabel: "Dessert night",
    image:
      "https://images.unsplash.com/photo-1481391319762-47dff72954d9?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Golden churros dusted with sugar",
    ingredients: ["flour", "butter", "cinnamon", "sugar", "chocolate"],
    difficulty: "Medium",
    cuisine: "Mexican",
    mealType: "Desserts",
    status: "incomplete",
  },
  {
    id: "matcha-mochi-bites",
    title: "Matcha mochi bites",
    timeMinutes: 40,
    tags: ["Sweet", "Chewy"],
    matchLabel: "Japanese dessert",
    image:
      "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Soft green matcha dessert bites",
    ingredients: ["mochiko", "matcha", "sugar", "red bean"],
    difficulty: "Medium",
    cuisine: "Japanese",
    mealType: "Desserts",
    status: "incomplete",
  },
  {
    id: "tiramisu-cups",
    title: "Espresso tiramisu cups",
    timeMinutes: 25,
    tags: ["No-bake", "Coffee"],
    matchLabel: "Italian dessert",
    image:
      "https://images.unsplash.com/photo-1571877227200-a0d98ea607e9?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Layered tiramisu dessert cups",
    ingredients: ["mascarpone", "espresso", "ladyfingers", "cocoa"],
    difficulty: "Easy",
    cuisine: "Italian",
    mealType: "Desserts",
    status: "incomplete",
  },
  {
    id: "suya-skewers",
    title: "Peppery suya skewers",
    timeMinutes: 30,
    tags: ["Grill", "Snack"],
    matchLabel: "Nigerian street snack",
    image:
      "https://images.unsplash.com/photo-1603360946369-dc9bb6258143?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Spiced grilled meat skewers",
    ingredients: ["beef", "suya spice", "onion", "peanut"],
    difficulty: "Easy",
    cuisine: "Nigerian",
    mealType: "Snacks",
    status: "incomplete",
  },
  {
    id: "samosa-crisps",
    title: "Crispy veggie samosas",
    timeMinutes: 40,
    tags: ["Fried", "Snack"],
    matchLabel: "Indian snack tray",
    image:
      "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=80",
    imageAlt: "Golden vegetable samosas",
    ingredients: ["pastry", "potato", "peas", "cumin", "chili"],
    difficulty: "Medium",
    cuisine: "Indian",
    mealType: "Snacks",
    status: "incomplete",
  },
];

/** Featured Explore hero — complete feast plate; also searchable via listed catalog. */
export const featuredDiscovery: ExploreRecipe = {
  id: "featured-jollof-feast",
  title: "Smoky party jollof & plantain",
  timeMinutes: 80,
  tags: ["Featured", "Celebration"],
  matchLabel: "Featured discovery",
  image:
    "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=1200&q=80",
  imageAlt: "Feast-style rice platter with roasted sides",
  ingredients: [
    "rice",
    "tomato",
    "pepper",
    "onion",
    "neutral oil",
    "salt",
    "stock",
    "plantain",
    "chicken",
  ],
  difficulty: "Medium",
  cuisine: "Nigerian",
  mealType: "Dinner",
};

/**
 * Explore entries users can discover — excludes incomplete flags.
 * Includes Featured Feast once when it is listed/complete.
 */
export const listedExploreCatalog: ExploreRecipe[] = (() => {
  const listed = exploreCatalog.filter(isListedRecipe);
  if (!isListedRecipe(featuredDiscovery)) return listed;
  if (listed.some((r) => r.id === featuredDiscovery.id)) return listed;
  return [...listed, featuredDiscovery];
})();

/** Cuisine tiles that still have at least one listed recipe. */
export function listedCuisineBrowse(): CuisineChip[] {
  const present = new Set(listedExploreCatalog.map((r) => r.cuisine));
  return cuisineBrowse.filter((c) => present.has(c.id));
}

/** Listed Explore recipe count per cuisine (0 if none). */
export function listedCuisineRecipeCount(id: CuisineId): number {
  return listedExploreCatalog.filter((r) => r.cuisine === id).length;
}

/** Prefer cuisines with enough depth for the main tile grid. */
export const CUISINE_TILE_DEPTH_THRESHOLD = 2;

export function listedCuisineBrowseByDepth(): {
  primary: CuisineChip[];
  sparse: CuisineChip[];
} {
  const tiles = listedCuisineBrowse();
  const primary: CuisineChip[] = [];
  const sparse: CuisineChip[] = [];
  for (const c of tiles) {
    if (listedCuisineRecipeCount(c.id) >= CUISINE_TILE_DEPTH_THRESHOLD) {
      primary.push(c);
    } else {
      sparse.push(c);
    }
  }
  return { primary, sparse };
}

/** Meal-type chips that still have at least one listed recipe. */
export function listedMealTypeBrowse(): MealTypeChip[] {
  const present = new Set(listedExploreCatalog.map((r) => r.mealType));
  return mealTypeBrowse.filter((m) => present.has(m.id));
}

export const featuredDiscoveryHero =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80";

/** Meals from different cultures for Around the World. */
export const aroundTheWorld: ExploreRecipe[] = [
  exploreCatalog.find((r) => r.id === "jollof-party-rice")!,
  exploreCatalog.find((r) => r.id === "butter-chicken-skillet")!,
  exploreCatalog.find((r) => r.id === "miso-glazed-salmon-explore")!,
  exploreCatalog.find((r) => r.id === "margherita-flatbread")!,
  exploreCatalog.find((r) => r.id === "peanut-soup-banku")!,
  exploreCatalog.find((r) => r.id === "greek-chopped-salad")!,
].filter(isListedRecipe);

/**
 * Editor picks (UI) — curated catalog highlights.
 * Kept distinct from Cook Something New (no shared recipe ids / explore twins).
 * Not popularity data.
 */
export const trendingMeals: ExploreRecipe[] = [
  exploreCatalog.find((r) => r.id === "garlic-chili-noodles-explore")!,
  exploreCatalog.find((r) => r.id === "butter-chicken-skillet")!,
  exploreCatalog.find((r) => r.id === "creamy-mushroom-pasta")!,
].filter(isListedRecipe);

/** Ids blocked from Cook Something New so the two rails stay distinct. */
const EDITOR_PICK_IDS = new Set(trendingMeals.map((r) => r.id));
const EDITOR_PICK_HOME_TWINS = new Set(["garlic-chili-noodles"]);

/**
 * Stretch plates from Home’s Cook Something New — weeknight stretch, not editor picks.
 */
export const exploreCookSomethingNew: ExploreRecipe[] = (
  [
    {
      ...cookSomethingNew[0],
      cuisine: "Mexican",
      mealType: "Dinner",
    },
    {
      ...cookSomethingNew[1],
      cuisine: "Mediterranean",
      mealType: "Dinner",
    },
    {
      ...cookSomethingNew[2],
      cuisine: "Mediterranean",
      mealType: "Breakfast",
    },
  ] as ExploreRecipe[]
)
  .filter(isListedRecipe)
  .filter(
    (r) =>
      !EDITOR_PICK_IDS.has(r.id) && !EDITOR_PICK_HOME_TWINS.has(r.id),
  );

export function filterExploreCatalog(
  query: string,
  cuisine: CuisineId | null,
  mealType: MealTypeId | null,
): ExploreRecipe[] {
  const q = query.trim();
  return listedExploreCatalog.filter((r) => {
    if (cuisine && r.cuisine !== cuisine) return false;
    if (mealType && r.mealType !== mealType) return false;
    if (!q) return true;
    return catalogSearchMatches(q, {
      title: r.title,
      cuisine: r.cuisine,
      mealType: r.mealType,
      tags: r.tags,
      ingredients: r.ingredients,
    });
  });
}
