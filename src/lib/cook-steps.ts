import type { RecipeDetail } from "@/data/mock-recipe-details";

export type CookStep = {
  instruction: string;
  tip?: string;
  /** Present when this step benefits from a countdown */
  timerSeconds?: number;
};

type StepEnrichment = {
  tip?: string;
  timerSeconds?: number;
};

/** Curated tips / timers keyed by recipe id → step index. */
const ENRICHMENTS: Record<string, Record<number, StepEnrichment>> = {
  "garlic-chili-noodles": {
    0: {
      tip: "Save the noodle water before you drain — you need it for a glossy sauce.",
      timerSeconds: 7 * 60,
    },
    1: {
      tip: "Keep the heat at medium; burnt garlic tastes bitter.",
      timerSeconds: 60,
    },
    2: {
      tip: "Add noodle water one spoon at a time until the sauce looks shiny, not watery.",
    },
    3: { tip: "Chili oils vary — add extra slowly and taste as you go." },
  },
  "crispy-egg-rice": {
    0: {
      tip: "Day-old rice fries best — spread it out so steam can escape.",
      timerSeconds: 4 * 60,
    },
    1: {
      tip: "Leave the eggs alone until the whites set and the edges look crisp.",
      timerSeconds: 3 * 60,
    },
    3: { tip: "Eat right away — soft yolks firm up as they cool." },
  },
  "lemon-herb-chicken": {
    0: {
      tip: "Dry chicken browns better — pat twice if it still feels damp.",
    },
    1: {
      tip: "Give each piece space so the skin can brown instead of steam.",
      timerSeconds: 8 * 60,
    },
    2: {
      tip: "Spooning juices over the chicken a few times keeps the top moist.",
      timerSeconds: 4 * 60,
    },
    3: {
      tip: "Resting 5 minutes keeps more juices in the meat.",
      timerSeconds: 5 * 60,
    },
  },
  "miso-glazed-salmon": {
    0: { tip: "Whisk until the glaze is smooth and thick enough to stay on the fish." },
    2: {
      tip: "Stop when the centre just turns opaque — it keeps cooking on the hot tray.",
      timerSeconds: 12 * 60,
    },
    3: { tip: "Any sticky glaze left on the tray is worth scraping over the fish." },
  },
  "roasted-veg-tacos": {
    0: {
      tip: "Even strips cook at the same speed — thick chunks stay hard in the middle.",
    },
    1: {
      tip: "High heat gives dark blistered edges; lower heat steams the vegetables soft and pale.",
      timerSeconds: 12 * 60,
    },
    2: { tip: "Warm tortillas until soft and bendy so they do not crack when filled." },
  },
  "cream-tomato-pasta": {
    0: {
      tip: "Save more pasta water than you think you need — it loosens the sauce later.",
      timerSeconds: 9 * 60,
    },
    1: {
      tip: "The sauce is ready when it looks thicker and a spoon leaves a short trail.",
      timerSeconds: 8 * 60,
    },
    3: { tip: "Add basil and cheese off the heat so they stay fresh-tasting." },
  },
  "harissa-roast-chicken": {
    0: {
      tip: "Coat every surface of the chicken so the paste browns evenly in the oven.",
    },
    1: {
      tip: "The first blast of heat starts the skin blistering; check doneness in the second half.",
      timerSeconds: 15 * 60,
    },
    2: {
      tip: "Spoon tray juices over once mid-cook, then finish until juices run clear.",
      timerSeconds: 15 * 60,
    },
    3: { tip: "Resting 5 minutes makes carving cleaner and juicier." },
  },
  "shakshuka-skillet": {
    0: {
      tip: "Keep the heat medium so the onion and peppers soften without going dark.",
      timerSeconds: 7 * 60,
    },
    1: {
      tip: "Wait until the sauce is thick before adding eggs so they sit in wells instead of floating.",
      timerSeconds: 10 * 60,
    },
    2: {
      tip: "Cover so the whites set; peek early if you want a softer yolk.",
      timerSeconds: 5 * 60,
    },
  },
  "butter-chicken-skillet": {
    0: {
      tip: "Have the chicken, tomatoes, butter, garlic & ginger, garam masala and cream measured before you turn on the heat.",
    },
    1: {
      tip: "Crowding the pan steams the chicken — leave gaps so the outside can turn golden.",
      timerSeconds: 8 * 60,
    },
    2: {
      tip: "Fragrant means you can smell garlic and ginger clearly — stop before it browns hard.",
      timerSeconds: 60,
    },
    3: {
      tip: "The sauce is ready for spice when tomatoes look soft and glossy, not chunky and raw.",
      timerSeconds: 9 * 60,
    },
    5: {
      tip: "A gentle bubble looks like soft simmering around the edges — turn the heat down if it spatters hard.",
      timerSeconds: 9 * 60,
    },
    6: {
      tip: "If the cream looks grainy, the heat was too high — keep it low and stir until smooth.",
      timerSeconds: 2 * 60,
    },
    7: {
      tip: "The sauce should look smooth and cling to the chicken — then you are ready to plate.",
      timerSeconds: 60,
    },
  },
  "nigerian-tomato-stew": {
    2: {
      tip: "Oil rising and a deeper red colour mean the raw tomato taste is gone.",
      timerSeconds: 22 * 60,
    },
    3: {
      tip: "Crush the stock cube fully so it dissolves instead of leaving salty spots.",
      timerSeconds: 5 * 60,
    },
    4: {
      tip: "Only add protein that is already cooked — this simmer is for flavour, not raw meat safety.",
      timerSeconds: 8 * 60,
    },
  },
  "eba-tomato-stew": {
    1: {
      tip: "Patience on the fry — thin stew will soak into eba and turn watery on the plate.",
      timerSeconds: 22 * 60,
    },
    4: {
      tip: "Boiling water only — warm water leaves a raw, sandy garri taste.",
      timerSeconds: 60,
    },
    5: {
      tip: "Add garri gradually; you can always add more, but watery eba is hard to rescue.",
    },
  },
  "nigerian-yam-pottage": {
    1: {
      tip: "Start with enough liquid to cover — yam drinks water as it softens.",
      timerSeconds: 18 * 60,
    },
    3: {
      tip: "Mash only part of the pot so you keep some soft chunks in the porridge.",
      timerSeconds: 6 * 60,
    },
  },
  "beans-ripe-plantain": {
    0: {
      tip: "Older beans take longer — keep them covered and patient rather than raising the heat hard.",
      timerSeconds: 50 * 60,
    },
    3: {
      tip: "Medium heat for dodo — too hot and the outside burns before the centre softens.",
      timerSeconds: 3 * 60,
    },
  },
  "rice-egg-tomato-stir-fry": {
    1: {
      tip: "Pull the eggs while still soft — they finish when folded into the hot rice.",
      timerSeconds: 60,
    },
    2: {
      tip: "Tomatoes need a few minutes to collapse into sauce; raw chunks will taste like salad on rice.",
      timerSeconds: 4 * 60,
    },
  },
  "nigerian-okra-soup-eba": {
    2: {
      tip: "Stop the okra simmer once it draws and stays bright — long hard boils dull the colour.",
      timerSeconds: 8 * 60,
    },
    4: {
      tip: "Boiling water only for garri — warm water leaves a raw, sandy taste.",
      timerSeconds: 60,
    },
  },
  "chickpea-spinach-curry": {
    2: {
      tip: "Bloom spices briefly in oil; burnt cumin turns bitter.",
      timerSeconds: 30,
    },
    4: {
      tip: "Add spinach last so it wilts without going grey and watery.",
      timerSeconds: 3 * 60,
    },
  },
  "creamy-mushroom-pasta": {
    1: {
      tip: "Give mushrooms space — crowding steams them grey instead of browning.",
      timerSeconds: 6 * 60,
    },
    3: {
      tip: "Keep the cream at a gentle simmer so it thickens without splitting.",
      timerSeconds: 3 * 60,
    },
  },
  "ghanaian-waakye": {
    0: {
      tip: "Rinse and soak the sorghum leaves first — they tint the pot and give waakye its character.",
      timerSeconds: 8 * 60,
    },
    3: {
      tip: "Low heat and a tight lid finish the rice without stirring the beans into mush.",
      timerSeconds: 20 * 60,
    },
  },
  "vegetable-fried-rice": {
    0: {
      tip: "Cold leftover rice fries cleanly; warm rice turns sticky in the wok.",
    },
    3: {
      tip: "Toss hard over high heat so grains toast instead of steaming.",
      timerSeconds: 3 * 60,
    },
  },
  "chicken-potato-tray-bake": {
    1: {
      tip: "Spread the tray — crowded potatoes steam instead of browning.",
    },
    2: {
      tip: "Turn potatoes halfway so both sides catch colour under the chicken.",
      timerSeconds: 40 * 60,
    },
  },
  "banana-pancakes": {
    0: {
      tip: "Use spotty ripe bananas — underripe fruit stays starchy and bland in the batter.",
    },
    2: {
      tip: "Keep heat medium; banana sugar browns faster than classic pancakes.",
      timerSeconds: 3 * 60,
    },
  },
  "vegetable-samosas": {
    0: {
      tip: "Cool the filling fully before folding — heat softens pastry and splits seals.",
      timerSeconds: 15 * 60,
    },
    3: {
      tip: "Oil should shimmer and sizzle a scrap steadily; too hot and the pastry darkens before the inside heats.",
      timerSeconds: 4 * 60,
    },
  },
  "classic-french-toast": {
    3: {
      tip: "If the crust darkens too fast, lower the heat — the centre still needs a minute to set.",
      timerSeconds: 3 * 60,
    },
  },
  "classic-pancakes": {
    2: {
      tip: "A properly heated pan stops the first side from greying before bubbles appear.",
    },
    3: {
      tip: "Flip only once — peek under if unsure, then commit.",
      timerSeconds: 2 * 60,
    },
  },
  "potato-onion-skillet": {
    1: {
      tip: "Drain thoroughly — wet potatoes steam instead of browning.",
      timerSeconds: 7 * 60,
    },
    2: {
      tip: "Resist stirring early; contact with the hot pan builds the crust.",
      timerSeconds: 5 * 60,
    },
  },
  "jollof-party-rice": {
    2: {
      tip: "Oil rising and a deeper red mean the puree is ready for rice.",
      timerSeconds: 18 * 60,
    },
    3: {
      tip: "Low heat and a tight lid — lifting early dumps steam and undercooks the centre.",
      timerSeconds: 20 * 60,
    },
  },
  "featured-jollof-feast": {
    0: {
      tip: "Rinse until the water is mostly clear — excess starch makes sticky jollof.",
    },
    1: {
      tip: "Soft translucent onion is enough here; stop before it browns hard.",
      timerSeconds: 4 * 60,
    },
    2: {
      tip: "Oil rising and a deeper red colour mean the puree is ready for rice.",
      timerSeconds: 18 * 60,
    },
    3: {
      tip: "Coat every grain so the rice cooks red through, not with pale patches.",
      timerSeconds: 2 * 60,
    },
    4: {
      tip: "Low heat and a tight lid — lifting early dumps steam and undercooks the centre.",
      timerSeconds: 20 * 60,
    },
    5: {
      tip: "Check once after 15 minutes; splash reserved stock only if the pot is dry.",
      timerSeconds: 5 * 60,
    },
    6: {
      tip: "Skip chicken anytime — the feast plate still works with rice and plantain only.",
      timerSeconds: 25 * 60,
    },
    7: {
      tip: "Medium heat for plantain — too hot burns the outside before the centre softens.",
      timerSeconds: 3 * 60,
    },
  },
};

