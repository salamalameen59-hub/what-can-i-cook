import {
  getLocalStorage,
  parseJson,
  readRaw,
  removeRaw,
  writeRaw,
  type StorageLike,
} from "@/lib/safe-storage";
import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";

/** Same key as before — value shape migrates from single session → multi map. */
export const COOK_SESSION_KEY = "wcic-cook-session-v1";

/**
 * Per-step countdown persisted with the cook session.
 * While running, `endsAt` is the wall-clock deadline so refresh keeps correct elapsed.
 */
export type CookStepTimerState = {
  stepIndex: number;
  totalSeconds: number;
  /** Absolute ms when the countdown hits 0; null when not running */
  endsAt: number | null;
  /** Frozen remaining when idle / paused / reset; 0 when expired */
  remainingSeconds: number;
  running: boolean;
};

export type CookSession = {
  recipeId: string;
  stepIndex: number;
  paused: boolean;
  /** Ingredient names marked done in the overlay checklist */
  checkedIngredients: string[];
  /** Step indexes the cook has marked complete */
  completedSteps: number[];
  updatedAt: number;
  /** Optional step timer — absent on legacy sessions */
  timer?: CookStepTimerState;
};

/** recipeId → unfinished session */
export type CookSessionMap = Record<string, CookSession>;

export function isCookStepTimerState(
  value: unknown,
): value is CookStepTimerState {
  if (!value || typeof value !== "object") return false;
  const t = value as Record<string, unknown>;
  const endsAtOk =
    t.endsAt === null ||
    (typeof t.endsAt === "number" && Number.isFinite(t.endsAt));
  return (
    typeof t.stepIndex === "number" &&
    Number.isFinite(t.stepIndex) &&
    typeof t.totalSeconds === "number" &&
    Number.isFinite(t.totalSeconds) &&
    t.totalSeconds > 0 &&
    endsAtOk &&
    typeof t.remainingSeconds === "number" &&
    Number.isFinite(t.remainingSeconds) &&
    t.remainingSeconds >= 0 &&
    typeof t.running === "boolean"
  );
}

export function isCookSession(value: unknown): value is CookSession {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const coreOk =
    typeof v.recipeId === "string" &&
    v.recipeId.length > 0 &&
    !isRecipeSuggestionId(v.recipeId) &&
    typeof v.stepIndex === "number" &&
    Number.isFinite(v.stepIndex) &&
    typeof v.paused === "boolean" &&
    Array.isArray(v.checkedIngredients) &&
    v.checkedIngredients.every((x) => typeof x === "string") &&
    Array.isArray(v.completedSteps) &&
    v.completedSteps.every((x) => typeof x === "number" && Number.isFinite(x)) &&
    typeof v.updatedAt === "number" &&
    Number.isFinite(v.updatedAt);
  if (!coreOk) return false;
  // Timer is optional. Invalid timer does not reject the whole session —
  // recoverCookSessionMap strips it so multi-session recovery stays intact.
  if ("timer" in v && v.timer !== undefined && !isCookStepTimerState(v.timer)) {
    return true;
  }
  return true;
}

/** Drop an unusable timer field; keep the rest of the session. */
export function normalizeCookSession(session: CookSession): {
  session: CookSession;
  cleaned: boolean;
} {
  if (session.timer === undefined) {
    return { session, cleaned: false };
  }
  if (!isCookStepTimerState(session.timer)) {
    const { timer: _drop, ...rest } = session;
    void _drop;
    return { session: rest, cleaned: true };
  }
  return { session, cleaned: false };
}

/** Resolve display remaining from wall clock (safe when expired). */
export function resolveTimerRemaining(
  timer: CookStepTimerState,
  nowMs: number = Date.now(),
): { remainingSeconds: number; running: boolean; expired: boolean } {
  if (timer.running && typeof timer.endsAt === "number") {
    const rem = Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000));
    if (rem <= 0) {
      return { remainingSeconds: 0, running: false, expired: true };
    }
    return { remainingSeconds: rem, running: true, expired: false };
  }
  const rem = Math.max(
    0,
    Math.min(timer.totalSeconds, Math.floor(timer.remainingSeconds)),
  );
  return {
    remainingSeconds: rem,
    running: false,
    expired: rem === 0 && timer.totalSeconds > 0,
  };
}

export function idleStepTimer(
  stepIndex: number,
  totalSeconds: number,
): CookStepTimerState {
  return {
    stepIndex,
    totalSeconds,
    endsAt: null,
    remainingSeconds: totalSeconds,
    running: false,
  };
}

export function startStepTimer(
  timer: CookStepTimerState,
  nowMs: number = Date.now(),
): CookStepTimerState {
  const resolved = resolveTimerRemaining(timer, nowMs);
  if (resolved.remainingSeconds <= 0) {
    return {
      ...timer,
      running: false,
      endsAt: null,
      remainingSeconds: 0,
    };
  }
  return {
    ...timer,
    running: true,
    remainingSeconds: resolved.remainingSeconds,
    endsAt: nowMs + resolved.remainingSeconds * 1000,
  };
}

export function pauseStepTimer(
  timer: CookStepTimerState,
  nowMs: number = Date.now(),
): CookStepTimerState {
  const resolved = resolveTimerRemaining(timer, nowMs);
  return {
    ...timer,
    running: false,
    endsAt: null,
    remainingSeconds: resolved.remainingSeconds,
  };
}

export function resetStepTimer(timer: CookStepTimerState): CookStepTimerState {
  return {
    ...timer,
    running: false,
    endsAt: null,
    remainingSeconds: timer.totalSeconds,
  };
}

