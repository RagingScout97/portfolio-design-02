import { cn } from "@/lib/cn";

type CornerMarkProps = {
  className?: string;
  position?: "tl" | "tr" | "bl" | "br";
};

const positionClass: Record<NonNullable<CornerMarkProps["position"]>, string> = {
  tl: "top-0 left-0 border-t border-l",
  tr: "top-0 right-0 border-t border-r",
  bl: "bottom-0 left-0 border-b border-l",
  br: "bottom-0 right-0 border-b border-r",
};

/** Subtle L-bracket corner mark for framed regions. */
export function CornerMark({ className, position = "tl" }: CornerMarkProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute h-3 w-3 border-line",
        positionClass[position],
        className,
      )}
    />
  );
}
