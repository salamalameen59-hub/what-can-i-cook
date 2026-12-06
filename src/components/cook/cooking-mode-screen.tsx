"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecipeUnavailable } from "@/components/recipe/recipe-unavailable";
import {
  getRecipeDetail,
  type RecipeDetail,
} from "@/data/mock-recipe-details";
import { cn } from "@/lib/cn";
import { commitCookCompletion } from "@/lib/cooking-history-storage";
import {
  createDefaultSession,
  expireStepTimer,
  idleStepTimer,
  loadCookSession,
  pauseStepTimer,
  resetStepTimer,
  resolveTimerRemaining,
  saveCookSession,
  startStepTimer,
  type CookSession,
  type CookStepTimerState,
} from "@/lib/cook-session-storage";
import { formatTimer, getCookSteps } from "@/lib/cook-steps";
import {
  adjustTipForExperience,
  experienceGuidanceLine,
} from "@/lib/preference-matching";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  type ProfilePrefs,
} from "@/lib/profile-storage";
import { formatScaledAmount, scaleAmount } from "@/lib/recipe-scale";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from "react";

type CookingModeScreenProps = {
  recipeId: string;
};

export function CookingModeScreen({ recipeId }: CookingModeScreenProps) {
  const recipe = useMemo(() => getRecipeDetail(recipeId), [recipeId]);

  if (!recipe) {
    return <MissingCookRecipe recipeId={recipeId} />;
  }

  if (recipe.status === "incomplete") {
    return <UnavailableCookRecipe recipe={recipe} />;
  }

  return <CookingModeBody recipe={recipe} />;
}

/** Never creates or touches a cook session — stored progress stays as it was. */
function UnavailableCookRecipe({ recipe }: { recipe: RecipeDetail }) {
  const hasSession = useSyncExternalStore(
    subscribeToStorage,
    () => loadCookSession(recipe.id) !== null,
    () => false,
  );

  return (
    <RecipeUnavailable
      title={recipe.title}
      heading="Cooking Mode isn't available for this recipe"
      body="Its steps haven't been written and checked yet, so it can't be cooked step by step."
      secondaryHref="/cook"
      secondaryLabel="← Cook"
    >
      <p className="text-sm text-fg-muted">
        {hasSession
          ? "Your earlier progress for this recipe is still saved on this device. You can clear it from Cook whenever you like."
          : "Pick one of the finished recipes to start a cook instead."}
      </p>
    </RecipeUnavailable>
  );
}

function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function MissingCookRecipe({ recipeId }: { recipeId: string }) {
  return (
    <div className="animate-rise space-y-4 pb-2">
      <Badge tone="accent">Not found</Badge>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        Recipe missing
      </h1>
      <p className="text-base text-fg-muted">
        No cook session for <span className="text-fg">{recipeId}</span>.
      </p>
      <Link
        href="/"
        className="inline-flex h-12 items-center text-sm font-medium text-accent hover:text-accent-bright"
      >
        ← Home
      </Link>
    </div>
  );
}

