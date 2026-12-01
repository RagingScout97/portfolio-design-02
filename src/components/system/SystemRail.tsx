"use client";

import { navigation } from "@/data/navigation";
import { useSectionState } from "@/features/system/SectionProvider";
import { cn } from "@/lib/cn";

/**
 * Vertical system rail on the left edge — replaces the top bar so chrome never
 * sits on top of content. Codes stack down the rail; the active module spells
 * its name sideways; a hairline fills with scroll (--scroll set by SectionProvider).
 */
export function SystemRail() {
  const { activeId, navigateTo } = useSectionState();

  return (
    <nav className="system-rail" aria-label="Sections">
      <a href="#root" className="system-rail__mark" onClick={(e) => navigateTo("root") && e.preventDefault()}>
        R97
      </a>

      <ol className="system-rail__list">
        {navigation.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              {item.available ? (
                <a
                  href={item.href}
                  className={cn("system-rail__item", active && "is-active")}
                  aria-current={active ? "location" : undefined}
                  onClick={(e) => navigateTo(item.id) && e.preventDefault()}
                >
                  <span className="system-rail__code">{item.code}</span>
                  <span className="system-rail__label">{item.label}</span>
                </a>
              ) : (
                <span className="system-rail__item is-locked" title={`${item.label} — not built yet`}>
                  <span className="system-rail__code">{item.code}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <span className="system-rail__progress" aria-hidden>
        <span className="system-rail__progress-fill" />
      </span>
    </nav>
  );
}
