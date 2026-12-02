/**
 * External discovery loading / empty / error status helpers.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/external-discovery-status-test.ts
 */

import { MOCK_EXTERNAL_RECIPES } from "../src/data/mock-external-recipes";
import { catalogSearchMatches } from "../src/lib/ingredient-matching";
import { listDiscoverableCatalogRecipes } from "../src/lib/recipe-catalog";
import {
  applyExternalDiscoveryResult,
  externalDiscoveryUiPhase,
  externalRecipesFromStatus,
  type ExternalDiscoveryStatus,
} from "../src/lib/external-discovery-status";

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

const sample = MOCK_EXTERNAL_RECIPES[0]!;

console.log("\n1. Loading phase");
{
  const status: ExternalDiscoveryStatus = { kind: "loading" };
  assert(externalDiscoveryUiPhase(status) === "loading", "phase loading");
  assert(
    externalRecipesFromStatus(status).length === 0,
    "no recipes while loading",
  );
}

console.log("\n2. Successful results replace loading");
{
  const after = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: true, provider: "mock", recipes: [sample] },
  );
  assert(after.kind === "success", "success kind");
  assert(
    after.kind === "success" && after.recipes.length === 1,
    "recipes attached",
  );
  assert(externalDiscoveryUiPhase(after) === "results", "phase results");
  assert(
    externalRecipesFromStatus(after)[0]?.id === sample.id,
    "result id preserved",
  );
}

console.log("\n3. Successful empty → empty phase (not error)");
{
  const after = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: true, provider: "mock", recipes: [] },
  );
  assert(after.kind === "success", "empty success kind");
  assert(externalDiscoveryUiPhase(after) === "empty", "phase empty");
  assert(
    externalRecipesFromStatus(after).length === 0,
    "no recipes on empty success",
  );
}

console.log("\n4. Failed request → error phase (not empty)");
{
  const after = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: false, error: "External discovery is unavailable.", status: 503 },
  );
  assert(after.kind === "error", "error kind");
  assert(externalDiscoveryUiPhase(after) === "error", "phase error");
  assert(
    after.kind === "error" && /unavailable/i.test(after.message),
    "error message kept",
  );
  assert(
    externalRecipesFromStatus(after).length === 0,
    "error exposes no recipes",
  );
  assert(
    externalDiscoveryUiPhase(after) !== "empty",
    "error is never shown as empty",
  );
}

console.log("\n5. Abort keeps previous status (no flicker to error)");
{
  const prev: ExternalDiscoveryStatus = {
    kind: "success",
    recipes: [sample],
  };
  const after = applyExternalDiscoveryResult(prev, {
    ok: false,
    error: "aborted",
  });
  assert(after.kind === "success", "abort preserves success");
  assert(
    after.kind === "success" && after.recipes[0]?.id === sample.id,
    "abort keeps recipes",
  );

  const loadingPrev: ExternalDiscoveryStatus = { kind: "loading" };
  const afterAbortLoading = applyExternalDiscoveryResult(loadingPrev, {
    ok: false,
    error: "aborted",
  });
  assert(
    afterAbortLoading.kind === "loading",
    "abort while loading stays loading until cleanup",
  );
}

console.log("\n6. Retry path: error → loading → success");
{
  const errored = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: false, error: "Network down" },
  );
  assert(errored.kind === "error", "starts as error");
  // Retry sets loading in the UI effect, then applies a new result:
  const retried = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: true, provider: "mock", recipes: [sample] },
  );
  assert(retried.kind === "success", "retry success");
  assert(externalDiscoveryUiPhase(retried) === "results", "retry → results");
}

console.log("\n7. Curated search independent of external failure");
{
  const curated = listDiscoverableCatalogRecipes().filter((r) =>
    catalogSearchMatches("garlic", {
      title: r.title,
      tags: r.tags,
      ingredients: r.ingredients,
    }),
  );
  assert(curated.length > 0, "curated garlic matches exist");
  const externalFailed = applyExternalDiscoveryResult(
    { kind: "loading" },
    { ok: false, error: "External discovery is unavailable." },
  );
  assert(externalFailed.kind === "error", "external failed");
  assert(
    curated.length > 0 && externalFailed.kind === "error",
    "curated remains usable conceptually beside external error",
  );
}

console.log("\n8. Idle hidden");
{
  assert(externalDiscoveryUiPhase({ kind: "idle" }) === null, "idle → hidden");
}

console.log(
  `\nexternal-discovery-status-test: ${passed} passed, ${failed} failed`,
);
if (failed > 0) process.exit(1);
