/**
 * Kitchen → POST /api/suggest-recipes wiring (Milestone 3).
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/kitchen-suggestions-test.ts
 *
 * Drives the browser client against the real route handler through a fetch
 * stub, checks soft failures, renders the Kitchen panel and card with
 * react-dom/server, and checks the Kitchen source keeps curated flows and
 * adds no navigation or storage writes for suggestions. Not a browser test.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { POST } from "../src/app/api/suggest-recipes/route";
import { RecipeSuggestionCard } from "../src/components/home/recipe-suggestion-card";
import { KitchenSuggestionsPanel } from "../src/components/kitchen/kitchen-suggestions-panel";
import { resetInMemoryRateLimitForTests } from "../src/lib/external-discovery-validate";
import {
  SUGGESTION_UNAVAILABLE_MESSAGE,
  applyRecipeSuggestionResult,
  checkSuggestionInput,
  fetchRecipeSuggestions,
  pantrySuggestionInput,
  parseSuggestionInput,
  toDisplaySuggestion,
  type RecipeSuggestionStatus,
} from "../src/lib/recipe-suggestion-client";
import { suggestMockRecipes } from "../src/lib/recipe-suggestion-mock-provider";
import {
  MATCH_TIER_LABELS,
  SUGGESTION_NOTICE,
  type DisplayRecipeSuggestion,
} from "../src/lib/recipe-suggestion-types";

const root = process.cwd();
let passed = 0;
let failed = 0;

function assert(cond: unknown, name: string, detail = "") {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

type FetchCall = { url: string; init?: RequestInit };
const calls: FetchCall[] = [];
const realFetch = globalThis.fetch;

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  calls.length = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push({ url, init });
    return impl(url, init);
  }) as typeof fetch;
}

/** Route the client's relative URL to the real handler. */
function routeToHandler() {
  stubFetch(async (url, init) => {
    const req = new Request(new URL(url, "http://localhost"), {
      method: init?.method,
      headers: init?.headers,
      body: init?.body as BodyInit | undefined,
      signal: init?.signal ?? undefined,
    });
    return POST(req);
  });
}

function render(status: RecipeSuggestionStatus, input = "eggs, plantain") {
  return renderToStaticMarkup(
    createElement(KitchenSuggestionsPanel, {
      status,
      input,
      onInputChange: () => {},
      onSubmit: () => {},
      onUsePantry: () => {},
      onRetry: () => {},
    }),
  );
}

