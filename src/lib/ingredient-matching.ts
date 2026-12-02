/**
 * Reusable pantry ↔ recipe ingredient matching.
 * Name normalisation + optional quantity checks when both sides are reliable.
 * Never invents a false 100% match from incomplete data.
 */

export type PantryLike = {
  name: string;
  quantity?: string;
};

export type RecipeIngredientLike = {
  name: string;
  amount?: number;
  unit?: string;
};

export type QtyReliability = "sufficient" | "insufficient" | "unknown";

export type IngredientMatchResult = {
  name: string;
  available: boolean;
  matchedPantryName: string | null;
  qty: QtyReliability;
  /** Present only when a reliable numeric qty comparison ran. */
  qtyNote?: string;
};

export type RecipePantryMatch = {
  available: string[];
  missing: string[];
  matchCount: number;
  total: number;
  /**
   * 0–100 integer when the recipe has ingredients.
   * `null` when ingredient data is incomplete — never invent 100%.
   */
  percent: number | null;
  /** Honest pantry-only label (not dietary / preference copy). */
  matchLabel: string;
  ingredients: IngredientMatchResult[];
  emptyPantry: boolean;
  incomplete: boolean;
};

/** Common culinary aliases — both sides normalised before lookup. */
const ALIASES: Record<string, string> = {
  tomatoes: "tomato",
  tomato: "tomato",
  potatoes: "potato",
  potato: "potato",
  onions: "onion",
  onion: "onion",
  beans: "bean",
  bean: "bean",
  "bell peppers": "pepper",
  "bell pepper": "pepper",
  peppers: "pepper",
  pepper: "pepper",
  eggs: "egg",
  egg: "egg",
  "chicken thighs": "chicken",
  "chicken breasts": "chicken",
  "chicken breast": "chicken",
  chicken: "chicken",
  "salmon fillets": "salmon",
  "salmon fillet": "salmon",
  salmon: "salmon",
  "cooked rice": "rice",
  "long grain rice": "rice",
  "longgrain rice": "rice",
  rice: "rice",
  // West African cassava granules (spelling variants)
  gari: "gari",
  garri: "gari",
  noodles: "noodle",
  noodle: "noodle",
  pasta: "pasta",
  spaghetti: "pasta",
  scallions: "scallion",
  scallion: "scallion",
  "green onions": "scallion",
  "green onion": "scallion",
  "spring onions": "scallion",
  "spring onion": "scallion",
  "chili oil": "chili oil",
  "chilli oil": "chili oil",
  "soy sauce": "soy sauce",
  tamari: "soy sauce",
  garlic: "garlic",
  lemon: "lemon",
  lime: "lime",
  avocado: "avocado",
  avocados: "avocado",
  cream: "cream",
  "heavy cream": "cream",
  basil: "basil",
  parmesan: "parmesan",
  "parmesan cheese": "parmesan",
  feta: "feta",
  "feta cheese": "feta",
  cumin: "cumin",
  spinach: "spinach",
  tortillas: "tortilla",
  tortilla: "tortilla",
  miso: "miso",
  "white miso": "miso",
  ginger: "ginger",
  honey: "honey",
  thyme: "thyme",
  "olive oil": "olive oil",
  "neutral oil": "oil",
  oil: "oil",
};

/**
 * Prepared-form tokens. If one side has a form the other lacks, identities differ
 * (tomato ≠ tomato paste, rice ≠ rice batter, bean ≠ red bean paste).
 */
const FORM_MODIFIERS = new Set([
  "paste",
  "batter",
  "sauce",
  "flour",
  "powder",
  "extract",
  "puree",
  "juice",
  "syrup",
  "oil",
]);

/** Mild prep adjectives stripped only when leftover head can alias. */
const PREP_DESCRIPTORS = new Set([
  "fresh",
  "dried",
  "frozen",
  "raw",
  "ripe",
  "cooked",
  "chopped",
  "minced",
  "sliced",
  "diced",
  "whole",
  "ground",
  "large",
  "small",
  "medium",
]);

const UNIT_ALIASES: Record<string, string> = {
  g: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  ml: "ml",
  milliliter: "ml",
  millilitre: "ml",
  l: "l",
  liter: "l",
  litre: "l",
  tsp: "tsp",
  teaspoon: "tsp",
  teaspoons: "tsp",
  tbsp: "tbsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  cup: "cup",
  cups: "cup",
  clove: "clove",
  cloves: "clove",
  sprig: "sprig",
  sprigs: "sprig",
  pinch: "pinch",
  pinches: "pinch",
  piece: "count",
  pieces: "count",
  "": "count",
};

