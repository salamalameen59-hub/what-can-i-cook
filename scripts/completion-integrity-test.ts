/**
 * Automated cooking-completion integrity tests (Repair 5).
 *
 * Run from app root:
 *   npx --yes tsx --tsconfig tsconfig.json scripts/completion-integrity-test.ts
 *
 * Uses an in-memory localStorage / sessionStorage mock on globalThis.window.
 * This is NOT a browser UI test — no Chrome / DevTools / viewport matrix.
 */

import {
  clearCookSession,
  createDefaultSession,
  loadAllCookSessions,
  loadCookSession,
  saveCookSession,
  type CookSession,
} from "../src/lib/cook-session-storage";
import {
  commitCookCompletion,
  consumePendingCompletion,
  finalizeHistoryFromPending,
  latestCompletionFor,
  loadCookingHistory,
  peekPendingCompletion,
  saveCookingHistory,
  setPendingCompletion,
  updateCompletionFeedback,
  validateSessionForCompletion,
  type PendingCompletion,
} from "../src/lib/cooking-history-storage";

type StoreMap = Map<string, string>;

class MemoryStorage {
  store: StoreMap;
  failWrites = false;
  failReads = false;

  constructor(store?: StoreMap) {
    this.store = store ?? new Map();
  }

  get length() {
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }

  getItem(key: string): string | null {
    if (this.failReads) throw new Error("storage read blocked");
    return this.store.has(key) ? (this.store.get(key) as string) : null;
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.store.set(key, String(value));
  }

  removeItem(key: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError");
    this.store.delete(key);
  }

  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
}

function installWindow(local: MemoryStorage, session?: MemoryStorage) {
  const g = globalThis as unknown as {
    window: {
      localStorage: MemoryStorage;
      sessionStorage: MemoryStorage;
    };
  };
  g.window = {
    localStorage: local,
    sessionStorage: session ?? new MemoryStorage(),
  };
  return { local, session: g.window.sessionStorage };
}

function uninstallWindow() {
  const g = globalThis as unknown as { window?: unknown };
  delete g.window;
}

type Result = { name: string; ok: boolean; detail: string };

const results: Result[] = [];

function assert(name: string, cond: boolean, detail: string) {
  results.push({ name, ok: cond, detail });
  const mark = cond ? "PASS" : "FAIL";
  console.log(`${mark}  ${name} — ${detail}`);
}

function sessionAtFinal(
  recipeId: string,
  totalSteps: number,
  extras?: Partial<CookSession>,
): CookSession {
  const final = totalSteps - 1;
  return {
    ...createDefaultSession(recipeId),
    stepIndex: final,
    completedSteps: Array.from({ length: totalSteps }, (_, i) => i),
    updatedAt: 1_700_000_000_000,
    ...extras,
  };
}

function simulateCompleteMount(recipeId: string, totalMinutes: number) {
  const fromPending = finalizeHistoryFromPending(recipeId, totalMinutes);
  return fromPending ?? latestCompletionFor(recipeId);
}

function simulateRatingWithoutInvent(
  entryId: string | null,
  stars: number,
): { historyLen: number; updated: boolean } {
  const before = loadCookingHistory().length;
  if (!entryId) {
    return { historyLen: loadCookingHistory().length, updated: false };
  }
  const updated = updateCompletionFeedback(entryId, { rating: stars });
  return {
    historyLen: loadCookingHistory().length,
    updated: updated !== null,
  };
}

// --- Tests ---

