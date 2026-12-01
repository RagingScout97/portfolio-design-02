"use client";

import { useState } from "react";

import { getPrefersReducedMotion } from "@/lib/motion";

type Status = "idle" | "sent" | "copy-failed";

/**
 * No backend yet: the composer copies your message and opens the owner's
 * LinkedIn profile so you can paste it there. The message "transmits" by
 * flying off as character packets.
 */
export function UplinkComposer({ href, label }: { href: string; label: string }) {
  const [text, setText] = useState("");
  const [packets, setPackets] = useState<{ id: number; text: string } | null>(null);
  const [status, setStatus] = useState<Status>("idle");

  const transmit = async () => {
    const message = text.trim();
    if (!message) return;
    let copied = true;
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      copied = false;
    }
    window.open(href, "_blank", "noopener,noreferrer");
    setStatus(copied ? "sent" : "copy-failed");
    if (!getPrefersReducedMotion()) {
      setPackets({ id: Date.now(), text: message.slice(0, 80) });
      window.setTimeout(() => setPackets(null), 1400);
    }
    setText("");
  };

  return (
    <form
      className="uplink-composer"
      onSubmit={(e) => {
        e.preventDefault();
        void transmit();
      }}
    >
      <label htmlFor="uplink-message" className="uplink-composer__label">
        compose signal
      </label>
      <div className="uplink-composer__field">
        <textarea
          id="uplink-message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={600}
          placeholder="Hey Prakhar — "
        />
        {packets ? (
          <div key={packets.id} className="uplink-packets" aria-hidden>
            {Array.from(packets.text).map((ch, i) => (
              <span key={i} style={{ animationDelay: `${i * 12}ms` }}>
                {ch === " " ? " " : ch}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="uplink-composer__actions">
        <button type="submit" className="uplink-composer__send" disabled={!text.trim()}>
          transmit via {label} ↗
        </button>
        <p className="uplink-composer__note" role="status">
          {status === "sent"
            ? `Copied. Paste it into a ${label} message.`
            : status === "copy-failed"
              ? `Couldn't copy automatically. ${label} is open in a new tab.`
              : `Copies your message and opens ${label}.`}
        </p>
      </div>
    </form>
  );
}