/** Convert known unit pairs into a shared base for comparison. */
const TO_BASE: Record<string, { base: string; factor: number }> = {
  g: { base: "g", factor: 1 },
  kg: { base: "g", factor: 1000 },
  ml: { base: "ml", factor: 1 },
  l: { base: "ml", factor: 1000 },
  tsp: { base: "ml", factor: 5 },
  tbsp: { base: "ml", factor: 15 },
  cup: { base: "ml", factor: 240 },
  clove: { base: "clove", factor: 1 },
  sprig: { base: "sprig", factor: 1 },
  pinch: { base: "pinch", factor: 1 },
  count: { base: "count", factor: 1 },
};

function cleanIngredientText(raw: string): string {
  let s = raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Drop leading measure crumbs when matching names ("200 g pasta" → "pasta")
  s = s.replace(
    /^(?:\d+(?:\.\d+)?|\d+\s*\/\s*\d+|½|¼|¾|⅓|⅔)\s*(?:g|kg|ml|l|tsp|tbsp|cups?|cloves?|sprigs?)?\s+/i,
    "",
  );
  return s;
}

function aliasLookup(s: string): string | undefined {
  if (ALIASES[s]) return ALIASES[s];
  const singularWhole = singularizeWord(s);
  if (ALIASES[singularWhole]) return ALIASES[singularWhole];
  return undefined;
}

/**
 * Canonical ingredient identity for comparison.
 * Plurals are singularised per token; aliases collapse spelling/regional variants.
 */
export function normalizeIngredientName(raw: string): string {
  const s = cleanIngredientText(raw);
  if (!s) return "";

  const aliased = aliasLookup(s);
  if (aliased) return aliased;

  // Per-token plural handling ("fresh tomatoes" → "fresh tomato")
  const perToken = s
    .split(" ")
    .map((w) => singularizeWord(w))
    .join(" ");
  const aliasedTokens = aliasLookup(perToken);
  if (aliasedTokens) return aliasedTokens;

  // Strip mild prep adjectives and retry alias ("fresh tomato" → "tomato")
  const withoutPrep = perToken
    .split(" ")
    .filter((w) => !PREP_DESCRIPTORS.has(w))
    .join(" ");
  if (withoutPrep && withoutPrep !== perToken) {
    const aliasedPrep = aliasLookup(withoutPrep);
    if (aliasedPrep) return aliasedPrep;
    return withoutPrep;
  }

  return perToken;
}

function singularizeWord(s: string): string {
  if (s.endsWith("ies") && s.length > 4) return `${s.slice(0, -3)}y`;
  if (s.endsWith("oes") && s.length > 4) return s.slice(0, -2);
  if (s.endsWith("ses") && s.length > 4) return s.slice(0, -2);
  if (s.endsWith("s") && !s.endsWith("ss") && s.length > 3) return s.slice(0, -1);
  return s;
}

function formModifiersOf(canonical: string): Set<string> {
  const forms = new Set<string>();
  for (const w of canonical.split(" ")) {
    if (FORM_MODIFIERS.has(w)) forms.add(w);
  }
  // Bare "oil" / "sauce" as the whole identity are the product, not a modifier.
  if (canonical.split(" ").length === 1 && forms.has(canonical)) {
    forms.clear();
  }
  return forms;
}

function formsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const v of a) {
    if (!b.has(v)) return false;
  }
  return true;
}

function contentTokens(canonical: string): string[] {
  return canonical
    .split(" ")
    .filter((w) => w.length > 0 && !FORM_MODIFIERS.has(w));
}

/**
 * Ingredient identity equality after normalisation.
 * Exact canonical match, or safe single-head equality when form modifiers agree.
 * No open substring matching (avoids bean⊂red bean, rice⊂rice batter).
 */
export function ingredientNamesMatch(a: string, b: string): boolean {
  const na = normalizeIngredientName(a);
  const nb = normalizeIngredientName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  const fa = formModifiersOf(na);
  const fb = formModifiersOf(nb);
  if (!formsEqual(fa, fb)) return false;

  const ca = contentTokens(na);
  const cb = contentTokens(nb);
  if (ca.length === 0 || cb.length === 0) return false;

  // Both sides collapse to the same single content head (e.g. aliased cuts).
  if (ca.length === 1 && cb.length === 1 && ca[0] === cb[0]) return true;

  return false;
}

/**
 * Shared catalog search helper for Home / Explore.
 * Titles and tags keep literal includes; ingredient lines use identity matching
 * so plurals and aliases (potatoes↔potato, gari↔garri) work.
 */
