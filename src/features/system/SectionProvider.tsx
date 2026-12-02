"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { NavItem } from "@/types/navigation";
import {
  getHashModuleId,
  scrollToModule,
} from "@/features/system/navigate";

type SectionState = {
  activeId: string;
  code: string;
  label: string;
  progress: number;
  /** All nav items (admin-editable), including unavailable ones. */
  navigation: NavItem[];
  navigateTo: (id: string) => boolean;
};

const SectionContext = createContext<SectionState>({
  activeId: "root",
  code: "00",
  label: "ROOT",
  progress: 0,
  navigation: [],
  navigateTo: () => false,
});

export function useSectionState(): SectionState {
  return useContext(SectionContext);
}

type SectionProviderProps = {
  navigation: NavItem[];
  children: ReactNode;
};

/**
 * Lightweight section awareness via IntersectionObserver.
 * Updates React state only when the active section changes — not on every scroll tick.
 * Deep links: /#root | /#identity | /#experience
 */
export function SectionProvider({ navigation, children }: SectionProviderProps) {
  const sections = useMemo(
    () => navigation.filter((item) => item.available),
    [navigation],
  );
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "root");

  const navigateTo = useCallback(
    (id: string) => {
      const target = navigation.find((item) => item.id === id);
      if (!target?.available) {
        return false;
      }

      const ok = scrollToModule(id);
      if (ok) {
        setActiveId(id);
      }
      return ok;
    },
    [navigation],
  );

  useEffect(() => {
    const hashId = getHashModuleId();
    if (hashId && sections.some((item) => item.id === hashId)) {
      // Defer until layout is ready so scroll-margin applies
      const frame = window.requestAnimationFrame(() => {
        scrollToModule(hashId);
        setActiveId(hashId);
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [sections]);

  useEffect(() => {
    const onHashChange = () => {
      const hashId = getHashModuleId();
      if (hashId && sections.some((item) => item.id === hashId)) {
        scrollToModule(hashId);
        setActiveId(hashId);
      }
    };

    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [sections]);

  // Scroll-driven tracking. Sections mount after the boot sequence, so look them
  // up on every tick instead of once at mount (the old observer found none).
  // Also publishes page scroll progress as --scroll (0..1) for CSS.
  useEffect(() => {
    const ids = sections.map((item) => item.id);
    const doc = document.documentElement;
    let raf = 0;

    const update = () => {
      raf = 0;
      const max = doc.scrollHeight - window.innerHeight;
      doc.style.setProperty("--scroll", (max > 0 ? Math.min(1, window.scrollY / max) : 0).toFixed(4));
      const line = window.innerHeight * 0.4;
      let nextId = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) nextId = id;
      }
      setActiveId((current) => (current === nextId ? current : nextId));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mo.disconnect();
    };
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
      navigation,
      navigateTo,
    };
  }, [activeId, navigateTo, navigation, sections]);

  return (
    <SectionContext.Provider value={value}>{children}</SectionContext.Provider>
  );
}
