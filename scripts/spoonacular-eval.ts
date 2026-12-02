/**
 * Isolated Spoonacular ingredient-search evaluation (NOT part of the app or npm test).
 *
 * - Reads SPOONACULAR_API_KEY from the environment only.
 * - Never logs, writes, or embeds the API key.
 * - Does not persist API responses to disk (stdout only, temporary).
 * - Default mode is dry-run: no network requests.
 *
 * Usage:
 *   export SPOONACULAR_API_KEY="…"   # set privately; never commit
 *   npx tsx --tsconfig tsconfig.json scripts/spoonacular-eval.ts
 *   npx tsx --tsconfig tsconfig.json scripts/spoonacular-eval.ts --live
 *
 * Or: npm run eval:spoonacular
 *     npm run eval:spoonacular -- --live
 */

const API_BASE = "https://api.spoonacular.com";
const FIND_PATH = "/recipes/findByIngredients";
/** Max recipes per pantry combination (Spoonacular `number`). */
const MAX_RECIPES = 10;
/**
 * Delay between live requests (ms). Free-tier guidance is roughly 1 req/s;
 * stay conservative for daily point budgets (~1 point per findByIngredients).
 */
const REQUEST_GAP_MS = 1200;

/** Eight audit pantries — evaluation fixtures only. */
export const EVAL_COMBINATIONS: ReadonlyArray<{
  id: string;
  ingredients: readonly string[];
}> = [
  { id: "garri-stew", ingredients: ["garri", "stew"] },
  { id: "wheat-flour-okra", ingredients: ["wheat flour", "okra"] },
  { id: "yam-palm-oil", ingredients: ["yam", "palm oil"] },
  { id: "potatoes-onions", ingredients: ["potatoes", "onions"] },
  { id: "rice-eggs-tomatoes", ingredients: ["rice", "eggs", "tomatoes"] },
  { id: "beans-plantain", ingredients: ["beans", "plantain"] },
  { id: "chickpeas-spinach", ingredients: ["chickpeas", "spinach"] },
  { id: "pasta-mushrooms", ingredients: ["pasta", "mushrooms"] },
];

type SpoonacularIngredient = {
  id?: number;
  name?: string;
  original?: string;
};

type FindByIngredientsHit = {
  id?: number;
  title?: string;
  image?: string;
  imageType?: string;
  usedIngredientCount?: number;
  missedIngredientCount?: number;
  usedIngredients?: SpoonacularIngredient[];
  missedIngredients?: SpoonacularIngredient[];
  unusedIngredients?: SpoonacularIngredient[];
  likes?: number;
  /** Rarely present on this endpoint; capture if returned. */
  sourceName?: string;
  sourceUrl?: string;
  spoonacularSourceUrl?: string;
};

type CapturedRecipe = {
  id: number | null;
  title: string;
  usedIngredients: string[];
  missingIngredients: string[];
  source: {
    name: string | null;
    url: string | null;
    image: string | null;
    note: string;
  };
};