function CookingModeBody({ recipe }: { recipe: RecipeDetail }) {
  const router = useRouter();
  const steps = useMemo(() => getCookSteps(recipe), [recipe]);
  const total = steps.length;

  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<CookSession | null>(null);
  const [ingredientsOpen, setIngredientsOpen] = useState(false);
  const [leaveArmed, setLeaveArmed] = useState(true);
  const [prefs, setPrefs] = useState<ProfilePrefs>(PROFILE_SEED);
  const [wakeHint, setWakeHint] = useState<string | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    const stored = loadCookSession(recipe.id);
    if (stored) {
      const stepIndex = Math.min(
        Math.max(0, stored.stepIndex),
        Math.max(0, total - 1),
      );
      let next: CookSession = { ...stored, stepIndex };
      // Session paused + timer still "running" in storage → freeze remaining
      // so refresh during pause does not keep burning wall-clock time.
      if (next.paused && next.timer?.running) {
        next = { ...next, timer: pauseStepTimer(next.timer) };
        saveCookSession(next);
      } else if (
        next.timer &&
        (next.timer.stepIndex !== stepIndex ||
          resolveTimerRemaining(next.timer).expired)
      ) {
        if (resolveTimerRemaining(next.timer).expired) {
          next = { ...next, timer: expireStepTimer(next.timer) };
          saveCookSession(next);
        }
      }
      setSession(next);
    } else {
      const fresh = createDefaultSession(recipe.id);
      saveCookSession(fresh);
      setSession(fresh);
    }
    setPrefs(loadProfilePrefs());
    setReady(true);
  }, [recipe.id, total]);

  // Optional Screen Wake Lock when Profile setting is on
  useEffect(() => {
    if (!ready) return;
    const wantAwake = prefs.settings.keepScreenAwakeHint;
    let cancelled = false;

    async function requestWakeLock() {
      if (!wantAwake) {
        setWakeHint(null);
        if (wakeLockRef.current) {
          try {
            await wakeLockRef.current.release();
          } catch {
            /* ignore */
          }
          wakeLockRef.current = null;
        }
        return;
      }

      if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
        setWakeHint(
          "Keep-awake isn’t supported in this browser — leave the screen on while you cook.",
        );
        return;
      }

      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        wakeLockRef.current = sentinel;
        setWakeHint("Screen stay-awake is on for this cook.");
        sentinel.addEventListener("release", () => {
          wakeLockRef.current = null;
        });
      } catch {
        setWakeHint(
          "Couldn’t keep the screen awake — check battery saver or permissions.",
        );
      }
    }

    void requestWakeLock();

    function onVisibility() {
      if (document.visibilityState === "visible" && wantAwake) {
        void requestWakeLock();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => undefined);
        wakeLockRef.current = null;
      }
    };
  }, [ready, prefs.settings.keepScreenAwakeHint]);

  const persist = useCallback((next: CookSession) => {
    setSession(next);
    saveCookSession(next);
  }, []);

  const stepIndex = session
    ? Math.min(Math.max(0, session.stepIndex), Math.max(0, total - 1))
    : 0;
  const current = steps[stepIndex];
  const paused = session?.paused ?? false;

  // Warn on browser refresh / close while an active (non-paused) session has progress
  useEffect(() => {
    if (!ready || !leaveArmed || !session) return;
    const hasProgress =
      session.stepIndex > 0 ||
      session.completedSteps.length > 0 ||
      session.checkedIngredients.length > 0;

    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (paused || !hasProgress) return;
      e.preventDefault();
      e.returnValue = "";
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [
    ready,
    leaveArmed,
    paused,
    session,
  ]);

  function confirmLeave(message: string): boolean {
    if (!session || paused) return true;
    const hasProgress =
      session.stepIndex > 0 ||
      session.completedSteps.length > 0 ||
      session.checkedIngredients.length > 0;
    if (!hasProgress) return true;
    return window.confirm(message);
  }

  function goPrev() {
    if (!session || stepIndex <= 0) return;
    const { timer: _clear, ...rest } = session;
    void _clear;
    persist({
      ...rest,
      stepIndex: stepIndex - 1,
      paused: false,
    });
  }

  function goNext() {
    if (!session) return;
    if (stepIndex >= total - 1) {
      // Mark final step done, then commit only if session validates as finished.
      const { timer: _clear, ...rest } = session;
      void _clear;
      const completed = {
        ...rest,
        completedSteps: Array.from(
          new Set([...session.completedSteps, stepIndex]),
        ),
        stepIndex,
      };
      persist(completed);
      const commit = commitCookCompletion(recipe.id, total);
      if (!commit.ok) {
        // Stay on last step — do not invent a completion or navigate.
        return;
      }
      setLeaveArmed(false);
      router.push(`/cook/${recipe.id}/complete`);
      return;
    }
    const marked = Array.from(
      new Set([...session.completedSteps, stepIndex]),
    );
    const { timer: _clear, ...rest } = session;
    void _clear;
    persist({
      ...rest,
      stepIndex: stepIndex + 1,
      completedSteps: marked,
      paused: false,
    });
  }

  function togglePause() {
    if (!session) return;
    const nextPaused = !session.paused;
    let timer = session.timer;
    // Session pause freezes a running step timer; resume leaves it stopped
    // until the cook presses Start again (same as pre-persist behaviour).
    if (nextPaused && timer?.running) {
      timer = pauseStepTimer(timer);
    }
    persist({ ...session, paused: nextPaused, ...(timer ? { timer } : {}) });
  }

  function persistTimer(timer: CookStepTimerState | undefined) {
    if (!session) return;
    if (!timer) {
      const { timer: _drop, ...rest } = session;
      void _drop;
      persist(rest);
      return;
    }
    persist({ ...session, timer });
  }

  function toggleIngredient(name: string) {
    if (!session) return;
    const set = new Set(session.checkedIngredients);
    if (set.has(name)) set.delete(name);
    else set.add(name);
    persist({ ...session, checkedIngredients: [...set] });
  }

  function toggleStepDone(index: number) {
    if (!session) return;
    const set = new Set(session.completedSteps);
    if (set.has(index)) set.delete(index);
    else set.add(index);
    persist({ ...session, completedSteps: [...set] });
  }

  function handleExit(href: string) {
    if (
      !confirmLeave(
        "Leave Cooking Mode? Your step progress is saved and you can resume later.",
      )
    ) {
      return;
    }
    setLeaveArmed(false);
    router.push(href);
  }

  function handleExitClick(e: MouseEvent<HTMLAnchorElement>, href: string) {
    e.preventDefault();
    handleExit(href);
  }

  if (!ready || !session || !current) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-fg-muted">
        Loading cook session…
      </div>
    );
  }

  const progress = ((stepIndex + 1) / total) * 100;
  const showTips = prefs.settings.showCookingTips;
  const tipText = showTips
    ? adjustTipForExperience(current.tip, prefs.experienceLevel)
    : undefined;
  const guidance = experienceGuidanceLine(prefs.experienceLevel);

  return (
    <div className="relative flex flex-col gap-5 pt-[env(safe-area-inset-top)]">
      {/* Top bar: exit + step count + thin progress */}
      <div className="animate-rise space-y-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleExit(`/recipe/${recipe.id}`)}
            className="inline-flex h-11 min-w-[2.75rem] items-center justify-center rounded-full border border-border bg-surface-raised px-3 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-fg"
          >
            Exit
          </button>
          <p className="font-display text-base font-bold tabular-nums tracking-tight">
            Step {stepIndex + 1} of {total}
            {paused ? (
              <span className="font-body text-sm font-medium text-fg-subtle">
                {" "}
                · Paused
              </span>
            ) : null}
          </p>
          <button
            type="button"
            onClick={() => setIngredientsOpen(true)}
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-surface-raised px-3 text-sm font-medium text-fg-muted transition-colors hover:border-accent/40 hover:text-fg"
          >
            Ingredients
          </button>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
          aria-label="Cooking progress"
        >
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Step photo — recipes carry one hero image, reused per step */}
      <div className="animate-rise-delay relative -mx-4 aspect-[3/2] max-h-[32svh] overflow-hidden bg-surface sm:mx-0 sm:rounded-card sm:border sm:border-border">
        <Image
          src={recipe.image}
          alt={recipe.imageAlt}
          fill
          sizes="(max-width: 512px) 100vw, 512px"
          className={cn("object-cover", paused && "opacity-60")}
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bg/80 via-transparent to-transparent" />
        <h1 className="font-display absolute inset-x-4 bottom-3 text-balance text-sm font-bold leading-tight tracking-tight text-fg/90">
          {recipe.title}
        </h1>
      </div>

      {/* Pause banner */}
      {paused ? (
        <Card className="animate-rise border-accent/30 bg-accent/10 p-4">
          <p className="font-display text-base font-bold tracking-tight text-accent">
            Session paused
          </p>
          <p className="mt-1 text-sm text-fg-muted">
            Progress is saved. Resume when you&apos;re ready — timers stay
            stopped.
          </p>
        </Card>
      ) : null}

      {/* ONE large instruction */}
      <section
        className={cn("animate-rise space-y-4", paused && "opacity-60")}
        aria-live="polite"
      >
        <p className="font-display text-[1.5rem] font-bold leading-[1.25] tracking-tight text-fg sm:text-[1.85rem]">
          <InstructionText text={current.instruction} />
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {steps.map((_, i) => {
            const done = session.completedSteps.includes(i);
            const active = i === stepIndex;
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  const { timer: _clear, ...rest } = session;
                  void _clear;
                  persist({ ...rest, stepIndex: i, paused: false });
                }}
                className={cn(
                  "h-8 min-w-8 rounded-full px-2 text-[11px] font-bold tabular-nums transition-colors",
                  active
                    ? "bg-fg text-ink"
                    : done
                      ? "bg-surface-raised text-fg-muted line-through"
                      : "bg-surface text-fg-subtle",
                )}
                aria-label={`Go to step ${i + 1}`}
                aria-current={active ? "step" : undefined}
              >
                {i + 1}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => toggleStepDone(stepIndex)}
            className={cn(
              "ml-auto inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
              session.completedSteps.includes(stepIndex)
                ? "border-border bg-surface-raised text-fg"
                : "border-border bg-transparent text-fg-muted hover:text-fg",
            )}
          >
            {session.completedSteps.includes(stepIndex)
              ? "✓ Done"
              : "Mark done"}
          </button>
        </div>

        {/* Optional tip — gated by Profile showCookingTips; tone by experience */}
        {tipText ? (
          <div className="rounded-2xl border border-border/80 bg-surface p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-fg-subtle">
              Tip
              {prefs.experienceLevel === "Beginner"
                ? " · beginner"
                : prefs.experienceLevel === "Chef-curious"
                  ? " · concise"
                  : ""}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">
              {tipText}
            </p>
          </div>
        ) : null}

        {/* Countdown timer — persisted on the cook session */}
        {current.timerSeconds ? (
          <StepTimer
            key={`${recipe.id}-${stepIndex}-${current.timerSeconds}`}
            stepIndex={stepIndex}
            totalSeconds={current.timerSeconds}
            sessionPaused={paused}
            stored={
              session.timer &&
              session.timer.stepIndex === stepIndex &&
              session.timer.totalSeconds === current.timerSeconds
                ? session.timer
                : undefined
            }
            onPersist={persistTimer}
          />
        ) : null}
      </section>

      {guidance || wakeHint ? (
        <div className="space-y-1.5">
          {guidance ? (
            <p className="text-xs leading-relaxed text-fg-subtle">{guidance}</p>
          ) : null}
          {wakeHint ? (
            <p className="text-xs leading-relaxed text-fg-subtle">{wakeHint}</p>
          ) : null}
        </div>
      ) : null}

      <a
        href={`/recipe/${recipe.id}`}
        onClick={(e) => handleExitClick(e, `/recipe/${recipe.id}`)}
        className="self-center text-sm font-medium text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
      >
        View full recipe
      </a>

      {/* Sticky actions: Next dominates, Previous / Pause secondary */}
      <div className="sticky bottom-0 z-10 -mx-4 space-y-2 bg-gradient-to-t from-bg via-bg to-bg/0 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-8">
        <Button
          size="lg"
          className="h-16 w-full text-lg"
          onClick={goNext}
        >
          {stepIndex >= total - 1 ? "Finish" : "Next step →"}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="ghost"
            className="h-11 border border-border"
            onClick={goPrev}
            disabled={stepIndex <= 0}
          >
            ← Previous
          </Button>
          <Button
            variant="ghost"
            className="h-11 border border-border"
            onClick={togglePause}
          >
            {paused ? "Resume session" : "Pause session"}
          </Button>
        </div>
      </div>

      {ingredientsOpen ? (
        <IngredientsOverlay
          recipe={recipe}
          checked={session.checkedIngredients}
          onToggle={toggleIngredient}
          onClose={() => setIngredientsOpen(false)}
        />
      ) : null}
    </div>
  );
}

