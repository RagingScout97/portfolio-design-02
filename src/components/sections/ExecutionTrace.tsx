"use client";

import { useRef, useState } from "react";

import { SystemLabel } from "@/components/system/SystemLabel";
import { StatusIndicator } from "@/components/system/StatusIndicator";
import { triggerGlitch } from "@/features/glitch/glitchController";
import { cn } from "@/lib/cn";
import type { ExperienceModule, ExperienceTrack } from "@/types/experience";

/**
 * EXECUTION TRACE — system bus through experience records.
 * Parallel tracks under one organization (M-DOCS).
 */
export function ExecutionTrace({ module }: { module: ExperienceModule }) {
  const [activeId, setActiveId] = useState(module.tracks[0]?.id ?? "");
  const metaRef = useRef<HTMLSpanElement>(null);

  const active =
    module.tracks.find((track) => track.id === activeId) ?? module.tracks[0];

  const selectTrack = (track: ExperienceTrack) => {
    setActiveId(track.id);
    triggerGlitch(metaRef.current, {
      durationMs: 160,
      overlayText: track.code.replace(".", "/"),
    });
  };

  return (
    <div className="execution-trace">
      <div className="execution-trace__head">
        <SystemLabel tone="muted">EXECUTION TRACE</SystemLabel>
        <span
          ref={metaRef}
          data-glitch-text={active?.code}
          className="type-micro text-foreground-dim"
        >
          {active?.code ?? "EXE.--"}
        </span>
      </div>

      <div className="execution-bus" aria-hidden>
        <span className="execution-bus__line" />
        {module.tracks.map((track) => (
          <span
            key={track.id}
            className={cn(
              "execution-bus__node",
              track.id === active?.id && "execution-bus__node--active",
            )}
          />
        ))}
      </div>

      <div className="execution-trace__layout">
        <div className="execution-org">
          <div className="execution-org__meta">
            <SystemLabel tone="signal">{module.period}</SystemLabel>
            <span className="execution-org__rule" aria-hidden />
            {module.state === "active" ? (
              <StatusIndicator state="online" label={module.stateLabel} />
            ) : (
              <StatusIndicator state="idle" label={module.stateLabel} />
            )}
          </div>
          <p className="execution-org__name">{module.organization}</p>
          <SystemLabel tone="dim" className="mt-2">
            PARALLEL TRACK
          </SystemLabel>

          <div className="execution-branch" aria-hidden>
            <span className="execution-branch__root">SOFTWARE</span>
            <span className="execution-branch__fork">
              <span className="execution-branch__arm">├── DEVELOPMENT</span>
              <span className="execution-branch__arm">└── AI PLATFORM</span>
            </span>
          </div>
        </div>

        <div className="execution-tracks" role="list">
          {module.tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              role="listitem"
              className={cn(
                "execution-record",
                track.id === active?.id && "execution-record--active",
              )}
              onMouseEnter={() => selectTrack(track)}
              onFocus={() => selectTrack(track)}
              onClick={() => selectTrack(track)}
            >
              <SystemLabel tone="dim">{track.code}</SystemLabel>
              <p className="execution-record__role">{track.role}</p>
              <ul className="execution-record__focus">
                {track.focus.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </button>
          ))}
        </div>

        <aside className="execution-inspect" aria-live="polite">
          {active ? (
            <>
              <SystemLabel tone="signal">{active.inspection.title}</SystemLabel>
              <p className="type-heading mt-3 text-foreground">{active.role}</p>
              <ul className="execution-inspect__list">
                {active.inspection.items.map((item) => (
                  <li key={item} className="type-metadata text-foreground-muted">
                    <span className="text-foreground-dim">→ </span>
                    {item}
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