function inferTimerSeconds(instruction: string): number | undefined {
  const lower = instruction.toLowerCase();
  const explicit = lower.match(
    /(?:rest|simmer|boil|bake|roast|cook|sear|fry|steep|marinate|wait)\s+(?:for\s+)?(\d+)\s*(?:-|–|to\s+)?(?:\d+\s*)?min/i,
  );
  if (explicit?.[1]) {
    return Math.max(30, parseInt(explicit[1], 10) * 60);
  }
  const minutesOnly = lower.match(/(\d+)\s*minutes?/);
  if (minutesOnly?.[1] && /(rest|simmer|boil|bake|roast|cook)/.test(lower)) {
    return Math.max(30, parseInt(minutesOnly[1], 10) * 60);
  }
  if (/\bboil\b/.test(lower)) return 8 * 60;
  if (/\bsimmer\b/.test(lower)) return 10 * 60;
  if (/\broast\b/.test(lower)) return 18 * 60;
  if (/\bbake\b/.test(lower)) return 20 * 60;
  if (/\bsear\b/.test(lower)) return 5 * 60;
  if (/\brest\b/.test(lower)) return 5 * 60;
  return undefined;
}

function defaultTip(
  instruction: string,
  index: number,
  total: number,
): string | undefined {
  if (index === 0) {
    return "Read the step once, then move — mise en place is already half done.";
  }
  if (index === total - 1) {
    return "Taste and adjust salt / acid before you plate.";
  }
  if (/garlic|onion|aromatic/i.test(instruction)) {
    return "Keep aromatics moving so they soften without scorching.";
  }
  if (/season|salt|pepper|taste/i.test(instruction)) {
    return "Season in layers — a pinch now beats a dump at the end.";
  }
  return undefined;
}

/** Build cooking-mode steps (instruction + optional tip/timer) from a recipe. */
export function getCookSteps(recipe: RecipeDetail): CookStep[] {
  const curated = ENRICHMENTS[recipe.id] ?? {};
  const total = recipe.steps.length;

  return recipe.steps.map((instruction, index) => {
    const enrich = curated[index] ?? {};
    const timerSeconds =
      enrich.timerSeconds ?? inferTimerSeconds(instruction);
    const tip =
      enrich.tip ?? defaultTip(instruction, index, total) ?? undefined;

    return {
      instruction,
      ...(tip ? { tip } : {}),
      ...(timerSeconds ? { timerSeconds } : {}),
    };
  });
}

export function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