export function catalogSearchMatches(
  query: string,
  fields: {
    title?: string;
    cuisine?: string;
    mealType?: string;
    tags?: string[];
    ingredients?: string[];
  },
): boolean {
  const q = query.trim();
  if (!q) return true;
  const qLower = q.toLowerCase();

  if (fields.title?.toLowerCase().includes(qLower)) return true;
  if (fields.cuisine?.toLowerCase().includes(qLower)) return true;
  if (fields.mealType?.toLowerCase().includes(qLower)) return true;
  if (fields.tags?.some((t) => t.toLowerCase().includes(qLower))) return true;

  if (fields.ingredients?.some((ing) => ingredientNamesMatch(ing, q))) {
    return true;
  }

  // Title / tag tokens via identity (query "potatoes" vs title word "potato")
  const titleParts = fields.title?.split(/[\s,/|&-]+/) ?? [];
  if (titleParts.some((part) => part && ingredientNamesMatch(part, q))) {
    return true;
  }
  if (
    fields.tags?.some((tag) =>
      tag.split(/[\s,/|&-]+/).some((part) => part && ingredientNamesMatch(part, q)),
    )
  ) {
    return true;
  }

  return false;
}

/** Parse free-text pantry qty like "4", "3 cloves", "½ jar", "1 bag". */
export function parseQuantity(
  raw: string | undefined | null,
): { amount: number; unit: string } | null {
  if (raw == null) return null;
  const text = String(raw).trim().toLowerCase();
  if (!text) return null;

  const fractionMap: Record<string, number> = {
    "½": 0.5,
    "¼": 0.25,
    "¾": 0.75,
    "⅓": 1 / 3,
    "⅔": 2 / 3,
  };

  let amount: number | null = null;
  let rest = text;

  const leadingFrac = text.match(/^([½¼¾⅓⅔])\s*(.*)$/);
  if (leadingFrac) {
    amount = fractionMap[leadingFrac[1]!] ?? null;
    rest = leadingFrac[2] ?? "";
  } else {
    const mixed = text.match(/^(\d+)\s+([½¼¾⅓⅔])\s*(.*)$/);
    if (mixed) {
      amount =
        Number(mixed[1]) + (fractionMap[mixed[2]!] ?? 0);
      rest = mixed[3] ?? "";
    } else {
      const slash = text.match(/^(\d+)\s*\/\s*(\d+)\s*(.*)$/);
      if (slash && Number(slash[2]) !== 0) {
        amount = Number(slash[1]) / Number(slash[2]);
        rest = slash[3] ?? "";
      } else {
        const decimal = text.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
        if (decimal) {
          amount = Number(decimal[1]);
          rest = decimal[2] ?? "";
        }
      }
    }
  }

  if (amount == null || Number.isNaN(amount)) return null;

  const unitRaw = rest
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Take first unit word (ignore trailing "of …")
  const unitWord = unitRaw.split(" ")[0] ?? "";
  const unit = UNIT_ALIASES[unitWord] ?? (unitWord || "count");

  // Bags / bottles / jars / heads are not comparable to recipe grams/cups
  if (
    unitWord === "bag" ||
    unitWord === "bags" ||
    unitWord === "bottle" ||
    unitWord === "bottles" ||
    unitWord === "jar" ||
    unitWord === "jars" ||
    unitWord === "head" ||
    unitWord === "heads" ||
    unitWord === "pack" ||
    unitWord === "packs"
  ) {
    return { amount, unit: unitWord };
  }

  return { amount, unit };
}

function toComparable(
  amount: number,
  unit: string,
): { base: string; value: number } | null {
  const canon = UNIT_ALIASES[unit] ?? unit;
  const mapped = TO_BASE[canon];
  if (!mapped) return null;
  return { base: mapped.base, value: amount * mapped.factor };
}

/**
 * Compare pantry qty vs needed recipe amount when units are compatible.
 * Returns `unknown` for bags/bottles/jars or mismatched families.
 */
export function compareQuantities(
  pantryQty: string | undefined,
  needed: { amount: number; unit: string } | undefined,
): { status: QtyReliability; note?: string } {
  if (!needed || needed.amount == null) {
    return { status: "unknown" };
  }
  const parsed = parseQuantity(pantryQty);
  if (!parsed) return { status: "unknown" };

  // Non-comparable pantry containers
  if (
    ["bag", "bags", "bottle", "bottles", "jar", "jars", "head", "heads", "pack", "packs"].includes(
      parsed.unit,
    )
  ) {
    return { status: "unknown" };
  }

  const have = toComparable(parsed.amount, parsed.unit);
  const need = toComparable(needed.amount, needed.unit || "count");
  if (!have || !need || have.base !== need.base) {
    return { status: "unknown" };
  }

  if (have.value + 1e-9 >= need.value) {
    return {
      status: "sufficient",
      note: `Have ${parsed.amount}${parsed.unit ? ` ${parsed.unit}` : ""} · need ${needed.amount}${needed.unit ? ` ${needed.unit}` : ""}`,
    };
  }
  return {
    status: "insufficient",
    note: `Have ${parsed.amount}${parsed.unit ? ` ${parsed.unit}` : ""} · need ${needed.amount}${needed.unit ? ` ${needed.unit}` : ""}`,
  };
}

