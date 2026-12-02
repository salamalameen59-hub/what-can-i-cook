import {
  ExploreScreen,
  ExploreScreenFromUrl,
} from "@/components/explore/explore-screen";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Explore",
};

export default function ExplorePage() {
  return (
    <Suspense fallback={<ExploreScreen />}>
      <ExploreScreenFromUrl />
    </Suspense>
  );
}
