/**
 * Explore honesty — trending copy, cuisine depth, Mediterranean labels.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  exploreCookSomethingNew,
  featuredDiscovery,
  filterExploreCatalog,
  listedCuisineBrowseByDepth,
  listedCuisineRecipeCount,
  listedExploreCatalog,
  trendingMeals,
} from "../src/data/mock-explore.ts";
import {
  getRecipeDetail,
  isDiscoverableRecipe,
  resolveRecipeId,
} from "../src/data/mock-recipe-details.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

function assert(cond: unknown, msg: string, detail = ""): void {
  if (!cond) {
    console.error(`FAIL  ${msg}${detail ? ` — ${detail}` : ""}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS  ${msg}`);
  }
}

const screen = readFileSync(
  join(root, "src/components/explore/explore-screen.tsx"),
  "utf8",
);

console.log("1. No unsupported popularity claims");
assert(!/Trending meals/.test(screen), "no Trending meals heading");
assert(!/>\s*Hot\s*</.test(screen) && !/<Badge>Hot<\/Badge>/.test(screen), "no Hot badge");
assert(/Editor picks/.test(screen), "Editor picks heading present");
assert(/not live popularity/i.test(screen), "editor picks copy denies live popularity");
assert(!/trending plates/i.test(screen), "intro does not say trending plates");

console.log("\n2. Meal-type copy does not promise dessert");
assert(!/Breakfast through dessert/i.test(screen), "no dessert promise in meal blurb");

console.log("\n3. Cuisine depth split + counts");
{
  const { primary, sparse } = listedCuisineBrowseByDepth();
  for (const c of primary) {
    assert(
      listedCuisineRecipeCount(c.id) >= 2,
      `primary tile ${c.id} has ≥2 listed recipes`,
      String(listedCuisineRecipeCount(c.id)),
    );
  }
  for (const c of sparse) {
    assert(
      listedCuisineRecipeCount(c.id) === 1,
      `sparse tile ${c.id} has exactly 1 listed recipe`,
      String(listedCuisineRecipeCount(c.id)),
    );
  }
  assert(sparse.some((c) => c.id === "Mexican"), "Mexican in sparse row");
  assert(sparse.some((c) => c.id === "Japanese"), "Japanese in sparse row");
  assert(sparse.some((c) => c.id === "Ghanaian"), "Ghanaian in sparse row");
  assert(primary.some((c) => c.id === "Nigerian"), "Nigerian stays primary");
  assert(primary.some((c) => c.id === "Comfort"), "Comfort tile primary after retag");
  assert(/Smaller picks/i.test(screen), "sparse section copy present");
  assert(/recipe/i.test(screen), "tiles expose recipe count language");
}

console.log("\n4. Mediterranean labels corrected");
{
  const med = filterExploreCatalog("", "Mediterranean", null).map((r) => r.id);
  assert(!med.includes("banana-pancakes"), "banana-pancakes not Mediterranean");
  assert(!med.includes("classic-pancakes"), "classic-pancakes not Mediterranean");
  assert(!med.includes("classic-french-toast"), "french toast not Mediterranean");
  assert(!med.includes("potato-onion-skillet"), "potato skillet not Mediterranean");
  assert(med.includes("lemon-herb-chicken-explore") || med.includes("shakshuka-explore") || med.includes("chicken-potato-tray-bake"), "real Mediterranean dishes remain");
  const comfort = filterExploreCatalog("", "Comfort", null).map((r) => r.id);
  assert(comfort.includes("banana-pancakes"), "Comfort includes banana pancakes");
  assert(comfort.includes("potato-onion-skillet"), "Comfort includes potato skillet");
  assert(
    listedExploreCatalog.filter((r) => r.cuisine === "Comfort").length >= 4,
    "Comfort has the retagged set",
  );
}

console.log("\n5. Editor picks vs Cook Something New stay distinct");
{
  assert(trendingMeals.length >= 2, "editor picks has listed recipes");
  assert(exploreCookSomethingNew.length >= 2, "cook something new has listed recipes");
  const pickCanon = new Set(trendingMeals.map((r) => resolveRecipeId(r.id)));
  const newCanon = new Set(
    exploreCookSomethingNew.map((r) => resolveRecipeId(r.id)),
  );
  for (const id of pickCanon) {
    assert(!newCanon.has(id), `no canonical overlap on ${id}`);
  }
  assert(
    /kept separate from editor picks/i.test(screen),
    "CSN copy states separation from editor picks",
  );
  assert(
    !trendingMeals.some((r) => r.id === "charred-veg-tacos-explore"),
    "editor picks no longer shares tacos with CSN",
  );
  assert(
    !trendingMeals.some((r) => r.id === "shakshuka-explore"),
    "editor picks no longer shares shakshuka with CSN",
  );
}

console.log("\n6. Featured Feast searchable once; still discoverable");
{
  assert(
    listedExploreCatalog.filter((r) => r.id === "featured-jollof-feast").length ===
      1,
    "featured appears exactly once in listed catalog",
  );
  const byTitle = filterExploreCatalog("Smoky party jollof", null, null);
  assert(
    byTitle.some((r) => r.id === "featured-jollof-feast"),
    "search finds Featured Feast by title",
  );
  assert(
    byTitle.filter((r) => r.id === "featured-jollof-feast").length === 1,
    "Featured Feast once in title search",
  );
  const byTag = filterExploreCatalog("Featured", null, null);
  assert(
    byTag.some((r) => r.id === "featured-jollof-feast"),
    "search finds Featured Feast by Featured tag",
  );
  const nigerian = filterExploreCatalog("", "Nigerian", null);
  assert(
    nigerian.some((r) => r.id === "featured-jollof-feast"),
    "Nigerian filter includes Featured Feast",
  );
  assert(
    nigerian.filter((r) => r.id === "featured-jollof-feast").length === 1,
    "Featured Feast once in Nigerian filter",
  );
  assert(
    featuredDiscovery.id === "featured-jollof-feast",
    "canonical featured id unchanged",
  );
  assert(
    resolveRecipeId(featuredDiscovery.id) === "featured-jollof-feast",
    "featured resolves to itself",
  );
  const detail = getRecipeDetail("featured-jollof-feast");
  assert(detail?.status === "complete", "featured detail still complete");
  assert(
    (detail?.steps.length ?? 0) >= 5,
    "featured cooking steps preserved",
  );
  assert(
    isDiscoverableRecipe(featuredDiscovery),
    "featured remains discoverable",
  );
  assert(
    !filterExploreCatalog("egusi", null, null).some(
      (r) => (r as { status?: string }).status === "incomplete",
    ),
    "egusi search still does not surface incomplete cards",
  );
}

if (process.exitCode && process.exitCode !== 0) {
  console.error("\nexplore-honesty-test: failed");
  process.exit(1);
}
console.log("\nexplore-honesty-test: passed");
