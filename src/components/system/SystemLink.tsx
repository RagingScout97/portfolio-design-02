import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type SystemLinkProps = {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
  showArrow?: boolean;
  locked?: boolean;
  lockedHint?: string;
};

export function SystemLink({
  children,
  href,
  onClick,
  className,
  showArrow = true,
  locked = false,
  lockedHint = "MODULE LOCKED",
}: SystemLinkProps) {
  if (locked) {
    return (
      <span
        className={cn("system-link system-link--locked", className)}
        aria-disabled="true"
        title={lockedHint}
      >
        <span>{children}</span>
        <span className="type-micro text-foreground-dim tracking-[0.12em]">
          [{lockedHint}]
        </span>
      </span>
    );
  }

  const content = (
    <>
      <span>{children}</span>
      {showArrow ? <span className="system-link__arrow">→</span> : null}
    </>
  );

  if (href) {
    return (
      <a href={href} className={cn("system-link", className)}>
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={cn("system-link", className)}>
      {content}
    </button>
  );
}
