import { isRecipeHidden } from "@/data/mock-recipe-details";
import {
  clearCookSession,
  loadCookSession,
  type CookSession,
} from "@/lib/cook-session-storage";
import { isRecipeSuggestionId } from "@/lib/recipe-suggestion-types";
import {
  getLocalStorage,
  parseJson,
  readRaw,
  writeRaw,
} from "@/lib/safe-storage";

const HISTORY_KEY = "wcic-cooking-history-v1";
const PENDING_KEY = "wcic-pending-completion-v1";
const PHOTO_PREFIX = "wcic-cook-photo-";

export type CookingHistoryEntry = {
  /** Unique completion event id */
  id: string;
  recipeId: string;
  completedAt: number;
  /** Recipe prep + cook minutes at completion time */
  totalMinutes: number;
  rating?: number;
  feedback?: string;
  /**
   * Ties this history row to the cook session that finished
   * (session.updatedAt at Finish time). Optional for pre-Repair-5 rows.
   */
  sourceSessionAt?: number;
};

/** One-shot Finish token (sessionStorage). */
export type PendingCompletion = {
  recipeId: string;
  at: number;
  totalSteps: number;
  finalStepIndex: number;
  /** Cook session updatedAt captured at legitimate Finish */
  sourceSessionAt: number;
};

export type CommitCookCompletionResult =
  | { ok: true; pending: PendingCompletion }
  | {
      ok: false;
      reason:
        | "missing-session"
        | "wrong-recipe"
        | "wrong-step"
        | "invalid-steps"
        | "recipe-unavailable"
        | "storage-unavailable";
    };

function isHistoryEntry(value: unknown): value is CookingHistoryEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.recipeId === "string" &&
    !isRecipeSuggestionId(v.recipeId) &&
    typeof v.completedAt === "number" &&
    typeof v.totalMinutes === "number" &&
    (v.rating === undefined ||
      (typeof v.rating === "number" && v.rating >= 1 && v.rating <= 5)) &&
    (v.feedback === undefined || typeof v.feedback === "string") &&
    (v.sourceSessionAt === undefined ||
      (typeof v.sourceSessionAt === "number" &&
        Number.isFinite(v.sourceSessionAt)))
  );
}

function isPendingCompletion(value: unknown): value is PendingCompletion {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.recipeId === "string" &&
    v.recipeId.length > 0 &&
    !isRecipeSuggestionId(v.recipeId) &&
    typeof v.at === "number" &&
    Number.isFinite(v.at) &&
    typeof v.totalSteps === "number" &&
    Number.isFinite(v.totalSteps) &&
    v.totalSteps >= 1 &&
    typeof v.finalStepIndex === "number" &&
    Number.isFinite(v.finalStepIndex) &&
    v.finalStepIndex === v.totalSteps - 1 &&
    typeof v.sourceSessionAt === "number" &&
    Number.isFinite(v.sourceSessionAt)
  );
}

/** Keep valid history rows; null if top-level is not an array. */
export function recoverCookingHistory(
  value: unknown,
): CookingHistoryEntry[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter(isHistoryEntry);
}

export function loadCookingHistory(): CookingHistoryEntry[] {
  const storage = getLocalStorage();
  if (!storage) return [];
  const raw = readRaw(storage, HISTORY_KEY);
  const parsed = parseJson(raw);
  if (parsed.status === "empty" || parsed.status === "corrupt") return [];
  const recovered = recoverCookingHistory(parsed.value);
  if (recovered === null) return [];
  if (
    Array.isArray(parsed.value) &&
    recovered.length !== parsed.value.length
  ) {
    writeRaw(storage, HISTORY_KEY, JSON.stringify(recovered));
  }
  return recovered;
}

export function saveCookingHistory(entries: CookingHistoryEntry[]): void {
  writeRaw(
    getLocalStorage(),
    HISTORY_KEY,
    JSON.stringify(entries.filter((e) => !isRecipeSuggestionId(e.recipeId))),
  );
}

/**
 * Validate a per-recipe cook session is on the final step and ready to Finish.
 * Does not mutate storage.
 */
export function validateSessionForCompletion(
  recipeId: string,
  totalSteps: number,
  session: CookSession | null = loadCookSession(recipeId),
): CommitCookCompletionResult {
  if (!Number.isFinite(totalSteps) || totalSteps < 1) {
    return { ok: false, reason: "invalid-steps" };
  }
  if (isRecipeHidden(recipeId) || isRecipeSuggestionId(recipeId)) {
    return { ok: false, reason: "recipe-unavailable" };
  }
  if (!session) {
    return { ok: false, reason: "missing-session" };
  }
  if (session.recipeId !== recipeId) {
    return { ok: false, reason: "wrong-recipe" };
  }
  const finalStepIndex = totalSteps - 1;
  if (session.stepIndex !== finalStepIndex) {
    return { ok: false, reason: "wrong-step" };
  }
  if (!session.completedSteps.includes(finalStepIndex)) {
    return { ok: false, reason: "wrong-step" };
  }
  return {
    ok: true,
    pending: {
      recipeId,
      at: Date.now(),
      totalSteps,
      finalStepIndex,
      sourceSessionAt: session.updatedAt,
    },
  };
}