/** Match one recipe ingredient name against pantry rows. */
export function matchIngredientToPantry(
  ingredientName: string,
  pantry: PantryLike[],
  needed?: { amount: number; unit: string },
): IngredientMatchResult {
  if (!ingredientName.trim()) {
    return {
      name: ingredientName,
      available: false,
      matchedPantryName: null,
      qty: "unknown",
    };
  }

  const hit = pantry.find((p) => ingredientNamesMatch(ingredientName, p.name));
  if (!hit) {
    return {
      name: ingredientName,
      available: false,
      matchedPantryName: null,
      qty: "unknown",
    };
  }

  const qtyCmp = compareQuantities(hit.quantity, needed);
  return {
    name: ingredientName,
    available: true,
    matchedPantryName: hit.name,
    qty: qtyCmp.status,
    qtyNote: qtyCmp.note,
  };
}

/** Boolean helper — name match only (qty ignored). */
export function ingredientInPantryMatch(
  ingredientName: string,
  pantryNames: string[],
): boolean {
  return pantryNames.some((n) => ingredientNamesMatch(ingredientName, n));
}

function asIngredientList(
  ingredients: Array<string | RecipeIngredientLike>,
): RecipeIngredientLike[] {
  return ingredients.map((ing) =>
    typeof ing === "string" ? { name: ing } : ing,
  );
}

/** Honest pantry-only label — never dietary, never static catalog invent. */
export function formatPantryMatchLabel(match: {
  matchCount: number;
  total: number;
  percent: number | null;
  emptyPantry: boolean;
  incomplete: boolean;
}): string {
  if (match.incomplete) return "Ingredients unknown";
  if (match.emptyPantry) return "Add pantry items to see match";
  if (match.total === 0) return "Ingredients unknown";
  if (match.matchCount === 0) return "0% pantry match · none available";
  if (match.matchCount === match.total) {
    return `100% pantry match · ${match.matchCount} of ${match.total} available`;
  }
  const pct = match.percent ?? 0;
  const missing = match.total - match.matchCount;
  return `${pct}% pantry match · ${match.matchCount} available · ${missing} missing`;
}

/**
 * Score a recipe's ingredients against the pantry.
 * Empty pantry → 0% (graceful). Incomplete ingredient list → percent null (no false full).
 */
export function matchRecipeToPantry(
  ingredients: Array<string | RecipeIngredientLike>,
  pantry: PantryLike[],
): RecipePantryMatch {
  const list = asIngredientList(ingredients);
  const emptyPantry = pantry.length === 0;
  const incomplete = list.length === 0;

  if (incomplete) {
    return {
      available: [],
      missing: [],
      matchCount: 0,
      total: 0,
      percent: null,
      matchLabel: formatPantryMatchLabel({
        matchCount: 0,
        total: 0,
        percent: null,
        emptyPantry,
        incomplete: true,
      }),
      ingredients: [],
      emptyPantry,
      incomplete: true,
    };
  }

  const results = list.map((ing) =>
    emptyPantry
      ? ({
          name: ing.name,
          available: false,
          matchedPantryName: null,
          qty: "unknown" as const,
        } satisfies IngredientMatchResult)
      : matchIngredientToPantry(
          ing.name,
          pantry,
          ing.amount != null
            ? { amount: ing.amount, unit: ing.unit ?? "" }
            : undefined,
        ),
  );

  const available = results.filter((r) => r.available).map((r) => r.name);
  const missing = results.filter((r) => !r.available).map((r) => r.name);
  const matchCount = available.length;
  const total = list.length;
  const percent = Math.round((matchCount / total) * 100);

  const base: Omit<RecipePantryMatch, "matchLabel"> = {
    available,
    missing,
    matchCount,
    total,
    percent,
    ingredients: results,
    emptyPantry,
    incomplete: false,
  };

  return {
    ...base,
    matchLabel: formatPantryMatchLabel(base),
  };
}

/** Compact available / missing summary for cards. */
export function pantryAvailabilitySummary(match: RecipePantryMatch): {
  availableText: string;
  missingText: string;
  percentText: string;
} {
  if (match.incomplete) {
    return {
      availableText: "Available —",
      missingText: "Missing —",
      percentText: "—",
    };
  }
  if (match.emptyPantry) {
    return {
      availableText: "Available 0",
      missingText: `Missing ${match.total}`,
      percentText: "0%",
    };
  }
  return {
    availableText: `Available ${match.matchCount}`,
    missingText: `Missing ${match.missing.length}`,
    percentText: `${match.percent ?? 0}%`,
  };
}
