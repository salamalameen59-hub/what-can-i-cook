import { cn } from "@/lib/cn";
import type { HTMLAttributes, ReactNode } from "react";

type CardProps = HTMLAttributes<HTMLElement> & {
  children: ReactNode;
  as?: "div" | "article" | "section";
  glow?: boolean;
};

export function Card({
  children,
  className,
  as: Comp = "div",
  glow = false,
  ...props
}: CardProps) {
  return (
    <Comp
      className={cn(
        "rounded-card border border-border bg-surface p-4 shadow-card",
        glow && "shadow-glow-sm border-accent/25",
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}
