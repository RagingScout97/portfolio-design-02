"use client";

import { useRef, useState } from "react";

import { StatusIndicator } from "@/components/system/StatusIndicator";
import { SystemLabel } from "@/components/system/SystemLabel";
import { triggerGlitch } from "@/features/glitch/glitchController";
import { cn } from "@/lib/cn";
import type {
  ExperienceContent,
  ExperienceRecord,
} from "@/types/experience";

type ExecutionTraceProps = {
  content: ExperienceContent;
};

/**
 * EXECUTION TRACE — system log through Amdocs role progression.
 * Current EXE.03 branches into concurrent Software Engineer + AI Platform Engineer.
 */
export function ExecutionTrace({ content }: ExecutionTraceProps) {
  const current =
    content.records.find((record) => record.state === "active") ??
    content.records[content.records.length - 1];
  const [activeId, setActiveId] = useState(current?.id ?? "");
  const metaRef = useRef<HTMLSpanElement>(null);

  const active =
    content.records.find((record) => record.id === activeId) ?? current;

  const selectRecord = (record: ExperienceRecord) => {
    setActiveId(record.id);
    triggerGlitch(metaRef.current, {
      durationMs: 160,
      overlayText: record.code.replace(".", "/"),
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
        {content.records.map((record) => (
          <span
            key={record.id}
            className={cn(
              "execution-bus__node",
              record.id === active?.id && "execution-bus__node--active",
              record.state === "active" && "execution-bus__node--live",
            )}
          />
        ))}
      </div>

      <div className="execution-trace__layout">
        <div className="execution-org">
          <div className="execution-org__meta">
            <SystemLabel tone="signal">
              {active?.periodStart ?? "——"}
            </SystemLabel>
            <span className="execution-org__rule" aria-hidden />
            {active?.state === "active" ? (
              <StatusIndicator
                state="online"
                label={active.stateLabel ?? "STATE / RUNNING"}
              />
            ) : (
              <StatusIndicator state="idle" label="STATE / COMPLETE" />
            )}
          </div>
          <p className="execution-org__name">{content.organization}</p>
          {content.organizationLegalName.toUpperCase() !== content.organization.toUpperCase() ? (
            <SystemLabel tone="muted" className="mt-2 block">
              {content.organizationLegalName}
            </SystemLabel>
          ) : null}
          {active?.periodLabel ? (
            <SystemLabel tone="dim" className="mt-3 block">
              {active.periodLabel}
            </SystemLabel>
          ) : null}

          {active?.state === "active" && active.concurrentBranches ? (
            <div className="execution-branch">
              <SystemLabel tone="dim" className="mb-2 block">
                CONCURRENT
              </SystemLabel>
              <span className="execution-branch__root">CURRENT ROLE</span>
              <span className="execution-branch__fork">
                {active.concurrentBranches.map((branch, index) => (
                  <span key={branch} className="execution-branch__arm">
                    {index === active.concurrentBranches!.length - 1
                      ? `└── ${branch}`
                      : `├── ${branch}`}
                  </span>
                ))}
              </span>
            </div>
          ) : null}
        </div>

        <div className="execution-tracks" role="list">
          {content.records.map((record, index) => (
            <div key={record.id} className="execution-step">
              {index > 0 ? (
                <span className="execution-step__connector" aria-hidden>
                  ↓
                </span>
              ) : null}
              <button
                type="button"
                role="listitem"
                className={cn(
                  "execution-record",
                  record.id === active?.id && "execution-record--active",
                  record.state === "active" && "execution-record--live",
                )}
                onMouseEnter={() => selectRecord(record)}
                onFocus={() => selectRecord(record)}
                onClick={() => selectRecord(record)}
              >
                <div className="execution-record__meta">
                  <SystemLabel tone="dim">{record.code}</SystemLabel>
                  <SystemLabel
                    tone={record.state === "active" ? "signal" : "dim"}
                  >
                    {record.periodLabel}
                  </SystemLabel>
                </div>
                <div className="execution-record__roles">
                  {record.roles.map((role, roleIndex) => (
                    <div key={role}>
                      {roleIndex > 0 ? (
                        <SystemLabel tone="dim" className="block py-0.5">
                          +
                        </SystemLabel>
                      ) : null}
                      <p className="execution-record__role">{role}</p>
                    </div>
                  ))}
                </div>
                {record.state === "active" ? (
                  <SystemLabel tone="signal" className="mt-1">
                    CURRENT / RUNNING
                  </SystemLabel>
                ) : null}
                {record.focus && record.id === active?.id ? (
                  <ul className="execution-record__focus">
                    {record.focus.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </button>
            </div>
          ))}
        </div>

        <aside className="execution-inspect" aria-live="polite">
          {active ? (
            <>
              <SystemLabel tone="signal">{active.inspection.title}</SystemLabel>
              <div className="mt-3 flex flex-col gap-1">
                {active.roles.map((role) => (
                  <p key={role} className="type-heading text-foreground">
                    {role}
                  </p>
                ))}
              </div>
              <SystemLabel tone="dim" className="mt-3 block">
                {active.periodLabel}
              </SystemLabel>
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

      {content.earlyLog ? (
        <div className="execution-early">
          <SystemLabel tone="dim">{content.earlyLog.label}</SystemLabel>
          <SystemLabel tone="muted" className="mt-2 block">
            {content.earlyLog.organization}
          </SystemLabel>
          <ul className="execution-early__list">
            {content.earlyLog.entries.map((entry) => (
              <li key={entry.id} className="execution-early__item">
                <span className="type-metadata text-foreground-muted">
                  {entry.role}
                </span>
                <span className="type-micro text-foreground-dim">
                  {entry.period}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
