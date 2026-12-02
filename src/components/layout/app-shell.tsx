import type { ReactNode } from "react";
import { ShellFrame } from "./shell-frame";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-1 flex-col bg-bg text-fg">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,_rgba(198,255,61,0.12),_transparent_60%)]"
      />
      <ShellFrame>{children}</ShellFrame>
    </div>
  );
}
