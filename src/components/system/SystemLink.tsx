import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type SystemLinkProps = {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  className?: string;
  showArrow?: boolean;
};

export function SystemLink({
  children,
  href,
  onClick,
  className,
  showArrow = true,
}: SystemLinkProps) {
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
