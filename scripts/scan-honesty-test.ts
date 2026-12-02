/**
 * Scan must not fabricate ingredients or claim a successful mock scan.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/scan-honesty-test.ts
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { searchCuratedRecipesForHome } from "../src/lib/home-curated-search";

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

const homePath = resolve(
  process.cwd(),
  "src/components/home/home-screen.tsx",
);
const source = readFileSync(homePath, "utf8");

console.log("\n1. No fabricated Scan results in Home");
{
  assert(
    !/setQuery\(\s*["']tomato["']\s*\)/.test(source),
    "does not setQuery(\"tomato\") from Scan",
  );
  assert(
    !/Scan mock/i.test(source),
    "no “Scan mock” success toast copy",
  );
  assert(
    !/Use mock scan/i.test(source),
    "no “Use mock scan” action",
  );
  assert(
    !/sample tomato find/i.test(source),
    "no sample tomato find copy",
  );
  assert(
    !/spotted tomatoes/i.test(source),
    "no spotted tomatoes success message",
  );
  assert(
    !/getUserMedia|mediaDevices|webkitGetUserMedia/i.test(source),
    "does not request camera permissions",
  );
  assert(
    /isn't available yet|isn&apos;t available yet|Coming soon/i.test(source),
    "presents honest unavailable / coming-soon state",
  );
  assert(
    /closeScan|Closing Scan must not alter/i.test(source),
    "close path documented not to alter query",
  );
}

console.log("\n2. Manual ingredient search still works");
{
  const garlic = searchCuratedRecipesForHome("garlic");
  assert(garlic.length > 0, "typing garlic still returns curated matches");
  const chickpea = searchCuratedRecipesForHome("chickpea");
  assert(
    chickpea.some((h) => h.recipe.id === "chickpea-spinach-curry"),
    "chickpea search still finds curry",
  );
}

console.log(`\nscan-honesty-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
