"use client";

import { cn } from "@/lib/cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

/** Approved primary destinations — five items only. */
export const PRIMARY_NAV_ITEMS = [
  { href: "/", label: "Home", match: "home" as const },
  { href: "/kitchen", label: "Kitchen", match: "prefix" as const },
  { href: "/explore", label: "Explore", match: "prefix" as const },
  { href: "/cook", label: "Cook", match: "prefix" as const },
  { href: "/planner", label: "Planner", match: "prefix" as const },
] as const;

const icons = {
  Home: HomeIcon,
  Kitchen: KitchenIcon,
  Explore: ExploreIcon,
  Cook: CookIcon,
  Planner: PlannerIcon,
} as const;

export function isPrimaryNavActive(
  pathname: string,
  href: string,
  match: "home" | "prefix",
): boolean {
  if (match === "home") return pathname === "/" || pathname === "";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5 px-1 lg:max-w-3xl">
        {PRIMARY_NAV_ITEMS.map(({ href, label, match }) => {
          const Icon = icons[label];
          const active = isPrimaryNavActive(pathname, href, match);
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors sm:text-[11px]",
                active ? "text-accent" : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon active={active} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function HomeIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      <path
        d="M4.75 10.5 12 4.75l7.25 5.75V19a1.25 1.25 0 0 1-1.25 1.25h-3.5V14.5h-5V20.25h-3.5A1.25 1.25 0 0 1 4.75 19v-8.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
      />
    </svg>
  );
}

function KitchenIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      {/* Pantry / fridge silhouette — stroke weight matches sibling tab icons */}
      <rect
        x="6"
        y="3.75"
        width="12"
        height="16.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
      />
      <path
        d="M6 10.5h12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M9.25 7v2M9.25 13.5v3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ExploreIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      <circle
        cx="12"
        cy="12"
        r="8.25"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m10.2 13.8 1.1-3.5 3.5-1.1-1.1 3.5-3.5 1.1Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.25 : 0}
      />
    </svg>
  );
}

function CookIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      <path
        d="M7 11h10v7.25A1.75 1.75 0 0 1 15.25 20h-6.5A1.75 1.75 0 0 1 7 18.25V11Z"
        stroke="currentColor"
        strokeWidth="1.75"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.18 : 0}
      />
      <path
        d="M9 11V8.5a3 3 0 0 1 6 0V11"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M8 7.5c0-1 .7-2 2-2.5M16 7.5c0-1-.7-2-2-2.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function PlannerIcon({ active }: { active: boolean }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={
        active ? "drop-shadow-[0_0_6px_rgba(198,255,61,0.45)]" : undefined
      }
    >
      <rect
        x="4.75"
        y="5.75"
        width="14.5"
        height="13.5"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
        fill={active ? "currentColor" : "none"}
        fillOpacity={active ? 0.15 : 0}
      />
      <path
        d="M8 4.75v2.5M16 4.75v2.5M4.75 10h14.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      {active ? (
        <rect x="8" y="13" width="3" height="3" rx="0.5" fill="currentColor" />
      ) : null}
    </svg>
  );
}
