"use client";

import { cn } from "@/lib/cn";
import { useEffect } from "react";

type ToastProps = {
  message: string | null;
  onDismiss: () => void;
  durationMs?: number;
};

export function Toast({ message, onDismiss, durationMs = 2800 }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const id = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(id);
  }, [message, onDismiss, durationMs]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "fixed inset-x-0 bottom-[5.5rem] z-50 mx-auto w-[min(100%-2rem,28rem)]",
        "animate-rise rounded-2xl border border-accent/30 bg-surface-raised/95 px-4 py-3",
        "text-sm font-medium text-fg shadow-glow-sm backdrop-blur-md",
      )}
    >
      {message}
    </div>
  );
}
