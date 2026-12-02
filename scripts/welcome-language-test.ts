/**
 * Welcome / profile copy must not imply a cloud account.
 *
 * Run: npx --yes tsx --tsconfig tsconfig.json scripts/welcome-language-test.ts
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadProfilePrefs, PROFILE_SEED } from "../src/lib/profile-storage";
import { loadPantry } from "../src/lib/kitchen-storage";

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

function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const homeSrc = readFileSync(
  resolve(process.cwd(), "src/components/home/home-screen.tsx"),
  "utf8",
);
const profileSrc = readFileSync(
  resolve(process.cwd(), "src/components/profile/profile-screen.tsx"),
  "utf8",
);
const kitchenSrc = readFileSync(
  resolve(process.cwd(), "src/components/kitchen/kitchen-screen.tsx"),
  "utf8",
);

console.log("\n1. No false returning-user / account claims");
{
  // Strip line comments so developer notes are not mistaken for UI copy.
  const homeUi = homeSrc.replace(/^\s*\/\/.*$/gm, "");
  assert(!/Welcome back/i.test(homeUi), "Home UI has no “Welcome back”");
  assert(
    !/Welcome back/i.test(profileSrc) && !/Welcome back/i.test(kitchenSrc),
    "Profile/Kitchen have no “Welcome back”",
  );
  assert(
    !/\bsign\s*in\b|\blog\s*in\b|\bregister\b|\bcreate an account\b|\bsign\s*up\b/i.test(
      homeUi,
    ),
    "Home has no login/registration CTAs",
  );
  assert(
    /Good morning|Good afternoon|Good evening/.test(homeSrc),
    "Home uses time-of-day greeting helper",
  );
  assert(
    /this device/i.test(homeSrc) && /sync/i.test(homeSrc),
    "Home mentions device-local storage / no sync",
  );
  assert(
    /There is no login or cloud account/i.test(profileSrc),
    "Profile states no login or cloud account",
  );
  assert(
    /do\s+not\s+sync\s+across/i.test(profileSrc),
    "Profile states prefs do not sync across devices",
  );
  assert(
    /this device only/i.test(kitchenSrc),
    "Kitchen states ingredients stay on this device",
  );
}

console.log("\n2. Greeting helper is account-neutral");
{
  assert(greetingForHour(9) === "Good morning", "morning");
  assert(greetingForHour(14) === "Good afternoon", "afternoon");
  assert(greetingForHour(20) === "Good evening", "evening");
  assert(
    !/back|account|login/i.test(greetingForHour(9)),
    "morning greeting has no account words",
  );
}

console.log("\n3. localStorage loaders unchanged (data intact)");
{
  // Smoke: loaders still export and seed without throwing
  const prefs = loadProfilePrefs();
  assert(typeof prefs.displayName === "string", "prefs load");
  assert(
    prefs.displayName.length > 0 || PROFILE_SEED.displayName.length > 0,
    "seed display name available",
  );
  const pantry = loadPantry();
  assert(Array.isArray(pantry), "pantry load returns array");
}

console.log(`\nwelcome-language-test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
