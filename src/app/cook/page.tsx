import { CookHubScreen } from "@/components/cook/cook-hub-screen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cook",
};

export default function CookPage() {
  return <CookHubScreen />;
}
