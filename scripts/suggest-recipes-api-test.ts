/**
 * Mock recipe-suggestion API tests (`POST /api/suggest-recipes`).
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/suggest-recipes-api-test.ts
 */

import { readFileSync } from "node:fs";
import * as route from "../src/app/api/suggest-recipes/route";
import { exploreCatalog } from "../src/data/mock-explore";
import { getRecipeDetail, isRecipeAvailable } from "../src/data/mock-recipe-details";
import {
  FIXTURE_PANTRY,
  FIXTURE_PANTRY_VARIANTS,
  MOCK_SUGGESTION_CANDIDATES,
} from "../src/data/mock-recipe-suggestions";
import { mockRecipes } from "../src/data/mock-recipes";
import {
  MAX_INGREDIENTS,
  MAX_RESULTS,
  RATE_LIMIT_MAX_REQUESTS,
  resetInMemoryRateLimitForTests,
} from "../src/lib/external-discovery-validate";
import { isExternalRecipeId } from "../src/lib/external-recipe-types";
import { findRecipeById } from "../src/lib/recipe-catalog";
import { classifyRecipeSuggestion } from "../src/lib/recipe-suggestion-classifier";
import {
  mockSuggestionId,
  suggestMockRecipes,
} from "../src/lib/recipe-suggestion-mock-provider";
import {
  isRecipeSuggestionId,
  MATCH_TIER_LABELS,
  SUGGESTION_NOTICE,
  type SuggestRecipesSuccessBody,
  type TemporaryRecipeSuggestion,
} from "../src/lib/recipe-suggestion-types";

const { POST } = route;

let passed = 0;
let failed = 0;

