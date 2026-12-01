"use client";

import { useEffect, useState } from "react";

import { StatusIndicator } from "@/components/system/StatusIndicator";
import { SystemLabel } from "@/components/system/SystemLabel";

function formatClock(date: Date): string {
  return date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function getOffsetLabel(): string {
  const offsetMin = -new Date().getTimezoneOffset();
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hours = String(Math.floor(abs / 60)).padStart(2, "0");
  const mins = String(abs % 60).padStart(2, "0");
  return `IND / UTC${sign}${hours}:${mins}`;
}

export function SystemStatus() {
  // Placeholders on the server; real time/zone only after mount (avoids hydration mismatch).
  const [clock, setClock] = useState("--:--:--");
  const [offset, setOffset] = useState("IND / UTC");

  useEffect(() => {
    const tick = () => setClock(formatClock(new Date()));
    const first = window.setTimeout(() => {
      tick();
      setOffset(getOffsetLabel());
    }, 0);
    const id = window.setInterval(tick, 1000);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  return (
    <div className="flex flex-col items-end gap-1 text-right">
      <StatusIndicator />
      <SystemLabel tone="dim" className="!normal-case tracking-[0.08em]">
        {clock}
      </SystemLabel>
      <SystemLabel tone="dim">{offset}</SystemLabel>
    </div>
  );
}
