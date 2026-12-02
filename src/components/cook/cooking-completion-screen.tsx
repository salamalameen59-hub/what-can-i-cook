"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RecipeUnavailable } from "@/components/recipe/recipe-unavailable";
import { Toast } from "@/components/ui/toast";
import {
  getRecipeDetail,
  type RecipeDetail,
} from "@/data/mock-recipe-details";
import { cn } from "@/lib/cn";
import {
  clearSessionPhoto,
  finalizeHistoryFromPending,
  latestCompletionFor,
  loadSessionPhoto,
  saveSessionPhoto,
  updateCompletionFeedback,
  type CookingHistoryEntry,
} from "@/lib/cooking-history-storage";
import { clearCookSession } from "@/lib/cook-session-storage";
import {
  isFavourite,
  loadFavourites,
  toggleFavourite,
} from "@/lib/favourites-storage";
import {
  loadProfilePrefs,
  PROFILE_SEED,
  type ProfilePrefs,
} from "@/lib/profile-storage";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";

type CookingCompletionScreenProps = {
  recipeId: string;
};

export function CookingCompletionScreen({
  recipeId,
}: CookingCompletionScreenProps) {
  const recipe = useMemo(() => getRecipeDetail(recipeId), [recipeId]);

  if (!recipe) {
    return <MissingCompleteRecipe recipeId={recipeId} />;
  }

  if (recipe.status === "incomplete") {
    return (
      <RecipeUnavailable
        title={recipe.title}
        heading="This recipe isn't available yet"
        body="Its steps haven't been written and checked yet, so it can't be finished in Cooking Mode. Earlier cooks you logged stay in your history."
        secondaryHref="/profile#history"
        secondaryLabel="Cooking history →"
      />
    );
  }

  return <CookingCompletionBody recipe={recipe} />;
}

function MissingCompleteRecipe({ recipeId }: { recipeId: string }) {
  return (
    <div className="animate-rise space-y-4 pb-2 pt-[env(safe-area-inset-top)]">
      <Badge tone="accent">Not found</Badge>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">
        Recipe missing
      </h1>
      <p className="text-base text-fg-muted">
        No completion screen for <span className="text-fg">{recipeId}</span>.
      </p>
      <Link
        href="/explore"
        className="inline-flex h-11 items-center text-sm font-medium text-accent hover:text-accent-bright"
      >
        Discover meals
      </Link>
    </div>
  );
}

