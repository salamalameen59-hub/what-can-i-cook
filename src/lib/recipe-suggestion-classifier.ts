/**
 * Offline validator for generated recipe suggestions.
 *
 * Every ingredient claim is re-bucketed against what the user actually
 * submitted, then the match tier is derived from the corrected buckets:
 *
 * Buckets (first rule that applies wins; claims from all three lists are
 * processed user → basics → extras, duplicates by ingredient identity dropped;
 * a compound entry such as "salt and pepper" or "butter, milk & cheese" is
 * split and each part is bucketed on its own, unless the user submitted the
 * compound itself):
 *   1. Matches a submitted user ingredient (`ingredientNamesMatch`)
 *      → `matched_user_ingredients`, wherever the claim put it.
 *   2. Otherwise an allowed pantry basic (default: `isPantryStapleIngredient`)
 *      → `assumed_pantry_basics`.
 *   3. Otherwise → `extra_ingredients_needed`. Items the claim said the user
 *      had, or wrongly called a basic, become `major`. Only the exact schema
 *      value `optional_garnish` stays optional; any other importance (missing,
 *      `"minor"`, `"optional"`, `""`, `null`, …) becomes `major`. A claimed
 *      `optional_garnish` that is a key ingredient becomes `major`.
 *   4. Every key ingredient named in the title that the user did not submit,
 *      is not an allowed basic, and is not already accounted for by a matched
 *      or major entry is added as a `major` extra (`title_key_not_listed`).
 *      A qualified title key ("Kidney bean …", "Sweet potato …") requires
 *      the qualified name; the generic word alone ("beans") does not cover it.
 *
 * Key ingredient (`isSuggestionKeyIngredient`): named in the title, a main
 * protein / legume (incl. black-eyed peas), a starch / grain / tuber, a sauce
 * base (coconut milk, tomato paste, egusi, …), or the base implied by the
 * dish (tomato in a stew, sauce, jollof, …). Starch and base apply even when
 * absent from the title. Staples are never key.
 *
 * Tiers (the claim's own tier is ignored):
 *   - Exact Match: no `major` extras and ≥1 matched user ingredient.
 *     Optional garnishes are allowed.
 *   - Close Match: exactly one `major` extra, which is not a key ingredient,
 *     ≥2 matched user ingredients, and matched share of core
 *     (matched + major extras) ≥ STRONG_CORE_COVERAGE_PERCENT.
 *   - Needs Extra Items: everything else, including suggestions that use
 *     none of the user's ingredients.
 */

import {
  ingredientNamesMatch,
  normalizeIngredientName,
} from "@/lib/ingredient-matching";
import {
  STRONG_CORE_COVERAGE_PERCENT,
  isKeyIngredientForRecipe,
  isPantryStapleIngredient,
} from "@/lib/pantry-match";
import {
  MATCH_TIER_LABELS,
  type ExtraIngredient,
  type ExtraIngredientImportance,
  type RecipeSuggestionClaim,
  type RecipeSuggestionMatchTier,
  type SuggestionBucket,
  type SuggestionCorrection,
  type ValidatedRecipeSuggestion,
} from "@/lib/recipe-suggestion-types";

export type ClassifySuggestionOptions = {
  /**
   * Explicit allowlist of assumable basics. When omitted, the shared
   * `PANTRY_STAPLES` list from pantry matching is used.
   */
  allowedPantryBasics?: string[];
};

const canonicalSet = (names: string[]) =>
  new Set(names.map((n) => normalizeIngredientName(n)));

/**
 * Starches, grains and tubers, compared as canonical tokens. Classifier-local
 * so Home / Kitchen pantry assessment is unchanged. Plantain is deliberately
 * excluded.
 */
const KEY_STARCH_TOKENS = canonicalSet([
  "rice",
  "bread",
  "yam",
  "pasta",
  "spaghetti",
  "macaroni",
  "noodle",
  "potato",
  "gari",
  "eba",
  "fufu",
  "amala",
  "semolina",
  "semovita",
  "cassava",
  "couscous",
  "quinoa",
  "bulgur",
  "tortilla",
  "oat",
]);

/** Multi-word key names not caught by single-token rules. */
const KEY_PHRASES = canonicalSet([
  "black eyed pea",
  "coconut milk",
  "coconut cream",
  "tomato paste",
  "tomato puree",
  "groundnut paste",
  "peanut butter",
  "curry paste",
]);

/** Single-word sauce bases. */
const KEY_BASE_TOKENS = canonicalSet(["passata", "egusi", "ogbono", "pesto"]);