function readApiKey(): string | null {
  const key = process.env.SPOONACULAR_API_KEY;
  if (key == null) return null;
  const trimmed = key.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseArgs(argv: string[]): { live: boolean; help: boolean } {
  return {
    live: argv.includes("--live"),
    help: argv.includes("--help") || argv.includes("-h"),
  };
}

function ingredientNames(list: SpoonacularIngredient[] | undefined): string[] {
  if (!list?.length) return [];
  return list.map((i) => (i.name || i.original || "").trim()).filter(Boolean);
}

function captureHit(hit: FindByIngredientsHit): CapturedRecipe {
  const sourceName = hit.sourceName?.trim() || null;
  const sourceUrl =
    hit.sourceUrl?.trim() || hit.spoonacularSourceUrl?.trim() || null;
  const hasSource = Boolean(sourceName || sourceUrl);
  return {
    id: typeof hit.id === "number" ? hit.id : null,
    title: (hit.title || "(untitled)").trim(),
    usedIngredients: ingredientNames(hit.usedIngredients),
    missingIngredients: ingredientNames(hit.missedIngredients),
    source: {
      name: sourceName,
      url: sourceUrl,
      image: hit.image?.trim() || null,
      note: hasSource
        ? "Source fields returned by findByIngredients"
        : "No source URL/name on findByIngredients (image only if present); extra detail endpoints not called to conserve points",
    },
  };
}

function printCombinationPlan(
  combo: (typeof EVAL_COMBINATIONS)[number],
  index: number,
): void {
  console.log(
    `\n[${index + 1}/${EVAL_COMBINATIONS.length}] ${combo.id}`,
  );
  console.log(`  ingredients: ${combo.ingredients.join(", ")}`);
  console.log(`  would GET ${API_BASE}${FIND_PATH}`);
  console.log(
    `  params: ingredients=${combo.ingredients.join(",")} · number=${MAX_RECIPES} · ranking=1`,
  );
}

function printCaptured(
  comboId: string,
  recipes: CapturedRecipe[],
): void {
  console.log(`\n=== Results: ${comboId} (${recipes.length} recipes) ===`);
  if (recipes.length === 0) {
    console.log("  (no recipes returned)");
    return;
  }
  for (const r of recipes) {
    console.log(`\n  • ${r.title}`);
    console.log(`    id: ${r.id ?? "n/a"}`);
    console.log(
      `    used: ${r.usedIngredients.length ? r.usedIngredients.join(", ") : "—"}`,
    );
    console.log(
      `    missing: ${r.missingIngredients.length ? r.missingIngredients.join(", ") : "—"}`,
    );
    console.log(
      `    source: ${r.source.name ?? "—"} | ${r.source.url ?? "—"}`,
    );
    if (r.source.image) console.log(`    image: ${r.source.image}`);
    console.log(`    note: ${r.source.note}`);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchFindByIngredients(
  ingredients: readonly string[],
  apiKey: string,
): Promise<FindByIngredientsHit[]> {
  const url = new URL(`${API_BASE}${FIND_PATH}`);
  url.searchParams.set("ingredients", ingredients.join(","));
  url.searchParams.set("number", String(MAX_RECIPES));
  url.searchParams.set("ranking", "1");
  url.searchParams.set("ignorePantry", "true");
  // apiKey as query param is Spoonacular's documented pattern; never log the URL.
  url.searchParams.set("apiKey", apiKey);

  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const safeBody = body.slice(0, 200).replace(apiKey, "[redacted]");
    throw new Error(
      `Spoonacular HTTP ${res.status} ${res.statusText}${safeBody ? `: ${safeBody}` : ""}`,
    );
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) {
    throw new Error("Unexpected response shape (expected array)");
  }
  return data as FindByIngredientsHit[];
}

function printHelp(): void {
  console.log(`Spoonacular findByIngredients evaluation (isolated)

Environment:
  SPOONACULAR_API_KEY   Required for --live only. Never commit or print this value.

Modes:
  (default)   Dry-run: print planned requests; no network.
  --live      Perform API requests (max ${MAX_RECIPES} recipes × ${EVAL_COMBINATIONS.length} pantries).
  --help      Show this help.

Guarantees:
  • API key never written to disk by this script
  • Responses printed to stdout only (not saved)
  • ~${REQUEST_GAP_MS}ms gap between live calls to ease rate limits
  • Does not call getRecipeInformation (saves daily points)
`);
}

async function main(): Promise<void> {
  const { live, help } = parseArgs(process.argv.slice(2));
  if (help) {
    printHelp();
    return;
  }

  console.log("What Can I Cook? — Spoonacular evaluation harness");
  console.log(
    `Mode: ${live ? "LIVE (network)" : "DRY-RUN (no requests)"}`,
  );
  console.log(
    `Combinations: ${EVAL_COMBINATIONS.length} · max ${MAX_RECIPES} recipes each`,
  );
  console.log(
    "Terms: display results temporarily; do not permanently store provider content.",
  );

  if (!live) {
    console.log(
      "\nDry-run plan (no API key required; no requests will be sent):",
    );
    EVAL_COMBINATIONS.forEach((combo, i) => printCombinationPlan(combo, i));
    console.log(
      `\nEstimated live cost: ~${EVAL_COMBINATIONS.length} findByIngredients calls (≈${EVAL_COMBINATIONS.length} points) plus ${REQUEST_GAP_MS}ms spacing.`,
    );
    console.log(
      "When ready: set SPOONACULAR_API_KEY and re-run with --live.",
    );
    return;
  }

  const apiKey = readApiKey();
  if (!apiKey) {
    console.error(
      "LIVE aborted: set environment variable SPOONACULAR_API_KEY (non-empty).",
    );
    console.error(
      "Example: export SPOONACULAR_API_KEY=\"…\" && npm run eval:spoonacular -- --live",
    );
    process.exitCode = 1;
    return;
  }

  // Confirm key presence without revealing it.
  console.log(
    `API key: present (length ${apiKey.length}; value not shown)`,
  );

  for (let i = 0; i < EVAL_COMBINATIONS.length; i++) {
    const combo = EVAL_COMBINATIONS[i]!;
    printCombinationPlan(combo, i);
    try {
      const hits = await fetchFindByIngredients(combo.ingredients, apiKey);
      const captured = hits.slice(0, MAX_RECIPES).map(captureHit);
      printCaptured(combo.id, captured);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`  ERROR for ${combo.id}: ${message}`);
    }
    if (i < EVAL_COMBINATIONS.length - 1) {
      await sleep(REQUEST_GAP_MS);
    }
  }

  console.log(
    "\nDone. Results above are ephemeral stdout only — not written to disk.",
  );
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`Fatal: ${message}`);
  process.exitCode = 1;
});
