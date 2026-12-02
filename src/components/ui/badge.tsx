import { cn } from "@/lib/cn";
import type { HTMLAttributes, ReactNode } from "react";

type BadgeTone = "neutral" | "accent" | "muted";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  children: ReactNode;
  tone?: BadgeTone;
};

const toneClasses: Record<BadgeTone, string> = {
  neutral: "bg-surface-raised text-fg-muted border-border",
  accent: "bg-accent/15 text-accent border-accent/30",
  muted: "bg-transparent text-fg-subtle border-border/70",
};

export function Badge({
  children,
  tone = "neutral",
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide",
        toneClasses[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
