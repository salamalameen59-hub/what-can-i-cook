"use client";

import { FirstRunWelcome } from "@/components/onboarding/first-run-welcome";
import { cn } from "@/lib/cn";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { BottomNav } from "./bottom-nav";
import { Header } from "./header";

/** True on `/cook/[id]` and nested routes (e.g. complete) — not bare `/cook`. */
function isCookFocusPath(pathname: string): boolean {
  return /^\/cook\/[^/]+/.test(pathname);
}

export function ShellFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const cookFocus = isCookFocusPath(pathname);

  return (
    <>
      {cookFocus ? null : <Header />}
      <main
        className={cn(
          "relative mx-auto w-full flex-1 px-4",
          // Cook focus stays phone-narrow; other screens use a bit more width on desktop.
          cookFocus ? "max-w-lg" : "max-w-lg lg:max-w-3xl",
          cookFocus
            ? "pb-[max(1rem,env(safe-area-inset-bottom))] pt-4"
            : "pb-24 pt-5 lg:pt-6",
        )}
      >
        {children}
      </main>
      {cookFocus ? null : <BottomNav />}
      {/* First-run only; self-gated via wcic-onboarding-v1 — never on cook-focus. */}
      {cookFocus ? null : <FirstRunWelcome />}
    </>
  );
}
