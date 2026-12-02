/**
 * First-run onboarding completion — local only.
 * Never touches pantry, prefs, or other wcic-* keys.
 */

import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";

export const ONBOARDING_STORAGE_KEY = "wcic-onboarding-v1";

export type OnboardingRecord = {
  completedAt: string;
  version: 1;
};

export function isOnboardingRecord(value: unknown): value is OnboardingRecord {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === 1 &&
    typeof v.completedAt === "string" &&
    v.completedAt.length > 0
  );
}

/** True when the visitor has already finished or skipped onboarding. */
export function hasCompletedOnboarding(): boolean {
  const storage = getLocalStorage();
  if (!storage) return false;
  const parsed = parseJson(readRaw(storage, ONBOARDING_STORAGE_KEY));
  if (parsed.status !== "ok") return false;
  return isOnboardingRecord(parsed.value);
}

/**
 * Persist completion. Does not read or write pantry / prefs.
 * Returns false if storage is unavailable (caller may still dismiss UI).
 */
export function completeOnboarding(
  now: Date = new Date(),
): { ok: boolean; record: OnboardingRecord } {
  const record: OnboardingRecord = {
    completedAt: now.toISOString(),
    version: 1,
  };
  const storage = getLocalStorage();
  const ok = writeRaw(
    storage,
    ONBOARDING_STORAGE_KEY,
    JSON.stringify(record),
  );
  return { ok, record };
}
