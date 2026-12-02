import {
  KITCHEN_STORAGE_KEY,
  materializeSeedPantry,
  type PantryIngredient,
} from "@/data/mock-kitchen";
import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";

function isPantryIngredient(value: unknown): value is PantryIngredient {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.quantity === "string" &&
    typeof v.category === "string" &&
    typeof v.image === "string" &&
    typeof v.imageAlt === "string" &&
    (v.expiresOn === undefined || typeof v.expiresOn === "string")
  );
}

/** Keep valid pantry rows; drop only invalid entries (partial recovery). */
export function recoverPantryItems(value: unknown): PantryIngredient[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter(isPantryIngredient);
}

/**
 * Load pantry from localStorage.
 * - Missing key → seed once (first visit). Missing ≠ corrupted.
 * - Corrupt JSON / non-array → keep raw in place; return [] (no silent reseed wipe).
 * - Mixed array → keep valid rows only; rewrite only if some rows were dropped.
 * - Storage unavailable → in-memory seed; do not throw.
 */
export function loadPantry(): PantryIngredient[] {
  const storage = getLocalStorage();
  if (!storage) {
    return materializeSeedPantry();
  }

  const raw = readRaw(storage, KITCHEN_STORAGE_KEY);
  const parsed = parseJson(raw);

  if (parsed.status === "empty") {
    const seed = materializeSeedPantry();
    writeRaw(storage, KITCHEN_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }

  if (parsed.status === "corrupt") {
    // Do not overwrite user blob with mock seed.
    return [];
  }

  const recovered = recoverPantryItems(parsed.value);
  if (recovered === null) {
    // Wrong shape (object, number, …) — leave raw alone.
    return [];
  }

  // Persist filtered list only when we dropped invalid rows (recoverable cleanup).
  if (
    Array.isArray(parsed.value) &&
    recovered.length !== parsed.value.length
  ) {
    writeRaw(storage, KITCHEN_STORAGE_KEY, JSON.stringify(recovered));
  }

  return recovered;
}

export function savePantry(items: PantryIngredient[]): void {
  writeRaw(getLocalStorage(), KITCHEN_STORAGE_KEY, JSON.stringify(items));
}
