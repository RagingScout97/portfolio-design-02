"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  COLORS,
  CROSSHAIRS,
  DURATIONS,
  LEVELS,
  MODE_ORDER,
  MODES,
  extraStat,
  levelLabel,
  passScore,
  runConfig,
  type Custom,
  type LevelSel,
  type Look,
  type ModeId,
  type RunStats,
} from "./config";
import { AimEngine, createAudio, type EngineState } from "./engine";
import { boardKey, defaults, load, persist, record, type Recorded, type Saved } from "./store";
import styles from "./aim.module.css";

type View = "menu" | "settings" | "scores";
type Result = Recorded & { stats: RunStats; mode: ModeId; level: LevelSel; extra: string | null };

const pct = (v: number | null) => (v == null ? "--" : `${Math.round(v * 100)}%`);
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const date = (at: number) =>
  at ? new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";

export function AimTrainer() {
  const rootRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef<HTMLElement>(null);
  const timeRef = useRef<HTMLElement>(null);
  const accRef = useRef<HTMLElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const engine = useRef<AimEngine | null>(null);
  const audio = useRef<ReturnType<typeof createAudio> | null>(null);

  const [saved, setSaved] = useState<Saved>(defaults);
  const [view, setView] = useState<View>("menu");
  const [state, setState] = useState<EngineState>("idle");
  const [mode, setMode] = useState<ModeId>("gridshot");
  const [level, setLevel] = useState<LevelSel>(1);
  const [result, setResult] = useState<Result | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [announce, setAnnounce] = useState("");

  // Mirrors so engine callbacks never read stale closures.
  const live = useRef({ saved, mode, level });
  useEffect(() => {
    live.current = { saved, mode, level };
  }, [saved, mode, level]);

  const update = useCallback((fn: (s: Saved) => Saved) => {
    setSaved((prev) => {
      const next = fn(prev);
      persist(next);
      return next;
    });
  }, []);

  // Load saved data after mount (localStorage is client-only).
  useEffect(() => {
    const restore = () => setSaved(load());
    restore();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!canvas || !root) return;
    const sound = createAudio();
    audio.current = sound;
    const e = new AimEngine(canvas, live.current.saved.look, {
      onState: (s) => setState(s),
      onHud: (h) => {
        if (scoreRef.current) scoreRef.current.textContent = String(h.score).padStart(4, "0");
        if (timeRef.current) timeRef.current.textContent = clock(h.left);
        if (accRef.current) accRef.current.textContent = pct(h.acc);
      },
      onEnd: (stats) => {
        const { saved: s, mode: m, level: l } = live.current;
        const extra = extraStat(m, stats);
        const rec = record(s, m, l, stats, extra);
        persist(rec.saved);
        setSaved(rec.saved);
        setResult({ ...rec, stats, mode: m, level: l, extra });
        setAnnounce(
          `${MODES[m].name} ${levelLabel(l)} finished. Score ${stats.score}.` +
            (rec.passed == null ? "" : rec.passed ? " Passed." : " Not passed."),
        );
      },
      sound: (k) => {
        if (live.current.saved.look.sound) sound.play(k);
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

    // Pause when the tile scrolls away or the tab is hidden.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) e.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(root);
    const onVis = () => {
      if (document.hidden) e.pause();
    };
    document.addEventListener("visibilitychange", onVis);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && e.running) {
        ev.preventDefault();
        e.pause();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      mq.removeEventListener("change", onMq);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onKey);
      e.destroy();
      sound.close();
      engine.current = null;
    };
  }, []);

  // Keep the engine's look in sync with settings.
  useEffect(() => {
    if (engine.current) engine.current.look = saved.look;
  }, [saved.look]);

  // Clamp a selected level that is (no longer) unlocked.
  const unlocked = saved.unlocked[mode];
  const selLevel: LevelSel = level !== "custom" && level > unlocked ? (unlocked as LevelSel) : level;

  const playing = state === "countdown" || state === "play" || state === "paused";
  const showResult = state === "over" && result;

  // Focus the primary action when an overlay opens, but never steal focus on page load.
  useEffect(() => {
    const root = rootRef.current;
    const inside = !!root && root.contains(document.activeElement);
    if (inside || state === "paused" || state === "over") primaryRef.current?.focus({ preventScroll: true });
  }, [view, state]);

  const start = (m: ModeId = mode, l: LevelSel = selLevel) => {
    const e = engine.current;
    if (!e) return;
    setMode(m);
    setLevel(l);
    live.current = { ...live.current, mode: m, level: l };
    setResult(null);
    if (saved.look.sound) audio.current?.unlock();
    e.requestLock();
    e.start(runConfig(m, l, saved.custom));
    setAnnounce(`${MODES[m].name} ${levelLabel(l)}. Starting in 3.`);
  };

  const resume = () => {
    engine.current?.requestLock();
    engine.current?.resume();
  };

  const toMenu = () => {
    engine.current?.quit();
    setResult(null);
    setView("menu");
  };

  const setLook = (patch: Partial<Look>) => update((s) => ({ ...s, look: { ...s.look, ...patch } }));
  const setCustom = (patch: Partial<Custom>) =>
    update((s) => ({ ...s, custom: { ...s.custom, ...patch } }));

  const need = passScore(mode, selLevel);
  const top = saved.best[boardKey(mode, selLevel)]?.[0];
  const cfg = runConfig(mode, selLevel, saved.custom);

  return (
    <section
      ref={rootRef}
      className={`${styles.root} ${playing ? styles.playing : ""}`}
      aria-label="Aim trainer"
      data-lenis-prevent={playing ? "" : undefined}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label={`Aim trainer arena. ${MODES[mode].name}, ${levelLabel(selLevel)}. Click or tap targets.`}
      />

      {playing && (
        <div className={styles.hud}>
          <span>
            <small>Score</small>
            <b ref={scoreRef}>0000</b>
          </span>
          <span>
            <small>Time</small>
            <b ref={timeRef}>{clock(cfg.duration * 1000)}</b>
          </span>
          <span>
            <small>{mode === "track" ? "On tgt" : "Acc"}</small>
            <b ref={accRef}>--</b>
          </span>
          <button
            type="button"
            className={styles.hudBtn}
            onClick={() => engine.current?.pause()}
            disabled={state === "paused"}
            aria-label="Pause"
          >
            II
          </button>
        </div>
      )}

      {state === "paused" && (
        <div className={`${styles.panel} ${styles.center}`} role="dialog" aria-label="Paused">
          <h3 className={styles.title}>Paused</h3>
          <div className={styles.actions}>
            <button ref={primaryRef} type="button" className={`${styles.btn} ${styles.primary}`} onClick={resume}>
              Resume
            </button>
            <button type="button" className={styles.btn} onClick={() => start(mode, selLevel)}>
              Restart
            </button>
            <button type="button" className={styles.btn} onClick={toMenu}>
              Quit
            </button>
          </div>
        </div>
      )}

      {showResult && (
        <div className={styles.panel} role="dialog" aria-label="Run result">
          <header className={styles.head}>
            <h3 className={styles.title}>
              {MODES[result.mode].name} <span className={styles.dim}>{levelLabel(result.level)}</span>
            </h3>
            {result.passed != null && (
              <span className={result.passed ? styles.pass : styles.fail}>
                {result.passed ? "Passed" : "Not passed"}
              </span>
            )}
          </header>
          <p className={styles.bigScore}>
            {result.stats.score}
            {result.isBest && <span className={styles.badge}>New best</span>}
            {!result.isBest && result.rank > 0 && <span className={styles.badgeDim}>#{result.rank}</span>}
          </p>
          <dl className={styles.stats}>
            {result.mode === "track" ? (
              <div>
                <dt>On target</dt>
                <dd>{pct(result.stats.acc)}</dd>
              </div>
            ) : (
              <>
                <div>
                  <dt>Hits</dt>
                  <dd>{result.stats.hits}</dd>
                </div>
                <div>
                  <dt>Misses</dt>
                  <dd>{result.stats.misses + result.stats.expired}</dd>
                </div>
                <div>
                  <dt>Accuracy</dt>
                  <dd>{pct(result.stats.acc)}</dd>
                </div>
              </>
            )}
            {result.extra && MODES[result.mode].extra && (
              <div>
                <dt>{MODES[result.mode].extra}</dt>
                <dd>{result.extra}</dd>
              </div>
            )}
            <div>
              <dt>Best</dt>
              <dd>{Math.max(result.stats.score, result.prevBest ?? 0)}</dd>
            </div>
            {passScore(result.mode, result.level) != null && (
              <div>
                <dt>Pass</dt>
                <dd>{passScore(result.mode, result.level)}</dd>
              </div>
            )}
          </dl>
          {result.unlockedNext && <p className={styles.note}>Level {Number(result.level) + 1} unlocked.</p>}
          <div className={styles.actions}>
            {result.passed && result.level !== "custom" && result.level < 5 ? (
              <button
                ref={primaryRef}
                type="button"
                className={`${styles.btn} ${styles.primary}`}
                onClick={() => start(result.mode, ((result.level as number) + 1) as LevelSel)}
              >
                Next level
              </button>
            ) : null}
            <button
              ref={result.passed && result.level !== "custom" && result.level < 5 ? undefined : primaryRef}
              type="button"
              className={`${styles.btn} ${result.passed && result.level !== "custom" && result.level < 5 ? "" : styles.primary}`}
              onClick={() => start(result.mode, result.level)}
            >
              Retry
            </button>
            <button type="button" className={styles.btn} onClick={toMenu}>
              Menu
            </button>
          </div>
        </div>
      )}

      {!playing && !showResult && view === "menu" && (
        <div className={styles.panel}>
          <header className={styles.head}>
            <h3 className={styles.title}>Aim Trainer</h3>
            <span className={styles.dim}>{MODES[mode].name} / {levelLabel(selLevel)}</span>
          </header>
          <div className={styles.chips} role="group" aria-label="Mode">
            {MODE_ORDER.map((m) => (
              <button
                key={m}
                type="button"
                className={styles.chip}
                aria-pressed={m === mode}
                onClick={() => setMode(m)}
              >
                {MODES[m].short}
              </button>
            ))}
          </div>
          <p className={styles.blurb}>{MODES[mode].blurb}</p>
          <div className={styles.chips} role="group" aria-label="Level">
            {LEVELS.map((l) => {
              const locked = l !== "custom" && l > unlocked;
              const done = !!saved.best[boardKey(mode, l)]?.some((x) => x.score >= (passScore(mode, l) ?? Infinity));
              return (
                <button
                  key={String(l)}
                  type="button"
                  className={`${styles.chip} ${styles.lv} ${done ? styles.lvDone : ""}`}
                  aria-pressed={l === selLevel}
                  disabled={locked}
                  aria-label={`Level ${l}${locked ? ", locked" : done ? ", passed" : ""}`}
                  onClick={() => setLevel(l)}
                >
                  {locked ? "×" : l}
                </button>
              );
            })}
            <button
              type="button"
              className={`${styles.chip} ${styles.lv}`}
              aria-pressed={selLevel === "custom"}
              onClick={() => setLevel("custom")}
            >
              Custom
            </button>
          </div>
          <dl className={styles.meta}>
            <div>
              <dt>Time</dt>
              <dd>{cfg.duration}s</dd>
            </div>
            <div>
              <dt>Pass</dt>
              <dd>{need ?? "free"}</dd>
            </div>
            <div>
              <dt>Best</dt>
              <dd>{top ? top.score : "--"}</dd>
            </div>
          </dl>
          <div className={styles.actions}>
            <button ref={primaryRef} type="button" className={`${styles.btn} ${styles.primary}`} onClick={() => start()}>
              Start
            </button>
            <button type="button" className={styles.btn} onClick={() => setView("settings")}>
              Settings
            </button>
            <button type="button" className={styles.btn} onClick={() => setView("scores")}>
              Scores
            </button>
          </div>
          <p className={styles.note}>
            {selLevel === "custom" ? "Custom runs use Settings > Custom level. " : "Pass a level to unlock the next. "}
            Esc pauses.
          </p>
        </div>
      )}

      {!playing && !showResult && view === "settings" && (
        <div className={styles.panel}>
          <header className={styles.head}>
            <h3 className={styles.title}>Settings</h3>
            <button ref={primaryRef} type="button" className={`${styles.btn} ${styles.small} ${styles.primary}`} onClick={() => setView("menu")}>
              Done
            </button>
          </header>

          <fieldset className={styles.group}>
            <legend>Custom level</legend>
            <div className={styles.row}>
              <span>Time</span>
              <div className={styles.chips}>
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={styles.chip}
                    aria-pressed={saved.custom.duration === d}
                    onClick={() => setCustom({ duration: d })}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>
            <Range label="Size" value={saved.custom.size} min={0.5} max={1.6} step={0.05} fmt={pct} onChange={(v) => setCustom({ size: v })} />
            <Range label="Speed" value={saved.custom.speed} min={0.4} max={2.2} step={0.05} fmt={pct} onChange={(v) => setCustom({ speed: v })} />
            <Range label="Targets" value={saved.custom.count} min={1} max={6} step={1} fmt={(v) => String(v)} onChange={(v) => setCustom({ count: v })} />
          </fieldset>

          <fieldset className={styles.group}>
            <legend>Crosshair</legend>
            <div className={styles.row}>
              <span>Style</span>
              <div className={styles.chips}>
                {CROSSHAIRS.map((c) => (
                  <button key={c} type="button" className={styles.chip} aria-pressed={saved.look.crosshair === c} onClick={() => setLook({ crosshair: c })}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <Swatches label="Color" value={saved.look.chColor} onChange={(id) => setLook({ chColor: id })} />
            <Range label="Size" value={saved.look.chSize} min={0.6} max={1.8} step={0.1} fmt={(v) => `${v.toFixed(1)}×`} onChange={(v) => setLook({ chSize: v })} />
          </fieldset>

          <fieldset className={styles.group}>
            <legend>Targets & input</legend>
            <Swatches label="Target" value={saved.look.targetColor} onChange={(id) => setLook({ targetColor: id })} />
            <label className={styles.row}>
              <span>Sound</span>
              <input type="checkbox" className={styles.check} checked={saved.look.sound} onChange={(ev) => setLook({ sound: ev.target.checked })} />
            </label>
            <label className={styles.row}>
              <span>Lock mouse</span>
              <input type="checkbox" className={styles.check} checked={saved.look.lock} onChange={(ev) => setLook({ lock: ev.target.checked })} />
            </label>
            <Range
              label="Sensitivity"
              value={saved.look.sens}
              min={0.2}
              max={3}
              step={0.05}
              fmt={(v) => v.toFixed(2)}
              onChange={(v) => setLook({ sens: v })}
              disabled={!saved.look.lock}
            />
            <p className={styles.note}>Lock mouse hides the cursor and uses sensitivity, like in-game aim (desktop only).</p>
          </fieldset>
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btn}
              onClick={() => update((s) => ({ ...s, look: defaults().look, custom: defaults().custom }))}
            >
              Reset settings
            </button>
          </div>
        </div>
      )}

      {!playing && !showResult && view === "scores" && (
        <div className={styles.panel}>
          <header className={styles.head}>
            <h3 className={styles.title}>Scoreboard</h3>
            <button
              ref={primaryRef}
              type="button"
              className={`${styles.btn} ${styles.small} ${styles.primary}`}
              onClick={() => {
                setConfirmClear(false);
                setView("menu");
              }}
            >
              Back
            </button>
          </header>
          <div className={styles.chips} role="group" aria-label="Mode">
            {MODE_ORDER.map((m) => (
              <button key={m} type="button" className={styles.chip} aria-pressed={m === mode} onClick={() => setMode(m)}>
                {MODES[m].short}
              </button>
            ))}
          </div>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Lv</th>
                <th scope="col">Best</th>
                <th scope="col">{mode === "track" ? "On tgt" : "Acc"}</th>
                <th scope="col">Pass</th>
                <th scope="col">Date</th>
              </tr>
            </thead>
            <tbody>
              {([...LEVELS, "custom"] as LevelSel[]).map((l) => {
                const b = saved.best[boardKey(mode, l)]?.[0];
                const p = passScore(mode, l);
                return (
                  <tr key={String(l)}>
                    <th scope="row">{l === "custom" ? "C" : l}</th>
                    <td>{b ? b.score : "--"}</td>
                    <td>{b ? pct(b.acc) : "--"}</td>
                    <td className={b && p != null && b.score >= p ? styles.ok : undefined}>{p ?? "--"}</td>
                    <td>{b ? date(b.at) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <h4 className={styles.sub}>Recent runs</h4>
          {saved.recent.length ? (
            <ol className={styles.recent}>
              {saved.recent.map((r, i) => (
                <li key={`${r.at}-${i}`}>
                  <span>
                    {MODES[r.mode].short} {r.level === "custom" ? "C" : `L${r.level}`}
                  </span>
                  <b>{r.score}</b>
                  <span>{pct(r.acc)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.note}>No runs yet. Go shoot something.</p>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={`${styles.btn} ${confirmClear ? styles.danger : ""}`}
              onClick={() => {
                if (!confirmClear) return setConfirmClear(true);
                update((s) => ({ ...s, best: {}, recent: [], unlocked: defaults().unlocked }));
                setLevel(1);
                setConfirmClear(false);
              }}
            >
              {confirmClear ? "Tap again to wipe" : "Clear scores"}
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

function Range(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`${styles.row} ${props.disabled ? styles.disabled : ""}`}>
      <span>{props.label}</span>
      <input
        type="range"
        className={styles.range}
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
      <output className={styles.val}>{props.fmt(props.value)}</output>
    </label>
  );
}

function Swatches({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div className={styles.swatches} role="group" aria-label={`${label} color`}>
        {COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={styles.swatch}
            style={{ background: c.value }}
            aria-pressed={value === c.id}
            aria-label={c.label}
            title={c.label}
            onClick={() => onChange(c.id)}
          />
        ))}
      </div>
    </div>
  );
}
