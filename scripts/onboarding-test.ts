/**
 * First-run onboarding storage + honesty checks.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/onboarding-test.ts
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { KITCHEN_STORAGE_KEY } from "../src/data/mock-kitchen";
import {
  completeOnboarding,
  hasCompletedOnboarding,
  isOnboardingRecord,
  ONBOARDING_STORAGE_KEY,
} from "../src/lib/onboarding-storage";
import { getLocalStorage, readRaw, writeRaw } from "../src/lib/safe-storage";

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

class MemoryStorage {
  store = new Map<string, string>();
  getItem(k: string) {
    return this.store.has(k) ? this.store.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.store.set(k, v);
  }
  removeItem(k: string) {
    this.store.delete(k);
  }
}

const welcomeSrc = readFileSync(
  resolve(process.cwd(), "src/components/onboarding/first-run-welcome.tsx"),
  "utf8",
);
const shellSrc = readFileSync(
  resolve(process.cwd(), "src/components/layout/shell-frame.tsx"),
  "utf8",
);

console.log("\n1. Storage key and completion");
{
  assert(
    ONBOARDING_STORAGE_KEY === "wcic-onboarding-v1",
    "uses wcic-onboarding-v1",
  );
  assert(
    KITCHEN_STORAGE_KEY !== ONBOARDING_STORAGE_KEY,
    "onboarding key ≠ pantry key",
  );

  const mem = new MemoryStorage();
  (globalThis as { window?: unknown }).window = {
    localStorage: mem,
  };

  assert(!hasCompletedOnboarding(), "first-time → not completed");
  const beforePantry = JSON.stringify([
    { id: "keep-me", name: "User Garlic", quantity: "2" },
  ]);
  writeRaw(getLocalStorage(), KITCHEN_STORAGE_KEY, beforePantry);

  const { ok, record } = completeOnboarding(new Date("2026-12-01T12:00:00.000Z"));
  assert(ok, "completeOnboarding writes");
  assert(isOnboardingRecord(record), "record shape valid");
  assert(hasCompletedOnboarding(), "returning → completed");
  assert(
    readRaw(getLocalStorage(), KITCHEN_STORAGE_KEY) === beforePantry,
    "pantry blob unchanged after onboarding complete",
  );

  // Skip path is the same writer
  mem.removeItem(ONBOARDING_STORAGE_KEY);
  assert(!hasCompletedOnboarding(), "cleared → first-time again");
  completeOnboarding();
  assert(hasCompletedOnboarding(), "skip/complete both persist");
  assert(
    readRaw(getLocalStorage(), KITCHEN_STORAGE_KEY) === beforePantry,
    "pantry still untouched after second complete",
  );

  delete (globalThis as { window?: unknown }).window;
}

console.log("\n2. Copy honesty + CTAs");
{
  assert(
    /Your ingredients\. Endless possibilities/i.test(welcomeSrc),
    "panel 1 headline present",
  );
  assert(
    /Cook with what you have/i.test(welcomeSrc),
    "path A title",
  );
  assert(
    /Discover something new/i.test(welcomeSrc),
    "path B title",
  );
  assert(
    /Explore My Kitchen/i.test(welcomeSrc) && /\"\/kitchen\"/.test(welcomeSrc),
    "Kitchen CTA + route",
  );
  assert(
    /Explore Recipes/i.test(welcomeSrc) && /\"\/explore\"/.test(welcomeSrc),
    "Explore CTA + route",
  );
  assert(/Skip for now/i.test(welcomeSrc), "skip available");
  assert(
    /not added by you|Demonstration pantry|demonstration/i.test(welcomeSrc),
    "sample pantry not claimed as user-added",
  );
  assert(
    /this device|do not sync|cloud account/i.test(welcomeSrc),
    "local-first honesty",
  );
  assert(
    !/sign in|log in|create an account|Welcome back/i.test(welcomeSrc),
    "no auth / welcome-back claims",
  );
  assert(/FirstRunWelcome/.test(shellSrc), "mounted from shell");
}

console.log(`\nonboarding-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