/** Dish words whose base is implied even when the title doesn't name it. */
const DISH_BASES: Record<string, string> = {
  stew: "tomato",
  sauce: "tomato",
  jollof: "tomato",
  shakshuka: "tomato",
  soup: "tomato",
  ragu: "tomato",
  marinara: "tomato",
};

type PendingClaim = {
  name: string;
  from: SuggestionBucket;
  importance?: unknown;
};

type RecipeRef = { id: string; title: string };

function isAllowedBasic(
  name: string,
  allowed: string[] | undefined,
): boolean {
  if (allowed) return allowed.some((b) => ingredientNamesMatch(name, b));
  return isPantryStapleIngredient(name);
}

function phrases(tokens: string[]): string[] {
  const out: string[] = [];
  for (let n = 2; n <= 3; n++) {
    for (let i = 0; i + n <= tokens.length; i++) {
      out.push(tokens.slice(i, i + n).join(" "));
    }
  }
  return out;
}

/** Key regardless of title: protein / legume, starch, or sauce base. */
function isIntrinsicKey(canonical: string): boolean {
  if (!canonical || isPantryStapleIngredient(canonical)) return false;
  if (isKeyIngredientForRecipe(canonical, { id: "", title: "" })) return true;
  const tokens = canonical.split(" ").filter(Boolean);
  if (tokens.some((t) => KEY_STARCH_TOKENS.has(t) || KEY_BASE_TOKENS.has(t))) {
    return true;
  }
  return KEY_PHRASES.has(canonical) || phrases(tokens).some((p) => KEY_PHRASES.has(p));
}

function titleWords(title: string): string[] {
  return title.toLowerCase().split(/[^a-z]+/).filter(Boolean);
}

/** A leading "optional" in the name never makes a key ingredient non-key. */
function stripOptionalPrefix(name: string): string {
  return name.replace(/^\s*optional\b[\s:,-]*/i, "");
}

export function isSuggestionKeyIngredient(
  name: string,
  recipe: RecipeRef,
): boolean {
  const bare = stripOptionalPrefix(name);
  if (!bare.trim() || isPantryStapleIngredient(bare)) return false;
  if (isKeyIngredientForRecipe(bare, recipe)) return true;
  const canonical = normalizeIngredientName(bare);
  if (isIntrinsicKey(canonical)) return true;

  const tokens = canonical.split(" ").filter(Boolean);
  const head = tokens[tokens.length - 1];
  const dishBases = titleWords(recipe.title)
    .map((w) => DISH_BASES[normalizeIngredientName(w)])
    .filter(Boolean);
  return dishBases.some((b) => b === canonical || b === head);
}

/**
 * Title words before a key word that never narrow it to another ingredient:
 * connectors, cooking methods and dish styles ("Egg fried rice", "Jollof
 * rice"). Any other preceding word is treated as a qualifier.
 */
const NON_QUALIFIER_WORDS = new Set([
  "a", "an", "and", "the", "with", "in", "on", "of", "or", "n", "plus",
  "over", "style",
  "fried", "fry", "stir", "roast", "roasted", "grilled", "grill", "boiled",
  "steamed", "mashed", "toasted", "sauteed", "saute", "stewed", "spiced",
  "spicy", "peppered", "curried", "creamy", "crispy", "crunchy", "cheesy",
  "easy", "quick", "simple", "classic", "homemade", "savory", "savoury",
  "hot", "leftover", "one", "pot", "pan", "sheet", "jollof", "nigerian",
  "party", "breakfast", "lunch", "dinner", "special",
]);

/**
 * Qualifiers that always name a different variety, even when the same word
 * appears in an unrelated owned item (user "red onion" vs "Red bean stew").
 */
const VARIETY_QUALIFIERS = new Set([
  "kidney", "sweet", "basmati", "jasmine", "brown", "wild", "ofada",
  "smoked", "black", "red", "green", "honey", "baked", "pinto", "navy",
  "lima", "cannellini", "mung", "quail",
]);

type TitleKey = {
  display: string;
  canonical: string;
  /** Preceding title word that may narrow the key ("kidney" bean). */
  qualifier?: string;
};

/**
 * Key ingredients named in the title. Single words use the intrinsic key
 * rule; 2–3 word runs only match `KEY_PHRASES`.
 */
