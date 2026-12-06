import { CookingModeScreen } from "@/components/cook/cooking-mode-screen";
import {
  getRecipeDetail,
  listRecipeDetailIds,
} from "@/data/mock-recipe-details";
import { isSuggestionRouteId } from "@/lib/recipe-routes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export function generateStaticParams() {
  return listRecipeDetailIds().map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/cook/[id]">): Promise<Metadata> {
  const { id } = await params;
  const recipe = getRecipeDetail(id);
  return {
    title: !recipe
      ? "Cooking Mode"
      : recipe.status === "incomplete"
        ? "Recipe not available yet"
        : `Cook · ${recipe.title}`,
  };
}

function CookFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-fg-muted">
      Loading Cooking Mode…
    </div>
  );
}

export default async function CookRecipePage({
  params,
}: PageProps<"/cook/[id]">) {
  const { id } = await params;
  // Temporary suggestion ids never resolve to a curated page.
  if (isSuggestionRouteId(id)) notFound();
  return (
    <Suspense fallback={<CookFallback />}>
      <CookingModeScreen recipeId={id} />
    </Suspense>
  );
}
