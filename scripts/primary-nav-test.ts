/**
 * Approved five-tab primary nav + Profile in header.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/primary-nav-test.ts
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  isPrimaryNavActive,
  PRIMARY_NAV_ITEMS,
} from "../src/components/layout/bottom-nav";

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

const bottomSrc = readFileSync(
  resolve(process.cwd(), "src/components/layout/bottom-nav.tsx"),
  "utf8",
);
const headerSrc = readFileSync(
  resolve(process.cwd(), "src/components/layout/header.tsx"),
  "utf8",
);

console.log("\n1. Five primary destinations in order");
{
  assert(PRIMARY_NAV_ITEMS.length === 5, "exactly five primary items");
  assert(
    PRIMARY_NAV_ITEMS.map((i) => i.label).join("|") ===
      "Home|Kitchen|Explore|Cook|Planner",
    `order Home|Kitchen|Explore|Cook|Planner (got ${PRIMARY_NAV_ITEMS.map((i) => i.label).join("|")})`,
  );
  assert(
    PRIMARY_NAV_ITEMS.map((i) => i.href).join("|") ===
      "/|/kitchen|/explore|/cook|/planner",
    "hrefs match routes",
  );
  assert(
    !PRIMARY_NAV_ITEMS.some((i) => i.href === "/profile"),
    "Profile is not a bottom-tab destination",
  );
}

console.log("\n2. Active-state helpers");
{
  assert(isPrimaryNavActive("/", "/", "home"), "Home active on /");
  assert(!isPrimaryNavActive("/kitchen", "/", "home"), "Home inactive on /kitchen");
  assert(
    isPrimaryNavActive("/kitchen", "/kitchen", "prefix"),
    "Kitchen active on /kitchen",
  );
  assert(
    isPrimaryNavActive("/cook/garlic-chili-noodles", "/cook", "prefix"),
    "Cook active on nested cook path",
  );
  assert(
    !isPrimaryNavActive("/profile", "/kitchen", "prefix"),
    "Kitchen inactive on /profile",
  );
}

console.log("\n3. Header Profile + no Kitchen chip");
{
  const headerUi = headerSrc.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert(/href=\"\/profile\"/.test(headerUi), "header links to /profile");
  assert(/Profile/.test(headerUi), "Profile label in header");
  assert(
    !/href=\"\/kitchen\"/.test(headerUi),
    "header no longer shortcuts to /kitchen",
  );
  assert(
    !/My Kitchen/.test(headerUi),
    "header UI does not show My Kitchen chip",
  );
}

console.log("\n4. No sixth tab / Profile icon still only header");
{
  assert(!/grid-cols-6/.test(bottomSrc), "no six-column nav grid");
  assert(/grid-cols-5/.test(bottomSrc), "keeps five-column grid");
  assert(/KitchenIcon/.test(bottomSrc), "Kitchen icon present");
  assert(!/ProfileIcon/.test(bottomSrc), "Profile icon removed from bottom nav");
  assert(
    /safe-area-inset-bottom/.test(bottomSrc),
    "safe-area padding preserved",
  );
}

console.log(`\nprimary-nav-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
