import { KitchenScreen } from "@/components/kitchen/kitchen-screen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Kitchen",
};

export default function KitchenPage() {
  return <KitchenScreen />;
}
