"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

type RecipeUnavailableProps = {
  title: string;
  heading: string;
  body: string;
  /** Extra notes or actions about data the user already has for this recipe. */
  children?: ReactNode;
  secondaryHref?: string;
  secondaryLabel?: string;
};

/** Honest state for recipes whose ingredients and steps aren't finished. */
export function RecipeUnavailable({
  title,
  heading,
  body,
  children,
  secondaryHref,
  secondaryLabel,
}: RecipeUnavailableProps) {
  const router = useRouter();
  return (
    <div className="animate-rise space-y-5 pb-2" data-recipe-unavailable>
      <div className="space-y-3">
        <Badge tone="accent">Not available yet</Badge>
        <p className="text-sm font-medium uppercase tracking-[0.16em] text-fg-subtle">
          {title}
        </p>
        <h1 className="font-display text-balance text-3xl font-extrabold leading-[1.08] tracking-tight">
          {heading}
        </h1>
        <p className="max-w-md text-base leading-relaxed text-fg-muted">
          {body}
        </p>
      </div>
      {children ? <Card className="space-y-3">{children}</Card> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/explore"
          className="inline-flex h-11 items-center justify-center rounded-full bg-accent px-4 text-sm font-semibold tracking-tight text-ink shadow-glow-sm transition-colors hover:bg-accent-bright focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          Browse available recipes
        </Link>
        {secondaryHref && secondaryLabel ? (
          <Link
            href={secondaryHref}
            className="inline-flex h-11 items-center px-2 text-sm font-medium text-accent hover:text-accent-bright"
          >
            {secondaryLabel}
          </Link>
        ) : (
          <Button variant="ghost" onClick={() => router.back()}>
            Go back
          </Button>
        )}
      </div>
    </div>
  );
}
