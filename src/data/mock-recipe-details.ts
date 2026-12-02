import {
  cookSomethingNew,
  dailyDiscovery,
  dailyDiscoveryHero,
  isListedRecipe,
  mockRecipes,
  type MockRecipe,
  type RecipeStatus,
} from "@/data/mock-recipes";
import {
  exploreCatalog,
  featuredDiscovery,
  featuredDiscoveryHero,
  type ExploreRecipe,
} from "@/data/mock-explore";
import { ingredientInPantryMatch } from "@/lib/ingredient-matching";

export type RecipeIngredientLine = {
  name: string;
  /** Amount at baseServings */
  amount: number;
  unit: string;
  /** Optional pantry-friendly substitute */
  substitution?: string;
};

export type IngredientBenefit = {
  name: string;
  /** Culinary / general wellness note — not a medical claim */
  note: string;
};

export type MealPairingSuggestion = {
  title: string;
  note: string;
  image?: string;
  /** Optional deep-link to another recipe */
  recipeId?: string;
};

export type NutritionEstimate = {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};

export type RecipeDetail = {
  id: string;
  /**
   * "incomplete" when the detail below is generated placeholder content
   * (no CURATED entry). Such recipes must not be discovered, planned or cooked.
   */
  status: RecipeStatus;
  title: string;
  description: string;
  image: string;
  imageAlt: string;
  prepMinutes: number;
  cookMinutes: number;
  difficulty: "Easy" | "Medium" | "Chef";
  baseServings: number;
  tags: string[];
  ingredients: RecipeIngredientLine[];
  equipment: string[];
  steps: string[];
  nutrition: NutritionEstimate;
  benefits: IngredientBenefit[];
  pairings: MealPairingSuggestion[];
};

/** Explore/Home id aliases that share the same detail payload. */
const ALIASES: Record<string, string> = {
  "garlic-chili-noodles-explore": "garlic-chili-noodles",
  "crispy-egg-rice-explore": "crispy-egg-rice",
  "lemon-herb-chicken-explore": "lemon-herb-chicken",
  "miso-glazed-salmon-explore": "miso-glazed-salmon",
  "charred-veg-tacos-explore": "roasted-veg-tacos",
  "cream-tomato-pasta-explore": "cream-tomato-pasta",
  "shakshuka-explore": "shakshuka-skillet",
};

type DetailOverride = Partial<
  Omit<RecipeDetail, "id" | "status" | "title" | "image" | "imageAlt" | "tags">
> & {
  ingredients?: RecipeIngredientLine[];
};

function linesFromNames(names: string[]): RecipeIngredientLine[] {
  return names.map((name) => {
    const lower = name.toLowerCase();
    if (
      lower.includes("oil") ||
      lower.includes("sauce") ||
      lower.includes("cream") ||
      lower.includes("butter") ||
      lower.includes("honey") ||
      lower.includes("miso")
    ) {
      return { name, amount: 2, unit: "tbsp" };
    }
    if (
      lower.includes("garlic") ||
      lower.includes("onion") ||
      lower.includes("lemon") ||
      lower.includes("lime") ||
      lower.includes("egg")
    ) {
      return { name, amount: 2, unit: "" };
    }
    if (
      lower.includes("chicken") ||
      lower.includes("salmon") ||
      lower.includes("beef")
    ) {
      return { name, amount: 400, unit: "g" };
    }
    if (
      lower.includes("rice") ||
      lower.includes("pasta") ||
      lower.includes("noodle") ||
      lower.includes("flour")
    ) {
      return { name, amount: 200, unit: "g" };
    }
    if (lower.includes("spice") || lower.includes("cumin") || lower.includes("chili") || lower.includes("thyme") || lower.includes("oregano") || lower.includes("ginger") || lower.includes("matcha") || lower.includes("cinnamon") || lower.includes("cocoa")) {
      return { name, amount: 1, unit: "tsp" };
    }
    return { name, amount: 1, unit: "" };
  });
}

function defaultSteps(title: string): string[] {
  return [
    `Gather and prep everything for ${title.toLowerCase()}.`,
    "Heat your pan or oven and cook the aromatics until fragrant.",
    "Add the main ingredients and cook until just done.",
    "Taste, adjust seasoning, and plate while hot.",
    "Rest a minute, then serve with your chosen pairing.",
  ];
}

function defaultBenefits(names: string[]): IngredientBenefit[] {
  const tips: Record<string, string> = {
    garlic: "Brings sharp aroma that softens into sweetness when cooked.",
    tomato: "Adds bright acidity and natural sweetness to sauces.",
    lemon: "Lifts rich dishes with citrus freshness.",
    lime: "Cuts through spice and char with a clean finish.",
    eggs: "Bind dishes and add a silky, filling richness.",
    chicken: "Mild protein that takes on bold spice and herbs.",
    salmon: "Rich, buttery fish that loves sweet-savoury glazes.",
    rice: "Neutral base that soaks up sauces and stews.",
    pasta: "Comforting carbs that cling to creamy or tomato sauces.",
    spinach: "Wilts into soups and stews for colour and earthiness.",
    avocado: "Creamy texture that cools spicy plates.",
    ginger: "Warm, peppery lift for broths and glazes.",
    basil: "Fresh herbal finish for tomato-forward dishes.",
    chili: "Heat and depth — dial up or down to taste.",
  };
  const out: IngredientBenefit[] = [];
  for (const name of names.slice(0, 4)) {
    const key = Object.keys(tips).find((k) =>
      name.toLowerCase().includes(k),
    );
    out.push({
      name,
      note: key
        ? tips[key]
        : "Adds flavour and texture that define this plate.",
    });
  }
  return out;
}

function defaultNutrition(difficulty: string, minutes: number): NutritionEstimate {
  const base = difficulty === "Chef" ? 520 : difficulty === "Medium" ? 430 : 380;
  return {
    calories: base + Math.min(minutes, 60),
    proteinG: 18 + Math.round(minutes / 10),
    carbsG: 35 + Math.round(minutes / 5),
    fatG: 12 + Math.round(minutes / 15),
  };
}

function buildFromBase(
  recipe: MockRecipe | ExploreRecipe,
  override: DetailOverride = {},
  status: RecipeStatus = "incomplete",
): RecipeDetail {
  const difficulty = recipe.difficulty ?? "Easy";
  const prepMinutes = override.prepMinutes ?? Math.max(5, Math.round(recipe.timeMinutes * 0.35));
  const cookMinutes =
    override.cookMinutes ?? Math.max(5, recipe.timeMinutes - prepMinutes);
  const ingredients =
    override.ingredients ?? linesFromNames(recipe.ingredients);

  return {
    id: recipe.id,
    status,
    title: recipe.title,
    description:
      override.description ??
      `A ${difficulty.toLowerCase()} ${recipe.tags[0]?.toLowerCase() ?? "weeknight"} plate — ${recipe.matchLabel.toLowerCase()}.`,
    image: recipe.image,
    imageAlt: recipe.imageAlt,
    prepMinutes,
    cookMinutes,
    difficulty,
    baseServings: override.baseServings ?? 2,
    tags: recipe.tags,
    ingredients,
    equipment:
      override.equipment ?? ["Chef's knife", "Cutting board", "Large skillet", "Tongs"],
    steps: override.steps ?? defaultSteps(recipe.title),
    nutrition: override.nutrition ?? defaultNutrition(difficulty, recipe.timeMinutes),
    benefits: override.benefits ?? defaultBenefits(recipe.ingredients),
    pairings: override.pairings ?? [
      {
        title: "Simple green side",
        note: "Crisp salad or quick steamed greens",
        image:
          "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80",
      },
      {
        title: "Sparkling water with citrus",
        note: "Keeps the meal light",
        image:
          "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
      },
    ],
  };
}

