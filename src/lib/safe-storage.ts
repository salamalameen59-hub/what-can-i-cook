/**
 * Soft-fail localStorage / sessionStorage helpers.
 * Never throw to callers; never invent "unavailable" as corruption.
 */

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

/**
 * Returns localStorage when readable; null when SSR or access throws.
 * Uses a read probe only — write failures are handled per setItem in writeRaw
 * so quota errors stay distinct from “storage unavailable”.
 */
export function getLocalStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    const s = window.localStorage;
    void s.getItem("__wcic_probe__");
    return s;
  } catch {
    return null;
  }
}

/** Read a key; null if missing or storage unavailable. Does not treat missing as error. */
export function readRaw(storage: StorageLike | null, key: string): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** Write a key; false if storage unavailable or write fails (quota / private). */
export function writeRaw(
  storage: StorageLike | null,
  key: string,
  value: string,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Remove a key; soft-fail. */
export function removeRaw(storage: StorageLike | null, key: string): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse JSON without throwing. Distinguishes:
 * - ok: parsed value
 * - empty: raw was null/undefined/"" (caller should treat as missing)
 * - corrupt: non-empty raw that failed JSON.parse
 */
export function parseJson(
  raw: string | null,
):
  | { status: "empty" }
  | { status: "ok"; value: unknown }
  | { status: "corrupt" } {
  if (raw === null || raw === undefined || raw === "") {
    return { status: "empty" };
  }
  try {
    return { status: "ok", value: JSON.parse(raw) };
  } catch {
    return { status: "corrupt" };
  }
}
