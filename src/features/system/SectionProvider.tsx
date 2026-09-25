"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { availableNavigation } from "@/data/navigation";

type SectionState = {
  activeId: string;
  code: string;
  label: string;
  progress: number;
};

const SectionContext = createContext<SectionState>({
  activeId: "root",
  code: "00",
  label: "ROOT",
  progress: 0,
});

export function useSectionState(): SectionState {
  return useContext(SectionContext);
}

type SectionProviderProps = {
  children: ReactNode;
};

/**
 * Lightweight section awareness via IntersectionObserver.
 * Updates React state only when the active section changes — not on every scroll tick.
 */
export function SectionProvider({ children }: SectionProviderProps) {
  const sections = availableNavigation;
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "root");

  useEffect(() => {
    const ids = sections.map((item) => item.id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (elements.length === 0) {
      return;
    }

    const ratios = new Map<string, number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        }

        let nextId = ids[0];
        let best = -1;
        for (const id of ids) {
          const ratio = ratios.get(id) ?? 0;
          if (ratio > best) {
            best = ratio;
            nextId = id;
          }
        }

        setActiveId((current) => (current === nextId ? current : nextId));
      },
      {
        root: null,
        rootMargin: "-28% 0px -48% 0px",
        threshold: [0, 0.15, 0.35, 0.55, 0.75],
      },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  const value = useMemo(() => {
    const index = Math.max(
      0,
      sections.findIndex((item) => item.id === activeId),
    );
    const current = sections[index] ?? sections[0];
    const progress =
      sections.length <= 1
        ? 0
        : Math.round((index / (sections.length - 1)) * 100);

    return {
      activeId: current?.id ?? "root",
      code: current?.code ?? "00",
      label: current?.label ?? "ROOT",
      progress,
    };
  }, [activeId, sections]);

  return (
    <SectionContext.Provider value={value}>{children}</SectionContext.Provider>
  );
}