function stripComments(src: string) {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

async function main() {
  console.log("\n1. Input parsing and pantry prefill");
  {
    assert(
      JSON.stringify(parseSuggestionInput("Eggs, ripe plantain;\n onion ,eggs,, ")) ===
        JSON.stringify(["Eggs", "ripe plantain", "onion"]),
      "splits on comma/semicolon/newline, keeps multi-word names, dedupes",
    );
    assert(parseSuggestionInput("  , ;\n").length === 0, "blank input parses to nothing");
    const pantry = Array.from({ length: 15 }, (_, i) => ({ name: `item ${i}` }));
    const prefill = parseSuggestionInput(pantrySuggestionInput(pantry));
    assert(prefill.length === 12, "pantry prefill caps at 12", String(prefill.length));
    assert(prefill[0] === "item 0", "pantry prefill keeps pantry order");
    assert(pantrySuggestionInput([]) === "", "empty pantry prefills nothing");
    const empty = checkSuggestionInput([]);
    assert(!empty.ok && /at least one/i.test(empty.error), "empty list is rejected client-side");
    const many = checkSuggestionInput(prefill.concat(["x1"]));
    assert(!many.ok && /at most 12/i.test(many.error), "13 entries are rejected client-side");
  }

  console.log("\n2. Client → real route handler");
  {
    resetInMemoryRateLimitForTests();
    routeToHandler();
    const res = await fetchRecipeSuggestions(["Eggs", "plantain", "onion", "pepper"]);
    assert(calls.length === 1, "one request sent");
    assert(calls[0]?.url === "/api/suggest-recipes", "posts to /api/suggest-recipes");
    assert(calls[0]?.init?.method === "POST", "uses POST");
    assert(
      new Headers(calls[0]?.init?.headers).get("content-type") === "application/json",
      "sends JSON content type",
    );
    assert(
      calls[0]?.init?.body === JSON.stringify({ ingredients: ["Eggs", "plantain", "onion", "pepper"] }),
      "sends an ingredients array (multi-word names stay whole)",
    );
    assert(res.ok, "succeeds");
    if (res.ok) {
      const direct = suggestMockRecipes(["eggs", "plantain", "onion", "pepper"]);
      assert(res.notice === SUGGESTION_NOTICE, "returns the temporary notice");
      assert(res.ingredients.join(",") === "eggs,plantain,onion,pepper", "returns sanitised ingredients");
      assert(res.suggestions.length === direct.length, "keeps every suggestion");
      assert(
        res.suggestions.every((s, i) => s.id === direct[i].id && s.match_tier === direct[i].match_tier),
        "tiers and order equal the classifier's",
      );
      assert(
        res.suggestions.every((s) => s.match_label === MATCH_TIER_LABELS[s.match_tier]),
        "labels are the classifier labels",
      );
      assert(
        res.suggestions.every((s) => !("claimed_match_tier" in s) && !("claim_overridden" in s)),
        "claimed tier is stripped before the UI sees it",
      );
      const beans = res.suggestions.find((s) => s.id.endsWith("plantain-egg-scramble-beans"));
      assert(
        beans?.match_label === "Needs Extra Items" &&
          direct.find((d) => d.id === beans.id)?.claimed_match_tier === "exact_match",
        "dishonest Exact claim surfaces as Needs Extra Items",
      );
      const tiers = new Set(res.suggestions.map((s) => s.match_tier));
      assert(
        tiers.has("exact_match") && tiers.has("close_match") && tiers.has("needs_extra_items"),
        "all three labels appear for the reference pantry",
      );
    }
  }

  console.log("\n3. Validation and soft failures");
  {
    routeToHandler();
    const blank = await fetchRecipeSuggestions([]);
    assert(!blank.ok && blank.status === 400 && calls.length === 0, "empty input never hits the network");

    resetInMemoryRateLimitForTests();
    const junk = await fetchRecipeSuggestions(["!!", "?"]);
    assert(
      !junk.ok && junk.status === 400 && junk.error === "Provide at least one valid ingredient.",
      "server 400 message is passed through",
      JSON.stringify(junk),
    );
    assert(
      applyRecipeSuggestionResult({ kind: "loading" }, junk).kind === "invalid",
      "400 maps to the inline invalid state",
    );

    stubFetch(async () =>
      Response.json({ ok: false, error: "Too many requests. Try again shortly." }, { status: 429 }),
    );
    const limited = await fetchRecipeSuggestions(["eggs"]);
    assert(!limited.ok && limited.status === 429 && /Too many/.test(limited.error), "429 message kept");
    assert(applyRecipeSuggestionResult({ kind: "loading" }, limited).kind === "error", "429 maps to error");

    stubFetch(async () => Response.json({ ok: false, error: "stack trace: secret" }, { status: 500 }));
    const crashed = await fetchRecipeSuggestions(["eggs"]);
    assert(!crashed.ok && crashed.error === SUGGESTION_UNAVAILABLE_MESSAGE, "5xx detail is hidden");

    stubFetch(async () => new Response("<html>oops</html>", { status: 502 }));
    const html = await fetchRecipeSuggestions(["eggs"]);
    assert(!html.ok && html.error === SUGGESTION_UNAVAILABLE_MESSAGE, "non-JSON body is a soft failure");

    stubFetch(async () => Response.json({ ok: true, suggestions: "nope" }));
    const shape = await fetchRecipeSuggestions(["eggs"]);
    assert(!shape.ok, "unexpected shape is a soft failure");

    stubFetch(async () =>
      Response.json({ ok: true, temporary: true, curated: true, suggestions: [] }),
    );
    assert(!(await fetchRecipeSuggestions(["eggs"])).ok, "a curated:true body is rejected");

    stubFetch(async () => {
      throw new TypeError("network down");
    });
    const offline = await fetchRecipeSuggestions(["eggs"]);
    assert(!offline.ok && offline.error === SUGGESTION_UNAVAILABLE_MESSAGE, "network error is a soft failure");

    stubFetch(async () => {
      throw new DOMException("aborted", "AbortError");
    });
    const aborted = await fetchRecipeSuggestions(["eggs"]);
    assert(!aborted.ok && aborted.error === "aborted", "abort is reported as aborted");
    const prev: RecipeSuggestionStatus = { kind: "loading" };
    assert(applyRecipeSuggestionResult(prev, aborted) === prev, "abort keeps the previous status");
  }

  console.log("\n4. Untrusted suggestions are filtered");
  {
    const [good] = suggestMockRecipes(["eggs", "plantain", "onion", "pepper"]);
    assert(toDisplaySuggestion(good) !== null, "valid suggestion kept");
    assert(toDisplaySuggestion({ ...good, id: "jollof-rice" }) === null, "curated id dropped");
    assert(toDisplaySuggestion({ ...good, id: "ext:mock:x" }) === null, "ext: id dropped");
    assert(
      toDisplaySuggestion({ ...good, match_label: "Exact Match", match_tier: "needs_extra_items" }) === null,
      "label that disagrees with tier is dropped",
    );
    assert(toDisplaySuggestion({ ...good, match_tier: "perfect" }) === null, "unknown tier dropped");
    assert(
      toDisplaySuggestion({ ...good, extra_ingredients_needed: [{ name: "x", importance: "maybe" }] }) === null,
      "bad importance dropped",
    );
    stubFetch(async () =>
      Response.json({
        ok: true,
        temporary: true,
        curated: false,
        notice: SUGGESTION_NOTICE,
        ingredients: ["eggs"],
        suggestions: [good, { ...good, id: "jollof-rice" }, null],
      }),
    );
    const res = await fetchRecipeSuggestions(["eggs"]);
    assert(res.ok && res.suggestions.length === 1, "only the suggest: item survives");
  }

  console.log("\n5. Card: labels, breakdown, missing explanation, no actions");
  {
    const all = suggestMockRecipes(["eggs", "plantain", "onion", "pepper"])
      .map(toDisplaySuggestion)
      .filter((s): s is DisplayRecipeSuggestion => s !== null);
    const exact = all.find((s) => s.match_tier === "exact_match")!;
    const close = all.find((s) => s.match_tier === "close_match")!;
    const beans = all.find((s) => s.id.endsWith("plantain-egg-scramble-beans"))!;

    const exactHtml = renderToStaticMarkup(createElement(RecipeSuggestionCard, { suggestion: exact }));
    assert(exactHtml.includes("Exact Match"), "Exact label shown");
    assert(/Uses only your ingredients plus basics/.test(exactHtml), "exact explains nothing is missing");

    const closeHtml = renderToStaticMarkup(createElement(RecipeSuggestionCard, { suggestion: close }));
    assert(closeHtml.includes("Close Match"), "Close label shown");
    assert(/Missing 1 major ingredient: tomato/.test(closeHtml), "close names its one missing major", closeHtml);

    const beansHtml = renderToStaticMarkup(
      createElement(RecipeSuggestionCard, { suggestion: beans, defaultExpanded: true }),
    );
    assert(beansHtml.includes("Needs Extra Items"), "Needs Extra label shown");
    assert(/Missing 1 major ingredient: beans/.test(beansHtml), "missing major named on the card");
    for (const heading of ["You have", "Assumed basics", "Still need", "Why these are missing"]) {
      assert(beansHtml.includes(heading), `expanded card shows "${heading}"`);
    }
    assert(/beans: not in your ingredients/.test(beansHtml), "explains why beans are missing");
    assert(!/Exact Match/.test(beansHtml), "overridden claim never shown as Exact");

    for (const [name, html] of [["exact", exactHtml], ["close", closeHtml], ["needs-extra", beansHtml]]) {
      assert(!/href=|<a[\s>]/.test(html), `${name} card has no links`);
      assert(!/\/recipe\/|\/cook\//.test(html), `${name} card has no /recipe or /cook path`);
      assert(!/Cook now|Start cooking|Add to plan|Planner|Favourite|Save recipe/i.test(html), `${name} card has no Cook/Planner/favourite action`);
      assert(html.includes(SUGGESTION_NOTICE), `${name} card shows the mock notice`);
    }
  }

  console.log("\n6. Panel states");
  {
    const idle = render({ kind: "idle" });
    assert(/data-suggest-phase="idle"/.test(idle), "idle phase marked");
    assert(idle.includes(SUGGESTION_NOTICE), "notice visible before any request");
    assert(/Get temporary ideas/.test(idle) && /Use my pantry/.test(idle), "submit + pantry buttons");
    assert(!/role="alert"/.test(idle) && !/<article/.test(idle), "idle shows no error or cards");

    const loading = render({ kind: "loading" });
    assert(/aria-busy="true"/.test(loading) && /role="status"/.test(loading), "loading is announced");
    assert(/Checking…/.test(loading) && /disabled=""/.test(loading), "submit disabled while loading");

    const invalid = render({ kind: "invalid", message: "Add at least one ingredient to get ideas." }, "");
    assert(/aria-invalid="true"/.test(invalid), "invalid marks the field");
    assert(/role="alert"[^>]*>Add at least one ingredient/.test(invalid), "inline validation message");

    const err = render({ kind: "error", message: SUGGESTION_UNAVAILABLE_MESSAGE });
    assert(/curated meal suggestions above still work/.test(err), "error reassures curated still works");
    assert(/Try again/.test(err), "error offers retry");

    const empty = render({ kind: "success", notice: SUGGESTION_NOTICE, ingredients: ["rice"], suggestions: [] });
    assert(/No temporary ideas for these ingredients/.test(empty), "empty result explained");
    assert(/Checked against: rice/.test(empty), "shows the ingredients actually checked");

    const results = suggestMockRecipes(["eggs", "plantain"]).map(toDisplaySuggestion) as DisplayRecipeSuggestion[];
    const ok = render({ kind: "success", notice: SUGGESTION_NOTICE, ingredients: ["eggs", "plantain"], suggestions: results });
    assert((ok.match(/<article/g) ?? []).length === results.length, "one card per suggestion");
    assert(!/href=|<a[\s>]/.test(ok), "panel renders no links");
    assert(!/claimed|claim_overridden/i.test(ok), "panel never renders claim fields");
  }

  console.log("\n7. Kitchen source: curated flows kept, no suggestion nav or writes");
  {
    const kitchen = stripComments(readFileSync(join(root, "src/components/kitchen/kitchen-screen.tsx"), "utf8"));
    const panel = stripComments(readFileSync(join(root, "src/components/kitchen/kitchen-suggestions-panel.tsx"), "utf8"));
    const client = stripComments(readFileSync(join(root, "src/lib/recipe-suggestion-client.ts"), "utf8"));
    assert(/<KitchenSuggestionsPanel/.test(kitchen), "Kitchen renders the suggestions panel");
    assert(/kitchenMealSuggestions\(/.test(kitchen) && /<RecipeCard/.test(kitchen), "curated meal suggestions still rendered");
    assert(/openRecipe\(recipe\.id\)/.test(kitchen) && /recipeDetailHref\(id\)/.test(kitchen), "curated cards still open via recipeDetailHref");
    assert(
      kitchen.indexOf('id="suggestions"') < kitchen.indexOf("<KitchenSuggestionsPanel"),
      "temporary panel sits below curated suggestions",
    );
    assert(!/fetch\(/.test(kitchen), "Kitchen calls the API only through the client helper");
    for (const [name, src] of [["panel", panel], ["client", client]]) {
      assert(!/from "next\/link"|from "next\/navigation"|router|window\.location/.test(src), `${name} has no navigation`);
      assert(
        !/favourites-storage|planner-storage|cook-session-storage|cooking-history-storage|kitchen-storage|localStorage|sessionStorage/.test(src),
        `${name} touches no storage`,
      );
      assert(!/claimed_match_tier/.test(src), `${name} never reads claimed_match_tier`);
      assert(!/gemini|process\.env/i.test(src), `${name} has no Gemini or env access`);
    }
  }

  globalThis.fetch = realFetch;
  console.log(`\nkitchen-suggestions-test: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