function assert(cond: boolean, name: string, detail = "") {
  if (cond) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const URL_ = "http://localhost/api/suggest-recipes";

function post(body: unknown, contentType = "application/json"): Promise<Response> {
  resetInMemoryRateLimitForTests();
  return POST(
    new Request(URL_, {
      method: "POST",
      headers: { "content-type": contentType },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function expectError(
  body: unknown,
  status: number,
  name: string,
  contentType?: string,
) {
  const res = await post(body, contentType);
  const json = (await res.json()) as { ok: boolean; error?: unknown };
  assert(
    res.status === status &&
      json.ok === false &&
      typeof json.error === "string" &&
      json.error.length > 0,
    `${name} → ${status} with error message`,
    `got ${res.status} ${JSON.stringify(json)}`,
  );
}

async function suggest(ingredients: unknown): Promise<SuggestRecipesSuccessBody> {
  const res = await post({ ingredients });
  assert(res.status === 200, `POST ${JSON.stringify(ingredients)} → 200`, `got ${res.status}`);
  return (await res.json()) as SuggestRecipesSuccessBody;
}

function byId(body: SuggestRecipesSuccessBody, slug: string): TemporaryRecipeSuggestion {
  const s = body.suggestions.find((x) => x.id === mockSuggestionId(slug));
  if (!s) throw new Error(`missing suggestion ${slug}`);
  return s;
}

const majors = (s: TemporaryRecipeSuggestion) =>
  s.extra_ingredients_needed.filter((e) => e.importance === "major").map((e) => e.name);

async function main() {
  console.log("\n1. Validation");
  {
    await expectError({}, 400, "missing ingredients");
    await expectError({ ingredients: null }, 400, "null ingredients");
    await expectError({ ingredients: [] }, 400, "empty array");
    await expectError({ ingredients: "" }, 400, "empty string");
    await expectError({ ingredients: "   " }, 400, "whitespace string");
    await expectError({ ingredients: ["", " ", "x"] }, 400, "only blank / too-short tokens");
    await expectError({ ingredients: [1, 2] }, 400, "non-string items");
    await expectError({ ingredients: { egg: true } }, 400, "object ingredients");
    await expectError({ ingredients: ["<script>", "$$$"] }, 400, "only junk tokens");
    await expectError({ ingredients: ["a".repeat(80)] }, 400, "overlong token only");
    await expectError(
      { ingredients: Array.from({ length: MAX_INGREDIENTS + 1 }, (_, i) => `ing${i}`) },
      400,
      "too many ingredients",
    );
    await expectError("{not-json", 400, "malformed JSON");
    await expectError(["egg"], 400, "array body");
    await expectError("null", 400, "null body");
    await expectError(JSON.stringify({ ingredients: ["egg"] }), 415, "wrong content-type", "text/plain");
    assert(!("GET" in route), "no GET handler exported (POST only)");

    const ok = await suggest(["  EGG ", "egg", "Plantain", "<bad>", "onion"]);
    assert(
      JSON.stringify(ok.ingredients) === JSON.stringify(["egg", "plantain", "onion"]),
      "sanitises: lowercases, trims, dedupes, drops junk",
      JSON.stringify(ok.ingredients),
    );
    const str = await suggest("egg, plantain, onion, pepper");
    assert(
      JSON.stringify(str.ingredients) === JSON.stringify(FIXTURE_PANTRY),
      "comma-separated string accepted",
      JSON.stringify(str.ingredients),
    );
  }

  console.log("\n2. Response marks mock / temporary / not curated");
  {
    const body = await suggest(FIXTURE_PANTRY);
    assert(body.ok === true, "ok true");
    assert(body.provider === "mock" && body.mock === true, "top-level provider mock");
    assert(body.temporary === true && body.curated === false && body.persisted === false, "top-level temporary, not curated, not persisted");
    assert(body.notice === SUGGESTION_NOTICE && /mock/i.test(body.notice) && /temporary/i.test(body.notice) && /not saved/i.test(body.notice), "notice says mock / temporary / not saved");
    assert(body.suggestions.length === Math.min(MOCK_SUGGESTION_CANDIDATES.length, MAX_RESULTS), "returns all mock candidates (≤ MAX_RESULTS)");
    for (const s of body.suggestions) {
      assert(
        s.mock === true && s.temporary === true && s.curated === false && s.provider === "mock",
        `${s.id} flagged mock / temporary / not curated`,
      );
      assert(isRecipeSuggestionId(s.id) && s.id.startsWith("suggest:mock:"), `${s.id} uses suggest:mock: namespace`);
      assert(!isExternalRecipeId(s.id), `${s.id} is not an ext: id`);
      assert(findRecipeById(s.id) === null && getRecipeDetail(s.id) === null && !isRecipeAvailable(s.id), `${s.id} not in curated catalogue / not cookable`);
      assert(!mockRecipes.some((r) => r.id === s.id) && !exploreCatalog.some((r) => r.id === s.id), `${s.id} not in mock recipes / explore`);
      assert(s.match_label === MATCH_TIER_LABELS[s.match_tier], `${s.id} label matches tier`);
      assert(Array.isArray(s.matched_user_ingredients) && Array.isArray(s.assumed_pantry_basics) && Array.isArray(s.extra_ingredients_needed) && Array.isArray(s.corrections), `${s.id} has ingredient breakdown + corrections`);
    }
    const ids = body.suggestions.map((s) => s.id);
    assert(new Set(ids).size === ids.length, "ids unique");
    const text = JSON.stringify(body);
    assert(!/api[_-]?key|gemini|secret|password|token/i.test(text), "no credentials or provider secrets on the wire");
  }

  console.log("\n3. Classifier is the only source of tier and buckets");
  {
    const body = await suggest(FIXTURE_PANTRY);
    for (const { slug, claim } of MOCK_SUGGESTION_CANDIDATES) {
      const s = byId(body, slug);
      const direct = classifyRecipeSuggestion(claim, FIXTURE_PANTRY);
      assert(
        s.match_tier === direct.match_tier &&
          JSON.stringify(s.matched_user_ingredients) === JSON.stringify(direct.matched_user_ingredients) &&
          JSON.stringify(s.assumed_pantry_basics) === JSON.stringify(direct.assumed_pantry_basics) &&
          JSON.stringify(s.extra_ingredients_needed) === JSON.stringify(direct.extra_ingredients_needed) &&
          JSON.stringify(s.corrections) === JSON.stringify(direct.corrections),
        `${slug} matches classifyRecipeSuggestion output exactly`,
      );
      assert(
        s.claim_overridden === (claim.claimed_match_tier != null && claim.claimed_match_tier !== direct.match_tier),
        `${slug} claim_overridden flag is accurate`,
      );
    }
  }

  console.log("\n4. Dishonest claims are overridden");
  {
    const body = await suggest(FIXTURE_PANTRY);

    const beans = byId(body, "plantain-egg-scramble-beans");
    assert(beans.claimed_match_tier === "exact_match", "beans: claimed Exact");
    assert(beans.match_tier === "needs_extra_items" && beans.match_label === "Needs Extra Items", "beans: missing key ingredient → Needs Extra Items", beans.match_tier);
    assert(beans.claim_overridden, "beans: claim_overridden");
    assert(!beans.matched_user_ingredients.includes("beans") && majors(beans).includes("beans"), "beans moved out of user bucket to major extra");
    assert(beans.corrections.some((c) => c.name === "beans" && c.reason === "not_in_user_ingredients"), "beans correction logged");

    const tomato = byId(body, "egg-plantain-tomato-scramble");
    assert(tomato.claimed_match_tier === "exact_match", "tomato: claimed Exact");
    assert(tomato.match_tier === "close_match", "tomato: one missing major → Close Match, not Exact", tomato.match_tier);
    assert(tomato.claim_overridden && majors(tomato).includes("tomatoes"), "tomato: overridden; tomatoes a major extra");

    const pottage = byId(body, "plantain-pottage");
    assert(pottage.claimed_match_tier === "close_match", "pottage: claimed Close");
    assert(pottage.match_tier === "needs_extra_items", "pottage: two missing majors → Needs Extra Items", pottage.match_tier);
    assert(pottage.claim_overridden && majors(pottage).length >= 2, "pottage: overridden; ≥2 major extras");

    const garnishTrick = byId(body, "plantain-egg-bowl");
    assert(garnishTrick.match_tier === "needs_extra_items" && majors(garnishTrick).includes("black-eyed beans"), "key protein claimed as garnish → major → Needs Extra Items");

    for (const s of body.suggestions) {
      if (s.match_tier === "exact_match") {
        assert(majors(s).length === 0, `${s.id}: Exact never has a major extra`);
      }
    }
  }

  console.log("\n5. Exact and optional-garnish cases");
  {
    const body = await suggest(FIXTURE_PANTRY);
    const exact = byId(body, "plantain-egg-frittata");
    assert(exact.match_tier === "exact_match" && exact.match_label === "Exact Match", "genuine Exact stays Exact");
    assert(!exact.claim_overridden && exact.extra_ingredients_needed.length === 0, "genuine Exact: no extras, not overridden");
    assert(exact.matched_user_ingredients.length === 4, "genuine Exact: all four pantry items matched");

    const garnish = byId(body, "egg-plantain-hash");
    assert(garnish.match_tier === "exact_match", "missing optional garnish still Exact");
    assert(
      garnish.extra_ingredients_needed.length === 1 &&
        garnish.extra_ingredients_needed[0]!.name === "parsley" &&
        garnish.extra_ingredients_needed[0]!.importance === "optional_garnish",
      "parsley kept as optional garnish extra",
    );

    assert(body.suggestions[0]!.match_tier === "exact_match", "ordered best tier first");
    const tiers = body.suggestions.map((s) => s.match_tier);
    const rank = { exact_match: 0, close_match: 1, needs_extra_items: 2 } as const;
    assert(tiers.every((t, i) => i === 0 || rank[tiers[i - 1]!] <= rank[t]), "tiers non-decreasing");

    const variants = await suggest(FIXTURE_PANTRY_VARIANTS);
    assert(byId(variants, "plantain-egg-frittata").match_tier === "exact_match", "variant spellings (Eggs, Ripe plantain, …) still Exact");
  }

  console.log("\n6. Classification depends on the submitted pantry");
  {
    const rice = await suggest(["rice"]);
    assert(rice.suggestions.every((s) => s.match_tier === "needs_extra_items"), "unrelated pantry → every candidate Needs Extra Items");
    assert(byId(rice, "plantain-egg-frittata").claim_overridden, "frittata's Exact claim overridden for a rice-only pantry");

    const withBeans = await suggest([...FIXTURE_PANTRY, "beans"]);
    assert(byId(withBeans, "plantain-egg-scramble-beans").match_tier === "exact_match", "control: beans scramble Exact once user submits beans");

    const withTomato = await suggest([...FIXTURE_PANTRY, "tomato"]);
    assert(byId(withTomato, "egg-plantain-tomato-scramble").match_tier === "exact_match", "control: tomato scramble Exact once user submits tomato");
  }

  console.log("\n7. Deterministic, temporary, no side effects");
  {
    const catalogBefore = mockRecipes.length;
    const exploreBefore = exploreCatalog.length;
    const a = await suggest(FIXTURE_PANTRY);
    const b = await suggest(FIXTURE_PANTRY);
    assert(JSON.stringify(a) === JSON.stringify(b), "identical requests → identical responses");
    assert(mockRecipes.length === catalogBefore && exploreCatalog.length === exploreBefore, "catalogue / explore unchanged after requests");
    assert(
      JSON.stringify(suggestMockRecipes(FIXTURE_PANTRY)) === JSON.stringify(suggestMockRecipes(FIXTURE_PANTRY)),
      "provider deterministic",
    );
    const sources = [
      "src/app/api/suggest-recipes/route.ts",
      "src/lib/recipe-suggestion-mock-provider.ts",
    ].map((p) => readFileSync(p, "utf8"));
    const imports = sources.flatMap((src) => src.split("\n").filter((l) => /^\s*(import|export) .* from /.test(l) || /^\s*} from /.test(l)));
    assert(
      imports.length > 0 &&
        imports.every((l) => !/storage|planner|favourite|cook-session|recipe-catalog|mock-recipes"/i.test(l)) &&
        sources.every((src) => !/\bfetch\(|process\.env|localStorage/.test(src)),
      "route + provider import no storage, Planner, favourites, Cook, network, or env",
    );

    const res = await post({ ingredients: FIXTURE_PANTRY });
    assert(res.headers.get("cache-control") === "no-store", "Cache-Control: no-store");
  }

  console.log("\n8. Rate limit (process-local, own bucket)");
  {
    resetInMemoryRateLimitForTests();
    let last: Response | null = null;
    for (let i = 0; i <= RATE_LIMIT_MAX_REQUESTS; i++) {
      last = await POST(
        new Request(URL_, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
          body: JSON.stringify({ ingredients: ["egg"] }),
        }),
      );
    }
    assert(last!.status === 429 && last!.headers.get("retry-after") != null, "over limit → 429 with Retry-After");
    resetInMemoryRateLimitForTests();
  }

  console.log(`\nsuggest-recipes-api-test: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