/** Write pending Finish token (sessionStorage). Soft-fail if unavailable. */
export function setPendingCompletion(pending: PendingCompletion): void {
  if (typeof window === "undefined") return;
  if (!isPendingCompletion(pending)) return;
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* ignore */
  }
}

/**
 * Peek pending without consuming. Corrupt / mismatched → null (leaves raw alone
 * unless caller consumes).
 */
export function peekPendingCompletion(
  recipeId: string,
): PendingCompletion | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!isPendingCompletion(parsed) || parsed.recipeId !== recipeId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Consume a pending completion for this recipe.
 * Returns the pending payload only once per Finish navigation (not on refresh).
 * Corrupt / legacy / mismatched tokens are cleared and rejected.
 */
export function consumePendingCompletion(
  recipeId: string,
): PendingCompletion | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      window.sessionStorage.removeItem(PENDING_KEY);
      return null;
    }
    // Always clear — legacy `{ recipeId, at }` without step proof is rejected.
    window.sessionStorage.removeItem(PENDING_KEY);
    if (!isPendingCompletion(parsed) || parsed.recipeId !== recipeId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Legitimate Finish path (Repair 5):
 * 1. Validate the per-recipe session is on the final step
 * 2. Set one-shot pending token tied to that session
 * 3. Clear ONLY that recipe’s session (others untouched)
 *
 * Does NOT write cooking history — history is recorded once on /complete
 * when the pending token is consumed.
 */
export function commitCookCompletion(
  recipeId: string,
  totalSteps: number,
): CommitCookCompletionResult {
  if (typeof window === "undefined") {
    return { ok: false, reason: "storage-unavailable" };
  }
  const session = loadCookSession(recipeId);
  const validated = validateSessionForCompletion(
    recipeId,
    totalSteps,
    session,
  );
  if (!validated.ok) return validated;

  setPendingCompletion(validated.pending);
  clearCookSession(recipeId);
  return validated;
}

/**
 * Record at most one history entry from a consumed pending Finish token.
 * Direct /complete visits (no pending) return null and invent nothing.
 */
export function finalizeHistoryFromPending(
  recipeId: string,
  totalMinutes: number,
): CookingHistoryEntry | null {
  const pending = consumePendingCompletion(recipeId);
  if (!pending) return null;
  return recordCompletion({
    recipeId,
    totalMinutes,
    sourceSessionAt: pending.sourceSessionAt,
  });
}

export function recordCompletion(input: {
  recipeId: string;
  totalMinutes: number;
  sourceSessionAt?: number;
}): CookingHistoryEntry | null {
  if (isRecipeSuggestionId(input.recipeId)) return null;
  const entry: CookingHistoryEntry = {
    id: `${input.recipeId}-${Date.now()}`,
    recipeId: input.recipeId,
    completedAt: Date.now(),
    totalMinutes: input.totalMinutes,
    ...(input.sourceSessionAt !== undefined
      ? { sourceSessionAt: input.sourceSessionAt }
      : {}),
  };
  const next = [entry, ...loadCookingHistory()].slice(0, 100);
  saveCookingHistory(next);
  return entry;
}

/** Latest history entry for a recipe, if any. */
export function latestCompletionFor(
  recipeId: string,
): CookingHistoryEntry | null {
  return (
    loadCookingHistory().find((e) => e.recipeId === recipeId) ?? null
  );
}

export function updateCompletionFeedback(
  entryId: string,
  patch: { rating?: number; feedback?: string },
): CookingHistoryEntry | null {
  const list = loadCookingHistory();
  const idx = list.findIndex((e) => e.id === entryId);
  if (idx < 0) return null;
  const updated: CookingHistoryEntry = {
    ...list[idx],
    ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
    ...(patch.feedback !== undefined ? { feedback: patch.feedback } : {}),
  };
  const next = [...list];
  next[idx] = updated;
  saveCookingHistory(next);
  return updated;
}

/** Session-scoped cooking photo (data URL). Survives refresh in-tab only. */
export function loadSessionPhoto(recipeId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(PHOTO_PREFIX + recipeId);
  } catch {
    return null;
  }
}

export function saveSessionPhoto(recipeId: string, dataUrl: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PHOTO_PREFIX + recipeId, dataUrl);
  } catch {
    /* quota — photo stays in memory only */
  }
}

export function clearSessionPhoto(recipeId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PHOTO_PREFIX + recipeId);
  } catch {
    /* ignore */
  }
}
