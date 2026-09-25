import { cn } from "@/lib/cn";

type IndexLabelProps = {
  code: string;
  label?: string;
  className?: string;
};

/** e.g. 00 / ROOT */
export function IndexLabel({ code, label, className }: IndexLabelProps) {
  return (
    <span className={cn("type-metadata text-foreground-muted", className)}>
      <span className="text-foreground">{code}</span>
      {label ? (
        <>
          <span className="text-foreground-dim"> / </span>
          <span>{label}</span>
        </>
      ) : null}
    </span>
  );
}