const DURATION_PATTERN =
  /(\d+(?:\s*(?:–|-|to)\s*\d+)?\s*(?:minutes?|mins?|seconds?|secs?|hours?|hrs?)\b)/gi;

/** Display-only: lime-highlights duration phrases inside the instruction. */
function InstructionText({ text }: { text: string }) {
  const parts = text.split(DURATION_PATTERN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="text-accent">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

function StepTimer({
  stepIndex,
  totalSeconds,
  sessionPaused,
  stored,
  onPersist,
}: {
  stepIndex: number;
  totalSeconds: number;
  sessionPaused: boolean;
  stored?: CookStepTimerState;
  onPersist: (timer: CookStepTimerState | undefined) => void;
}) {
  const onPersistRef = useRef(onPersist);
  onPersistRef.current = onPersist;

  const seed = useMemo(() => {
    const base = stored ?? idleStepTimer(stepIndex, totalSeconds);
    const resolved = resolveTimerRemaining(base);
    return {
      base,
      remaining: resolved.remainingSeconds,
      running: resolved.running && !sessionPaused,
      endsAt:
        resolved.running && typeof base.endsAt === "number" ? base.endsAt : null,
      expiredOnLoad: resolved.expired,
    };
    // Mount / remount per step key — seed from stored snapshot only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex, totalSeconds]);

  const [remaining, setRemaining] = useState(seed.remaining);
  const [running, setRunning] = useState(seed.running);
  const endsAtRef = useRef<number | null>(seed.endsAt);
  const wroteExpireRef = useRef(false);

  // Refresh after deadline → persist Done once (no auto-restart).
  useEffect(() => {
    if (!seed.expiredOnLoad || wroteExpireRef.current) return;
    wroteExpireRef.current = true;
    onPersistRef.current(expireStepTimer(seed.base));
  }, [seed.expiredOnLoad, seed.base]);

  // Wall-clock tick while running (survives refresh via endsAt).
  useEffect(() => {
    if (!running || sessionPaused) return;
    const endsAt = endsAtRef.current;
    if (endsAt == null) return;

    const tick = () => {
      const rem = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemaining(rem);
      if (rem <= 0) {
        setRunning(false);
        endsAtRef.current = null;
        onPersistRef.current(
          expireStepTimer({
            stepIndex,
            totalSeconds,
            endsAt,
            remainingSeconds: 0,
            running: true,
          }),
        );
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running, sessionPaused, stepIndex, totalSeconds]);

  // Session-level pause freezes the step timer.
  useEffect(() => {
    if (!sessionPaused) return;
    if (!running) return;
    const frozen = pauseStepTimer({
      stepIndex,
      totalSeconds,
      running: true,
      endsAt: endsAtRef.current,
      remainingSeconds: remaining,
    });
    setRunning(false);
    endsAtRef.current = null;
    setRemaining(frozen.remainingSeconds);
    onPersistRef.current(frozen);
    // Only react to sessionPaused flipping on while a tick is live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionPaused]);

  const ratio = totalSeconds > 0 ? remaining / totalSeconds : 0;
  const size = 124;
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);
  const liveRunning = running && !sessionPaused;

  function handleStart() {
    if (sessionPaused || remaining === 0 || running) return;
    const next = startStepTimer({
      stepIndex,
      totalSeconds,
      running: false,
      endsAt: null,
      remainingSeconds: remaining > 0 ? remaining : totalSeconds,
    });
    endsAtRef.current = next.endsAt;
    setRemaining(next.remainingSeconds);
    setRunning(true);
    onPersist(next);
  }

  function handlePause() {
    if (sessionPaused || !running) return;
    const next = pauseStepTimer({
      stepIndex,
      totalSeconds,
      running: true,
      endsAt: endsAtRef.current,
      remainingSeconds: remaining,
    });
    endsAtRef.current = null;
    setRunning(false);
    setRemaining(next.remainingSeconds);
    onPersist(next);
  }

  function handleReset() {
    if (sessionPaused) return;
    const next = resetStepTimer(idleStepTimer(stepIndex, totalSeconds));
    endsAtRef.current = null;
    setRunning(false);
    setRemaining(next.remainingSeconds);
    onPersist(next);
  }

  return (
    <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-4">
      <div
        className="relative shrink-0"
        style={{ width: size, height: size }}
        role="timer"
        aria-label={`${formatTimer(remaining)} remaining`}
      >
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--surface-raised)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-250 linear"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-[1.75rem] font-extrabold tabular-nums tracking-tight text-accent">
            {formatTimer(remaining)}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-fg-subtle">
            {remaining === 0
              ? "Done"
              : liveRunning
                ? "Running"
                : remaining < totalSeconds
                  ? "Paused"
                  : "Ready"}
          </span>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <Button
          variant="secondary"
          size="md"
          className="h-11 w-full"
          disabled={sessionPaused || remaining === 0 || running}
          onClick={handleStart}
        >
          Start
        </Button>
        <Button
          variant="ghost"
          size="md"
          className="h-11 w-full border border-border"
          disabled={sessionPaused || !running}
          onClick={handlePause}
        >
          Pause
        </Button>
        <Button
          variant="ghost"
          size="md"
          className="h-11 w-full"
          disabled={sessionPaused}
          onClick={handleReset}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}

function IngredientsOverlay({
  recipe,
  checked,
  onToggle,
  onClose,
}: {
  recipe: RecipeDetail;
  checked: string[];
  onToggle: (name: string) => void;
  onClose: () => void;
}) {
  const checkedSet = useMemo(() => new Set(checked), [checked]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-bg/80 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Ingredients checklist"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-card border border-border bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-card sm:rounded-card sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
              Checklist
            </p>
            <h2 className="font-display text-xl font-bold tracking-tight">
              Ingredients
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              Check off as you go — cook progress stays put.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised text-lg text-fg-muted hover:text-fg"
            aria-label="Close ingredients"
          >
            ×
          </button>
        </div>
        <ul className="flex flex-col gap-2">
          {recipe.ingredients.map((ing) => {
            const on = checkedSet.has(ing.name);
            const amount = formatScaledAmount(
              scaleAmount(ing.amount, recipe.baseServings, recipe.baseServings),
              ing.unit,
            );
            return (
              <li key={ing.name}>
                <button
                  type="button"
                  onClick={() => onToggle(ing.name)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors",
                    on
                      ? "border-accent/40 bg-accent/10"
                      : "border-border bg-bg/40 hover:border-accent/30",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                      on
                        ? "bg-accent text-ink"
                        : "bg-surface-raised text-fg-subtle",
                    )}
                    aria-hidden
                  >
                    {on ? "✓" : ""}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block font-display text-base font-bold tracking-tight",
                        on && "text-fg-muted line-through",
                      )}
                    >
                      {ing.name}
                    </span>
                    <span className="text-sm tabular-nums text-fg-subtle">
                      {amount}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button
          size="lg"
          className="mt-5 h-12 w-full"
          onClick={onClose}
        >
          Back to cooking
        </Button>
      </div>
    </div>
  );
}
