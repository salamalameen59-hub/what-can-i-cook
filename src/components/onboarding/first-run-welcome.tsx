"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import {
  completeOnboarding,
  hasCompletedOnboarding,
} from "@/lib/onboarding-storage";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type Panel = 1 | 2;

/**
 * Lightweight first-run welcome. Mount once from the shell; self-hides after
 * completion. Never mutates pantry or prefs.
 */
export function FirstRunWelcome() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>(1);

  useEffect(() => {
    // Client-only: localStorage is unavailable during SSR/prerender.
    const done = hasCompletedOnboarding();
    setOpen(!done);
    setReady(true);
  }, []);

  const finish = useCallback(
    (href?: string) => {
      completeOnboarding();
      setOpen(false);
      if (href) router.push(href);
    },
    [router],
  );

  if (!ready || !open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-bg/80 p-4 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      data-onboarding-panel={panel}
    >
      <Card
        glow
        className="w-full max-w-md animate-rise space-y-5 border border-border/80 shadow-glow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <Badge tone="accent">Welcome</Badge>
          <span className="text-xs text-fg-subtle">
            {panel} of 2 · this device only
          </span>
        </div>

        {panel === 1 ? (
          <div className="space-y-3">
            <h2
              id="onboarding-title"
              className="font-display text-balance text-2xl font-extrabold leading-tight tracking-tight text-fg sm:text-3xl"
            >
              Your ingredients. Endless possibilities
              <span className="text-accent">.</span>
            </h2>
            <p className="text-sm leading-relaxed text-fg-muted sm:text-base">
              Discover meals from ingredients you already have, or explore
              something new when you want inspiration. Kitchen lists and
              preferences stay on this device — they do not sync to a cloud
              account.
            </p>
            <p className="text-xs leading-relaxed text-fg-subtle">
              Demonstration pantry items and sample recipes may appear so the
              app isn&apos;t empty on first open. They were not added by you —
              edit or clear them anytime in Kitchen.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <h2
              id="onboarding-title"
              className="font-display text-balance text-2xl font-extrabold leading-tight tracking-tight text-fg"
            >
              Where do you want to start
              <span className="text-accent">?</span>
            </h2>
            <div className="grid gap-3">
              <PathCard
                title="Cook with what you have"
                points={[
                  "Add ingredients to My Kitchen.",
                  "Discover meals based on available ingredients.",
                  "See missing ingredients.",
                ]}
                cta="Explore My Kitchen"
                onClick={() => finish("/kitchen")}
              />
              <PathCard
                title="Discover something new"
                points={[
                  "Explore recipes and cuisines.",
                  "Find new meal ideas.",
                ]}
                cta="Explore Recipes"
                onClick={() => finish("/explore")}
                accentBorder
              />
            </div>
            <p className="text-xs leading-relaxed text-fg-subtle">
              Sample pantry and catalogue content is for demonstration on this
              device only — not a synced account kitchen.
            </p>
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-border/70 pt-4">
          {panel === 1 ? (
            <>
              <Button className="flex-1" onClick={() => setPanel(2)}>
                Continue
              </Button>
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => finish()}
              >
                Skip for now
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setPanel(1)}
              >
                Back
              </Button>
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => finish()}
              >
                Skip for now
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function PathCard({
  title,
  points,
  cta,
  onClick,
  accentBorder,
}: {
  title: string;
  points: string[];
  cta: string;
  onClick: () => void;
  accentBorder?: boolean;
}) {
  return (
    <div
      className={cn(
        "space-y-3 rounded-[var(--radius-card)] border bg-surface-raised/60 p-3.5",
        accentBorder ? "border-accent/35" : "border-border/80",
      )}
    >
      <h3 className="font-display text-base font-bold tracking-tight text-fg">
        {title}
      </h3>
      <ul className="space-y-1.5 text-sm text-fg-muted">
        {points.map((p) => (
          <li key={p} className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent" />
            <span>{p}</span>
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="w-full" onClick={onClick}>
        {cta}
      </Button>
    </div>
  );
}
