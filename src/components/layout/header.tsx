"use client";

import { cn } from "@/lib/cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Brand + Profile. Kitchen is a primary bottom-nav destination;
 * Profile stays reachable from every screen that shows this header
 * (hidden only on cook-focus routes via ShellFrame).
 */
export function Header() {
  const pathname = usePathname();
  const profileActive =
    pathname === "/profile" || pathname.startsWith("/profile/");

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-lg items-center justify-between px-4 lg:max-w-3xl">
        <Link
          href="/"
          className="font-display text-lg font-bold tracking-tight text-fg"
        >
          What Can I Cook<span className="text-accent">?</span>
        </Link>
        <Link
          href="/profile"
          aria-current={profileActive ? "page" : undefined}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors",
            profileActive
              ? "border-accent/50 bg-accent/10 text-accent"
              : "border-border bg-surface text-fg-muted hover:border-accent/40 hover:text-accent",
          )}
        >
          <ProfileGlyph active={profileActive} />
          Profile
        </Link>
      </div>
    </header>
  );
}

function ProfileGlyph({ active }: { active: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      <circle
        cx="12"
        cy="9"
        r="3.25"
        stroke="currentColor"
        strokeWidth="1.75"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.2 : 0}
      />
      <path
        d="M5.75 18.5c1.4-2.4 3.5-3.5 6.25-3.5s4.85 1.1 6.25 3.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
