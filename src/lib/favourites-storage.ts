import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";
import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";

const FAVOURITES_KEY = "wcic-favourites-v1";

/** Temporary `suggest:` ids are never favourites. */
function isFavouriteId(value: unknown): value is string {
  return typeof value === "string" && !isRecipeSuggestionId(value);
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isFavouriteId);
}

/** Recover favourite ids from a loose array; null if not an array. */
export function recoverFavourites(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter(isFavouriteId);
}

/** Load favourite recipe ids. Missing → []; corrupt / wrong shape → [] without overwrite. */
export function loadFavourites(): string[] {
  const storage = getLocalStorage();
  if (!storage) return [];
  const raw = readRaw(storage, FAVOURITES_KEY);
  const parsed = parseJson(raw);
  if (parsed.status === "empty") return [];
  if (parsed.status === "corrupt") return [];
  if (isIdList(parsed.value)) return parsed.value;
  const recovered = recoverFavourites(parsed.value);
  if (recovered === null) return [];
  if (recovered.length !== (parsed.value as unknown[]).length) {
    writeRaw(storage, FAVOURITES_KEY, JSON.stringify(recovered));
  }
  return recovered;
}

export function saveFavourites(ids: string[]): void {
  writeRaw(
    getLocalStorage(),
    FAVOURITES_KEY,
    JSON.stringify(ids.filter(isFavouriteId)),
  );
}

export function isFavourite(id: string, list?: string[]): boolean {
  const ids = list ?? loadFavourites();
  return ids.includes(id);
}

/** Toggle a favourite. A temporary `suggest:` id is refused: no write. */
export function toggleFavourite(id: string): string[] {
  const current = loadFavourites();
  if (!isFavouriteId(id)) return current;
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  saveFavourites(next);
  return next;
}
