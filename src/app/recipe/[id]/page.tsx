import { RecipeDetailScreen } from "@/components/recipe/recipe-detail-screen";
import { listRecipeDetailIds } from "@/data/mock-recipe-details";
import { isSuggestionRouteId } from "@/lib/recipe-routes";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export function generateStaticParams() {
  return listRecipeDetailIds().map((id) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/recipe/[id]">): Promise<Metadata> {
  const { id } = await params;
  return {
    title: "Recipe",
    description: `Recipe details for ${id}`,
  };
}

export default async function RecipePage({
  params,
}: PageProps<"/recipe/[id]">) {
  const { id } = await params;
  // Temporary suggestion ids never resolve to a curated page.
  if (isSuggestionRouteId(id)) notFound();
  return <RecipeDetailScreen recipeId={id} />;
}
