import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type SystemLabelProps = {
  children: ReactNode;
  className?: string;
  as?: "span" | "p" | "div";
  tone?: "default" | "muted" | "dim" | "signal" | "error";
  id?: string;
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
  id,
}: SystemLabelProps) {
  return (
    <Tag id={id} className={cn("type-system-label", toneClass[tone], className)}>
      {children}
    </Tag>
  );
}
