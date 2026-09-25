import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type SystemLabelProps = {
  children: ReactNode;
  className?: string;
  as?: "span" | "p" | "div";
  tone?: "default" | "muted" | "dim" | "signal" | "error";
};

const toneClass: Record<NonNullable<SystemLabelProps["tone"]>, string> = {
  default: "text-foreground",
  muted: "text-foreground-muted",
  dim: "text-foreground-dim",
  signal: "text-signal",
  error: "text-error",
};

export function SystemLabel({
  children,
  className,
  as: Tag = "span",
  tone = "muted",
}: SystemLabelProps) {
  return (
    <Tag className={cn("type-system-label", toneClass[tone], className)}>
      {children}
    </Tag>
  );
}
