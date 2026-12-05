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
  // `cn` only joins strings, so a caller's `p-*` can't reliably beat a default `p-4`.
  const callerPadding = /(^|\s)p-/.test(className ?? "");
  return (
    <Comp
      className={cn(
        "rounded-card border border-border bg-surface shadow-card",
        !callerPadding && "p-4",
        glow && "border-accent/20",
        className,
      )}
      {...props}
    >
      {children}
    </Comp>
  );
}
