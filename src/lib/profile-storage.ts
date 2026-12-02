import type { CuisineId } from "@/data/mock-explore";
import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";

export const PROFILE_STORAGE_KEY = "wcic-profile-v1";

export type CookingExperience =
  | "Beginner"
  | "Home cook"
  | "Confident"
  | "Chef-curious";

export type ProfileSettings = {
  showCookingTips: boolean;
  celebrateCompletions: boolean;
  keepScreenAwakeHint: boolean;
};

export type ProfilePrefs = {
  displayName: string;
  intro: string;
  /** Single-character or emoji avatar glyph — mock seed only */
  avatarGlyph: string;
  foodPreferences: string[];
  favouriteCuisines: CuisineId[];
  dietaryPreferences: string[];
  experienceLevel: CookingExperience;
  settings: ProfileSettings;
};

export const FOOD_PREF_OPTIONS = [
  "Spicy",
  "Comfort",
  "Quick",
  "Fresh & light",
  "Hearty",
  "Sweet tooth",
  "Umami",
  "One-pan",
] as const;

export const DIETARY_PREF_OPTIONS = [
  "Vegetarian",
  "Vegan",
  "Pescatarian",
  "Gluten-free",
  "Dairy-free",
  "Nut-free",
  "Low carb",
  "Halal-friendly",
] as const;

export const EXPERIENCE_LEVELS: CookingExperience[] = [
  "Beginner",
  "Home cook",
  "Confident",
  "Chef-curious",
];

export const CUISINE_OPTIONS: CuisineId[] = [
  "Nigerian",
  "Italian",
  "Chinese",
  "Indian",
  "Mexican",
  "Japanese",
  "Ghanaian",
  "Mediterranean",
  "Comfort",
];

/** Empty-state seed for identity + prefs only — never used for cook stats. */
export const PROFILE_SEED: ProfilePrefs = {
  displayName: "Hungry Explorer",
  intro:
    "Cooking from what's in the kitchen — curious plates, weeknight wins, and whatever the pantry suggests.",
  avatarGlyph: "🍳",
  foodPreferences: ["Quick", "Comfort"],
  favouriteCuisines: ["Nigerian", "Italian"],
  dietaryPreferences: [],
  experienceLevel: "Home cook",
  settings: {
    showCookingTips: true,
    celebrateCompletions: true,
    keepScreenAwakeHint: false,
  },
};

function cloneSeed(): ProfilePrefs {
  return {
    ...PROFILE_SEED,
    foodPreferences: [...PROFILE_SEED.foodPreferences],
    favouriteCuisines: [...PROFILE_SEED.favouriteCuisines],
    dietaryPreferences: [...PROFILE_SEED.dietaryPreferences],
    settings: { ...PROFILE_SEED.settings },
  };
}

function isCuisineId(value: unknown): value is CuisineId {
  return (
    typeof value === "string" &&
    (CUISINE_OPTIONS as string[]).includes(value)
  );
}

function isExperience(value: unknown): value is CookingExperience {
  return (
    typeof value === "string" &&
    (EXPERIENCE_LEVELS as string[]).includes(value)
  );
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/**
 * Recover profile prefs from a loose object.
 * Keeps every valid field; fills gaps from seed. Returns null if value is not an object.
 */
export function recoverProfilePrefs(value: unknown): ProfilePrefs | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const base = cloneSeed();

  if (typeof v.displayName === "string") base.displayName = v.displayName;
  if (typeof v.intro === "string") base.intro = v.intro;
  if (typeof v.avatarGlyph === "string") base.avatarGlyph = v.avatarGlyph;
  if (isStringArray(v.foodPreferences)) {
    base.foodPreferences = [...v.foodPreferences];
  }
  if (Array.isArray(v.favouriteCuisines)) {
    base.favouriteCuisines = v.favouriteCuisines.filter(isCuisineId);
  }
  if (isStringArray(v.dietaryPreferences)) {
    base.dietaryPreferences = [...v.dietaryPreferences];
  }
  if (isExperience(v.experienceLevel)) {
    base.experienceLevel = v.experienceLevel;
  }
  if (v.settings && typeof v.settings === "object" && !Array.isArray(v.settings)) {
    const s = v.settings as Record<string, unknown>;
    if (typeof s.showCookingTips === "boolean") {
      base.settings.showCookingTips = s.showCookingTips;
    }
    if (typeof s.celebrateCompletions === "boolean") {
      base.settings.celebrateCompletions = s.celebrateCompletions;
    }
    if (typeof s.keepScreenAwakeHint === "boolean") {
      base.settings.keepScreenAwakeHint = s.keepScreenAwakeHint;
    }
  }

  return base;
}

function isProfilePrefs(value: unknown): value is ProfilePrefs {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.displayName === "string" &&
    typeof v.intro === "string" &&
    typeof v.avatarGlyph === "string" &&
    isStringArray(v.foodPreferences) &&
    Array.isArray(v.favouriteCuisines) &&
    v.favouriteCuisines.every(isCuisineId) &&
    isStringArray(v.dietaryPreferences) &&
    isExperience(v.experienceLevel) &&
    !!v.settings &&
    typeof v.settings === "object" &&
    typeof (v.settings as ProfileSettings).showCookingTips === "boolean" &&
    typeof (v.settings as ProfileSettings).celebrateCompletions === "boolean" &&
    typeof (v.settings as ProfileSettings).keepScreenAwakeHint === "boolean"
  );
}

/**
 * Load profile prefs.
 * - Missing → seed once (first visit).
 * - Corrupt JSON → leave raw; return in-memory seed (no wipe).
 * - Partial / loose object → recover valid fields; rewrite only when recoverable cleanup differs.
 */
export function loadProfilePrefs(): ProfilePrefs {
  const storage = getLocalStorage();
  if (!storage) return cloneSeed();

  const raw = readRaw(storage, PROFILE_STORAGE_KEY);
  const parsed = parseJson(raw);

  if (parsed.status === "empty") {
    const seed = cloneSeed();
    writeRaw(storage, PROFILE_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  if (parsed.status === "corrupt") {
    return cloneSeed();
  }

  if (isProfilePrefs(parsed.value)) {
    return parsed.value;
  }

  const recovered = recoverProfilePrefs(parsed.value);
  if (!recovered) {
    // Wrong top-level shape — do not overwrite.
    return cloneSeed();
  }

  // Persist recovered merge so next load is clean, without deleting user fields we kept.
  writeRaw(storage, PROFILE_STORAGE_KEY, JSON.stringify(recovered));
  return recovered;
}

export function saveProfilePrefs(prefs: ProfilePrefs): void {
  writeRaw(getLocalStorage(), PROFILE_STORAGE_KEY, JSON.stringify(prefs));
}

/** Reset identity + prefs + settings to seed defaults (same key). */
export function resetProfilePrefs(): ProfilePrefs {
  const seed = cloneSeed();
  saveProfilePrefs(seed);
  return seed;
}