function run() {
  uninstallWindow();

  // 1. Direct /complete URL must NOT create history
  {
    const { local, session } = installWindow(
      new MemoryStorage(),
      new MemoryStorage(),
    );
    void local;
    void session;
    const before = loadCookingHistory().length;
    const entry = simulateCompleteMount("garlic-chili-noodles", 25);
    const afterRate = simulateRatingWithoutInvent(entry?.id ?? null, 5);
    // Also assert record path is not triggered: history unchanged
    assert(
      "direct-url-no-history",
      before === 0 && entry === null && afterRate.historyLen === 0,
      `entry=${entry} history=${afterRate.historyLen}`,
    );
    // Feedback without entry invents nothing
    updateCompletionFeedback("missing", { feedback: "nope" });
    assert(
      "direct-url-rating-no-invent",
      loadCookingHistory().length === 0,
      `len=${loadCookingHistory().length}`,
    );
    uninstallWindow();
  }

  // 2. Incomplete session cannot commit / create pending
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    const mid: CookSession = {
      ...createDefaultSession("recipe-a"),
      stepIndex: 1,
      completedSteps: [0, 1],
      updatedAt: 100,
    };
    saveCookSession(mid);
    const other = sessionAtFinal("recipe-b", 4);
    saveCookSession(other);

    const bad = commitCookCompletion("recipe-a", 4);
    assert(
      "incomplete-session-rejected",
      !bad.ok && bad.reason === "wrong-step",
      JSON.stringify(bad),
    );
    assert(
      "incomplete-no-pending",
      peekPendingCompletion("recipe-a") === null,
      "pending should be absent",
    );
    assert(
      "incomplete-session-preserved",
      loadCookSession("recipe-a")?.stepIndex === 1,
      `step=${loadCookSession("recipe-a")?.stepIndex}`,
    );
    assert(
      "incomplete-other-session-untouched",
      loadCookSession("recipe-b")?.recipeId === "recipe-b",
      "recipe-b still unfinished",
    );
    assert(
      "incomplete-no-history",
      loadCookingHistory().length === 0,
      `len=${loadCookingHistory().length}`,
    );
    uninstallWindow();
  }

  // 3. Valid Finish → pending → finalize records exactly one
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    const totalSteps = 4;
    const s = sessionAtFinal("garlic-chili-noodles", totalSteps);
    saveCookSession(s);
    saveCookSession(sessionAtFinal("recipe-other", 3));
    const savedAt = loadCookSession("garlic-chili-noodles")!.updatedAt;

    const commit = commitCookCompletion("garlic-chili-noodles", totalSteps);
    assert(
      "valid-finish-commit",
      commit.ok === true,
      JSON.stringify(commit),
    );
    assert(
      "valid-finish-pending",
      peekPendingCompletion("garlic-chili-noodles")?.sourceSessionAt ===
        savedAt,
      JSON.stringify(peekPendingCompletion("garlic-chili-noodles")),
    );
    assert(
      "valid-finish-clears-only-that-session",
      loadCookSession("garlic-chili-noodles") === null &&
        loadCookSession("recipe-other") !== null,
      `remaining=${loadAllCookSessions()
        .map((x) => x.recipeId)
        .join(",")}`,
    );

    const entry = simulateCompleteMount("garlic-chili-noodles", 30);
    assert(
      "valid-finish-one-history",
      entry !== null &&
        loadCookingHistory().length === 1 &&
        entry.sourceSessionAt === savedAt &&
        entry.recipeId === "garlic-chili-noodles",
      JSON.stringify(entry),
    );
    assert(
      "valid-finish-pending-consumed",
      peekPendingCompletion("garlic-chili-noodles") === null,
      "pending cleared after finalize",
    );
    uninstallWindow();
  }

  // 4. Duplicate Finish / duplicate finalize attempts
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    saveCookSession(sessionAtFinal("dup-recipe", 3, { updatedAt: 7 }));
    const first = commitCookCompletion("dup-recipe", 3);
    assert("dup-first-commit", first.ok, JSON.stringify(first));

    // Second commit: session already cleared
    const second = commitCookCompletion("dup-recipe", 3);
    assert(
      "dup-second-commit-missing-session",
      !second.ok && second.reason === "missing-session",
      JSON.stringify(second),
    );

    const e1 = finalizeHistoryFromPending("dup-recipe", 20);
    const e2 = finalizeHistoryFromPending("dup-recipe", 20);
    assert(
      "dup-finalize-once",
      e1 !== null && e2 === null && loadCookingHistory().length === 1,
      `e1=${e1?.id} e2=${e2} len=${loadCookingHistory().length}`,
    );
    uninstallWindow();
  }

  // 5. Refresh after legitimate complete — no duplicates
  {
    const sharedLocal = new MemoryStorage();
    const sharedSession = new MemoryStorage();
    installWindow(sharedLocal, sharedSession);
    saveCookSession(sessionAtFinal("refresh-me", 2, { updatedAt: 55 }));
    commitCookCompletion("refresh-me", 2);
    const first = simulateCompleteMount("refresh-me", 18);
    assert("refresh-first-record", first !== null, JSON.stringify(first));

    // Simulate refresh: reinstall window on same stores (JS state gone)
    uninstallWindow();
    installWindow(sharedLocal, sharedSession);
    const second = simulateCompleteMount("refresh-me", 18);
    assert(
      "refresh-no-duplicate",
      second !== null &&
        second.id === first!.id &&
        loadCookingHistory().length === 1,
      `ids=${first?.id}/${second?.id} len=${loadCookingHistory().length}`,
    );

    // Rating stays on same entry
    updateCompletionFeedback(second!.id, {
      rating: 4,
      feedback: "crispy",
    });
    const again = simulateCompleteMount("refresh-me", 18);
    assert(
      "refresh-rating-on-same-entry",
      loadCookingHistory().length === 1 &&
        again?.rating === 4 &&
        again?.feedback === "crispy" &&
        again?.id === first!.id,
      JSON.stringify(again),
    );
    uninstallWindow();
  }

  // 6. Multi unfinished — completing A does not clear B
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    saveCookSession(sessionAtFinal("meal-a", 3, { updatedAt: 1 }));
    saveCookSession({
      ...createDefaultSession("meal-b"),
      stepIndex: 0,
      completedSteps: [],
      updatedAt: 2,
    });
    saveCookSession({
      ...createDefaultSession("meal-c"),
      stepIndex: 2,
      completedSteps: [0, 1],
      updatedAt: 3,
    });

    const commit = commitCookCompletion("meal-a", 3);
    assert("multi-commit-a", commit.ok, JSON.stringify(commit));
    const remaining = loadAllCookSessions()
      .map((s) => s.recipeId)
      .sort();
    assert(
      "multi-others-unfinished",
      remaining.join(",") === "meal-b,meal-c",
      `remaining=${remaining.join(",")}`,
    );
    finalizeHistoryFromPending("meal-a", 15);
    assert(
      "multi-history-only-a",
      loadCookingHistory().length === 1 &&
        loadCookingHistory()[0].recipeId === "meal-a",
      JSON.stringify(loadCookingHistory()),
    );
    assert(
      "multi-b-still-unfinished",
      loadCookSession("meal-b") !== null &&
        validateSessionForCompletion("meal-b", 4).ok === false,
      "meal-b not completable mid-cook",
    );
    uninstallWindow();
  }

  // 7. Cook Again = fresh session, not reuse completed
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    saveCookSession(sessionAtFinal("again", 2, { updatedAt: 9 }));
    commitCookCompletion("again", 2);
    finalizeHistoryFromPending("again", 12);
    assert(
      "cook-again-session-cleared-after-finish",
      loadCookSession("again") === null,
      "session should be gone after finish",
    );

    // Simulate Cook Again: clear session + start default (as UI does)
    clearCookSession("again");
    const fresh = createDefaultSession("again");
    saveCookSession(fresh);
    const loaded = loadCookSession("again");
    assert(
      "cook-again-fresh-session",
      loaded !== null &&
        loaded.stepIndex === 0 &&
        loaded.completedSteps.length === 0 &&
        loadCookingHistory().length === 1,
      JSON.stringify(loaded),
    );
    // Fresh session cannot finalize without reaching final step again
    const early = commitCookCompletion("again", 2);
    assert(
      "cook-again-not-auto-complete",
      !early.ok && loadCookingHistory().length === 1,
      JSON.stringify(early),
    );
    uninstallWindow();
  }

  // 8. Corrupt / missing / legacy pending session tokens
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    const sess = (globalThis as unknown as { window: { sessionStorage: MemoryStorage } })
      .window.sessionStorage;

    // Missing
    assert(
      "corrupt-missing-pending",
      consumePendingCompletion("x") === null &&
        finalizeHistoryFromPending("x", 10) === null,
      "missing pending safe",
    );

    // Corrupt JSON
    sess.setItem("wcic-pending-completion-v1", "{not-json");
    assert(
      "corrupt-json-pending",
      finalizeHistoryFromPending("x", 10) === null &&
        loadCookingHistory().length === 0 &&
        sess.getItem("wcic-pending-completion-v1") === null,
      "corrupt pending cleared, no history",
    );

    // Legacy shape without step proof (pre-Repair-5) must NOT invent history
    sess.setItem(
      "wcic-pending-completion-v1",
      JSON.stringify({ recipeId: "legacy", at: Date.now() }),
    );
    assert(
      "legacy-pending-rejected",
      finalizeHistoryFromPending("legacy", 10) === null &&
        loadCookingHistory().length === 0,
      "legacy pending must not create history",
    );

    // Wrong recipe on otherwise valid pending
    const valid: PendingCompletion = {
      recipeId: "alpha",
      at: Date.now(),
      totalSteps: 3,
      finalStepIndex: 2,
      sourceSessionAt: 1,
    };
    setPendingCompletion(valid);
    assert(
      "wrong-recipe-pending",
      finalizeHistoryFromPending("beta", 10) === null &&
        loadCookingHistory().length === 0,
      "mismatched recipe rejected",
    );

    // Missing cook session validate
    assert(
      "missing-session-validate",
      validateSessionForCompletion("nope", 3).ok === false,
      "missing session",
    );

    // Invalid totalSteps
    saveCookSession(sessionAtFinal("steps", 2));
    assert(
      "invalid-total-steps",
      !commitCookCompletion("steps", 0).ok,
      "totalSteps < 1 rejected",
    );

    // Preserve existing history through corrupt pending attempts
    saveCookingHistory([
      {
        id: "keep-me",
        recipeId: "old",
        completedAt: 1,
        totalMinutes: 5,
        rating: 5,
      },
    ]);
    sess.setItem("wcic-pending-completion-v1", "%%%");
    finalizeHistoryFromPending("old", 5);
    assert(
      "preserve-existing-history",
      loadCookingHistory().length === 1 &&
        loadCookingHistory()[0].id === "keep-me" &&
        loadCookingHistory()[0].rating === 5,
      JSON.stringify(loadCookingHistory()),
    );
    uninstallWindow();
  }

  // 9. Completion tied to session — sourceSessionAt + ratings on that entry only
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    saveCookSession(sessionAtFinal("tied", 2));
    const savedAt = loadCookSession("tied")!.updatedAt;
    commitCookCompletion("tied", 2);
    const entry = finalizeHistoryFromPending("tied", 22);
    assert(
      "tied-to-session",
      entry?.sourceSessionAt === savedAt,
      JSON.stringify({ entry, savedAt }),
    );
    updateCompletionFeedback(entry!.id, { rating: 3, feedback: "ok" });
    // Distinct second entry (unique id) — updating the first by id must not
    // move rating onto the newer row.
    saveCookingHistory([
      {
        id: "tied-newer",
        recipeId: "tied",
        completedAt: Date.now() + 1,
        totalMinutes: 22,
      },
      {
        ...entry!,
        rating: 3,
        feedback: "ok",
      },
    ]);
    updateCompletionFeedback(entry!.id, { rating: 5 });
    const rows = loadCookingHistory();
    const target = rows.find((e) => e.id === entry!.id);
    const newer = rows.find((e) => e.id === "tied-newer");
    assert(
      "ratings-stay-on-target-entry",
      target?.rating === 5 &&
        target?.feedback === "ok" &&
        newer?.rating === undefined &&
        rows.length === 2,
      JSON.stringify(rows),
    );
    uninstallWindow();
  }

  // 10. Revisit /complete after prior real cook — shows entry, no new row
  {
    installWindow(new MemoryStorage(), new MemoryStorage());
    saveCookingHistory([
      {
        id: "prior",
        recipeId: "revisit",
        completedAt: 99,
        totalMinutes: 40,
        rating: 2,
      },
    ]);
    const shown = simulateCompleteMount("revisit", 40);
    assert(
      "revisit-no-new-row",
      shown?.id === "prior" && loadCookingHistory().length === 1,
      JSON.stringify(shown),
    );
    uninstallWindow();
  }

  const failed = results.filter((r) => !r.ok);
  console.log("\n---");
  console.log(
    `Completion integrity: ${results.length - failed.length}/${results.length} passed`,
  );
  if (failed.length) {
    console.log("Failures:");
    for (const f of failed) console.log(`  - ${f.name}: ${f.detail}`);
    process.exit(1);
  }
}

run();
