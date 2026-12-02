import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";

const FAVOURITES_KEY = "wcic-favourites-v1";

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

/** Recover string ids from a loose array; null if not an array. */
export function recoverFavourites(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((v): v is string => typeof v === "string");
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
  writeRaw(getLocalStorage(), FAVOURITES_KEY, JSON.stringify(ids));
}

export function isFavourite(id: string, list?: string[]): boolean {
  const ids = list ?? loadFavourites();
  return ids.includes(id);
}

export function toggleFavourite(id: string): string[] {
  const current = loadFavourites();
  const next = current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id];
  saveFavourites(next);
  return next;
}
