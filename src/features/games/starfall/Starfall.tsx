"use client";

import { useEffect, useRef, useState } from "react";

import { StarfallEngine, type SfEnd, type SfState } from "./engine";
import styles from "./starfall.module.css";

const KEY = "starfall.v1";
const TOP = 5;

type Run = { score: number; wave: number; at: number };

function loadBoard(): Run[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (r): r is Run =>
          !!r && typeof r.score === "number" && typeof r.wave === "number" && typeof r.at === "number",
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP);
  } catch {
    return [];
  }
}

function saveBoard(list: Run[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** 03 / PLAY — Starfall: endless retro shooter. */
export function Starfall() {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const engine = useRef<StarfallEngine | null>(null);
  const [state, setState] = useState<SfState>("title");
  const [board, setBoard] = useState<Run[]>([]);
  const [last, setLast] = useState<(SfEnd & { rank: number }) | null>(null);
  const [announce, setAnnounce] = useState("");

  useEffect(() => {
    const restore = () => setBoard(loadBoard());
    restore();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    let stopIdle = () => {};
    let visible = false;
    const e = new StarfallEngine(canvas, {
      onState: (s) => {
        setState(s);
        stopIdle();
        if (s === "title" && visible) stopIdle = e.idle();
      },
      onEnd: (r) => {
        const run: Run = { score: r.score, wave: r.wave, at: Date.now() };
        const list = [...loadBoard(), run].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, TOP);
        saveBoard(list);
        setBoard(list);
        const rank = list.indexOf(run) + 1;
        setLast({ ...r, rank });
        setAnnounce(`Game over. Score ${r.score}, wave ${r.wave}.${rank === 1 ? " New high score." : ""}`);
      },
    });
    engine.current = e;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    e.reduced = mq.matches;
    const onMq = () => (e.reduced = mq.matches);
    mq.addEventListener("change", onMq);
    const ro = new ResizeObserver(() => e.resize());
    ro.observe(canvas);
    e.resize();

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          e.pause();
          stopIdle();
          stopIdle = () => {};
        } else if (e.state === "title") {
          stopIdle();
          stopIdle = e.idle();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(root);
    const onVis = () => {
      if (document.hidden) e.pause();
    };
    document.addEventListener("visibilitychange", onVis);
    const onBlur = () => e.pause();
    window.addEventListener("blur", onBlur);

    return () => {
      stopIdle();
      mq.removeEventListener("change", onMq);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      e.destroy();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    if (state === "play") canvasRef.current?.focus({ preventScroll: true });
    else if (state === "paused" || state === "over") primaryRef.current?.focus({ preventScroll: true });
  }, [state]);

  const start = () => {
    setLast(null);
    engine.current?.start();
    setAnnounce("Wave 1.");
  };

  const best = board[0]?.score ?? 0;

  return (
    <section
      ref={rootRef}
      className={`${styles.root} ${state === "play" ? styles.playing : ""}`}
      aria-label="Starfall, retro shooter"
      data-lenis-prevent={state === "play" ? "" : undefined}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        tabIndex={0}
        aria-label="Starfall arena. Arrow keys or A and D to move, Space to fire, P to pause. Or drag with mouse or finger; hold to fire."
      />

      {state === "play" && (
        <button
          type="button"
          className={styles.pauseBtn}
          onClick={() => engine.current?.pause()}
          aria-label="Pause"
        >
          II
        </button>
      )}

      {state === "title" && (
        <div className={styles.panel}>
          <header className={styles.head}>
            <h3 className={styles.title}>Starfall</h3>
            <span className={styles.dim}>Hi {String(best).padStart(6, "0")}</span>
          </header>
          <p className={styles.blurb}>
            Endless waves fall from above. Hold the line. Boss every 5th wave.
          </p>
          <ul className={styles.keys}>
            <li>
              <kbd>←</kbd>
              <kbd>→</kbd> / <kbd>A</kbd>
              <kbd>D</kbd> move
            </li>
            <li>
              <kbd>Space</kbd> fire · <kbd>P</kbd> pause
            </li>
            <li>Mouse / touch: drag to steer, hold to fire</li>
            <li className={styles.legend}>
              <span>
                <i className={styles.pW}>W</i> 3-way
              </span>
              <span>
                <i className={styles.pR}>R</i> rapid
              </span>
              <span>
                <i className={styles.pS}>S</i> shield
              </span>
              <span>
                <i className={styles.pL}>+</i> life
              </span>
            </li>
          </ul>
          <Board board={board} />
          <div className={styles.actions}>
            <button ref={primaryRef} type="button" className={`${styles.btn} ${styles.primary}`} onClick={start}>
              Insert coin
            </button>
          </div>
        </div>
      )}

      {state === "paused" && (
        <div className={`${styles.panel} ${styles.center}`} role="dialog" aria-label="Paused">
          <h3 className={styles.title}>Paused</h3>
          <div className={styles.actions}>
            <button
              ref={primaryRef}
              type="button"
              className={`${styles.btn} ${styles.primary}`}
              onClick={() => engine.current?.resume()}
            >
              Resume
            </button>
            <button type="button" className={styles.btn} onClick={start}>
              Restart
            </button>
            <button type="button" className={styles.btn} onClick={() => engine.current?.quit()}>
              Quit
            </button>
          </div>
        </div>
      )}

      {state === "over" && last && (
        <div className={styles.panel} role="dialog" aria-label="Game over">
          <header className={styles.head}>
            <h3 className={styles.title}>Game over</h3>
            {last.rank === 1 && last.score > 0 ? (
              <span className={styles.badge}>New high score</span>
            ) : last.rank > 0 ? (
              <span className={styles.dim}>#{last.rank} on board</span>
            ) : null}
          </header>
          <p className={styles.big}>{String(last.score).padStart(6, "0")}</p>
          <p className={styles.dim}>
            Wave {last.wave} · {last.kills} kills
          </p>
          <Board board={board} />
          <div className={styles.actions}>
            <button ref={primaryRef} type="button" className={`${styles.btn} ${styles.primary}`} onClick={start}>
              Play again
            </button>
            <button type="button" className={styles.btn} onClick={() => engine.current?.quit()}>
              Title
            </button>
          </div>
        </div>
      )}

      <div className={styles.sr} role="status" aria-live="polite">
        {announce}
      </div>
    </section>
  );
}

function Board({ board }: { board: Run[] }) {
  if (!board.length) return <p className={styles.dim}>No scores yet.</p>;
  return (
    <ol className={styles.board} aria-label="High scores">
      {board.map((r, i) => (
        <li key={`${r.at}-${i}`}>
          <span>{i + 1}</span>
          <b>{String(r.score).padStart(6, "0")}</b>
          <span>W{r.wave}</span>
        </li>
      ))}
    </ol>
  );
}