function CookingCompletionBody({ recipe }: { recipe: RecipeDetail }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const totalMinutes = recipe.prepMinutes + recipe.cookMinutes;

  const [entry, setEntry] = useState<CookingHistoryEntry | null>(null);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [favourited, setFavourited] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [prefs, setPrefs] = useState<ProfilePrefs>(PROFILE_SEED);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    // Only a consumed Finish token may create history. Direct URL / refresh
    // without pending never invents a completion (Repair 5).
    const fromPending = finalizeHistoryFromPending(recipe.id, totalMinutes);
    const current = fromPending ?? latestCompletionFor(recipe.id);

    setEntry(current);
    setRating(current?.rating ?? 0);
    setFeedback(current?.feedback ?? "");
    setFavourited(isFavourite(recipe.id, loadFavourites()));
    setPhotoUrl(loadSessionPhoto(recipe.id));
    setPrefs(loadProfilePrefs());
    setHydrated(true);
  }, [recipe.id, totalMinutes]);

  const celebrate = prefs.settings.celebrateCompletions;

  function persistFeedback(
    nextRating: number,
    nextFeedback: string,
    base?: CookingHistoryEntry,
  ) {
    const target = base ?? entry;
    // No entry ⇒ no history invent. Ratings/feedback stay on real completions only.
    if (!target) return;
    const updated = updateCompletionFeedback(target.id, {
      rating: nextRating > 0 ? nextRating : undefined,
      feedback: nextFeedback.trim() || undefined,
    });
    if (updated) setEntry(updated);
  }

  function handleRating(stars: number) {
    setRating(stars);
    if (!entry) {
      setToast("Finish cooking to log and rate this cook");
      return;
    }
    persistFeedback(stars, feedback, entry);
    setToast(stars === 1 ? "Thanks for the rating" : "Rated — saved locally");
  }

  function handleFeedbackBlur() {
    if (!entry) return;
    if (!feedback.trim() && !rating) return;
    persistFeedback(rating, feedback, entry);
  }

  function handleFavourite() {
    const next = toggleFavourite(recipe.id);
    const on = next.includes(recipe.id);
    setFavourited(on);
    setToast(on ? "Saved to Favourites" : "Removed from Favourites");
  }

  function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) {
      setToast("Pick an image file");
      return;
    }
    if (file.size > 4_500_000) {
      setToast("Photo too large — try under ~4 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) {
        setToast("Could not read photo");
        return;
      }
      setPhotoUrl(dataUrl);
      saveSessionPhoto(recipe.id, dataUrl);
      setToast("Cooking photo added");
    };
    reader.onerror = () => setToast("Could not read photo");
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  async function handleShare() {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/recipe/${recipe.id}`
        : `/recipe/${recipe.id}`;
    const shareData = {
      title: recipe.title,
      text: `I made ${recipe.title} on What Can I Cook?`,
      url,
    };

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast("Copy failed — share the recipe URL manually");
    }
  }

  function cookAgain() {
    // Fresh session — never reuse a completed (or leftover) cook for this recipe.
    clearCookSession(recipe.id);
    clearSessionPhoto(recipe.id);
    router.push(`/cook/${recipe.id}`);
  }

  return (
    <div className="animate-rise flex flex-col gap-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)]">
      <p className="font-display text-sm font-bold tracking-tight text-fg-muted">
        What Can I Cook<span className="text-accent">?</span>
      </p>

      {/* Celebration header — glow gated by Profile celebrateCompletions */}
      <div
        className={cn(
          "relative overflow-hidden rounded-card border bg-surface px-4 py-5",
          celebrate
            ? "border-accent/20 shadow-glow-sm"
            : "border-border shadow-card",
        )}
      >
        {celebrate ? (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute -right-8 -top-10 h-40 w-40 rounded-full bg-accent/15 blur-3xl"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-12 -left-6 h-36 w-36 rounded-full bg-accent/10 blur-3xl"
            />
          </>
        ) : null}
        <div className="relative space-y-2">
          <Badge
            tone="accent"
            className={celebrate ? "animate-pulse-glow" : undefined}
          >
            Complete
          </Badge>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
            {celebrate ? "You made it!" : "Cook finished"}
          </h1>
          <p className="text-base leading-relaxed text-fg-muted">
            {hydrated && !entry
              ? "Open Finish from the last cooking step to log this cook on this device."
              : "Plate up and enjoy — this cook is saved on this device."}
          </p>
        </div>
      </div>

      {/* Large meal image */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-card border border-border shadow-card">
        <Image
          src={recipe.image}
          alt={recipe.imageAlt}
          fill
          priority
          sizes="(max-width: 512px) 100vw, 512px"
          className="object-cover"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-bg/70 via-transparent to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 space-y-1 p-4">
          <h2 className="font-display text-2xl font-extrabold tracking-tight drop-shadow-sm">
            {recipe.title}
          </h2>
          <p className="text-sm font-medium text-fg-muted">
            Total cooking time · {totalMinutes} min
            {hydrated && entry ? (
              <span className="text-fg-subtle">
                {" "}
                · logged{" "}
                {new Date(entry.completedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      {/* Rating */}
      <Card className="space-y-3">
        <p className="font-display text-base font-bold tracking-tight">
          Rate this cook
        </p>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Star rating from 1 to 5"
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const on = star <= rating;
            return (
              <button
                key={star}
                type="button"
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
                aria-pressed={on}
                onClick={() => handleRating(star)}
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-full transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60",
                  on
                    ? "text-accent"
                    : "text-fg-subtle hover:text-fg-muted active:scale-95",
                )}
              >
                <StarIcon filled={on} />
              </button>
            );
          })}
        </div>
      </Card>

      {/* Optional feedback */}
      <Card className="space-y-3">
        <label
          htmlFor="cook-feedback"
          className="font-display text-base font-bold tracking-tight"
        >
          How did it turn out?
        </label>
        <textarea
          id="cook-feedback"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          onBlur={handleFeedbackBlur}
          rows={3}
          maxLength={500}
          placeholder="Optional notes — texture, tweaks, who loved it…"
          className="w-full resize-none rounded-2xl border border-border bg-surface-raised px-3 py-3 text-base text-fg placeholder:text-fg-subtle focus:border-accent/40 focus:outline-none focus:ring-2 focus:ring-accent/30"
        />
        <p className="text-xs text-fg-subtle">Saved locally on this device</p>
      </Card>

      {/* Session cooking photo */}
      <Card className="space-y-3">
        <p className="font-display text-base font-bold tracking-tight">
          Add cooking photo
        </p>
        <p className="text-sm text-fg-muted">
          Keeps for this browser session only — not uploaded anywhere.
        </p>
        {photoUrl ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border">
            {/* eslint-disable-next-line @next/next/no-img-element -- session data URL */}
            <img
              src={photoUrl}
              alt="Your cooking photo"
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={handlePhotoPick}
        />
        <Button
          variant="secondary"
          size="lg"
          className="h-12 w-full"
          onClick={() => fileInputRef.current?.click()}
        >
          {photoUrl ? "Change photo" : "Add photo"}
        </Button>
      </Card>

      {/* Actions */}
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          variant="secondary"
          className="h-14 w-full text-base"
          onClick={handleFavourite}
          aria-pressed={favourited}
        >
          {favourited ? "Saved to Favourites" : "Save to Favourites"}
        </Button>

        <Button size="lg" className="h-14 w-full text-base" onClick={cookAgain}>
          Cook Again
        </Button>

        <Link href="/explore" className="block">
          <Button
            size="lg"
            variant="secondary"
            className="h-14 w-full text-base"
          >
            Discover Another Meal
          </Button>
        </Link>

        <Button
          size="lg"
          variant="ghost"
          className="h-12 w-full border border-border"
          onClick={handleShare}
        >
          Share Your Creation
        </Button>
      </div>

      <Toast message={toast} onDismiss={dismissToast} />
    </div>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 24 24"
      aria-hidden
      className="shrink-0"
    >
      <path
        d="M12 3.6l2.35 4.76 5.25.76-3.8 3.7.9 5.24L12 15.9l-4.7 2.46.9-5.24-3.8-3.7 5.25-.76L12 3.6z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
