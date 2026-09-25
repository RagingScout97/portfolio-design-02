import { cn } from "@/lib/cn";

type HairlineProps = {
  className?: string;
  active?: boolean;
  vertical?: boolean;
};

export function Hairline({ className, active = false, vertical = false }: HairlineProps) {
  return (
    <div
      aria-hidden
      className={cn(
        vertical ? "w-px self-stretch" : "h-px w-full",
        active ? "bg-line-active" : "bg-line",
        className,
      )}
    />
  );
}
