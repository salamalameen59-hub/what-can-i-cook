import { PlannerScreen } from "@/components/planner/planner-screen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Planner",
};

export default function PlannerPage() {
  return <PlannerScreen />;
}
