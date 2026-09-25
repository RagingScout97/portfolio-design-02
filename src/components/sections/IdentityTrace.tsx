"use client";

import { useRef, useState } from "react";

import { SystemLabel } from "@/components/system/SystemLabel";
import { triggerGlitch } from "@/features/glitch/glitchController";
import { identityContent } from "@/data/identity";
import { cn } from "@/lib/cn";
import type { IdentityTraceItem } from "@/types/identity";

/**
 * IDENTITY TRACE — editorial path through roles/domains.
 * Hover reveals context; brief corrupted label via glitch foundation.
 */
export function IdentityTrace() {
  const [activeId, setActiveId] = useState<string | null>(
    identityContent.trace[0]?.id ?? null,
  );
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const active =
    identityContent.trace.find((item) => item.id === activeId) ??
    identityContent.trace[0];

  return (
    <div className="identity-trace">
      <SystemLabel tone="muted">IDENTITY TRACE</SystemLabel>

      <div className="identity-trace__layout">
        <ol className="identity-trace__path" aria-label="Identity path">
          {identityContent.trace.map((item, index) => (
            <li key={item.id} className="identity-trace__step">
              {index > 0 ? (
                <span className="identity-trace__connector" aria-hidden>
                  ↓
                </span>
              ) : null}
              <TraceNode
                item={item}
                active={item.id === active?.id}
                buttonRef={(el) => {
                  labelRefs.current[item.id] = el;
                }}
                onActivate={() => {
                  setActiveId(item.id);
                  triggerGlitch(labelRefs.current[item.id], {
                    durationMs: 180,
                    overlayText: item.glitchLabel,
                  });
                }}
              />
            </li>
          ))}
        </ol>

        <aside className="identity-trace__context" aria-live="polite">
          {active ? (
            <>
              <SystemLabel tone="signal">{active.annotation}</SystemLabel>
              <ul className="identity-trace__details">
                {active.details.map((detail) => (
                  <li key={detail} className="type-metadata text-foreground-muted">
                    <span className="text-foreground-dim">→ </span>
                    {detail}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function TraceNode({
  item,
  active,
  onActivate,
  buttonRef,
}: {
  item: IdentityTraceItem;
  active: boolean;
  onActivate: () => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
}) {
  return (
    <button
      type="button"
      ref={buttonRef}
      data-glitch-text={item.glitchLabel}
      className={cn(
        "identity-trace__node type-heading",
        active && "identity-trace__node--active",
      )}
      onMouseEnter={onActivate}
      onFocus={onActivate}
    >
      {item.label}
    </button>
  );
}
