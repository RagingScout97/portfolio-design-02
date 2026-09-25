import { cn } from "@/lib/cn";

type StatusIndicatorProps = {
  state?: "online" | "idle" | "warn";
  label?: string;
  className?: string;
};

const stateDot: Record<NonNullable<StatusIndicatorProps["state"]>, string> = {
  online: "bg-signal",
  idle: "bg-foreground-dim",
  warn: "bg-error",
};

export function StatusIndicator({
  state = "online",
  label = "SYS.ONLINE",
  className,
}: StatusIndicatorProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 type-system-label text-foreground-muted",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", stateDot[state])}
      />
      {label}
    </span>
  );
}
