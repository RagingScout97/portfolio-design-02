import { cn } from "@/lib/cn";

/**
 * Text split into hoverable glyphs for the page-wide construction lines
 * (see features/wire/WireLayer). Screen readers get the whole string.
 */
export function WireText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("wire-text", className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {Array.from(text).map((ch, i) =>
          ch === " " ? (
            <span key={i}> </span>
          ) : (
            <span key={i} data-wire-char className="wire-char">
              {ch}
            </span>
          ),
        )}
      </span>
    </span>
  );
}
