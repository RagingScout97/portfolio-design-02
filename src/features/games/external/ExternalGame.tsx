"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./external.module.css";

export type ExternalGameProps = {
  title: string;
  /** Live game URL — loaded into the tile only after "Play here", never on page load. */
  url: string;
  /** Static preview screenshot under /public. */
  poster: string;
  blurb: string;
  /** Short control hints, e.g. ["WASD move", "P pause"]. */
  keys: string[];
  /** Optional caveat line, e.g. "Best on desktop". */
  note?: string;
  /** Layout size the game is rendered at before being scaled down to fit the tile. */
  frame: { w: number; h: number };
};

/**
 * A mini display for a game that lives on its own site: preview + info, then the real game
 * played in place (scaled-down iframe), fullscreen, or on its own page.
 */
export function ExternalGame({ title, url, poster, blurb, keys, note, frame }: ExternalGameProps) {
  const [playing, setPlaying] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Scale the fixed-size iframe to cover the screen area (and re-fit in fullscreen).
  useEffect(() => {
    const screen = screenRef.current;
    if (!playing || !screen) return;
    const fit = () => {
      const iframe = iframeRef.current;
      if (!iframe) return;
      const { clientWidth: w, clientHeight: h } = screen;
      const s = Math.min(w / frame.w, h / frame.h);
      iframe.style.width = `${w / s}px`;
      iframe.style.height = `${h / s}px`;
      iframe.style.transform = `scale(${s})`;
    };
    const ro = new ResizeObserver(fit);
    ro.observe(screen);
    fit();
    return () => ro.disconnect();
  }, [playing, frame.w, frame.h]);

  const fullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().then(() => iframeRef.current?.focus());
  };

  const stop = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    setPlaying(false);
  };

  return (
    <section ref={rootRef} className={styles.root} aria-label={`${title} game`}>
      {playing ? (
        <>
          <div ref={screenRef} className={styles.screen}>
            <iframe
              ref={iframeRef}
              className={styles.iframe}
              src={url}
              title={`${title} (live game)`}
              allow="fullscreen; gamepad; autoplay"
              style={{ width: frame.w, height: frame.h }}
              onLoad={() => iframeRef.current?.focus()}
            />
          </div>
          <div className={styles.bar}>
            <span className={styles.live}>{title}</span>
            <button type="button" className={styles.chip} onClick={fullscreen}>
              Fullscreen
            </button>
            <a className={styles.chip} href={url} target="_blank" rel="noreferrer">
              Open ↗
            </a>
            <button type="button" className={styles.chip} onClick={stop} aria-label={`Close ${title}`}>
              ✕
            </button>
          </div>
        </>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- static preview, sized by CSS */}
          <img className={styles.poster} src={poster} alt="" loading="lazy" decoding="async" />
          <div className={styles.panel}>
            <header className={styles.head}>
              <h3 className={styles.title}>{title}</h3>
              <span className={styles.tag}>Live build</span>
            </header>
            <p className={styles.blurb}>{blurb}</p>
            <ul className={styles.keys}>
              {keys.map((k) => (
                <li key={k}>{k}</li>
              ))}
            </ul>
            {note && <p className={styles.dim}>{note}</p>}
            <div className={styles.actions}>
              <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={() => setPlaying(true)}>
                Play here
              </button>
              <a className={styles.btn} href={url} target="_blank" rel="noreferrer">
                Full game ↗
              </a>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
