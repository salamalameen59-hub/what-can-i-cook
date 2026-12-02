"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ExternalRecipeWithPantry } from "@/lib/external-pantry-match";
import { resolveOpenableExternalSourceUrl } from "@/lib/external-source-url";
import Image from "next/image";

type ExternalRecipeCardProps = {
  recipe: ExternalRecipeWithPantry;
};

function openOriginal(url: string) {
  const safe = resolveOpenableExternalSourceUrl(url);
  if (!safe) return;
  window.open(safe, "_blank", "noopener,noreferrer");
}

function availabilityCopy(recipe: ExternalRecipeWithPantry): {
  available: string;
  missing: string;
} {
  if (recipe.pantryMatchStatus === "pending") {
    return {
      available: "Checking My Kitchen…",
      missing: "—",
    };
  }
  const available =
    recipe.availableIngredients.length > 0
      ? recipe.availableIngredients.join(", ")
      : "None";
  const missing =
    recipe.missingIngredients.length > 0
      ? recipe.missingIngredients.join(", ")
      : "None";
  return { available, missing };
}

export function ExternalRecipeCard({ recipe }: ExternalRecipeCardProps) {
  const { available, missing } = availabilityCopy(recipe);
  const isSample = recipe.provider === "mock";
  const openableUrl = resolveOpenableExternalSourceUrl(recipe.publisher.url);
  const publisherName = recipe.publisher.name.trim();

  return (
    <Card as="article" className="overflow-hidden border border-border/80 p-0">
      <div className="relative aspect-[16/10] w-full">
        <Image
          src={recipe.imageUrl}
          alt={recipe.imageAlt}
          fill
          sizes="(max-width: 512px) 100vw, 480px"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-bg/85 via-transparent to-transparent" />
        <div className="absolute bottom-2 left-2 flex flex-wrap gap-1.5">
          <Badge tone="accent">External</Badge>
          {isSample ? <Badge tone="muted">Sample</Badge> : null}
          {recipe.timeMinutes != null ? (
            <Badge tone="neutral">{recipe.timeMinutes} min</Badge>
          ) : null}
          {recipe.cuisine ? (
            <Badge tone="muted">{recipe.cuisine}</Badge>
          ) : null}
        </div>
      </div>
      <div className="space-y-2 p-3.5">
        <h3 className="font-display text-base font-bold leading-snug tracking-tight sm:text-lg">
          {recipe.title}
        </h3>
        <p className="text-sm text-fg-muted">{recipe.description}</p>
        <p className="text-xs font-medium text-accent/90">
          {recipe.attributionLabel}
        </p>
        {isSample ? (
          <p className="text-xs text-fg-subtle">
            Sample discovery (mock provider) — not a live recipe API result.
          </p>
        ) : null}
        <p className="text-xs text-fg-subtle">
          <span className="text-fg-muted">Available: </span>
          {available}
        </p>
        <p className="text-xs text-fg-subtle">
          <span className="text-fg-muted">Missing: </span>
          {missing}
        </p>
        {publisherName ? (
          <p className="text-xs text-fg-subtle">
            Publisher: {publisherName}
          </p>
        ) : null}
        <div className="pt-1">
          {openableUrl ? (
            <Button
              variant="secondary"
              size="md"
              className="w-full"
              onClick={() => openOriginal(openableUrl)}
            >
              Open original recipe
            </Button>
          ) : (
            <p className="rounded-[var(--radius-card)] border border-border/60 bg-surface-raised/40 px-3 py-2 text-center text-xs text-fg-subtle">
              Original source link unavailable
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
