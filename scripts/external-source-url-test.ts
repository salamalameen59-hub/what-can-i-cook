/**
 * External source URL validation + mock fixture honesty.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/external-source-url-test.ts
 */

import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import { searchExternalRecipes } from "../src/lib/external-discovery";
import { isExternalRecipeId } from "../src/lib/external-recipe-types";
import {
  canOpenExternalSourceUrl,
  resolveOpenableExternalSourceUrl,
} from "../src/lib/external-source-url";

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

console.log("\n1. Mock fixtures — no example.com / not openable");
{
  for (const r of MOCK_EXTERNAL_RECIPES) {
    assert(isExternalRecipeId(r.id), `${r.id} is external`);
    assert(r.provider === "mock", `${r.id} provider mock`);
    assert(
      r.publisher.url == null || r.publisher.url === "",
      `${r.id} has no fabricated publisher url`,
    );
    assert(
      !String(r.publisher.url ?? "").includes("example.com"),
      `${r.id} url not example.com`,
    );
    assert(
      !canOpenExternalSourceUrl(r.publisher.url),
      `${r.id} cannot open fabricated/missing source`,
    );
    assert(
      r.publisher.name.trim() === "",
      `${r.id} does not invent a publisher name`,
    );
  }
  const garlic = searchExternalRecipes("garlic");
  assert(garlic.length > 0, "garlic search still returns mocks");
  assert(
    garlic.every((r) => !canOpenExternalSourceUrl(r.publisher.url)),
    "search hits cannot open fabricated sources",
  );
}

console.log("\n2. Valid genuine https URLs remain openable");
{
  const genuine = "https://www.allrecipes.com/recipe/12345/some-dish/";
  assert(
    resolveOpenableExternalSourceUrl(genuine) === genuine ||
      resolveOpenableExternalSourceUrl(genuine)?.startsWith("https://"),
    "allrecipes-style url opens",
  );
  assert(canOpenExternalSourceUrl(genuine), "canOpen genuine");
  const wiki =
    "https://en.wikibooks.org/wiki/Cookbook:Garlic_Butter_Shrimp";
  assert(canOpenExternalSourceUrl(wiki), "wikibooks url opens");
}

console.log("\n3. Invalid / placeholder URLs blocked");
{
  const blocked = [
    null,
    "",
    "   ",
    "http://insecure.example/recipe",
    "https://example.com/recipes/garlic",
    "https://www.example.com/x",
    "https://sub.example.org/y",
    "javascript:alert(1)",
    "ftp://files.example.com/a",
    "not-a-url",
    "https://localhost/recipe",
    "https://user:pass@recipes.site/x",
  ];
  for (const raw of blocked) {
    assert(
      resolveOpenableExternalSourceUrl(raw) === null,
      `blocked: ${String(raw)}`,
    );
  }
}

console.log(`\nexternal-source-url-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