/** Curated full-detail overrides for hero / frequent recipes. */
const CURATED: Record<string, DetailOverride> = {
  "garlic-chili-noodles": {
    description:
      "Slippery noodles slicked with garlic, chili oil, and soy — ready faster than delivery.",
    prepMinutes: 8,
    cookMinutes: 10,
    baseServings: 2,
    ingredients: [
      { name: "Noodles", amount: 200, unit: "g", substitution: "Rice noodles or spaghetti" },
      { name: "Garlic", amount: 4, unit: "cloves" },
      { name: "Chili oil", amount: 2, unit: "tbsp", substitution: "Chili crisp or gochugaru + oil" },
      { name: "Soy sauce", amount: 2, unit: "tbsp", substitution: "Tamari" },
      { name: "Scallions", amount: 2, unit: "", substitution: "Chives" },
      { name: "Sesame oil", amount: 1, unit: "tsp" },
    ],
    equipment: ["Pot", "Colander", "Wok or large skillet", "Tongs"],
    steps: [
      "Boil the 200 g noodles in a pot of water until they are almost tender but still a little firm in the centre (usually 1–2 minutes less than the pack says). Scoop out about 60 ml (¼ cup) of the cooking water, then drain the noodles.",
      "Mince the 4 garlic cloves. Warm 2 tbsp chili oil in a wok or large skillet over medium heat. Add the garlic and stir for 30–60 seconds until it smells strong and looks pale gold — this brief fry in oil wakes up the garlic flavour. If it starts to brown or stick, lower the heat right away.",
      "Add the drained noodles to the pan with 2 tbsp soy sauce, 1 tsp sesame oil, and 1–2 spoons of the saved noodle water. Toss with tongs over medium heat for about 1 minute until every strand looks glossy and coated. Add another spoon of noodle water only if the pan looks dry.",
      "Slice the 2 scallions. Take the pan off the heat, toss in most of the scallions, and add a little more chili oil if you want extra heat. Taste one noodle; serve at once with the remaining scallions on top.",
    ],
    nutrition: { calories: 420, proteinG: 12, carbsG: 62, fatG: 14 },
    benefits: [
      { name: "Garlic", note: "Builds a savoury base that mellows as it cooks." },
      { name: "Chili oil", note: "Adds heat and aromatic depth in one spoon." },
      { name: "Noodles", note: "Quick canvas for bold pantry sauces." },
    ],
    pairings: [
      {
        title: "Chilled cucumber salad",
        note: "Cools the heat · 8 min",
        image:
          "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=600&q=80",
      },
      {
        title: "Jasmine tea",
        note: "Soft floral sip beside spice",
      },
    ],
  },
  "crispy-egg-rice": {
    description:
      "Crispy-edged eggs over hot rice with scallions and soy — comfort in a bowl.",
    prepMinutes: 5,
    cookMinutes: 17,
    ingredients: [
      { name: "Cooked rice", amount: 2, unit: "cups", substitution: "Day-old rice works best" },
      { name: "Eggs", amount: 2, unit: "" },
      { name: "Scallions", amount: 2, unit: "" },
      { name: "Soy sauce", amount: 1.5, unit: "tbsp", substitution: "Tamari" },
      { name: "Neutral oil", amount: 1, unit: "tbsp" },
    ],
    equipment: ["Nonstick skillet", "Spatula", "Bowl"],
    steps: [
      "Break up the 2 cups cooked rice so there are no hard clumps. Heat 1 tbsp neutral oil in a nonstick skillet over medium-high. Spread the rice in a thin layer and cook 3–5 minutes, stirring only now and then, until the grains are hot and some edges look lightly toasted and golden.",
      "Push the rice to one side of the pan. Crack in the 2 eggs on the clear side. Leave them 2–3 minutes until the whites turn opaque and the edges look lacy and crisp; the yolks should still look glossy and soft. If the whites set too slowly, keep the heat at medium-high.",
      "Splash 1½ tbsp soy sauce over the rice and eggs. Slice the 2 scallions and scatter them on top. Gently break the yolks into the rice if you like a saucy bowl, or leave them whole.",
      "Serve straight away while the yolks are still soft — they firm up as they sit.",
    ],
    nutrition: { calories: 390, proteinG: 16, carbsG: 48, fatG: 14 },
    benefits: [
      { name: "Eggs", note: "Crispy edges and a rich yolk sauce the rice." },
      { name: "Rice", note: "Best when slightly dry so it fries instead of steams." },
    ],
    pairings: [
      { title: "Quick kimchi side", note: "Tangy contrast" },
      { title: "Miso soup", note: "Warm, salty companion", recipeId: "miso-glazed-salmon" },
    ],
  },
  "lemon-herb-chicken": {
    description:
      "Skillet chicken with lemon, garlic, and thyme — weeknight bright and juicy.",
    prepMinutes: 10,
    cookMinutes: 25,
    baseServings: 4,
    ingredients: [
      { name: "Chicken thighs", amount: 600, unit: "g", substitution: "Chicken breasts (watch cook time)" },
      { name: "Lemon", amount: 1, unit: "" },
      { name: "Garlic", amount: 3, unit: "cloves" },
      { name: "Thyme", amount: 4, unit: "sprigs", substitution: "1 tsp dried thyme" },
      { name: "Olive oil", amount: 2, unit: "tbsp" },
      { name: "Salt & pepper", amount: 1, unit: "pinch" },
    ],
    equipment: ["Cast-iron or heavy skillet", "Tongs", "Meat thermometer (optional)"],
    steps: [
      "Pat the 600 g chicken thighs dry with kitchen paper. Season both sides with the salt & pepper. Strip the leaves from the 4 thyme sprigs (or use 1 tsp dried thyme) and press them onto the chicken.",
      "Heat 2 tbsp olive oil in a heavy skillet over medium-high. Lay the chicken skin-side down in a single layer — do not crowd the pan. Cook without moving for 6–8 minutes until the skin is deep golden brown and releases easily from the pan.",
      "Flip the chicken. Slice the lemon into thin rounds and smash or slice the 3 garlic cloves. Tuck the lemon and garlic around the chicken. For the next few minutes, spoon the hot pan juices over the top of the chicken every so often (this is basting — it keeps the meat moist and spreads the lemon-garlic flavour).",
      "Keep cooking over medium heat until the thickest part is cooked through — juices run clear, or a thermometer reads about 74°C / 165°F (usually 6–10 minutes more depending on size). Rest the chicken on a plate for 5 minutes, then spoon the pan juices and soft lemon over the top.",
    ],
    nutrition: { calories: 410, proteinG: 36, carbsG: 4, fatG: 26 },
    benefits: [
      { name: "Lemon", note: "Cuts richness and freshens the skillet sauce." },
      { name: "Chicken", note: "Takes on herbs and citrus without fuss." },
      { name: "Thyme", note: "Earthy herbal note that loves poultry." },
    ],
    pairings: [
      { title: "Herb-heavy Greek salad", note: "15 min · fresh contrast", recipeId: "greek-chopped-salad" },
      { title: "Roasted potatoes", note: "Same oven energy" },
    ],
  },
  "miso-glazed-salmon": {
    description:
      "Sweet-salty miso glaze on tender salmon — glossy, umami, weeknight-ready.",
    prepMinutes: 10,
    cookMinutes: 18,
    ingredients: [
      { name: "Salmon fillets", amount: 350, unit: "g" },
      { name: "White miso", amount: 2, unit: "tbsp", substitution: "Red miso (use less)" },
      { name: "Honey", amount: 1, unit: "tbsp", substitution: "Maple syrup" },
      { name: "Ginger", amount: 1, unit: "tsp grated" },
      { name: "Soy sauce", amount: 1, unit: "tsp" },
    ],
    equipment: ["Baking sheet", "Small bowl", "Brush or spoon"],
    steps: [
      "Heat the oven to 200°C / 400°F. In a small bowl, whisk 2 tbsp white miso, 1 tbsp honey, 1 tsp grated ginger, and 1 tsp soy sauce until smooth and thick — it should look like soft peanut butter and coat a spoon.",
      "Pat the 350 g salmon fillets dry. Place them on a baking sheet lined with baking paper if you have it. Spread most of the glaze on the top of each fillet in an even layer; keep a spoonful for later if you like.",
      "Roast for 10–14 minutes until the thickest part of the fish turns from translucent to just opaque (you can flake it gently with a fork) and the glaze on top looks shiny and set. Pull it sooner rather than later — the fish keeps cooking for a minute or two on the hot tray after it leaves the oven.",
      "Rest 1–2 minutes. Scrape any sticky glaze from the tray over the fish and serve.",
    ],
    nutrition: { calories: 380, proteinG: 34, carbsG: 10, fatG: 22 },
    benefits: [
      { name: "Salmon", note: "Rich fish that loves sweet-savoury glazes." },
      { name: "Miso", note: "Deep fermented savouriness without long simmering." },
      { name: "Ginger", note: "Warm lift that keeps the glaze bright." },
    ],
    pairings: [
      {
        title: "Sesame ginger rice",
        note: "Same pan glaze · 12 min",
        image:
          "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80",
        recipeId: "crispy-egg-rice",
      },
      { title: "Blanched greens", note: "Soy-sesame drizzle" },
    ],
  },
  "roasted-veg-tacos": {
    description:
      "Charred peppers and onion in soft tortillas with avocado and lime.",
    prepMinutes: 12,
    cookMinutes: 18,
    baseServings: 3,
    ingredients: [
      { name: "Tortillas", amount: 6, unit: "", substitution: "Lettuce cups" },
      { name: "Bell peppers", amount: 2, unit: "" },
      { name: "Onion", amount: 1, unit: "" },
      { name: "Avocado", amount: 1, unit: "" },
      { name: "Lime", amount: 1, unit: "" },
      { name: "Olive oil", amount: 1, unit: "tbsp" },
      { name: "Cumin", amount: 1, unit: "tsp" },
    ],
    equipment: ["Sheet pan or skillet", "Knife", "Tongs"],
    steps: [
      "Slice the 2 bell peppers and 1 onion into thin strips. Toss them in a bowl with 1 tbsp olive oil and 1 tsp cumin until coated.",
      "Heat a large skillet over high heat (or set the oven grill / broiler to high). Cook the vegetables in a single layer 8–12 minutes, turning now and then, until the edges look blistered and dark in spots and the peppers are soft. If using the grill, watch closely so they char without burning through.",
      "Warm the 6 tortillas in a dry pan over medium heat about 20 seconds per side until soft and pliable, or wrap in a clean cloth and microwave briefly. Mash the avocado with a squeeze of the lime until creamy.",
      "Fill each tortilla with the charred vegetables and a spoon of avocado. Squeeze more lime over the top and eat while everything is hot.",
    ],
    nutrition: { calories: 360, proteinG: 8, carbsG: 42, fatG: 18 },
    benefits: [
      { name: "Peppers", note: "Sweetness deepens when charred." },
      { name: "Avocado", note: "Creamy cool against spice and char." },
      { name: "Lime", note: "Bright finish that wakes up every bite." },
    ],
    pairings: [
      {
        title: "Lime agua fresca",
        note: "Bright & refreshing",
        image:
          "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80",
      },
      { title: "Chili-lime street corn", note: "Snack-side", recipeId: "elote-street-snack" },
    ],
  },
  "cream-tomato-pasta": {
    description:
      "Silky tomato-cream sauce clinging to pasta with basil and parmesan.",
    prepMinutes: 8,
    cookMinutes: 17,
    ingredients: [
      { name: "Pasta", amount: 250, unit: "g" },
      { name: "Tomato", amount: 400, unit: "g crushed", substitution: "Passata" },
      { name: "Cream", amount: 80, unit: "ml", substitution: "Coconut cream" },
      { name: "Basil", amount: 10, unit: "leaves" },
      { name: "Parmesan", amount: 30, unit: "g grated", substitution: "Pecorino" },
      { name: "Garlic", amount: 2, unit: "cloves" },
    ],
    equipment: ["Pot", "Saucepan", "Colander", "Microplane"],
    steps: [
      "Bring a large pot of well-salted water to a boil. Cook the 250 g pasta until just tender with a little bite in the centre (follow the pack time, then check 1 minute early). Scoop out about 240 ml (1 cup) of the cloudy cooking water, then drain the pasta.",
      "While the pasta cooks, mince the 2 garlic cloves. Warm a saucepan over medium heat. Add the garlic with 1 spoon of the crushed tomato and stir 30–45 seconds until fragrant but not brown. Pour in the rest of the 400 g crushed tomato and simmer 6–8 minutes, stirring, until the sauce looks a bit thicker and a spoon leaves a brief trail.",
      "Stir in 80 ml cream and a splash of the saved pasta water. Add the drained pasta and toss over medium-low heat for 1–2 minutes until every piece is coated. Loosen with more pasta water if the sauce looks tight or sticky.",
      "Take the pan off the heat. Tear in the 10 basil leaves and stir through the 30 g grated parmesan so they melt into the sauce without turning bitter. Taste and serve at once.",
    ],
    nutrition: { calories: 520, proteinG: 18, carbsG: 68, fatG: 20 },
    benefits: [
      { name: "Tomato", note: "Natural sweetness and acidity for the sauce." },
      { name: "Basil", note: "Fresh herbal perfume at the finish." },
      { name: "Cream", note: "Rounds sharp tomato into comfort." },
    ],
    pairings: [
      { title: "Garlic bread", note: "Mop the sauce" },
      { title: "Simple green salad", note: "Cuts the richness" },
    ],
  },
  "harissa-roast-chicken": {
    description:
      "Bold harissa and citrus roast chicken — weekend energy on a weeknight timeline.",
    prepMinutes: 15,
    cookMinutes: 30,
    baseServings: 4,
    ingredients: [
      { name: "Chicken pieces", amount: 900, unit: "g" },
      { name: "Harissa", amount: 3, unit: "tbsp", substitution: "Chili paste + smoked paprika" },
      { name: "Orange", amount: 1, unit: "" },
      { name: "Garlic", amount: 4, unit: "cloves" },
      { name: "Olive oil", amount: 2, unit: "tbsp" },
    ],
    equipment: ["Roasting tray", "Mixing bowl", "Tongs"],
    steps: [
      "Heat the oven to 220°C / 425°F. Crush the 4 garlic cloves. In a bowl, mix 3 tbsp harissa (a chili paste), 2 tbsp olive oil, and the garlic. Rub this mixture all over the 900 g chicken pieces until coated.",
      "Slice the orange into rounds. Spread the chicken on a roasting tray in a single layer and tuck the orange slices around and under the pieces. Roast for about 15 minutes first — the skin should start to darken and blister in spots.",
      "Open the oven carefully. Spoon the hot tray juices over the chicken once (this is basting — coating the meat with its own juices so it stays moist and picks up more flavour). Roast 12–18 minutes more until the juices run clear at the thickest part or a thermometer reads about 74°C / 165°F.",
      "Rest the chicken on the tray for 5 minutes. Carve or pull into portions and spoon the citrus-harissa juices from the tray over the top.",
    ],
    nutrition: { calories: 480, proteinG: 42, carbsG: 8, fatG: 30 },
    benefits: [
      { name: "Harissa", note: "North African chili paste for heat and depth." },
      { name: "Orange", note: "Sweet citrus that balances spice." },
    ],
    pairings: [
      { title: "Couscous with herbs", note: "Soaks the juices" },
      { title: "Yogurt drizzle", note: "Cools the heat" },
    ],
  },
  "shakshuka-skillet": {
    description:
      "Eggs poached in smoky pepper-tomato sauce with cumin and feta.",
    prepMinutes: 10,
    cookMinutes: 22,
    ingredients: [
      { name: "Eggs", amount: 4, unit: "" },
      { name: "Tomatoes", amount: 400, unit: "g crushed" },
      { name: "Bell peppers", amount: 2, unit: "" },
      { name: "Cumin", amount: 1, unit: "tsp" },
      { name: "Feta", amount: 80, unit: "g", substitution: "Goat cheese" },
      { name: "Onion", amount: 1, unit: "" },
    ],
    equipment: ["Wide skillet with lid", "Wooden spoon"],
    steps: [
      "Slice the onion and 2 bell peppers. Warm a wide skillet over medium heat and add a spoon of juice from the crushed tomatoes. Cook the onion and peppers 6–8 minutes, stirring often, until they soften and look translucent — gentle cooking here (sometimes called sweating) softens them without browning hard.",
      "Stir in 1 tsp cumin for 20–30 seconds until it smells warm. Pour in the 400 g crushed tomatoes. Simmer on medium heat 8–10 minutes, stirring now and then, until the sauce looks thick enough that a spoon dragged through it leaves a short path.",
      "Use the spoon to make 4 small wells in the sauce. Crack 1 egg into each well. Cover the pan and cook on medium-low for 4–6 minutes until the egg whites look set (no clear liquid) but the yolks still look soft and shiny. Uncover sooner if you like runnier yolks.",
      "Crumble the 80 g feta over the top. Serve from the skillet. Warm bread on the side is optional if you have it.",
    ],
    nutrition: { calories: 340, proteinG: 20, carbsG: 16, fatG: 22 },
    benefits: [
      { name: "Eggs", note: "Poach gently in sauce for a saucy yolk." },
      { name: "Cumin", note: "Warm spice that defines the skillet aroma." },
      { name: "Feta", note: "Salty creaminess over the tomatoes." },
    ],
    pairings: [
      { title: "Warm flatbread", note: "Scoop every bit" },
      { title: "Olives & cucumber", note: "Fresh side bites" },
    ],
  },
  "jollof-party-rice": {
    description:
      "Nigerian-style party jollof — long-grain rice cooked in a fried tomato-pepper base until smoky and separate. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 25,
    cookMinutes: 45,
    baseServings: 6,
    ingredients: [
      {
        name: "Long-grain rice",
        amount: 400,
        unit: "g",
        substitution: "Parboiled long-grain preferred; rinse until water runs clearer",
      },
      {
        name: "Tomatoes",
        amount: 400,
        unit: "g",
        substitution: "Fresh ripe tomatoes or 1 × 400 g tin, drained a little",
      },
      {
        name: "Red pepper",
        amount: 2,
        unit: "",
        substitution: "Tatase / red bell pepper; add ½–1 scotch bonnet for heat",
      },
      { name: "Onion", amount: 2, unit: "" },
      {
        name: "Neutral oil",
        amount: 80,
        unit: "ml",
        substitution: "Vegetable, canola or a blend with a little palm oil",
      },
      { name: "Salt", amount: 1.5, unit: "tsp" },
      {
        name: "Stock",
        amount: 600,
        unit: "ml",
        substitution:
          "Hot chicken or vegetable stock; or 600 ml water + 1 stock cube. Start with ~1½× rice volume by weight; keep 100–150 ml hot aside",
      },
      { name: "Thyme", amount: 1, unit: "tsp" },
      { name: "Curry powder", amount: 1, unit: "tsp" },
      {
        name: "Bay leaf",
        amount: 1,
        unit: "",
        substitution: "Omit if you do not have it",
      },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "Skip if your stock is already well seasoned",
      },
      {
        name: "Optional scotch bonnet",
        amount: 1,
        unit: "",
        substitution: "Whole for aroma, or blended for heat — optional",
      },
      {
        name: "Optional butter",
        amount: 1,
        unit: "tbsp",
        substitution: "Stir in at the end for shine — optional",
      },
    ],
    equipment: [
      "Blender",
      "Heavy pot with tight lid",
      "Wooden spoon",
      "Fine sieve (for rinsing rice)",
    ],
    steps: [
      "Rinse the rice in several changes of cold water until mostly clear; drain well. Roughly chop tomatoes, peppers and 1 onion; blend smooth. Dice the second onion.",
      "Warm the oil in a heavy pot over medium heat. Soften the diced onion 3–4 minutes, then pour in the tomato-pepper puree (stand back — it may spit).",
      "Fry the base 15–20 minutes, stirring often, until it darkens, thickens and red oil pools on top. If it sticks, lower the heat and scrape. Stir in thyme, curry powder, bay leaf, crumbled stock cube and salt; fry 2 minutes more so the spices lose their raw edge.",
      "Add the drained rice and stir 1–2 minutes to coat every grain. Pour in about 500 ml of the hot stock — liquid should sit just above the rice. Reserve the rest. Bring to a lively simmer, then cover tightly and cook on low heat 18–22 minutes.",
      "Heat check: do not lift the lid for the first 15 minutes. Then peek — grains should be almost tender with steam holes on top. If the pot is dry and rice is still firm, splash 50–100 ml reserved hot stock around the edges, cover again 5 minutes. If wet, leave the lid slightly ajar on low for a few minutes.",
      "Optional party smoke: foil under the lid with a tiny piece of lit charcoal (or a drop of liquid smoke) for 2–3 minutes only if you are comfortable with that method — skip entirely for a standard pot. Fluff with a fork, stir in optional butter, rest covered 5 minutes, remove bay leaf and serve.",
    ],
    nutrition: { calories: 420, proteinG: 9, carbsG: 72, fatG: 12 },
    benefits: [
      {
        name: "Tomato & pepper",
        note: "Fried down into the red base that colours and seasons every grain.",
      },
      {
        name: "Long-grain rice",
        note: "Parboiled grains stay separate when steamed in the sauce.",
      },
      {
        name: "Neutral oil",
        note: "Enough oil to fry the puree until the classic risen-oil finish.",
      },
    ],
    pairings: [
      {
        title: "Nigerian beans and ripe plantain",
        note: "Fried plantain on the side",
        recipeId: "beans-ripe-plantain",
      },
      {
        title: "Basic Nigerian tomato stew",
        note: "Extra stew for the plate",
        recipeId: "nigerian-tomato-stew",
      },
    ],
  },
  "featured-jollof-feast": {
    description:
      "Feast-style Nigerian party jollof with fried ripe plantain and optional chicken — same tomato-pepper rice base, plated to share. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 30,
    cookMinutes: 50,
    baseServings: 6,
    ingredients: [
      {
        name: "Long-grain rice",
        amount: 400,
        unit: "g",
        substitution: "Parboiled long-grain; rinse until water runs clearer",
      },
      {
        name: "Tomatoes",
        amount: 400,
        unit: "g",
        substitution: "Fresh or 1 × 400 g tin, drained a little",
      },
      {
        name: "Pepper",
        amount: 2,
        unit: "",
        substitution: "Red pepper / tatase; optional scotch bonnet for heat",
      },
      { name: "Onion", amount: 2, unit: "" },
      {
        name: "Neutral oil",
        amount: 80,
        unit: "ml",
        substitution: "For frying the jollof base",
      },
      {
        name: "Neutral oil for frying",
        amount: 250,
        unit: "ml",
        substitution: "Vegetable oil for plantain (and chicken if frying)",
      },
      { name: "Salt", amount: 1.5, unit: "tsp" },
      {
        name: "Stock",
        amount: 600,
        unit: "ml",
        substitution:
          "Hot stock or water + stock cube; keep 100–150 ml hot in reserve",
      },
      { name: "Thyme", amount: 1, unit: "tsp" },
      { name: "Curry powder", amount: 1, unit: "tsp" },
      { name: "Bay leaf", amount: 1, unit: "" },
      { name: "Stock cube", amount: 1, unit: "" },
      {
        name: "Ripe plantain",
        amount: 3,
        unit: "",
        substitution: "Yellow plantains with black speckles — fried as dodo",
      },
      {
        name: "Optional chicken",
        amount: 500,
        unit: "g",
        substitution:
          "Bone-in pieces, pre-seasoned; omit for a vegetarian feast plate",
      },
    ],
    equipment: [
      "Blender",
      "Heavy pot with lid",
      "Frying pan or deep pot for plantain",
      "Roasting tray or second pan (if cooking chicken)",
      "Wooden spoon",
      "Slotted spoon",
    ],
    steps: [
      "Prep the rice and puree: rinse the 400 g long-grain rice in cold water until the water runs mostly clear, then drain well. Roughly chop the 400 g tomatoes, 2 peppers, and 1 onion; blend until smooth (a few small flecks are fine). Dice the second onion and set it aside.",
      "Start the base: warm the 80 ml neutral oil in a heavy pot over medium heat. Add the diced onion and cook 3–4 minutes, stirring, until it softens and looks translucent — not dark brown.",
      "Fry the puree: pour in the tomato-pepper blend (stand back — it may spit). Stir often over medium heat for 15–20 minutes until it darkens, thickens, and red oil pools on top. If it sticks, lower the heat and scrape the base. Stir in 1 tsp thyme, 1 tsp curry powder, 1 bay leaf, 1 crumbled stock cube, and 1.5 tsp salt; fry 2 minutes more so the spices lose their raw smell.",
      "Coat the rice: tip in the drained rice. Stir 1–2 minutes over medium heat so every grain looks coated in the red base.",
      "Add stock and simmer: pour in about 500 ml of the hot stock — the liquid should sit just above the rice. Keep the remaining stock hot for later. Bring to a lively simmer (steady bubbles), then cover tightly, turn the heat to low, and cook 18–22 minutes without lifting the lid for the first 15 minutes.",
      "Check and rest the rice: after 15 minutes, peek once. Grains should be almost tender with steam holes on top. If the pot is dry and the rice is still firm, splash 50–100 ml reserved hot stock around the edges, cover, and cook 5 minutes more. If it looks wet, leave the lid slightly ajar on low for a few minutes. Fluff with a fork, rest covered 5 minutes, then remove the bay leaf.",
      "Optional chicken (while the rice cooks): if using the 500 g optional chicken, roast at 200°C / 400°F or pan-fry over medium heat until cooked through — juices run clear, or about 75°C / 165°F at the thickest part. Skip this step entirely for a plantain-and-rice plate.",
      "Fry the plantain: peel the 3 ripe plantains and cut into diagonal slices. Heat the 250 ml frying oil in a pan over medium heat until a small piece of plantain sizzles steadily (about 170°C if you use a thermometer — shimmering, not smoking). Fry in batches 2–3 minutes per side until deep golden and soft inside. Drain on kitchen paper and sprinkle a pinch of the salt.",
      "Serve: mound the jollof on a large plate or platter, arrange the fried plantain around it, and add the chicken only if you cooked it. Keep everything hot to serve; refrigerate leftovers within 2 hours.",
    ],
    nutrition: { calories: 580, proteinG: 22, carbsG: 72, fatG: 22 },
    benefits: [
      {
        name: "Plantain",
        note: "Fried sweet dodo that balances the savoury party rice.",
      },
      {
        name: "Rice",
        note: "Centrepiece steamed in the tomato-pepper sauce.",
      },
      {
        name: "Tomatoes",
        note: "Build the red base shared with classic party jollof.",
      },
    ],
    pairings: [
      {
        title: "Party jollof rice",
        note: "Rice-only version of the same base",
        recipeId: "jollof-party-rice",
      },
      {
        title: "Basic Nigerian tomato stew",
        note: "Extra stew on the feast plate",
        recipeId: "nigerian-tomato-stew",
      },
    ],
  },
  "butter-chicken-skillet": {
    description:
      "Creamy tomato-butter chicken with garam masala — weeknight curry comfort. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 25,
    baseServings: 4,
    ingredients: [
      { name: "Chicken", amount: 500, unit: "g" },
      { name: "Tomato", amount: 400, unit: "g" },
      { name: "Cream", amount: 100, unit: "ml", substitution: "Cashew cream" },
      { name: "Garam masala", amount: 2, unit: "tsp" },
      { name: "Butter", amount: 2, unit: "tbsp", substitution: "Ghee" },
      { name: "Garlic & ginger", amount: 1, unit: "tbsp" },
    ],
    equipment: ["Deep skillet", "Wooden spoon"],
    steps: [
      "Prep the chicken: if the pieces are large, cut the 500 g chicken into bite-size chunks about 3–4 cm. Pat dry with kitchen paper so they brown instead of steaming. Chop the 400 g tomatoes if they are whole (tinned chopped tomatoes can go straight in).",
      "Brown the chicken: melt 2 tbsp butter in a deep skillet over medium heat until it foams. Add the chicken in a single layer (work in two batches if the pan is crowded). Cook 3–4 minutes without moving, then turn and cook 3–4 minutes more until the outside is golden. The middle may still look a little pink — that is fine; it will finish in the sauce. Lift the chicken onto a plate and keep the butter and juices in the pan.",
      "Warm the garlic and ginger: lower the heat to medium-low. Add the 1 tbsp garlic & ginger (paste or finely minced). Stir for 30–60 seconds until it smells fragrant. If it starts to darken or stick, take the pan off the heat for a moment and keep stirring.",
      "Cook the tomatoes: tip in the 400 g tomatoes with any juices. Turn the heat back to medium. Stir often for 8–10 minutes until the tomatoes soften, look saucy, and no longer taste raw. Scrape the brown bits from the pan into the sauce as you stir — that is flavour, not burnt food.",
      "Add the spice: stir in 2 tsp garam masala (a ready-made warm spice mix). Cook 30–45 seconds, stirring, so it smells toasty rather than dusty. Do not leave it unattended — spices can catch quickly.",
      "Simmer the chicken: return the chicken and any juices from the plate. Stir to coat. Keep at a gentle bubble (small bubbles, not a hard boil) for 8–10 minutes, stirring now and then, until the chicken is cooked through — cut one thick piece; the middle should be white with clear juices, not pink.",
      "Finish with cream: lower the heat. Pour in 100 ml cream and stir until the sauce looks smooth and orange-pink. Warm for 1–2 minutes only — do not boil hard after the cream goes in, or it can split. Taste; the sauce should coat a spoon.",
      "Rest and serve: take the pan off the heat and leave it 1 minute so the sauce settles. Spoon into bowls. Rice or naan on the side is optional if you have them — they are not required to finish this skillet.",
    ],
    nutrition: { calories: 490, proteinG: 34, carbsG: 14, fatG: 32 },
    benefits: [
      { name: "Garam masala", note: "Warm spice blend that defines the aroma." },
      { name: "Tomato", note: "Tangy body for the creamy sauce." },
    ],
    pairings: [
      { title: "Basmati rice", note: "Sauce sponge" },
      { title: "Cucumber raita", note: "Cooling side" },
    ],
  },
  "nigerian-tomato-stew": {
    description:
      "A plain Nigerian tomato-pepper stew base — fried until the oil rises, thick enough to coat rice, yam, or eba. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 40,
    baseServings: 4,
    ingredients: [
      {
        name: "Tomatoes",
        amount: 800,
        unit: "g",
        substitution: "2 × 400 g tins chopped tomatoes, drained a little",
      },
      {
        name: "Peppers",
        amount: 3,
        unit: "",
        substitution: "Red bell peppers, tatase, or a mix; add 1 scotch bonnet for heat",
      },
      { name: "Onion", amount: 2, unit: "" },
      {
        name: "Neutral oil",
        amount: 120,
        unit: "ml",
        substitution: "Vegetable, canola, sunflower, or a blend with palm oil",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "1 tsp bouillon powder or 120 ml light stock",
      },
      { name: "Thyme", amount: 1, unit: "tsp", substitution: "½ tsp dried thyme" },
      { name: "Curry powder", amount: 1, unit: "tsp" },
      {
        name: "Bay leaf",
        amount: 1,
        unit: "",
        substitution: "Omit if you do not have it",
      },
      {
        name: "Optional cooked protein",
        amount: 400,
        unit: "g",
        substitution:
          "Pre-boiled chicken, beef, fish, or prawns — add only if you want a meat stew",
      },
    ],
    equipment: [
      "Blender or food processor",
      "Deep pot or saucepan",
      "Wooden spoon",
      "Knife and chopping board",
    ],
    steps: [
      "Roughly chop the tomatoes, peppers, and 1 onion. Blend until smooth — a few small flecks are fine.",
      "Dice the second onion. Warm the oil in a deep pot over medium heat, then soften the diced onion for 3–4 minutes.",
      "Pour in the blended mix (stand back — it may spit). Stir often and fry 20–25 minutes until it darkens, thickens, and red oil pools on top. If it sticks, lower the heat and scrape the base.",
      "Crumble in the stock cube; add thyme, curry powder, bay leaf, and salt. Keep frying 5 minutes so the spices lose their raw edge.",
      "Optional: stir in pre-cooked chicken, beef, or fish and simmer 8–10 minutes so it drinks the sauce. Skip this step for a plain vegetarian stew.",
      "Loosen with a splash of water only if it is pastier than you like — it should mound on a spoon, not pour like soup. Taste salt, remove the bay leaf, and rest 2 minutes before serving.",
    ],
    nutrition: { calories: 280, proteinG: 4, carbsG: 14, fatG: 24 },
    benefits: [
      {
        name: "Tomatoes",
        note: "Give the stew its colour, body, and gentle acidity once fried down.",
      },
      {
        name: "Peppers",
        note: "Sweeten the base and carry heat when you include scotch bonnet.",
      },
      {
        name: "Neutral oil",
        note: "Frying the puree in enough oil is what creates the classic risen-oil finish.",
      },
    ],
    pairings: [
      {
        title: "Eba with tomato stew",
        note: "Same stew, with garri swallow",
        recipeId: "eba-tomato-stew",
      },
      {
        title: "Party jollof rice",
        note: "Stew on the side of jollof",
        recipeId: "jollof-party-rice",
      },
    ],
  },
  "eba-tomato-stew": {
    description:
      "Soft eba (garri swallow) with a full Nigerian tomato stew. Make the stew first, then work the garri with hot water until smooth. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 20,
    cookMinutes: 45,
    baseServings: 4,
    ingredients: [
      {
        name: "Garri",
        amount: 300,
        unit: "g",
        substitution: "Yellow or white garri (eba); not soaked cereal garri for drink",
      },
      {
        name: "Water",
        amount: 700,
        unit: "ml",
        substitution: "Have a kettle of extra hot water ready — absorbency varies",
      },
      {
        name: "Tomatoes",
        amount: 800,
        unit: "g",
        substitution: "2 × 400 g tins chopped tomatoes, drained a little",
      },
      {
        name: "Peppers",
        amount: 3,
        unit: "",
        substitution: "Red bell peppers or tatase; add 1 scotch bonnet for heat",
      },
      { name: "Onion", amount: 2, unit: "" },
      {
        name: "Neutral oil",
        amount: 120,
        unit: "ml",
        substitution: "Vegetable, canola, sunflower, or a blend with palm oil",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "1 tsp bouillon powder",
      },
      { name: "Thyme", amount: 1, unit: "tsp" },
      { name: "Curry powder", amount: 1, unit: "tsp" },
      { name: "Bay leaf", amount: 1, unit: "" },
      {
        name: "Optional cooked protein",
        amount: 400,
        unit: "g",
        substitution: "Pre-boiled chicken, beef, or fish — optional only",
      },
    ],
    equipment: [
      "Blender or food processor",
      "Deep pot for stew",
      "Heatproof bowl or pot for eba",
      "Wooden spoon or turning stick",
      "Kettle",
    ],
    steps: [
      "Stew — blend: chop tomatoes, peppers, and 1 onion; blend smooth. Dice the second onion.",
      "Stew — fry: warm the oil, soften the diced onion 3–4 minutes, then add the blend. Fry on medium heat 20–25 minutes, stirring, until thick and oil rises on top.",
      "Stew — season: add stock cube, thyme, curry powder, bay leaf, and salt. Fry 5 minutes more. Optional: add pre-cooked protein and simmer 8–10 minutes. Keep the stew hot on low while you make eba.",
      "Eba — heat water: bring about 700 ml water to a full boil. Put roughly half the garri in a heatproof bowl.",
      "Eba — first mix: pour enough boiling water to cover the garri. Cover 30–60 seconds so it steams and softens. Keep hands clear of steam.",
      "Eba — turn: stir hard with a wooden spoon, folding from the edges, until lumps break. Sprinkle in the remaining garri and splash more hot water only as needed — aim for a soft dough that holds a mound, not a porridge.",
      "Eba — finish: wet the spoon and smooth the surface. Rest 1 minute. Scoop portions beside the stew (remove bay leaf first) and serve immediately.",
    ],
    nutrition: { calories: 520, proteinG: 6, carbsG: 68, fatG: 24 },
    benefits: [
      {
        name: "Garri",
        note: "Cassava granules that swell in hot water into a smooth swallow.",
      },
      {
        name: "Tomatoes",
        note: "Build the stew base that eba is meant to scoop.",
      },
      {
        name: "Neutral oil",
        note: "Enough oil in the fry gives the stew its glossy finish.",
      },
    ],
    pairings: [
      {
        title: "Basic Nigerian tomato stew",
        note: "Stew-only version of the same base",
        recipeId: "nigerian-tomato-stew",
      },
      {
        title: "Party jollof rice",
        note: "Another tomato-pepper classic",
        recipeId: "jollof-party-rice",
      },
    ],
  },
  "nigerian-yam-pottage": {
    description:
      "Asaro — soft Nigerian yam pottage cooked in palm oil with pepper and onion until the cubes break into a thick porridge. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 35,
    baseServings: 4,
    ingredients: [
      {
        name: "Yam",
        amount: 1,
        unit: "kg",
        substitution: "White or yellow yam; peel thickly to remove bark",
      },
      {
        name: "Palm oil",
        amount: 80,
        unit: "ml",
        substitution: "Red palm oil; or 60 ml vegetable oil + 1 tsp paprika for colour",
      },
      { name: "Onion", amount: 1, unit: "" },
      {
        name: "Pepper",
        amount: 2,
        unit: "",
        substitution: "Fresh red pepper or tatase; add ½ scotch bonnet for heat",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "1 tsp bouillon powder",
      },
      {
        name: "Water or stock",
        amount: 700,
        unit: "ml",
        substitution: "Plain water works; light stock adds more savouriness",
      },
      {
        name: "Optional smoked fish",
        amount: 100,
        unit: "g",
        substitution: "Flaked smoked fish or dried fish — soak and pick bones first",
      },
      {
        name: "Optional leafy greens",
        amount: 2,
        unit: "handfuls",
        substitution: "Spinach, ugu or scent leaf, washed and sliced",
      },
    ],
    equipment: [
      "Sharp knife and chopping board",
      "Deep pot with lid",
      "Wooden spoon or potato masher",
      "Blender (optional, for pepper)",
    ],
    steps: [
      "Peel the yam, rinse, and cut into medium chunks. Blend or finely chop the pepper with half the onion; slice the remaining onion.",
      "Put yam in a deep pot with the water or stock, sliced onion, pepper mix, stock cube and a pinch of salt. Bring to a boil, then simmer uncovered 15–20 minutes until a fork slides in easily.",
      "Warm the palm oil in a small pan (or push yam aside and heat oil in the pot). Stir the oil into the pot — it should tint the liquid deep orange-red.",
      "Mash some of the yam against the pot wall, leaving a few soft chunks. Simmer 5–8 minutes more, stirring, until it thickens to a porridge that mounds on a spoon. Add a splash of water if it sticks; boil off liquid if it is still soupy.",
      "Optional: fold in flaked smoked fish and/or leafy greens and cook 2–3 minutes until the greens wilt. Taste salt. Rest 2 minutes, then serve hot.",
    ],
    nutrition: { calories: 420, proteinG: 6, carbsG: 62, fatG: 16 },
    benefits: [
      {
        name: "Yam",
        note: "Starchy chunks that soften and mash into the body of asaro.",
      },
      {
        name: "Palm oil",
        note: "Gives the pottage its colour and classic West African aroma.",
      },
      {
        name: "Pepper",
        note: "Heat and sweetness that season the porridge without a separate stew.",
      },
    ],
    pairings: [
      {
        title: "Basic Nigerian tomato stew",
        note: "Extra stew on the side if you like",
        recipeId: "nigerian-tomato-stew",
      },
      {
        title: "Nigerian beans and ripe plantain",
        note: "Another soft comfort plate",
        recipeId: "beans-ripe-plantain",
      },
    ],
  },
  "beans-ripe-plantain": {
    description:
      "Soft stewed beans with fried ripe plantain (dodo). The plantain in this recipe is fried — not boiled or steamed. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 20,
    cookMinutes: 70,
    baseServings: 4,
    ingredients: [
      {
        name: "Beans",
        amount: 400,
        unit: "g",
        substitution: "Honey beans, black-eyed peas, or brown beans, dried",
      },
      {
        name: "Ripe plantain",
        amount: 3,
        unit: "",
        substitution: "Yellow plantains with black speckles — sweet enough to fry as dodo",
      },
      { name: "Onion", amount: 2, unit: "" },
      {
        name: "Pepper",
        amount: 2,
        unit: "",
        substitution: "Fresh red pepper; add scotch bonnet to taste",
      },
      {
        name: "Palm oil",
        amount: 80,
        unit: "ml",
        substitution: "For the beans sauce; plus extra oil for frying plantain",
      },
      {
        name: "Neutral oil",
        amount: 250,
        unit: "ml",
        substitution: "Vegetable oil for deep- or shallow-frying the plantain",
      },
      { name: "Salt", amount: 1.5, unit: "tsp" },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "1 tsp bouillon powder",
      },
      {
        name: "Water",
        amount: 1.5,
        unit: "l",
        substitution: "For boiling beans — top up as needed",
      },
      {
        name: "Optional crayfish",
        amount: 1,
        unit: "tbsp",
        substitution: "Ground crayfish — skip for a plain vegetarian plate",
      },
    ],
    equipment: [
      "Large pot for beans",
      "Blender or grinding stone",
      "Frying pan or small deep pot",
      "Slotted spoon",
      "Knife and board",
    ],
    steps: [
      "Beans — soak & boil: rinse the dried beans. Soak 1–4 hours if you can (optional but speeds cooking). Cover with fresh water, bring to a boil, then simmer 45–60 minutes until soft enough to mash between fingers. Skim foam; top up with hot water so they stay covered. Salt only near the end so skins stay tender.",
      "Beans — sauce: blend pepper with 1 onion into a puree. Warm palm oil in a pan, soften the second onion (sliced) 3 minutes, then fry the puree 8–10 minutes until the raw smell fades and oil shows. Add stock cube, optional crayfish and a little salt.",
      "Beans — finish: stir the sauce into the drained beans with a splash of the bean cooking water. Simmer 8–10 minutes until thick and glossy — spoonable, not watery. Taste salt and keep warm.",
      "Plantain — fry only (this recipe): peel ripe plantains and cut into diagonal slices or cubes. Heat neutral oil over medium heat (about 170°C / shimmering, not smoking). Fry in batches 2–3 minutes per side until deep golden and soft inside. Drain on kitchen paper and sprinkle a pinch of salt.",
      "Do not boil or steam the plantain for this plate — boiling would make a different side. Serve the fried plantain beside (or on) the beans while both are hot.",
    ],
    nutrition: { calories: 580, proteinG: 18, carbsG: 78, fatG: 22 },
    benefits: [
      {
        name: "Beans",
        note: "Slow-cooked until creamy — the base of the plate.",
      },
      {
        name: "Ripe plantain",
        note: "Fried as dodo for sweet caramelised contrast to the savoury beans.",
      },
      {
        name: "Palm oil",
        note: "Colours and flavours the bean sauce.",
      },
    ],
    pairings: [
      {
        title: "Nigerian yam pottage (asaro)",
        note: "Another soft one-pot staple",
        recipeId: "nigerian-yam-pottage",
      },
      {
        title: "Basic Nigerian tomato stew",
        note: "Extra stew if you want more sauce",
        recipeId: "nigerian-tomato-stew",
      },
    ],
  },
  "rice-egg-tomato-stir-fry": {
    description:
      "Day-old rice tossed through a quick tomato stir-fry with soft scrambled eggs — tomato is the sauce, not a garnish. Home-style Chinese-inspired plate, written from common practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 15,
    baseServings: 2,
    ingredients: [
      {
        name: "Cooked rice",
        amount: 3,
        unit: "cups",
        substitution: "Cold leftover long-grain rice; freshly cooked rice should cool and dry first",
      },
      { name: "Eggs", amount: 3, unit: "" },
      {
        name: "Tomatoes",
        amount: 3,
        unit: "",
        substitution: "Ripe salad tomatoes or 400 g chopped tomatoes — core sauce ingredient",
      },
      { name: "Onion", amount: 0.5, unit: "", substitution: "Half a medium onion, thinly sliced" },
      { name: "Garlic", amount: 2, unit: "cloves" },
      { name: "Neutral oil", amount: 2, unit: "tbsp" },
      { name: "Salt", amount: 0.5, unit: "tsp" },
      {
        name: "Soy sauce",
        amount: 1,
        unit: "tbsp",
        substitution: "Tamari; optional splash of water if the pan is dry",
      },
      {
        name: "Optional spring onion",
        amount: 2,
        unit: "",
        substitution: "Scallions — scatter at the end",
      },
    ],
    equipment: ["Wok or large skillet", "Spatula", "Bowl for eggs"],
    steps: [
      "Prep: beat the eggs with a pinch of salt. Core and roughly chop the tomatoes (keep the juices). Slice onion thin; mince garlic. Break up any clumps in the cold cooked rice.",
      "Eggs: heat 1 tbsp oil in a hot wok or skillet over medium-high. Pour in the eggs and soft-scramble 30–60 seconds until just set but still moist — do not crisp into a fried-egg crust. Tip into a bowl and wipe the pan lightly.",
      "Tomato sauce: add the remaining oil. Soften onion 1–2 minutes, then garlic 20 seconds. Add tomatoes with their juices and a pinch of salt. Stir-fry 3–5 minutes, pressing the pieces so they collapse into a chunky, glossy sauce (not a raw salad topping).",
      "Rice: add the cooked rice. Toss hard so every grain picks up tomato sauce; splash soy sauce and a spoon of water if the pan looks dry. Cook 2–3 minutes until the rice is hot and evenly coated red-orange.",
      "Finish: return the scrambled eggs and fold through gently so you keep soft curds, not a second scramble. Taste salt. Optional: scatter spring onion. Serve at once — this is a tomato-forward stir-fry, distinct from soy-scallion crispy egg rice.",
    ],
    nutrition: { calories: 420, proteinG: 16, carbsG: 58, fatG: 14 },
    benefits: [
      {
        name: "Tomatoes",
        note: "Cook down into the main sauce that coats the rice.",
      },
      {
        name: "Eggs",
        note: "Soft curds folded through at the end for richness.",
      },
      {
        name: "Cooked rice",
        note: "Cold leftover rice fries cleanly without turning mushy.",
      },
    ],
    pairings: [
      {
        title: "Crispy egg rice bowl",
        note: "A different egg-and-rice plate if you want crispy edges and soy",
        recipeId: "crispy-egg-rice",
      },
      {
        title: "Smoky shakshuka",
        note: "Another tomato-and-egg direction",
        recipeId: "shakshuka-skillet",
      },
    ],
  },
  "nigerian-okra-soup-eba": {
    description:
      "Nigerian-style okra (okro) soup served with eba made from garri. One common home approach — not a claim to cover every West African okra soup. Written from common practice, not kitchen-tested in this app.",
    prepMinutes: 20,
    cookMinutes: 35,
    baseServings: 4,
    ingredients: [
      {
        name: "Okra",
        amount: 400,
        unit: "g",
        substitution: "Fresh okra (okro); frozen sliced okra also works",
      },
      {
        name: "Garri",
        amount: 300,
        unit: "g",
        substitution: "Yellow or white cassava garri for eba",
      },
      {
        name: "Palm oil",
        amount: 60,
        unit: "ml",
        substitution: "Red palm oil for the soup base",
      },
      { name: "Onion", amount: 1, unit: "" },
      {
        name: "Pepper",
        amount: 2,
        unit: "",
        substitution: "Fresh red pepper; scotch bonnet to taste",
      },
      {
        name: "Stock or water",
        amount: 700,
        unit: "ml",
        substitution: "Light meat or fish stock, or water + stock cube",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Stock cube",
        amount: 1,
        unit: "",
        substitution: "1 tsp bouillon powder",
      },
      {
        name: "Water",
        amount: 700,
        unit: "ml",
        substitution: "Freshly boiled water for turning the eba",
      },
      {
        name: "Optional cooked protein",
        amount: 300,
        unit: "g",
        substitution: "Pre-cooked fish, beef, or chicken pieces — add only when already safe to eat",
      },
      {
        name: "Optional leafy greens",
        amount: 1,
        unit: "handful",
        substitution: "Ugu, spinach, or similar — wilt in at the end",
      },
      {
        name: "Optional ground crayfish",
        amount: 1,
        unit: "tbsp",
        substitution: "Skip for a simpler bowl",
      },
    ],
    equipment: [
      "Sharp knife and board",
      "Medium pot for soup",
      "Wooden spoon",
      "Heatproof bowl for eba",
      "Kettle or pot for boiling water",
    ],
    steps: [
      "Okra prep: wash and trim the okra. Slice into thin rounds (or pulse briefly in a blender with a splash of water for a finer draw). Keep some pieces visible if you like texture — avoid turning it into a smooth puree.",
      "Soup base: warm palm oil in a pot over medium heat. Soften sliced onion 2–3 minutes. Add blended or chopped pepper and fry 3–4 minutes until the raw smell fades. Pour in stock or water, add stock cube, salt, and optional crayfish. Bring to a gentle simmer.",
      "Okra stage: stir in the sliced okra. Simmer uncovered 6–10 minutes until the soup turns glossy and lightly viscous (the “draw”) but the okra stays bright — do not boil hard for a long time or it goes dull and slimy-soft. Taste salt.",
      "Optional protein & greens: if using, nestle in already-cooked protein and simmer 3–5 minutes only to heat through. Add optional leafy greens in the last 1–2 minutes so they wilt without overcooking. Keep the soup hot off a hard boil.",
      "Eba — garri: bring 700 ml water to a full boil. Put garri in a heatproof bowl. Pour boiling water over to just cover, cover the bowl 30–60 seconds to steam, then turn with a wooden spoon into a soft, smooth mound. Add a splash more boiling water if too firm; sprinkle a little dry garri if too loose.",
      "Serve: plate a mound of eba beside (or with) the okra soup. Pinch eba to scoop the soup. This is a Nigerian-style pairing of okra soup with garri eba — other regions use different thickeners and swallows.",
    ],
    nutrition: { calories: 480, proteinG: 14, carbsG: 62, fatG: 20 },
    benefits: [
      {
        name: "Okra",
        note: "Gives the soup its characteristic light draw when simmered briefly.",
      },
      {
        name: "Garri",
        note: "Swells with boiling water into eba, the swallow for this plate.",
      },
      {
        name: "Palm oil",
        note: "Colours and flavours the soup base.",
      },
    ],
    pairings: [
      {
        title: "Eba with tomato stew",
        note: "Another garri swallow plate with a different soup/stew",
        recipeId: "eba-tomato-stew",
      },
      {
        title: "Nigerian yam pottage (asaro)",
        note: "Soft yam comfort on the side of a soup day",
        recipeId: "nigerian-yam-pottage",
      },
    ],
  },
  "chickpea-spinach-curry": {
    description:
      "Home-style chickpea and spinach curry with onion, tomato, and warm spices. An everyday Indian-inspired plate — not a claim to a single regional restaurant recipe. Written from common practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 25,
    baseServings: 4,
    ingredients: [
      {
        name: "Chickpeas",
        amount: 400,
        unit: "g",
        substitution: "One drained 400 g can, or 200 g dried chickpeas cooked until tender",
      },
      {
        name: "Spinach",
        amount: 200,
        unit: "g",
        substitution: "Fresh leaves or thawed frozen spinach, squeezed dry",
      },
      { name: "Onion", amount: 1, unit: "" },
      {
        name: "Tomato",
        amount: 2,
        unit: "",
        substitution: "Or 200 g chopped tomatoes",
      },
      { name: "Garlic", amount: 3, unit: "cloves" },
      {
        name: "Ginger",
        amount: 1,
        unit: "tbsp",
        substitution: "Fresh grated; or 1 tsp ground ginger",
      },
      { name: "Ground cumin", amount: 1, unit: "tsp" },
      {
        name: "Ground turmeric",
        amount: 0.5,
        unit: "tsp",
        substitution: "Optional but common in home pots",
      },
      {
        name: "Garam masala",
        amount: 1,
        unit: "tsp",
        substitution: "Add at the end for aroma",
      },
      { name: "Neutral oil", amount: 2, unit: "tbsp" },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Water or stock",
        amount: 200,
        unit: "ml",
        substitution: "Loosen the sauce as needed",
      },
      {
        name: "Optional chili",
        amount: 1,
        unit: "",
        substitution: "Fresh green chili or chili powder to taste",
      },
    ],
    equipment: [
      "Medium saucepan or deep skillet",
      "Wooden spoon",
      "Knife and board",
      "Can opener (if using canned chickpeas)",
    ],
    steps: [
      "Chickpeas: if dried, soak and boil until tender before you start the sauce (often 45–90 minutes depending on age). If canned, drain and rinse. Keep them ready — they finish in the sauce.",
      "Base: warm oil over medium heat. Soften chopped onion 5–7 minutes until translucent and lightly golden. Add garlic, ginger, and optional chili; stir 1 minute until fragrant.",
      "Spices & tomato: add cumin and turmeric; stir 20–30 seconds so they bloom in the oil (do not scorch). Add chopped tomato and salt; cook 4–6 minutes until the tomato softens into a thick base and the oil starts to separate at the edges.",
      "Chickpeas: stir in the cooked chickpeas with water or stock. Simmer 8–10 minutes so they take on the sauce; mash a few against the pot if you want a creamier body. Taste salt.",
      "Spinach: add spinach in handfuls, folding until wilted (2–4 minutes for fresh; less for thawed frozen). Finish with garam masala off a hard boil. Serve hot — chickpeas and spinach should both be obvious in the pot.",
    ],
    nutrition: { calories: 360, proteinG: 16, carbsG: 42, fatG: 14 },
    benefits: [
      {
        name: "Chickpeas",
        note: "The protein-rich base that simmers in the spiced sauce.",
      },
      {
        name: "Spinach",
        note: "Wilts in at the end for colour and earthiness.",
      },
      {
        name: "Cumin",
        note: "Warm backbone spice for the curry base.",
      },
    ],
    pairings: [
      {
        title: "Weeknight butter chicken",
        note: "Another Indian-labelled curry night option",
        recipeId: "butter-chicken-skillet",
      },
      {
        title: "Party jollof rice",
        note: "Rice on the side if you want a fuller plate",
        recipeId: "jollof-party-rice",
      },
    ],
  },
  "creamy-mushroom-pasta": {
    description:
      "Pasta in a garlic cream sauce built around browned mushrooms — mushrooms are the main flavour, not a garnish. Distinct from creamy tomato basil pasta. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 20,
    baseServings: 3,
    ingredients: [
      {
        name: "Pasta",
        amount: 300,
        unit: "g",
        substitution: "Fettuccine, tagliatelle, or short shapes",
      },
      {
        name: "Mushrooms",
        amount: 300,
        unit: "g",
        substitution: "Chestnut, button, or mixed mushrooms — mandatory core ingredient",
      },
      {
        name: "Cream",
        amount: 200,
        unit: "ml",
        substitution: "Single or whipping cream; oat cream for a lighter dairy-free option",
      },
      { name: "Garlic", amount: 3, unit: "cloves" },
      {
        name: "Onion",
        amount: 0.5,
        unit: "",
        substitution: "Half a small onion or 2 shallots",
      },
      {
        name: "Butter",
        amount: 1,
        unit: "tbsp",
        substitution: "Or more olive oil",
      },
      {
        name: "Olive oil",
        amount: 1,
        unit: "tbsp",
      },
      {
        name: "Parmesan",
        amount: 40,
        unit: "g",
        substitution: "Finely grated; optional but recommended",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Black pepper",
        amount: 0.5,
        unit: "tsp",
      },
      {
        name: "Optional parsley",
        amount: 2,
        unit: "tbsp",
        substitution: "Chopped fresh — finish only",
      },
    ],
    equipment: [
      "Large pot for pasta",
      "Wide skillet or sauté pan",
      "Wooden spoon",
      "Colander",
    ],
    steps: [
      "Mushrooms: wipe clean (avoid soaking). Trim stems and slice 5–8 mm thick so they brown instead of steaming.",
      "Brown mushrooms: heat olive oil and butter in a wide skillet over medium-high. Add mushrooms in a mostly single layer with a pinch of salt. Cook undisturbed 2–3 minutes, then stir and continue 5–7 minutes until they release liquid, it evaporates, and edges are golden. Do not crowd the pan — brown in two batches if needed.",
      "Aromatics: push mushrooms aside; soften onion 2 minutes, then garlic 30 seconds. Keep heat medium so garlic does not burn.",
      "Cream sauce: lower heat. Pour in cream, scrape up browned bits, and simmer 2–3 minutes until slightly thickened. Season with salt and black pepper. This sauce is mushroom-forward — there is no tomato puree in this recipe.",
      "Pasta: boil pasta in salted water until just shy of al dente. Reserve 120 ml pasta water, then drain. Toss pasta into the mushroom cream with a splash of pasta water and most of the parmesan until glossy and coated. Adjust thickness with more pasta water. Optional parsley on top. Serve hot.",
    ],
    nutrition: { calories: 520, proteinG: 16, carbsG: 58, fatG: 24 },
    benefits: [
      {
        name: "Mushrooms",
        note: "Browned until savoury — they define this pasta.",
      },
      {
        name: "Cream",
        note: "Carries garlic and mushroom into a coat for the noodles.",
      },
      {
        name: "Pasta",
        note: "Starchy cooking water helps the sauce cling.",
      },
    ],
    pairings: [
      {
        title: "Creamy tomato basil pasta",
        note: "A different cream pasta — tomato-basil, not mushroom",
        recipeId: "cream-tomato-pasta",
      },
      {
        title: "Garlic chili noodles",
        note: "Spicy noodle contrast",
        recipeId: "garlic-chili-noodles",
      },
    ],
  },
  "ghanaian-waakye": {
    description:
      "Ghanaian waakye: rice and beans cooked together with dried sorghum (or millet) leaves for colour and traditional flavour. This is not plain beans-and-rice. Optional street-style sides (shito, gari, egg, salad) are accompaniments, not the core cook. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 60,
    baseServings: 4,
    ingredients: [
      {
        name: "Rice",
        amount: 300,
        unit: "g",
        substitution: "Long-grain white rice, rinsed",
      },
      {
        name: "Beans",
        amount: 200,
        unit: "g",
        substitution: "Black-eyed peas or similar dried beans, soaked if possible",
      },
      {
        name: "Sorghum leaf",
        amount: 4,
        unit: "",
        substitution:
          "Dried sorghum/millet leaves (waakye leaves) — traditional for colour and flavour; do not skip if you want authentic waakye character",
      },
      {
        name: "Water",
        amount: 1.2,
        unit: "l",
        substitution: "Enough to cook beans then rice; top up as needed",
      },
      { name: "Salt", amount: 1.5, unit: "tsp" },
      {
        name: "Baking soda",
        amount: 0.25,
        unit: "tsp",
        substitution: "Optional pinch (kanwa/alkaline salt in some homes) to soften beans — use sparingly",
      },
      {
        name: "Optional shito",
        amount: 3,
        unit: "tbsp",
        substitution: "Black pepper sauce — accompaniment only, served on the side",
      },
      {
        name: "Optional gari",
        amount: 4,
        unit: "tbsp",
        substitution: "Sprinkled as a side — accompaniment only",
      },
      {
        name: "Optional boiled eggs",
        amount: 2,
        unit: "",
        substitution: "Accompaniment only",
      },
      {
        name: "Optional salad vegetables",
        amount: 1,
        unit: "handful",
        substitution: "Tomato, onion, cabbage — accompaniment only",
      },
    ],
    equipment: [
      "Large heavy pot with lid",
      "Wooden spoon",
      "Colander for rinsing rice/beans",
      "Bowl for soaking leaves",
    ],
    steps: [
      "Leaves: rinse dried sorghum (waakye) leaves. Soak in warm water 5–10 minutes, then add the leaves (and a little of the tinted soak water if you want deeper colour) to the cooking pot. They traditionally tint the rice reddish-brown and add the characteristic waakye aroma — ordinary white rice and beans without leaves is not waakye.",
      "Beans first: add soaked or rinsed beans with enough fresh water to cover by several centimetres, optional pinch of baking soda, and the sorghum leaves. Bring to a boil, then simmer until beans are almost tender (often 25–40 minutes depending on age). Skim foam; keep beans covered with liquid.",
      "Rice with beans: rinse rice and stir into the pot with the beans and leaves. Add salt and enough hot water so the level sits about 2 cm above the rice. Mix gently so leaves stay distributed. Bring back to a simmer.",
      "Steam: cover tightly and cook on low heat 18–25 minutes until rice is tender and liquid absorbed. Avoid stirring often. Rest off heat 5 minutes, then fluff. Remove leaves before serving (or leave a few for presentation).",
      "Accompaniments (optional, separate from the core cook): serve waakye with shito, dry gari, boiled eggs, and/or a simple salad if you have them. These are classic Ghanaian plate partners — they are not required to cook the waakye itself.",
    ],
    nutrition: { calories: 420, proteinG: 16, carbsG: 72, fatG: 4 },
    benefits: [
      {
        name: "Sorghum leaf",
        note: "Traditional waakye leaves colour and perfume the rice and beans.",
      },
      {
        name: "Beans",
        note: "Cooked with the rice so the grains share one pot.",
      },
      {
        name: "Rice",
        note: "Absorbs bean broth and leaf colour into a single staple.",
      },
    ],
    pairings: [
      {
        title: "Nigerian beans and ripe plantain",
        note: "Another beans plate — different cuisine and method",
        recipeId: "beans-ripe-plantain",
      },
      {
        title: "Eba with tomato stew",
        note: "Garri on the side of a fuller West African meal",
        recipeId: "eba-tomato-stew",
      },
    ],
  },
  "vegetable-fried-rice": {
    description:
      "Wok-fried leftover rice with mixed vegetables and soy — carrot, peas, and pepper lead the flavour. Not crispy egg rice and not tomato-egg stir-fry; eggs and tomato are not the defining ingredients. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 15,
    baseServings: 3,
    ingredients: [
      {
        name: "Cooked rice",
        amount: 4,
        unit: "cups",
        substitution: "Cold day-old long-grain rice, grains separated",
      },
      {
        name: "Carrot",
        amount: 1,
        unit: "",
        substitution: "Small carrot, diced small — core vegetable",
      },
      {
        name: "Peas",
        amount: 100,
        unit: "g",
        substitution: "Fresh or frozen green peas — core vegetable",
      },
      {
        name: "Bell pepper",
        amount: 1,
        unit: "",
        substitution: "Any colour, diced — core vegetable",
      },
      { name: "Onion", amount: 0.5, unit: "" },
      { name: "Garlic", amount: 2, unit: "cloves" },
      {
        name: "Soy sauce",
        amount: 2,
        unit: "tbsp",
        substitution: "Tamari",
      },
      { name: "Neutral oil", amount: 2, unit: "tbsp" },
      { name: "Salt", amount: 0.25, unit: "tsp" },
      {
        name: "Optional spring onion",
        amount: 2,
        unit: "",
        substitution: "Finish only",
      },
      {
        name: "Optional egg",
        amount: 1,
        unit: "",
        substitution: "Scramble separately if you want egg — optional, not the focus",
      },
    ],
    equipment: ["Wok or large skillet", "Spatula", "Knife and board"],
    steps: [
      "Prep vegetables: dice carrot, bell pepper, and onion small so they cook quickly. Mince garlic. Break up cold rice so there are no clumps. Keep peas ready (no need to thaw frozen fully).",
      "Stir-fry vegetables: heat oil in a wok over high heat until shimmering. Add onion and carrot; stir-fry 2 minutes. Add bell pepper and peas; cook 1–2 minutes more until vegetables are hot and still bright — this is a vegetable-forward fry, not a tomato sauce.",
      "Garlic: add garlic 20 seconds until fragrant. Do not burn.",
      "Rice: tip in cooked rice. Toss hard, pressing out clumps, 2–3 minutes until grains are hot and lightly toasted at the edges.",
      "Season: drizzle soy sauce around the wok and toss until evenly browned. Taste salt. Optional: push rice aside and scramble an optional egg, then fold through — or skip egg entirely. Optional spring onion on top. Serve at once. Distinct from crispy-egg-rice (egg-led) and rice-egg-tomato-stir-fry (tomato sauce).",
    ],
    nutrition: { calories: 380, proteinG: 10, carbsG: 62, fatG: 10 },
    benefits: [
      {
        name: "Carrot",
        note: "Sweet crunch that marks vegetable fried rice.",
      },
      {
        name: "Peas",
        note: "Classic fried-rice vegetable for colour and bite.",
      },
      {
        name: "Cooked rice",
        note: "Cold leftover rice fries cleanly without turning sticky.",
      },
    ],
    pairings: [
      {
        title: "Garlic chili noodles",
        note: "Spicy noodle companion",
        recipeId: "garlic-chili-noodles",
      },
      {
        title: "Miso-glazed salmon",
        note: "Protein on the side of a veg rice plate",
        recipeId: "miso-glazed-salmon",
      },
    ],
  },
  "chicken-potato-tray-bake": {
    description:
      "Chicken pieces and potato chunks roasted together on one tray with paprika, garlic and onion. Oven tray bake — not a stovetop potato skillet and not a harissa or lemon-skillet chicken. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 40,
    baseServings: 4,
    ingredients: [
      {
        name: "Chicken thighs",
        amount: 800,
        unit: "g",
        substitution: "Bone-in thighs or drumsticks preferred; breasts work if watched for dryness",
      },
      {
        name: "Potatoes",
        amount: 700,
        unit: "g",
        substitution: "Waxy or all-purpose, cut into 3–4 cm chunks — mandatory with the chicken",
      },
      { name: "Onion", amount: 1, unit: "", substitution: "Cut into wedges" },
      { name: "Garlic", amount: 4, unit: "cloves", substitution: "Smashed or roughly chopped" },
      { name: "Olive oil", amount: 3, unit: "tbsp" },
      { name: "Paprika", amount: 1.5, unit: "tsp", substitution: "Sweet or smoked" },
      { name: "Dried thyme", amount: 1, unit: "tsp", substitution: "Or rosemary" },
      { name: "Salt", amount: 1.5, unit: "tsp" },
      { name: "Black pepper", amount: 0.75, unit: "tsp" },
      {
        name: "Optional lemon",
        amount: 0.5,
        unit: "",
        substitution: "Wedges squeezed over at the end — not a lemon-skillet sauce",
      },
    ],
    equipment: [
      "Large roasting tray or sheet pan",
      "Mixing bowl",
      "Knife and board",
      "Tongs",
    ],
    steps: [
      "Heat the oven to 200°C / 400°F. Scrub potatoes and cut into even 3–4 cm chunks. Cut onion into wedges; smash garlic. Pat chicken dry — dry skin browns better on the tray.",
      "Season: in a bowl, toss potatoes, onion and garlic with 2 tbsp oil, half the paprika, half the thyme, and half the salt and pepper. On the tray, spread the vegetables in a single layer. Toss chicken with the remaining oil, paprika, thyme, salt and pepper; nestle pieces among the potatoes skin-side up. Leave space so steam can escape — this is a tray roast, not a crowded skillet fry.",
      "Roast 35–40 minutes, turning potatoes once halfway, until chicken juices run clear (or 75°C at the thickest part) and potatoes are tender with browned edges. If potatoes lag, lift chicken briefly and give potatoes 5 more minutes.",
      "Rest chicken 5 minutes on the tray. Optional: squeeze lemon over. Serve chicken and potatoes together from the pan — distinct from crispy potato-onion skillet (stovetop, no chicken) and from harissa-citrus or lemon-herb skillet chicken (no co-roasted potatoes).",
    ],
    benefits: [
      {
        name: "Chicken",
        note: "Roasts on the same tray so juices season the potatoes.",
      },
      {
        name: "Potatoes",
        note: "Chunks brown in the oven alongside the chicken.",
      },
      {
        name: "Paprika",
        note: "Warm colour and mild spice for the tray seasoning.",
      },
    ],
    pairings: [
      {
        title: "Crispy potato and onion skillet",
        note: "Different potato method — stovetop, no chicken",
        recipeId: "potato-onion-skillet",
      },
      {
        title: "Creamy mushroom pasta",
        note: "Sauced pasta night as an alternate main",
        recipeId: "creamy-mushroom-pasta",
      },
    ],
  },
  "banana-pancakes": {
    description:
      "Pancakes with ripe banana mashed into the batter so banana is the defining flavour — not a flour-milk classic with fruit on top. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 15,
    baseServings: 3,
    ingredients: [
      {
        name: "Ripe bananas",
        amount: 2,
        unit: "",
        substitution: "Very ripe with brown spots — mashed into the batter (mandatory)",
      },
      { name: "Plain flour", amount: 150, unit: "g", substitution: "All-purpose flour" },
      { name: "Egg", amount: 1, unit: "" },
      {
        name: "Milk",
        amount: 120,
        unit: "ml",
        substitution: "Less milk than classic pancakes — banana adds moisture",
      },
      { name: "Baking powder", amount: 1.5, unit: "tsp" },
      { name: "Salt", amount: 0.25, unit: "tsp" },
      {
        name: "Butter",
        amount: 20,
        unit: "g melted",
        substitution: "Plus extra for greasing the pan",
      },
      {
        name: "Optional cinnamon",
        amount: 0.5,
        unit: "tsp",
        substitution: "Warm spice in the batter",
      },
      {
        name: "Optional maple syrup",
        amount: 2,
        unit: "tbsp",
        substitution: "Topping only — banana is already in the batter",
      },
    ],
    equipment: [
      "Mixing bowl",
      "Fork or potato masher",
      "Whisk",
      "Nonstick skillet or griddle",
      "Spatula",
    ],
    steps: [
      "Mash bananas in a bowl until mostly smooth with a few small lumps. Whisk in egg, milk, melted butter and optional cinnamon.",
      "In another bowl, mix flour, baking powder and salt. Tip wet into dry and stir until just combined — batter will be thicker than classic pancakes because of the banana. Do not add banana as a topping instead; it belongs in the batter.",
      "Rest 3–5 minutes. Heat the skillet over medium; wipe with butter. Ladle small pancakes (about 3 tbsp each — banana batter spreads less than classic). Cook until bubbles appear and edges look set, 2–3 minutes.",
      "Flip once; cook 1–2 minutes more until golden and the centre springs back. Grease between batches. Serve warm with optional maple — distinct from classic-pancakes, which use no mashed banana in the mix.",
    ],
    benefits: [
      {
        name: "Banana",
        note: "Mashed into the batter for sweetness and moisture.",
      },
      {
        name: "Flour",
        note: "Gives structure so the banana batter still flips cleanly.",
      },
      {
        name: "Baking powder",
        note: "Lift so the pancakes are not dense banana cakes.",
      },
    ],
    pairings: [
      {
        title: "Classic pancakes",
        note: "Flour-milk twin without mashed banana",
        recipeId: "classic-pancakes",
      },
      {
        title: "Classic French toast",
        note: "Another sweet breakfast skillet plate",
        recipeId: "classic-french-toast",
      },
    ],
  },
  "vegetable-samosas": {
    description:
      "Indian-style vegetable samosas: spiced potato-pea filling sealed in pastry triangles, then fried until crisp. A filled-and-folded snack — not a flatbread or generic veg pastry. New recipe id; does not reuse the hidden samosa-crisps entry. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 30,
    cookMinutes: 30,
    baseServings: 4,
    ingredients: [
      {
        name: "Samosa pastry",
        amount: 12,
        unit: "sheets",
        substitution: "Store-bought samosa wrappers, spring-roll pastry cut into strips, or homemade dough strips",
      },
      {
        name: "Potatoes",
        amount: 400,
        unit: "g",
        substitution: "Boiled and diced — core filling",
      },
      {
        name: "Peas",
        amount: 100,
        unit: "g",
        substitution: "Fresh or frozen — core filling",
      },
      { name: "Onion", amount: 1, unit: "", substitution: "Finely chopped" },
      { name: "Garlic", amount: 2, unit: "cloves" },
      { name: "Ginger", amount: 1, unit: "tsp grated" },
      { name: "Cumin seeds", amount: 1, unit: "tsp", substitution: "Or ¾ tsp ground cumin" },
      { name: "Garam masala", amount: 1, unit: "tsp" },
      {
        name: "Chili powder",
        amount: 0.5,
        unit: "tsp",
        substitution: "To taste; or finely chopped fresh chili",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      {
        name: "Neutral oil",
        amount: 2,
        unit: "tbsp",
        substitution: "For the filling, plus more for deep- or shallow-frying",
      },
      {
        name: "Flour paste",
        amount: 2,
        unit: "tbsp flour + water",
        substitution: "Thick paste to seal edges",
      },
      {
        name: "Optional chutney",
        amount: 4,
        unit: "tbsp",
        substitution: "Mint or tamarind — accompaniment only",
      },
    ],
    equipment: [
      "Saucepan for potatoes",
      "Frying pan for filling",
      "Mixing bowl",
      "Deep pan or kadhai for frying",
      "Slotted spoon",
    ],
    steps: [
      "Filling: boil potatoes until tender; drain, cool slightly, and dice small. Heat 2 tbsp oil; bloom cumin seeds 20 seconds. Soften onion 4–5 minutes; add garlic and ginger 30 seconds. Stir in potatoes, peas, garam masala, chili and salt; cook 3–4 minutes. Cool the filling completely — hot filling tears pastry and steams it open.",
      "Shape: cut pastry into long strips about 7–8 cm wide if needed. Place a strip with a short edge toward you. Fold one corner across to make a cone; spoon in 1–2 tbsp cold filling (do not overfill).",
      "Seal: brush free edges with flour-water paste, fold over to close a neat triangle, and press firmly so no gaps remain. Repeat. Keep unused pastry covered so it does not dry out.",
      "Cook: heat 4–5 cm oil to about 170–180°C (a pastry scrap should sizzle steadily, not burn). Fry samosas in batches 3–5 minutes, turning, until deep golden. Drain on paper. Or bake at 200°C / 400°F on an oiled tray 20–25 minutes, turning once, until crisp (pale pastry needs a brush of oil). Serve hot with optional chutney — filled, folded and sealed; not a flatbread or open pastry.",
    ],
    benefits: [
      {
        name: "Potato",
        note: "Heart of the spiced samosa filling.",
      },
      {
        name: "Peas",
        note: "Sweet pops through the warm spices.",
      },
      {
        name: "Pastry",
        note: "Folds into sealed triangles that fry crisp.",
      },
    ],
    pairings: [
      {
        title: "Chickpea and spinach curry",
        note: "Indian-labelled main beside a snack plate",
        recipeId: "chickpea-spinach-curry",
      },
      {
        title: "Weeknight butter chicken",
        note: "Curry night with samosas on the side",
        recipeId: "butter-chicken-skillet",
      },
    ],
  },
  "classic-french-toast": {
    description:
      "Custardy bread slices soaked in egg and milk, pan-fried until golden. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 15,
    baseServings: 2,
    ingredients: [
      {
        name: "Bread",
        amount: 4,
        unit: "slices",
        substitution: "Slightly stale thick-cut white, brioche or sandwich bread",
      },
      { name: "Eggs", amount: 2, unit: "" },
      {
        name: "Milk",
        amount: 120,
        unit: "ml",
        substitution: "Whole milk; oat or almond milk also work",
      },
      { name: "Ground cinnamon", amount: 0.5, unit: "tsp" },
      {
        name: "Sugar",
        amount: 1,
        unit: "tsp",
        substitution: "Optional in the batter — skip if topping heavily",
      },
      { name: "Salt", amount: 1, unit: "pinch" },
      {
        name: "Butter",
        amount: 1,
        unit: "tbsp",
        substitution: "Neutral oil, or a mix of butter and oil",
      },
      {
        name: "Optional maple syrup",
        amount: 2,
        unit: "tbsp",
        substitution: "Honey or jam — topping only",
      },
      {
        name: "Optional fresh fruit",
        amount: 1,
        unit: "handful",
        substitution: "Berries or sliced banana — topping only",
      },
      {
        name: "Optional icing sugar",
        amount: 1,
        unit: "tsp",
        substitution: "Dust after cooking — topping only",
      },
    ],
    equipment: [
      "Shallow dish or pie plate",
      "Whisk or fork",
      "Nonstick or well-seasoned skillet",
      "Spatula",
    ],
    steps: [
      "In a shallow dish, whisk eggs, milk, cinnamon, sugar and salt until evenly combined — no large streaks of egg white.",
      "Dip each bread slice 10–15 seconds per side so it absorbs custard but is not falling apart. Let excess drip back into the dish.",
      "Warm the skillet over medium heat; melt the butter until foaming. Add slices in a single layer without crowding.",
      "Cook 2–3 minutes until the underside is deep golden. Flip and cook 2–3 minutes more until the centre feels set, not wet. Adjust heat if the crust browns before the middle cooks.",
      "Serve hot. Optional toppings (add after cooking, separately): maple syrup, fresh fruit and/or a dusting of icing sugar.",
    ],
    nutrition: { calories: 380, proteinG: 14, carbsG: 42, fatG: 16 },
    benefits: [
      {
        name: "Eggs",
        note: "Set into a soft custard that clings to the bread.",
      },
      {
        name: "Milk",
        note: "Loosens the eggs so the soak reaches the crumb.",
      },
      {
        name: "Cinnamon",
        note: "Warm spice that defines classic French toast aroma.",
      },
    ],
    pairings: [
      {
        title: "Classic pancakes",
        note: "Another breakfast batter classic",
        recipeId: "classic-pancakes",
      },
      {
        title: "Smoky shakshuka",
        note: "Savoury brunch alternative",
        recipeId: "shakshuka-skillet",
      },
    ],
  },
  "classic-pancakes": {
    description:
      "Simple fluffy pancakes from flour, milk and egg — mixed gently and flipped when bubbles set. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 10,
    cookMinutes: 20,
    baseServings: 3,
    ingredients: [
      { name: "Plain flour", amount: 200, unit: "g", substitution: "All-purpose flour" },
      {
        name: "Milk",
        amount: 300,
        unit: "ml",
        substitution: "Whole milk preferred; add a splash more if batter is too thick",
      },
      { name: "Egg", amount: 1, unit: "" },
      { name: "Baking powder", amount: 2, unit: "tsp" },
      { name: "Sugar", amount: 2, unit: "tbsp" },
      { name: "Salt", amount: 0.25, unit: "tsp" },
      {
        name: "Butter",
        amount: 30,
        unit: "g melted",
        substitution: "Plus extra for greasing the pan",
      },
      {
        name: "Optional vanilla extract",
        amount: 1,
        unit: "tsp",
        substitution: "Skip if you do not have it",
      },
    ],
    equipment: [
      "Mixing bowl",
      "Whisk",
      "Nonstick skillet or griddle",
      "Ladle or ¼-cup measure",
      "Spatula",
    ],
    steps: [
      "Whisk flour, baking powder, sugar and salt in a bowl. In another jug, beat egg, milk, melted butter and optional vanilla.",
      "Pour wet into dry and stir until just combined. A few small lumps are fine — overmixing toughens pancakes. Batter should pour slowly like thick cream; loosen with 1–2 tbsp milk if it sits in a stiff blob.",
      "Rest 5 minutes. Heat the skillet over medium; wipe with a thin film of butter. When a drop of water sizzles, the pan is ready.",
      "Ladle about 60 ml (¼ cup) batter per pancake. Cook until bubbles form across the surface and the edges look dry and matte — usually 2–3 minutes. That is your flip cue: bubbles should open and stay open, not collapse wet.",
      "Flip once and cook 1–2 minutes more until the underside is golden and the centre springs back. Grease lightly between batches. Serve warm.",
    ],
    nutrition: { calories: 320, proteinG: 9, carbsG: 48, fatG: 10 },
    benefits: [
      {
        name: "Baking powder",
        note: "Lifts the batter so pancakes stay fluffy instead of dense.",
      },
      {
        name: "Flour",
        note: "Structure for the pancakes — measure level, do not pack the cup.",
      },
      {
        name: "Milk",
        note: "Hydrates the flour into a pourable batter.",
      },
    ],
    pairings: [
      {
        title: "Classic French toast",
        note: "Egg-and-bread breakfast twin",
        recipeId: "classic-french-toast",
      },
      {
        title: "Crispy potato and onion skillet",
        note: "Savoury side for a bigger brunch",
        recipeId: "potato-onion-skillet",
      },
    ],
  },
  "potato-onion-skillet": {
    description:
      "Par-cooked potato chunks browned in a skillet with soft onions until crisp outside and tender inside. Written from common home practice, not kitchen-tested in this app.",
    prepMinutes: 15,
    cookMinutes: 25,
    baseServings: 3,
    ingredients: [
      {
        name: "Potatoes",
        amount: 700,
        unit: "g",
        substitution: "Waxy or all-purpose potatoes, scrubbed",
      },
      { name: "Onion", amount: 1, unit: "", substitution: "Yellow or white onion, sliced" },
      {
        name: "Neutral oil",
        amount: 3,
        unit: "tbsp",
        substitution: "Vegetable, canola or light olive oil",
      },
      { name: "Salt", amount: 1, unit: "tsp" },
      { name: "Black pepper", amount: 0.5, unit: "tsp" },
      {
        name: "Garlic",
        amount: 2,
        unit: "cloves",
        substitution: "Optional but recommended — minced",
      },
      {
        name: "Optional paprika",
        amount: 0.5,
        unit: "tsp",
        substitution: "Smoked or sweet paprika",
      },
      {
        name: "Optional fresh herbs",
        amount: 1,
        unit: "tbsp",
        substitution: "Parsley or chives to finish",
      },
    ],
    equipment: [
      "Knife and chopping board",
      "Saucepan for boiling",
      "Large skillet",
      "Colander",
      "Spatula or tongs",
    ],
    steps: [
      "Wash potatoes under running water and scrub skins. Keep cut potatoes in cold water only while you prep (up to 30 minutes); discard that soak water. Do not leave cut potatoes at room temperature.",
      "Cut into 2–3 cm chunks. Cover with fresh cold water, add a pinch of salt, bring to a boil and simmer 6–8 minutes until just tender at the edges but not falling apart. Drain well and steam-dry 2 minutes.",
      "Heat oil in a wide skillet over medium-high. Add potatoes in a single layer; leave them undisturbed 4–5 minutes so a brown crust forms. Turn and brown the other sides.",
      "Push potatoes aside; add onion (and a splash more oil if dry). Cook 4–5 minutes until onion softens and colours. Add garlic, salt, pepper and optional paprika; toss 1–2 minutes until fragrant.",
      "Cook until potatoes are hot through and crisp outside — a knife should slide in easily and centres should steam. Food safety: serve promptly; refrigerate leftovers within 2 hours in a covered container and reheat until steaming hot. Do not reheat more than once.",
    ],
    nutrition: { calories: 310, proteinG: 5, carbsG: 48, fatG: 11 },
    benefits: [
      {
        name: "Potatoes",
        note: "Par-boiling then browning gives a soft centre and crisp shell.",
      },
      {
        name: "Onion",
        note: "Sweetens as it browns and seasons the whole skillet.",
      },
      {
        name: "Neutral oil",
        note: "High enough heat tolerance for a proper crust.",
      },
    ],
    pairings: [
      {
        title: "Smoky shakshuka",
        note: "Eggs on the side for brunch",
        recipeId: "shakshuka-skillet",
      },
      {
        title: "Lemon herb skillet chicken",
        note: "Protein main beside the skillet",
        recipeId: "lemon-herb-chicken",
      },
    ],
  },
};

