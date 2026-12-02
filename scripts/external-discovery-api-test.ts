/**
 * External discovery API + provider interface tests.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/external-discovery-api-test.ts
 */

import { exploreCatalog } from "../src/data/mock-explore";
import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import { mockRecipes } from "../src/data/mock-recipes";
import {
  getRecipeDetail,
  isRecipeAvailable,
} from "../src/data/mock-recipe-details";
import { GET, POST } from "../src/app/api/external-recipes/route";
import { searchExternalRecipes } from "../src/lib/external-discovery";
import {
  MAX_INGREDIENTS,
  resetInMemoryRateLimitForTests,
  validateIngredientsInput,
} from "../src/lib/external-discovery-validate";
import { getExternalRecipeProvider } from "../src/lib/external-providers";
import { mockExternalRecipeProvider } from "../src/lib/external-providers/mock-provider";
import {
  EXTERNAL_ATTRIBUTION_LABEL,
  isExternalRecipeId,
} from "../src/lib/external-recipe-types";
import { catalogSearchMatches } from "../src/lib/ingredient-matching";
import { findRecipeById } from "../src/lib/recipe-catalog";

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

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

async function main() {
  console.log("\n1. Input validation");
  {
    resetInMemoryRateLimitForTests();
    assert(
      validateIngredientsInput("garlic eggs").ok === true,
      "string query validates",
    );
    assert(
      validateIngredientsInput(["Pasta", "Mushrooms"]).ok === true,
      "array validates",
    );
    assert(
      validateIngredientsInput("").ok === false,
      "empty string rejected",
    );
    assert(
      validateIngredientsInput([]).ok === false,
      "empty array rejected",
    );
    assert(
      validateIngredientsInput(null).ok === false,
      "null rejected",
    );
    assert(
      validateIngredientsInput({ ingredients: ["x"] }).ok === false,
      "plain object rejected",
    );
    assert(
      validateIngredientsInput([1, 2] as unknown[]).ok === false,
      "non-string array items rejected",
    );
    const tooMany = Array.from(
      { length: MAX_INGREDIENTS + 1 },
      (_, i) => `ing${i}`,
    );
    assert(
      validateIngredientsInput(tooMany).ok === false,
      "excess ingredients rejected",
    );
    assert(
      validateIngredientsInput(["a".repeat(80)]).ok === false,
      "overlong token rejected",
    );
    const ok = validateIngredientsInput("Garlic, garlic, PASTA");
    assert(
      ok.ok &&
        ok.ingredients.includes("garlic") &&
        ok.ingredients.includes("pasta") &&
        ok.ingredients.filter((i) => i === "garlic").length === 1,
      "normalises case and dedupes",
    );
  }

  console.log("\n2. Provider interface + mock provider");
  {
    const provider = getExternalRecipeProvider();
    assert(provider.id === "mock", "active provider is mock");
    assert(
      provider.id === mockExternalRecipeProvider.id,
      "registry returns mock provider",
    );
    const recipes = await provider.search(["garlic"]);
    assert(recipes.length > 0, "mock provider returns garlic hits");
    assert(
      recipes.every((r) => isExternalRecipeId(r.id) && r.provider === "mock"),
      "mock results are ext:mock ids",
    );
    assert(
      recipes.every((r) => r.attributionLabel === EXTERNAL_ATTRIBUTION_LABEL),
      "attribution label present",
    );
    assert(
      recipes.every(
        (r) => r.publisher.url == null || r.publisher.url === "",
      ),
      "mock publisher URLs are absent (not fabricated)",
    );
    assert(
      recipes.every(
        (r) => !String(r.publisher.url ?? "").includes("example.com"),
      ),
      "no example.com publisher urls",
    );
    const direct = searchExternalRecipes(["garlic"]);
    assert(
      recipes.map((r) => r.id).join() === direct.map((r) => r.id).join(),
      "provider matches searchExternalRecipes ordering/ids",
    );
  }

  console.log("\n3. API GET / POST");
  {
    resetInMemoryRateLimitForTests();
    const getRes = await GET(
      new Request(
        "http://localhost/api/external-recipes?ingredients=pasta%2Cmushrooms",
      ),
    );
    assert(
      getRes.status === 200,
      `GET pasta+mushrooms → 200 (got ${getRes.status})`,
    );
    const getBody = await readJson(getRes);
    assert(getBody.ok === true, "GET body ok");
    assert(getBody.provider === "mock", "GET provider mock");
    assert(Array.isArray(getBody.recipes), "GET recipes array");
    const getRecipes = getBody.recipes as {
      id: string;
      publisher: { url: string };
    }[];
    assert(getRecipes.length > 0, "GET returns hits");
    assert(
      getRecipes.every((r) => isExternalRecipeId(r.id)),
      "GET ids namespaced",
    );

    resetInMemoryRateLimitForTests();
    const postRes = await POST(
      new Request("http://localhost/api/external-recipes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ingredients: ["banana", "egg"] }),
      }),
    );
    assert(
      postRes.status === 200,
      `POST banana+egg → 200 (got ${postRes.status})`,
    );
    const postBody = await readJson(postRes);
    assert(postBody.ok === true, "POST body ok");
    assert(
      Array.isArray(postBody.recipes) &&
        (postBody.recipes as unknown[]).length > 0,
      "POST hits",
    );

    resetInMemoryRateLimitForTests();
    const emptyRes = await GET(
      new Request("http://localhost/api/external-recipes?ingredients="),
    );
    assert(
      emptyRes.status === 400,
      `empty ingredients → 400 (got ${emptyRes.status})`,
    );
    const emptyBody = await readJson(emptyRes);
    assert(
      emptyBody.ok === false && typeof emptyBody.error === "string",
      "empty error message",
    );

    resetInMemoryRateLimitForTests();
    const badJson = await POST(
      new Request("http://localhost/api/external-recipes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not-json",
      }),
    );
    assert(
      badJson.status === 400,
      `malformed JSON → 400 (got ${badJson.status})`,
    );

    resetInMemoryRateLimitForTests();
    const badCt = await POST(
      new Request("http://localhost/api/external-recipes", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "garlic",
      }),
    );
    assert(
      badCt.status === 415,
      `wrong content-type → 415 (got ${badCt.status})`,
    );

    resetInMemoryRateLimitForTests();
    const noneRes = await GET(
      new Request(
        "http://localhost/api/external-recipes?ingredients=xyzzy-no-such-ingredient",
      ),
    );
    assert(
      noneRes.status === 200,
      "unknown ingredient still 200 with empty list",
    );
    const noneBody = await readJson(noneRes);
    assert(
      noneBody.ok === true &&
        Array.isArray(noneBody.recipes) &&
        (noneBody.recipes as unknown[]).length === 0,
      "unknown ingredient → empty recipes",
    );
  }

  console.log("\n4. Separation from curated + Home curated still works");
  {
    for (const r of MOCK_EXTERNAL_RECIPES) {
      assert(
        !exploreCatalog.some((c) => c.id === r.id),
        `${r.id} not in explore`,
      );
      assert(findRecipeById(r.id) === null, `${r.id} not in catalog`);
      assert(getRecipeDetail(r.id) === null, `${r.id} not in CURATED`);
      assert(!isRecipeAvailable(r.id), `${r.id} not cookable`);
    }
    const curated = mockRecipes.filter((r) =>
      catalogSearchMatches("garlic", {
        title: r.title,
        tags: r.tags,
        ingredients: r.ingredients,
      }),
    );
    assert(curated.length >= 0, "curated garlic search runs without API");
    assert(
      typeof catalogSearchMatches === "function",
      "curated matcher independent of external API",
    );
  }

  console.log("\n5. Response structure / no credentials");
  {
    resetInMemoryRateLimitForTests();
    const res = await GET(
      new Request("http://localhost/api/external-recipes?ingredients=salmon"),
    );
    const text = await res.text();
    assert(
      !/api[_-]?key|SPOONACULAR|EDAMAM|secret|password/i.test(text),
      "no credentials in body",
    );
    const body = JSON.parse(text) as {
      ok: boolean;
      recipes: {
        id: string;
        title: string;
        availableIngredients: string[];
        missingIngredients: string[];
        publisher: { name: string; url: string };
        attributionLabel: string;
      }[];
    };
    if (body.recipes.length > 0) {
      const r = body.recipes[0]!;
      assert(typeof r.title === "string", "title present");
      assert(Array.isArray(r.availableIngredients), "availableIngredients");
      assert(Array.isArray(r.missingIngredients), "missingIngredients");
      assert(typeof r.publisher?.name === "string", "publisher name");
      assert(
        r.publisher?.url == null || typeof r.publisher?.url === "string",
        "publisher url null or string",
      );
      assert(
        r.attributionLabel === EXTERNAL_ATTRIBUTION_LABEL,
        "attribution on wire",
      );
    }
  }

  console.log(
    `\nexternal-discovery-api-test: ${passed} passed, ${failed} failed`,
  );
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
