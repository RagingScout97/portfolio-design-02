"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import styles from "./reflex.module.css";

type Mode = "reaction" | "clicks";
type RPhase = "idle" | "wait" | "go" | "early" | "shown" | "done";
type CPhase = "ready" | "run" | "done";

const ROUNDS = 5;
const DURATIONS = [5, 10, 30, 60];
const KEY = "reflex.v1";

type Board = {
  bestAvg: number | null;
  bestSingle: number | null;
  recent: number[];
  cps: Record<string, number>;
};

const empty = (): Board => ({ bestAvg: null, bestSingle: null, recent: [], cps: {} });

function load(): Board {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Board> | null;
    if (!o || typeof o !== "object") return empty();
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
    const cps: Record<string, number> = {};
    if (o.cps && typeof o.cps === "object")
      for (const d of DURATIONS) {
        const v = n((o.cps as Record<string, unknown>)[d]);
        if (v) cps[d] = v;
      }
    return {
      bestAvg: n(o.bestAvg),
      bestSingle: n(o.bestSingle),
      recent: Array.isArray(o.recent) ? o.recent.filter((v): v is number => n(v) != null).slice(0, 5) : [],
      cps,
    };
  } catch {
    return empty();
  }
}

function save(b: Board) {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

const ms = (v: number | null) => (v == null ? "--" : `${Math.round(v)} ms`);

/** 03 / PLAY — Reflex: reaction time test + click speed test. */
export function Reflex() {
  const rootRef = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<Mode>("reaction");
  const [board, setBoard] = useState<Board>(empty);
  const [announce, setAnnounce] = useState("");

  // ---------------------------------------------------------------- reaction
  const [rPhase, setRPhase] = useState<RPhase>("idle");
  const [times, setTimes] = useState<number[]>([]);
  const waitId = useRef(0);
  const goAt = useRef(0);

  // ---------------------------------------------------------------- clicks
  const [duration, setDuration] = useState(10);
  const [cPhase, setCPhase] = useState<CPhase>("ready");
  const [clicks, setClicks] = useState(0);
  const [cResult, setCResult] = useState<{ clicks: number; cps: number; best: boolean } | null>(null);
  const clickCount = useRef(0);
  const cStart = useRef(0);
  const cooldown = useRef(0);
  const timeRef = useRef<HTMLElement>(null);
  const liveCpsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const restore = () => setBoard(load());
    restore();
  }, []);

  const boardRef = useRef(board);
  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  const update = useCallback((fn: (b: Board) => Board) => {
    setBoard((prev) => {
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);

  // Record the moment green is actually about to paint.
  useLayoutEffect(() => {
    if (rPhase !== "go") return;
    goAt.current = performance.now();
    const id = requestAnimationFrame(() => (goAt.current = performance.now()));
    return () => cancelAnimationFrame(id);
  }, [rPhase]);

  const cancelWait = () => {
    window.clearTimeout(waitId.current);
    waitId.current = 0;
  };

  const beginWait = () => {
    cancelWait();
    setRPhase("wait");
    waitId.current = window.setTimeout(() => {
      waitId.current = 0;
      setRPhase("go");
    }, 1500 + Math.random() * 3000);
  };

  const reactPress = (stamp: number) => {
    switch (rPhase) {
      case "idle":
      case "early":
      case "shown":
        beginWait();
        break;
      case "done":
        setTimes([]);
        beginWait();
        break;
      case "wait":
        cancelWait();
        setRPhase("early");
        setAnnounce("Too soon. Wait for green.");
        break;
      case "go": {
        const t = Math.max(0, stamp - goAt.current);
        const next = [...times, t];
        setTimes(next);
        if (next.length >= ROUNDS) {
          const avg = next.reduce((a, b) => a + b, 0) / next.length;
          const best = Math.min(...next);
          update((b) => ({
            ...b,
            bestAvg: b.bestAvg == null ? avg : Math.min(b.bestAvg, avg),
            bestSingle: b.bestSingle == null ? best : Math.min(b.bestSingle, best),
            recent: [avg, ...b.recent].slice(0, 5),
          }));
          setRPhase("done");
          setAnnounce(`Average ${Math.round(avg)} milliseconds. Best ${Math.round(best)}.`);
        } else {
          setRPhase("shown");
          setAnnounce(`${Math.round(t)} milliseconds.`);
        }
        break;
      }
    }
  };

  // ---------------------------------------------------------------- click test

  const finishClicks = useCallback(() => {
    const n = clickCount.current;
    const cps = n / duration;
    const best = n > 0 && cps > (boardRef.current.cps[duration] ?? 0);
    if (best) update((b) => ({ ...b, cps: { ...b.cps, [duration]: cps } }));
    setCResult({ clicks: n, cps, best });
    setCPhase("done");
    cooldown.current = performance.now() + 900;
    if (timeRef.current) timeRef.current.textContent = `${duration.toFixed(1)}s`;
    setAnnounce(`${n} clicks. ${cps.toFixed(2)} per second, ${Math.round(cps * 60)} per minute.`);
  }, [duration, update]);

  // Timer loop while a click run is live (writes DOM text, no React state per frame).
  useEffect(() => {
    if (cPhase !== "run") return;
    let id = 0;
    const loop = () => {
      const el = performance.now() - cStart.current;
      if (timeRef.current) timeRef.current.textContent = `${(Math.max(0, el) / 1000).toFixed(1)}s`;
      if (liveCpsRef.current)
        liveCpsRef.current.textContent = (clickCount.current / Math.max(0.25, el / 1000)).toFixed(1);
      if (el >= duration * 1000) finishClicks();
      else id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [cPhase, duration, finishClicks]);

  const resetClicks = useCallback(() => {
    clickCount.current = 0;
    setClicks(0);
    setCResult(null);
    setCPhase("ready");
    if (timeRef.current) timeRef.current.textContent = "0.0s";
    if (liveCpsRef.current) liveCpsRef.current.textContent = "0.0";
  }, []);

  const clickPress = (stamp: number) => {
    if (cPhase === "done") {
      if (stamp < cooldown.current) return;
      resetClicks();
      return;
    }
    if (cPhase === "ready") {
      clickCount.current = 1;
      setClicks(1);
      cStart.current = stamp;
      setCPhase("run");
      return;
    }
    clickCount.current++;
    setClicks(clickCount.current);
  };


  // ---------------------------------------------------------------- lifecycle

  // Abort timing when the tile leaves view or the tab hides (results would be meaningless).
  const live = useRef({ rPhase, cPhase });
  useEffect(() => {
    live.current = { rPhase, cPhase };
  }, [rPhase, cPhase]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const abort = () => {
      if (live.current.rPhase === "wait" || live.current.rPhase === "go") {
        cancelWait();
        setRPhase("idle");
      }
      if (live.current.cPhase === "run") resetClicks();
    };
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && abort(), { threshold: 0.2 });
    io.observe(root);
    const onVis = () => document.hidden && abort();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      cancelWait();
    };
  }, [resetClicks]);

  const switchMode = (m: Mode) => {
    cancelWait();
    setRPhase(times.length >= ROUNDS ? "idle" : rPhase === "wait" || rPhase === "go" ? "idle" : rPhase);
    if (times.length >= ROUNDS) setTimes([]);
    resetClicks();
    setMode(m);
  };

  const pickDuration = (d: number) => {
    resetClicks();
    setDuration(d);
  };

  // Pointer for precision; Space/Enter for keyboard users (auto-repeat ignored).
  const press = (stamp: number) => (mode === "reaction" ? reactPress(stamp) : clickPress(stamp));
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    press(e.timeStamp);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.repeat) return;
    press(e.timeStamp);
  };

  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  const last = times[times.length - 1];

  let padText: React.ReactNode;
  let padCls = "";
  if (mode === "reaction") {
    switch (rPhase) {
      case "idle":
        padText = (
          <>
            <b>Reaction test</b>
            <span>Click when the pad turns green. {ROUNDS} rounds.</span>
            <small>Click or press Space to start</small>
          </>
        );
        break;
      case "wait":
        padCls = styles.wait;
        padText = (
          <>
            <b>Wait for green…</b>
          </>
        );
        break;
      case "go":
        padCls = styles.go;
        padText = <b>Click!</b>;
        break;
      case "early":
        padCls = styles.early;
        padText = (
          <>
            <b>Too soon</b>
            <small>Click to try this round again</small>
          </>
        );
        break;
      case "shown":
        padText = (
          <>
            <b className={styles.num}>{ms(last)}</b>
            <small>
              Round {times.length}/{ROUNDS} · click to continue
            </small>
          </>
        );
        break;
      case "done":
        padText = (
          <>
            <span>Average</span>
            <b className={styles.num}>{ms(avg)}</b>
            <small>
              Best {ms(Math.min(...times))}
              {board.bestAvg != null && avg != null && avg <= board.bestAvg ? " · new record" : ""} · click to
              go again
            </small>
          </>
        );
        break;
    }
  } else {
    if (cPhase === "ready") {
      padText = (
        <>
          <b>Click speed</b>
          <span>Click as fast as you can for {duration}s.</span>
          <small>The timer starts on your first click</small>
        </>
      );
    } else if (cPhase === "run") {
      padCls = styles.run;
      padText = <b className={styles.num}>{clicks}</b>;
    } else {
      padCls = cResult?.best ? styles.goSoft : "";
      padText = (
        <>
          <b className={styles.num}>{cResult ? cResult.cps.toFixed(2) : "--"} CPS</b>
          <span>
            {cResult?.clicks ?? 0} clicks · {cResult ? Math.round(cResult.cps * 60) : 0} per minute
          </span>
          <small>{cResult?.best ? "New best · " : ""}click to go again</small>
        </>
      );
    }
  }

  return (
    <section ref={rootRef} className={styles.root} aria-label="Reflex: reaction and click speed tests">
      <header className={styles.head}>
        <h3 className={styles.title}>Reflex</h3>
        <div className={styles.chips} role="group" aria-label="Test">
          <button type="button" className={styles.chip} aria-pressed={mode === "reaction"} onClick={() => switchMode("reaction")}>
            Reaction
          </button>
          <button type="button" className={styles.chip} aria-pressed={mode === "clicks"} onClick={() => switchMode("clicks")}>
            Click speed
          </button>
        </div>
      </header>

      {mode === "clicks" && (
        <div className={styles.chips} role="group" aria-label="Duration">
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              className={styles.chip}
              aria-pressed={duration === d}
              disabled={cPhase === "run"}
              onClick={() => pickDuration(d)}
            >
              {d}s{d === 60 ? " (CPM)" : ""}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        className={`${styles.pad} ${padCls}`}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onClick={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
        aria-describedby="reflex-status"
      >
        {padText}
      </button>

      {mode === "reaction" ? (
        <dl className={styles.stats}>
          <div>
            <dt>Rounds</dt>
            <dd className={styles.dots} aria-label={`${times.length} of ${ROUNDS}`}>
              {Array.from({ length: ROUNDS }, (_, i) => (
                <i key={i} className={i < times.length ? styles.dotOn : undefined} />
              ))}
            </dd>
          </div>
          <div>
            <dt>Avg</dt>
            <dd>{ms(avg)}</dd>
          </div>
          <div>
            <dt>Best avg</dt>
            <dd>{ms(board.bestAvg)}</dd>
          </div>
          <div>
            <dt>Best hit</dt>
            <dd>{ms(board.bestSingle)}</dd>
          </div>
        </dl>
      ) : (
        <dl className={styles.stats}>
          <div>
            <dt>Clicks</dt>
            <dd>{clicks}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>
              <b ref={timeRef}>0.0s</b>
            </dd>
          </div>
          <div>
            <dt>Live CPS</dt>
            <dd>
              <b ref={liveCpsRef}>0.0</b>
            </dd>
          </div>
          <div>
            <dt>Best {duration}s · CPM</dt>
            <dd>
              {board.cps[duration] ? `${board.cps[duration].toFixed(1)} · ${Math.round(board.cps[duration] * 60)}` : "--"}
            </dd>
          </div>
        </dl>
      )}

      <div id="reflex-status" className={styles.sr} role="status" aria-live="polite">
        {announce}
      </div>
    </section>
  );
}