function catalogSources(): (MockRecipe | ExploreRecipe)[] {
  const homeExtras: MockRecipe[] = [
    { ...dailyDiscovery, image: dailyDiscoveryHero },
    ...cookSomethingNew.filter(
      (r) => !mockRecipes.some((m) => m.id === r.id),
    ),
  ];
  const featured: ExploreRecipe = {
    ...featuredDiscovery,
    image: featuredDiscoveryHero,
  };
  const all = [...mockRecipes, ...homeExtras, ...exploreCatalog, featured];
  const seen = new Set<string>();
  return all.filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
}

function buildRegistry(): Map<string, RecipeDetail> {
  const map = new Map<string, RecipeDetail>();
  for (const recipe of catalogSources()) {
    const curated = CURATED[recipe.id];
    const status: RecipeStatus =
      curated && isListedRecipe(recipe) ? "complete" : "incomplete";
    map.set(recipe.id, buildFromBase(recipe, curated ?? {}, status));
  }
  // Ensure curated-only ids exist even if not in catalogSources somehow
  for (const [id, override] of Object.entries(CURATED)) {
    if (!map.has(id)) {
      const stub: MockRecipe = {
        id,
        title: id
          .split("-")
          .map((w) => w[0]?.toUpperCase() + w.slice(1))
          .join(" "),
        timeMinutes: 30,
        tags: ["Featured"],
        matchLabel: "Featured",
        image:
          "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80",
        imageAlt: "Plated meal",
        ingredients: ["garlic", "onion", "oil"],
        difficulty: "Medium",
      };
      map.set(id, buildFromBase(stub, override, "complete"));
    }
  }
  // Pairings may only deep-link to recipes users can actually open and cook.
  for (const [id, detail] of map) {
    if (!detail.pairings.some((p) => p.recipeId)) continue;
    map.set(id, {
      ...detail,
      pairings: detail.pairings.map((p) => {
        if (!p.recipeId) return p;
        const target = map.get(ALIASES[p.recipeId] ?? p.recipeId);
        if (target && target.status === "complete") return p;
        return { ...p, recipeId: undefined };
      }),
    });
  }
  return map;
}

