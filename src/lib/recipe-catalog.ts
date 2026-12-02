import {
  cuisineBrowse,
  exploreCatalog,
  type CuisineId,
  type ExploreRecipe,
} from "@/data/mock-explore";
import {
  cookSomethingNew,
  dailyDiscovery,
  mockRecipes,
  type MockRecipe,
} from "@/data/mock-recipes";
import {
  isDiscoverableRecipe,
  resolveRecipeId,
} from "@/data/mock-recipe-details";

/** Home recipe ids → cuisine when not present on explore under that exact id. */
const HOME_CUISINE: Record<string, CuisineId> = {
  "garlic-chili-noodles": "Chinese",
  "crispy-egg-rice": "Chinese",
  "lemon-herb-chicken": "Mediterranean",
  "miso-glazed-salmon": "Japanese",
  "roasted-veg-tacos": "Mexican",
  "cream-tomato-pasta": "Italian",
  "harissa-roast-chicken": "Mediterranean",
  "shakshuka-skillet": "Mediterranean",
};

/**
 * Canonical card sources for discovery: Home rails, Explore catalogue, and
 * cook-something-new / daily discovery extras. Deduped by id at first sight.
 * External (`ext:`) recipes are never included here.
 */
const ALL_RECIPES: MockRecipe[] = (() => {
  const seen = new Set<string>();
  const out: MockRecipe[] = [];
  for (const r of [
    ...mockRecipes,
    dailyDiscovery,
    ...cookSomethingNew,
    ...exploreCatalog,
  ]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    out.push(r);
  }
  return out;
})();

/**
 * Discoverable, complete curated recipes for Home ingredient search (and the
 * same pool used by Home recommendations). Hidden / incomplete / unlisted
 * recipes are excluded; aliases collapse to canonical ids so duplicates never
 * appear twice.
 */
export function listDiscoverableCatalogRecipes(): MockRecipe[] {
  const seen = new Set<string>();
  const out: MockRecipe[] = [];
  for (const r of ALL_RECIPES) {
    if (!isDiscoverableRecipe(r)) continue;
    const canonicalId = resolveRecipeId(r.id);
    if (seen.has(canonicalId)) continue;
    seen.add(canonicalId);
    out.push(canonicalId === r.id ? r : { ...r, id: canonicalId });
  }
  return out;
}

const BY_ID = new Map<string, MockRecipe>();
for (const r of ALL_RECIPES) {
  if (!BY_ID.has(r.id)) BY_ID.set(r.id, r);
}

const CUISINE_BY_ID = new Map<string, CuisineId>();
for (const r of exploreCatalog) {
  CUISINE_BY_ID.set(r.id, r.cuisine);
}
for (const [id, cuisine] of Object.entries(HOME_CUISINE)) {
  if (!CUISINE_BY_ID.has(id)) CUISINE_BY_ID.set(id, cuisine);
}

/** Resolve a recipe card payload for favourites / history ids. */
export function findRecipeById(id: string): MockRecipe | null {
  const direct = BY_ID.get(id);
  if (direct) return direct;
  const canonical = resolveRecipeId(id);
  if (canonical !== id) {
    const byCanonical = BY_ID.get(canonical);
    if (byCanonical) return byCanonical;
  }
  // Explore aliases often suffix "-explore"
  const exploreTwin = BY_ID.get(`${id}-explore`);
  if (exploreTwin) return exploreTwin;
  return null;
}

export function cuisineForRecipeId(id: string): CuisineId | null {
  const direct = CUISINE_BY_ID.get(id);
  if (direct) return direct;
  const canonical = resolveRecipeId(id);
  if (canonical !== id) {
    const byCanonical = CUISINE_BY_ID.get(canonical);
    if (byCanonical) return byCanonical;
  }
  const exploreTwin = CUISINE_BY_ID.get(`${id}-explore`);
  if (exploreTwin) return exploreTwin;
  return null;
}

/** Distinct cuisines from a list of cooked/favourited recipe ids — real data only. */
export function distinctCuisinesFromIds(ids: string[]): CuisineId[] {
  const set = new Set<CuisineId>();
  for (const id of ids) {
    const c = cuisineForRecipeId(id);
    if (c) set.add(c);
  }
  return cuisineBrowse.map((c) => c.id).filter((id) => set.has(id));
}

export function asExploreSlice(recipe: MockRecipe): ExploreRecipe | null {
  const cuisine = cuisineForRecipeId(recipe.id);
  if (!cuisine) return null;
  return {
    ...recipe,
    cuisine,
    mealType: "Dinner",
  };
}
