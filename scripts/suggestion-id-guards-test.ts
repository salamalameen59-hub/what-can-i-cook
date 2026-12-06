/**
 * Temporary `suggest:` ids — write guards and navigation guards.
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/suggestion-id-guards-test.ts
 *
 * Covers the three write boundaries (favourites, Planner, Cook), checks that
 * curated and `ext:` ids keep working, and that suggestion cards and route
 * helpers never lead to `/recipe` or `/cook`. Uses an in-memory
 * localStorage / sessionStorage on globalThis.window; not a browser test.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RecipeSuggestionCard } from "../src/components/home/recipe-suggestion-card";
import { PLANNER_STORAGE_KEY, setSlot } from "../src/data/mock-planner";
import {
  isRecipeHidden,
  listRecipeDetailIds,
} from "../src/data/mock-recipe-details";
import {
  COOK_SESSION_KEY,
  createDefaultSession,
  loadAllCookSessions,
  loadCookSession,
  saveCookSession,
  type CookSession,
} from "../src/lib/cook-session-storage";
import {
  commitCookCompletion,
  finalizeHistoryFromPending,
  loadCookingHistory,
  recordCompletion,
  saveCookingHistory,
  setPendingCompletion,
  validateSessionForCompletion,
} from "../src/lib/cooking-history-storage";
import {
  isFavourite,
  loadFavourites,
  saveFavourites,
  toggleFavourite,
} from "../src/lib/favourites-storage";
import { loadMealPlan, saveMealPlan } from "../src/lib/planner-storage";
import {
  cookModeHref,
  isSuggestionRouteId,
  recipeDetailHref,
} from "../src/lib/recipe-routes";
import { suggestMockRecipes } from "../src/lib/recipe-suggestion-mock-provider";
import {
  SUGGESTION_ID_PREFIX,
  isRecipeSuggestionId,
} from "../src/lib/recipe-suggestion-types";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");

let passed = 0;
function assert(cond: unknown, msg: string, detail = ""): void {
  if (!cond) {
    console.error(`FAIL  ${msg}${detail ? ` — ${detail}` : ""}`);
    process.exitCode = 1;
  } else {
    passed++;
    console.log(`PASS  ${msg}`);
  }
}

class MemoryStorage {
  store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear() {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
}

const local = new MemoryStorage();
const session = new MemoryStorage();
(globalThis as unknown as { window: unknown }).window = {
  localStorage: local,
  sessionStorage: session,
};

function reset() {
  local.clear();
  session.clear();
}

const FAVOURITES_KEY = "wcic-favourites-v1";
const HISTORY_KEY = "wcic-cooking-history-v1";

const SUGGEST_ID = `${SUGGESTION_ID_PREFIX}mock:egg-plantain-frittata`;
const curated = listRecipeDetailIds().filter((id) => !isRecipeHidden(id));
const CURATED_A = curated[0];
const CURATED_B = curated[1];
const EXT_ID = "ext:mock:garlic-butter-noodles";

function rawOf(key: string): string {
  return local.getItem(key) ?? "";
}

function sessionAtFinal(recipeId: string, totalSteps: number): CookSession {
  return {
    ...createDefaultSession(recipeId),
    stepIndex: totalSteps - 1,
    completedSteps: Array.from({ length: totalSteps }, (_, i) => i),
    updatedAt: 1_700_000_000_000,
  };
}

console.log("0. Fixtures");
assert(isRecipeSuggestionId(SUGGEST_ID), "suggest fixture id is a suggestion id");
assert(
  CURATED_A && CURATED_B && !isRecipeSuggestionId(CURATED_A),
  "two complete curated ids available",
  `${CURATED_A}, ${CURATED_B}`,
);
{
  const live = suggestMockRecipes(["eggs", "plantain", "onion"]);
  assert(
    live.length > 0 && live.every((s) => isRecipeSuggestionId(s.id)),
    "mock provider ids all carry the suggest: prefix",
  );
}

console.log("\n1. Favourites write boundary");
reset();
{
  const before = rawOf(FAVOURITES_KEY);
  const after = toggleFavourite(SUGGEST_ID);
  assert(!after.includes(SUGGEST_ID), "toggleFavourite(suggest:) returns list without it");
  assert(rawOf(FAVOURITES_KEY) === before, "toggleFavourite(suggest:) writes nothing");
  assert(!isFavourite(SUGGEST_ID), "suggest: id is not a favourite");

  saveFavourites([CURATED_A, SUGGEST_ID, EXT_ID]);
  const stored = JSON.parse(rawOf(FAVOURITES_KEY)) as string[];
  assert(
    !stored.includes(SUGGEST_ID) &&
      stored.includes(CURATED_A) &&
      stored.includes(EXT_ID),
    "saveFavourites drops suggest: ids, keeps curated and ext: ids",
    JSON.stringify(stored),
  );

  local.setItem(FAVOURITES_KEY, JSON.stringify([CURATED_B, SUGGEST_ID]));
  const loaded = loadFavourites();
  assert(
    loaded.length === 1 && loaded[0] === CURATED_B,
    "loadFavourites recovers past a stray suggest: id",
    JSON.stringify(loaded),
  );
  assert(
    !rawOf(FAVOURITES_KEY).includes(SUGGESTION_ID_PREFIX),
    "stray suggest: favourite is rewritten out of storage",
  );
}
reset();
{
  const on = toggleFavourite(CURATED_A);
  assert(on.includes(CURATED_A) && isFavourite(CURATED_A), "curated id toggles on");
  const off = toggleFavourite(CURATED_A);
  assert(!off.includes(CURATED_A) && !isFavourite(CURATED_A), "curated id toggles off");
  toggleFavourite(EXT_ID);
  assert(isFavourite(EXT_ID), "ext: favourite behaviour unchanged");
}

console.log("\n2. Planner write boundary");
reset();
{
  const date = "2026-12-07";
  const base = setSlot({}, date, "dinner", CURATED_A);
  assert(base[date]?.dinner === CURATED_A, "setSlot places a curated id");

  const refused = setSlot(base, date, "lunch", SUGGEST_ID);
  assert(refused === base, "setSlot refuses a suggest: id (plan unchanged)");
  const replaced = setSlot(base, date, "dinner", SUGGEST_ID);
  assert(
    replaced[date]?.dinner === CURATED_A,
    "setSlot cannot replace a curated slot with a suggest: id",
  );
  const cleared = setSlot(base, date, "dinner", null);
  assert(!cleared[date], "setSlot clear still works");

  saveMealPlan({
    [date]: { breakfast: SUGGEST_ID, dinner: CURATED_A },
    "2026-12-08": { lunch: SUGGEST_ID },
  });
  const stored = JSON.parse(rawOf(PLANNER_STORAGE_KEY));
  assert(
    !rawOf(PLANNER_STORAGE_KEY).includes(SUGGESTION_ID_PREFIX),
    "saveMealPlan never writes a suggest: id",
    rawOf(PLANNER_STORAGE_KEY),
  );
  assert(
    stored[date]?.dinner === CURATED_A && !stored["2026-12-08"],
    "saveMealPlan keeps curated slots and drops emptied days",
    JSON.stringify(stored),
  );

  local.setItem(
    PLANNER_STORAGE_KEY,
    JSON.stringify({ [date]: { lunch: SUGGEST_ID, dinner: CURATED_B } }),
  );
  const loaded = loadMealPlan();
  assert(
    loaded[date]?.dinner === CURATED_B && loaded[date]?.lunch === undefined,
    "loadMealPlan recovers past a stray suggest: slot",
    JSON.stringify(loaded),
  );
  assert(
    !rawOf(PLANNER_STORAGE_KEY).includes(SUGGESTION_ID_PREFIX),
    "stray suggest: slot is rewritten out of storage",
  );
}

console.log("\n3. Cook write boundary");
reset();
{
  saveCookSession(sessionAtFinal(SUGGEST_ID, 3));
  assert(local.getItem(COOK_SESSION_KEY) === null, "saveCookSession(suggest:) writes nothing");
  assert(loadCookSession(SUGGEST_ID) === null, "no session loads for a suggest: id");

  saveCookSession(sessionAtFinal(CURATED_A, 3));
  saveCookSession(sessionAtFinal(SUGGEST_ID, 3));
  const all = loadAllCookSessions();
  assert(
    all.length === 1 && all[0].recipeId === CURATED_A,
    "curated session saves; suggest: session alongside it is refused",
    JSON.stringify(all.map((s) => s.recipeId)),
  );

  local.setItem(
    COOK_SESSION_KEY,
    JSON.stringify({
      [CURATED_A]: sessionAtFinal(CURATED_A, 3),
      [SUGGEST_ID]: sessionAtFinal(SUGGEST_ID, 3),
    }),
  );
  const recovered = loadAllCookSessions();
  assert(
    recovered.length === 1 && recovered[0].recipeId === CURATED_A,
    "stray suggest: session is dropped on load",
  );
  assert(
    !rawOf(COOK_SESSION_KEY).includes(SUGGESTION_ID_PREFIX),
    "stray suggest: session is rewritten out of storage",
  );

  const validated = validateSessionForCompletion(
    SUGGEST_ID,
    3,
    sessionAtFinal(SUGGEST_ID, 3),
  );
  assert(
    !validated.ok && validated.reason === "recipe-unavailable",
    "validateSessionForCompletion rejects a suggest: id",
  );
  const committed = commitCookCompletion(SUGGEST_ID, 3);
  assert(!committed.ok, "commitCookCompletion rejects a suggest: id");

  setPendingCompletion({
    recipeId: SUGGEST_ID,
    at: 1,
    totalSteps: 3,
    finalStepIndex: 2,
    sourceSessionAt: 1,
  });
  assert(session.store.size === 0, "setPendingCompletion refuses a suggest: token");
  assert(
    finalizeHistoryFromPending(SUGGEST_ID, 20) === null,
    "finalizeHistoryFromPending records nothing for a suggest: id",
  );
  assert(
    recordCompletion({ recipeId: SUGGEST_ID, totalMinutes: 20 }) === null,
    "recordCompletion refuses a suggest: id",
  );
  saveCookingHistory([
    { id: "x-1", recipeId: SUGGEST_ID, completedAt: 1, totalMinutes: 1 },
    { id: "y-1", recipeId: CURATED_A, completedAt: 1, totalMinutes: 1 },
  ]);
  assert(
    !rawOf(HISTORY_KEY).includes(SUGGESTION_ID_PREFIX) &&
      loadCookingHistory().length === 1,
    "saveCookingHistory drops suggest: rows, keeps curated rows",
  );
}
reset();
{
  saveCookSession(sessionAtFinal(CURATED_B, 3));
  const committed = commitCookCompletion(CURATED_B, 3);
  assert(committed.ok, "curated Finish still commits");
  const entry = finalizeHistoryFromPending(CURATED_B, 25);
  assert(entry?.recipeId === CURATED_B, "curated Finish still records history");
  assert(loadCookingHistory().length === 1, "exactly one curated history row");
}

console.log("\n4. Navigation helpers");
{
  assert(recipeDetailHref(SUGGEST_ID) === null, "recipeDetailHref(suggest:) → null");
  assert(cookModeHref(SUGGEST_ID) === null, "cookModeHref(suggest:) → null");
  const encoded = encodeURIComponent(SUGGEST_ID);
  assert(
    isSuggestionRouteId(encoded) &&
      recipeDetailHref(encoded) === null &&
      cookModeHref(encoded) === null,
    "percent-encoded suggest: id is caught too",
    encoded,
  );
  assert(recipeDetailHref(CURATED_A) === `/recipe/${CURATED_A}`, "curated recipe href unchanged");
  assert(cookModeHref(CURATED_A) === `/cook/${CURATED_A}`, "curated cook href unchanged");
  assert(!isSuggestionRouteId("bad%E0%A4%A"), "malformed encoding does not throw");
}

console.log("\n5. Route pages 404 for suggest: ids");
for (const [file, fn] of [
  ["src/app/recipe/[id]/page.tsx", "RecipePage"],
  ["src/app/cook/[id]/page.tsx", "CookRecipePage"],
  ["src/app/cook/[id]/complete/page.tsx", "CookCompletePage"],
] as const) {
  const src = readFileSync(join(root, file), "utf8");
  const body = src.slice(src.indexOf(`function ${fn}`));
  const guard = body.indexOf("if (isSuggestionRouteId(id)) notFound();");
  const render = body.indexOf("return");
  assert(
    guard !== -1 && guard < render,
    `${file} calls notFound() for suggest: ids before rendering`,
  );
}

console.log("\n6. Screen navigation goes through the guarded helpers");
for (const name of [
  "home/home-screen",
  "explore/explore-screen",
  "kitchen/kitchen-screen",
  "planner/planner-screen",
  "profile/profile-screen",
  "cook/cook-hub-screen",
]) {
  const src = readFileSync(join(root, `src/components/${name}.tsx`), "utf8");
  assert(
    !/router\.push\(`\/(recipe|cook)\/\$\{(id|recipeId)\}`\)/.test(src) &&
      /recipeDetailHref\(id\)/.test(src),
    `${name} opens recipes via recipeDetailHref`,
  );
}
{
  const hub = readFileSync(join(root, "src/components/cook/cook-hub-screen.tsx"), "utf8");
  assert(/cookModeHref\(recipeId\)/.test(hub), "cook hub resume goes via cookModeHref");
}

console.log("\n7. Suggestion card cannot navigate");
{
  const [suggestion] = suggestMockRecipes(["eggs", "plantain", "onion", "pepper"]);
  for (const expanded of [false, true]) {
    const html = renderToStaticMarkup(
      createElement(RecipeSuggestionCard, { suggestion, defaultExpanded: expanded }),
    );
    const label = expanded ? "expanded" : "collapsed";
    assert(!/<a[\s>]/.test(html) && !/href=/.test(html), `${label} card renders no links`);
    assert(
      !html.includes("/recipe/") && !html.includes("/cook/"),
      `${label} card has no /recipe or /cook path`,
    );
    assert(html.includes(suggestion.title), `${label} card shows the title`);
    assert(html.includes(suggestion.match_label), `${label} card shows the classifier label`);
    assert(/Mock suggestion/.test(html), `${label} card shows the temporary notice`);
    assert(
      !/Cook now|Add to plan|Favourite/i.test(html),
      `${label} card offers no Cook / Planner / favourite action`,
    );
  }
  const expandedHtml = renderToStaticMarkup(
    createElement(RecipeSuggestionCard, { suggestion, defaultExpanded: true }),
  );
  assert(
    suggestion.matched_user_ingredients.every((n) => expandedHtml.includes(n)),
    "expanded card shows matched ingredients inline",
  );
  const src = readFileSync(
    join(root, "src/components/home/recipe-suggestion-card.tsx"),
    "utf8",
  );
  assert(
    !/from "next\/link"|from "next\/navigation"|router|window\.location/.test(src),
    "card source imports no Link / router and touches no location",
  );
  assert(
    !/favourites-storage|planner-storage|cook-session-storage|cooking-history-storage/.test(src),
    "card source imports no storage writers",
  );
  assert(!/claimed_match_tier/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "card never renders claimed_match_tier");
}

console.log(`\n${passed} passed${process.exitCode ? " — FAILURES above" : ""}`);