function titleKeyIngredients(title: string): TitleKey[] {
  const words = titleWords(title);
  const out: TitleKey[] = [];
  const seen = new Set<string>();
  const add = (key: TitleKey) => {
    if (seen.has(key.canonical)) return;
    seen.add(key.canonical);
    out.push(key);
  };
  words.forEach((w, i) => {
    const canonical = normalizeIngredientName(w);
    if (!isIntrinsicKey(canonical)) return;
    const prev = words[i - 1];
    const qualifies =
      prev != null &&
      !NON_QUALIFIER_WORDS.has(prev) &&
      !isIntrinsicKey(normalizeIngredientName(prev)) &&
      normalizeIngredientName(`${prev} ${w}`) !== canonical;
    add({ display: w, canonical, ...(qualifies ? { qualifier: prev } : {}) });
  });
  for (let n = 2; n <= 3; n++) {
    for (let i = 0; i + n <= words.length; i++) {
      const display = words.slice(i, i + n).join(" ");
      const canonical = normalizeIngredientName(display);
      if (KEY_PHRASES.has(canonical)) add({ display, canonical });
    }
  }
  return out;
}

/**
 * The ingredient a title key actually requires. A qualifier is dropped only
 * when it names a separate ingredient already owned or listed ("egg" in
 * "Egg noodles", "coconut" with coconut milk listed); otherwise the generic
 * word alone ("beans") must not satisfy the qualified one ("kidney bean").
 */
function requiredTitleKey(
  key: TitleKey,
  ownedOrListed: string[],
): { display: string; canonical: string; qualified: boolean } {
  const q = key.qualifier;
  if (!q) return { ...key, qualified: false };
  const qCanonical = normalizeIngredientName(q);
  const separate =
    !VARIETY_QUALIFIERS.has(q) &&
    ownedOrListed.some((n) =>
      normalizeIngredientName(n).split(" ").includes(qCanonical),
    );
  if (separate) {
    return { display: key.display, canonical: key.canonical, qualified: false };
  }
  const display = `${q} ${key.display}`;
  return { display, canonical: normalizeIngredientName(display), qualified: true };
}

/**
 * Parts of a compound entry ("salt and pepper", "garlic, ginger & cheese"),
 * or `[]` when the name is a single ingredient. "or" is not split: it names
 * alternatives, not two required items.
 */