const REGISTRY = buildRegistry();

export function resolveRecipeId(id: string): string {
  return ALIASES[id] ?? id;
}

/**
 * True when the id (or its alias target) is a known recipe whose detail is
 * incomplete placeholder content. Unknown ids are not "hidden" — they are missing.
 */
export function isRecipeHidden(id: string): boolean {
  const detail = REGISTRY.get(resolveRecipeId(id)) ?? REGISTRY.get(id);
  return detail?.status === "incomplete";
}

/** Known recipe with complete hand-written detail — safe to open, plan and cook. */
export function isRecipeAvailable(id: string): boolean {
  const detail = REGISTRY.get(resolveRecipeId(id)) ?? REGISTRY.get(id);
  return detail?.status === "complete";
}

/** Gate for every discovery list: data flag and registry status must both allow it. */
export function isDiscoverableRecipe(
  recipe: Pick<MockRecipe, "id" | "status">,
): boolean {
  return isListedRecipe(recipe) && !isRecipeHidden(recipe.id);
}

/** Canonical ids of recipes hidden from discovery (incomplete detail). */
export function listHiddenRecipeIds(): string[] {
  // Alias keys also sit in the registry but getRecipeDetail never serves them.
  return [...REGISTRY.values()]
    .filter((d) => d.status === "incomplete" && !(d.id in ALIASES))
    .map((d) => d.id);
}

/** Every id (canonical or alias) that resolves to a hidden recipe. */
export function listHiddenRecipeIdsWithAliases(): string[] {
  const hidden = new Set(listHiddenRecipeIds());
  const aliases = Object.entries(ALIASES)
    .filter(([, target]) => hidden.has(target))
    .map(([alias]) => alias);
  return [...hidden, ...aliases];
}

export function getRecipeDetail(id: string): RecipeDetail | null {
  const canonical = resolveRecipeId(id);
  const detail = REGISTRY.get(canonical) ?? REGISTRY.get(id);
  if (!detail) return null;
  // Preserve requested id for favourites / cook links when aliased
  if (id !== detail.id && ALIASES[id]) {
    return { ...detail, id: canonical };
  }
  return detail;
}

export function listRecipeDetailIds(): string[] {
  const ids = new Set<string>([...REGISTRY.keys(), ...Object.keys(ALIASES)]);
  return [...ids];
}

/** Fuzzy match a recipe ingredient name against pantry item names. */
export function ingredientInPantry(
  ingredientName: string,
  pantryNames: string[],
): boolean {
  return ingredientInPantryMatch(ingredientName, pantryNames);
}
