import { CookingCompletionScreen } from "@/components/cook/cooking-completion-screen";
import {
  getRecipeDetail,
  listRecipeDetailIds,
} from "@/data/mock-recipe-details";
import { isSuggestionRouteId } from "@/lib/recipe-routes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return listRecipeDetailIds().map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/cook/[id]/complete">): Promise<Metadata> {
  const { id } = await params;
  const recipe = getRecipeDetail(id);
  return {
    title: !recipe
      ? "Cook complete"
      : recipe.status === "incomplete"
        ? "Recipe not available yet"
        : `You made it · ${recipe.title}`,
  };
}

export default async function CookCompletePage({
  params,
}: PageProps<"/cook/[id]/complete">) {
  const { id } = await params;
  // Temporary suggestion ids never resolve to a curated page.
  if (isSuggestionRouteId(id)) notFound();
  return <CookingCompletionScreen recipeId={id} />;
}