function compoundParts(name: string): string[] {
  const parts = name
    .split(/\s*(?:,|&|\+|\band\b)\s*/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [];
}

/** Mirrors the prepared-form tokens in ingredient matching ("rice flour" ≠ rice). */
const PREPARED_FORM_TOKENS = new Set([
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

/**
 * `entry` names the title ingredient, possibly qualified ("kidney beans"
 * covers bean), but never as a different prepared form.
 */
function entryCovers(entry: string, canonical: string): boolean {
  if (ingredientNamesMatch(entry, canonical)) return true;
  const entryTokens = normalizeIngredientName(entry).split(" ").filter(Boolean);
  const wanted = canonical.split(" ").filter(Boolean);
  const extraForm = entryTokens.some(
    (t) => PREPARED_FORM_TOKENS.has(t) && !wanted.includes(t),
  );
  if (extraForm) return false;
  if (wanted.length === 1) return entryTokens.includes(wanted[0]!);
  return phrases(entryTokens).includes(canonical) ||
    normalizeIngredientName(entry) === canonical;
}

export function classifyRecipeSuggestion(
  claim: RecipeSuggestionClaim,
  submittedIngredients: string[],
  options: ClassifySuggestionOptions = {},
): ValidatedRecipeSuggestion {
  const userIngredients = submittedIngredients
    .map((s) => s.trim())
    .filter(Boolean);
  const recipeRef: RecipeRef = { id: "", title: claim.title };

  const claimed: PendingClaim[] = [
    ...claim.matched_user_ingredients.map((name) => ({
      name,
      from: "matched_user_ingredients" as const,
    })),
    ...claim.assumed_pantry_basics.map((name) => ({
      name,
      from: "assumed_pantry_basics" as const,
    })),
    ...claim.extra_ingredients_needed.map((e) => ({
      name: e?.name,
      from: "extra_ingredients_needed" as const,
      importance: e?.importance as unknown,
    })),
  ];

  const matched: string[] = [];
  const basics: string[] = [];
  const extras: ExtraIngredient[] = [];
  const corrections: SuggestionCorrection[] = [];
  const placed: string[] = [];

  // Each part of a compound entry is verified on its own, so one entry can
  // neither pass as two basics nor count as a single major extra. Only a
  // compound the user submitted verbatim stays whole.
  const pending: PendingClaim[] = [];
  for (const item of claimed) {
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const parts = compoundParts(name);
    if (
      parts.length === 0 ||
      userIngredients.some((u) => ingredientNamesMatch(name, u))
    ) {
      pending.push(item);
      continue;
    }
    corrections.push({
      name,
      from: item.from,
      to: null,
      reason: "compound_split",
    });
    for (const part of parts) pending.push({ ...item, name: part });
  }

  for (const item of pending) {
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!name) {
      corrections.push({
        name: typeof item.name === "string" ? item.name : "",
        from: item.from,
        to: null,
        reason: "empty",
      });
      continue;
    }
    if (placed.some((p) => ingredientNamesMatch(p, name))) {
      corrections.push({ name, from: item.from, to: null, reason: "duplicate" });
      continue;
    }
    placed.push(name);

    if (userIngredients.some((u) => ingredientNamesMatch(name, u))) {
      matched.push(name);
      if (item.from !== "matched_user_ingredients") {
        corrections.push({
          name,
          from: item.from,
          to: "matched_user_ingredients",
          reason: "user_has_ingredient",
        });
      }
      continue;
    }

    if (isAllowedBasic(name, options.allowedPantryBasics)) {
      basics.push(name);
      if (item.from !== "assumed_pantry_basics") {
        corrections.push({
          name,
          from: item.from,
          to: "assumed_pantry_basics",
          reason: "allowed_basic",
        });
      }
      continue;
    }

    if (item.from === "extra_ingredients_needed") {
      const validImportance =
        item.importance === "major" || item.importance === "optional_garnish";
      const claimed: ExtraIngredientImportance =
        item.importance === "optional_garnish" ? "optional_garnish" : "major";
      if (
        claimed === "optional_garnish" &&
        isSuggestionKeyIngredient(name, recipeRef)
      ) {
        extras.push({ name, importance: "major" });
        corrections.push({
          name,
          from: item.from,
          to: "extra_ingredients_needed",
          reason: "key_ingredient_not_garnish",
        });
      } else {
        extras.push({ name, importance: claimed });
        if (!validImportance) {
          corrections.push({
            name,
            from: item.from,
            to: "extra_ingredients_needed",
            reason: "invalid_importance",
          });
        }
      }
      continue;
    }

    extras.push({ name, importance: "major" });
    corrections.push({
      name,
      from: item.from,
      to: "extra_ingredients_needed",
      reason:
        item.from === "matched_user_ingredients"
          ? "not_in_user_ingredients"
          : "not_an_allowed_basic",
    });
  }

  const accounted = [
    ...matched,
    ...extras.filter((e) => e.importance === "major").map((e) => e.name),
  ];
  const ownedOrListed = [...userIngredients, ...basics, ...accounted];
  for (const key of titleKeyIngredients(claim.title)) {
    const { display, canonical, qualified } = requiredTitleKey(
      key,
      ownedOrListed,
    );
    if (
      userIngredients.some(
        (u) =>
          ingredientNamesMatch(canonical, u) ||
          (qualified && entryCovers(u, canonical)),
      )
    ) {
      continue;
    }
    if (isAllowedBasic(canonical, options.allowedPantryBasics)) continue;
    if (accounted.some((a) => entryCovers(a, canonical))) continue;
    extras.push({ name: display, importance: "major" });
    accounted.push(display);
    corrections.push({
      name: display,
      from: "title",
      to: "extra_ingredients_needed",
      reason: "title_key_not_listed",
    });
  }

  const match_tier = deriveMatchTier(matched, extras, recipeRef);

  return {
    title: claim.title,
    ...(claim.summary != null ? { summary: claim.summary } : {}),
    matched_user_ingredients: matched,
    assumed_pantry_basics: basics,
    extra_ingredients_needed: extras,
    match_tier,
    match_label: MATCH_TIER_LABELS[match_tier],
    corrections,
  };
}

function deriveMatchTier(
  matched: string[],
  extras: ExtraIngredient[],
  recipeRef: RecipeRef,
): RecipeSuggestionMatchTier {
  const major = extras.filter((e) => e.importance === "major");
  if (matched.length === 0) return "needs_extra_items";
  if (major.length === 0) return "exact_match";

  const corePercent = Math.round(
    (matched.length / (matched.length + major.length)) * 100,
  );
  if (
    major.length === 1 &&
    !isSuggestionKeyIngredient(major[0]!.name, recipeRef) &&
    matched.length >= 2 &&
    corePercent >= STRONG_CORE_COVERAGE_PERCENT
  ) {
    return "close_match";
  }
  return "needs_extra_items";
}