export function expireStepTimer(timer: CookStepTimerState): CookStepTimerState {
  return {
    ...timer,
    running: false,
    endsAt: null,
    remainingSeconds: 0,
  };
}

/**
 * Parse stored JSON into a session map.
 * Supports:
 * - legacy single CookSession object
 * - multi map { [recipeId]: CookSession }
 * Corrupt / unusable → empty map (caller must not wipe raw unless migrating).
 */
export function recoverCookSessionMap(value: unknown): {
  map: CookSessionMap;
  /** True when value was a legacy single session (needs rewrite to map). */
  migratedFromLegacy: boolean;
  /** True when some entries were dropped or remapped. */
  cleaned: boolean;
} {
  // Legacy: one session object at the root.
  if (isCookSession(value)) {
    const normalized = normalizeCookSession(value);
    return {
      map: { [normalized.session.recipeId]: normalized.session },
      migratedFromLegacy: true,
      cleaned: normalized.cleaned,
    };
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { map: {}, migratedFromLegacy: false, cleaned: true };
  }

  const map: CookSessionMap = {};
  let cleaned = false;
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!isCookSession(entry)) {
      cleaned = true;
      continue;
    }
    const normalized = normalizeCookSession(entry);
    if (normalized.cleaned) cleaned = true;
    const session = normalized.session;
    const id = session.recipeId;
    if (key !== id) cleaned = true;
    // Later duplicate for same recipeId wins if updatedAt is newer.
    const prev = map[id];
    if (!prev || session.updatedAt >= prev.updatedAt) {
      map[id] = session;
    }
  }
  return { map, migratedFromLegacy: false, cleaned };
}

function readMap(storage: StorageLike | null): {
  map: CookSessionMap;
  raw: string | null;
  needsRewrite: boolean;
} {
  if (!storage) return { map: {}, raw: null, needsRewrite: false };
  const raw = readRaw(storage, COOK_SESSION_KEY);
  const parsed = parseJson(raw);
  if (parsed.status === "empty") {
    return { map: {}, raw, needsRewrite: false };
  }
  if (parsed.status === "corrupt") {
    // Leave corrupt blob alone — return empty in-memory view.
    return { map: {}, raw, needsRewrite: false };
  }
  const recovered = recoverCookSessionMap(parsed.value);
  const needsRewrite =
    recovered.migratedFromLegacy ||
    (recovered.cleaned && Object.keys(recovered.map).length > 0);
  return { map: recovered.map, raw, needsRewrite };
}

function writeMap(storage: StorageLike | null, map: CookSessionMap): boolean {
  if (Object.keys(map).length === 0) {
    return removeRaw(storage, COOK_SESSION_KEY);
  }
  return writeRaw(storage, COOK_SESSION_KEY, JSON.stringify(map));
}

/** Persist migration/cleanup when we have recoverable sessions. Never blank a corrupt blob. */
function maybeRewrite(
  storage: StorageLike | null,
  map: CookSessionMap,
  needsRewrite: boolean,
  raw: string | null,
): void {
  if (!needsRewrite || !storage) return;
  // If raw was corrupt JSON we never set needsRewrite; safe.
  if (raw !== null && raw !== "" && Object.keys(map).length === 0) {
    // All entries invalid but raw exists — leave raw so user data isn't deleted.
    return;
  }
  writeMap(storage, map);
}

/** All unfinished cook sessions, newest first. */
export function loadAllCookSessions(): CookSession[] {
  const storage = getLocalStorage();
  const { map, needsRewrite, raw } = readMap(storage);
  maybeRewrite(storage, map, needsRewrite, raw);
  return Object.values(map).sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Most recently updated unfinished session (hub “primary” continue). */
export function loadActiveCookSession(): CookSession | null {
  const all = loadAllCookSessions();
  return all[0] ?? null;
}

/** Load the unfinished session for one recipe, if any. */
export function loadCookSession(recipeId: string): CookSession | null {
  const storage = getLocalStorage();
  const { map, needsRewrite, raw } = readMap(storage);
  maybeRewrite(storage, map, needsRewrite, raw);
  return map[recipeId] ?? null;
}

/**
 * Upsert one recipe’s session without clearing others.
 * Completing / clearing another recipe is unaffected.
 * A temporary `suggest:` recipe id is refused: no write.
 */
export function saveCookSession(session: CookSession): void {
  if (isRecipeSuggestionId(session.recipeId)) return;
  const storage = getLocalStorage();
  const { map, raw } = readMap(storage);
  // If raw was corrupt and map empty, start a fresh multi map (new writes).
  // That does replace unreadable JSON — only when the user actively saves a session.
  void raw;
  const next: CookSessionMap = {
    ...map,
    [session.recipeId]: { ...session, updatedAt: Date.now() },
  };
  writeMap(storage, next);
}

/**
 * Clear one recipe’s session (or all if no id).
 * Clear of A never erases B.
 */
export function clearCookSession(recipeId?: string): void {
  const storage = getLocalStorage();
  if (!recipeId) {
    removeRaw(storage, COOK_SESSION_KEY);
    return;
  }
  const { map, needsRewrite, raw } = readMap(storage);
  maybeRewrite(storage, map, needsRewrite, raw);
  if (!(recipeId in map)) return;
  const next = { ...map };
  delete next[recipeId];
  writeMap(storage, next);
}

export function createDefaultSession(recipeId: string): CookSession {
  return {
    recipeId,
    stepIndex: 0,
    paused: false,
    checkedIngredients: [],
    completedSteps: [],
    // Set on save / after mount — avoid Date.now() during prerender
    updatedAt: 0,
  };
}
