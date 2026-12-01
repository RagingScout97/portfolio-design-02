import type { Face } from "./anatomy";

/** Where a click landed on the cat. */
export type Region = "eye-0" | "eye-1" | "nose" | "ear-0" | "ear-1" | "body" | "outside";

export type Input = {
  active: boolean;
  x: number;
  y: number;
  speed: number;
  vx: number;
  cx: number;
  cy: number;
  R: number;
  mouthX: number;
  mouthY: number;
  width: number;
  height: number;
};

export type Pose = {
  mood: string;
  face: Face;
  yawOffset: number;
  spin: number;
  leanX: number;
  leanY: number;
  recoil: number;
  squish: number;
  roll: number;
  purr: number;
  shrink: number;
  blush: number;
  tear: { side: 0 | 1; age: number } | null;
  zzz: boolean;
  tail: { up: number; swish: number; curl: number; speed: number };
  fakeCursor: { x: number; y: number; scale: number } | null;
  hideCursor: boolean;
  petting: boolean;
  eating: boolean;
};

type ActKind = "ow" | "boop" | "flick" | "surprised" | "startle" | "sulk" | "dizzy" | "yawn";
type Act = { kind: ActKind; start: number; until: number; side: 0 | 1; fired: boolean };
type EatPhase = "none" | "hungry" | "chomp" | "chew" | "spit";

const SLEEPY_MS = 6000;
const ASLEEP_MS = 20000;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const backOut = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

/**
 * The cat's brain. Reads pointer gestures (petting = slow back-and-forth over
 * the head; dwelling at the mouth = get eaten) and clicks by region, picks a
 * mood, and returns a smoothed pose for the renderer. No speech, only actions.
 */
export function createBehavior() {
  let lastActivity = 0;
  let asleep = false;
  let act: Act | null = null;
  const clicks: number[] = [];
  const reversals: number[] = [];
  let lastSign = 0;
  let petLevel = 0;
  const eat = { phase: "none" as EatPhase, t0: 0, dwell: 0, cooldown: 0, fromX: 0, fromY: 0 };

  let blinkStart = -1;
  let nextBlink = 1500;
  let slowBlink = false;
  let nextYawn = 0;
  let nextTwitch = 2500;
  let nextWhisker = 1800;
  const flick: [number, number] = [0, 0];
  const whisker: [number, number] = [0, 0];
  let tear: { side: 0 | 1; start: number } | null = null;

  // Springs / impulses
  let squish = 0;
  let squishV = 0;
  let recoil = 0;
  let roll = 0;

  // Smoothed targets
  const s = {
    open: [1, 1] as [number, number],
    happy: [0, 0] as [number, number],
    squeeze: [0, 0] as [number, number],
    sleep: 0,
    pupil: 1,
    joy: 0.3,
    mouthOpen: 0,
    chew: 0,
    frown: 0,
    earFlat: 0,
    droop: 0,
    yawOffset: 0,
    leanX: 0,
    leanY: 0,
    blush: 0,
    purr: 0,
    shrink: 0,
    tailUp: 0.3,
    tailSwish: 0.15,
    tailCurl: 0,
    tailSpeed: 2,
    lookX: 0,
    lookY: 0,
  };

  const startAct = (kind: ActKind, now: number, ms: number, side: 0 | 1 = 0) => {
    act = { kind, start: now, until: now + ms, side, fired: false };
  };

  const wake = (now: number) => {
    asleep = false;
    startAct("startle", now, 700);
    squish = 0.6;
    flick[0] = flick[1] = 1;
  };

  function click(region: Region, now: number) {
    lastActivity = now;
    if (eat.phase !== "none") return;
    clicks.push(now);
    while (clicks.length && now - clicks[0] > 2500) clicks.shift();
    if (asleep) return wake(now);
    if (act?.kind === "sulk") {
      act.until = Math.max(act.until, now + 1500); // poking a sulking cat: she sulks longer
      return;
    }
    if (clicks.length >= 5) {
      clicks.length = 0;
      return startAct("sulk", now, 3800);
    }
    switch (region) {
      case "eye-0":
      case "eye-1": {
        const side = region === "eye-0" ? 0 : 1;
        startAct("ow", now, 1500, side);
        recoil = 1;
        roll = side === 0 ? -0.14 : 0.14;
        tear = { side, start: now };
        break;
      }
      case "nose":
        startAct("boop", now, 1100);
        squish = 0.7;
        break;
      case "ear-0":
      case "ear-1": {
        const side = region === "ear-0" ? 0 : 1;
        flick[side] = 1.8;
        roll = side === 0 ? -0.16 : 0.16;
        startAct("flick", now, 600, side);
        break;
      }
      case "body":
        startAct("surprised", now, 800);
        squish = 1;
        break;
      default:
        startAct("surprised", now, 700);
        flick[0] = flick[1] = 0.8;
    }
  }

  /** Called when a press-and-hold (gravity well) is released. */
  function released(now: number) {
    lastActivity = now;
    startAct("dizzy", now, 2200);
  }

  function update(now: number, inp: Input): Pose {
    const t = now * 0.001;
    const dist = inp.active ? Math.hypot(inp.x - inp.cx, inp.y - inp.cy) : Infinity;

    if (inp.active && inp.speed > 0.6) {
      if (asleep && eat.phase === "none") wake(now);
      lastActivity = now;
    }
    if (act && now > act.until) act = null;
    const idle = now - lastActivity;
    if (!asleep && idle > ASLEEP_MS && !act && eat.phase === "none") {
      asleep = true;
      nextYawn = now + 5000;
    }
    if (asleep && !act && now > nextYawn) {
      startAct("yawn", now, 1600);
      nextYawn = now + 14000;
    }

    // ── Petting: slow strokes back and forth across the head ──
    const inHead = dist < inp.R * 0.95;
    if (inHead && inp.speed > 0.6 && inp.speed < 18 && Math.abs(inp.vx) > 0.4) {
      const sign = Math.sign(inp.vx);
      if (sign !== lastSign) {
        if (lastSign !== 0) reversals.push(now);
        lastSign = sign;
      }
    }
    while (reversals.length && now - reversals[0] > 1600) reversals.shift();
    const busy: Act | null = act;
    const petting =
      inHead && reversals.length >= 2 && eat.phase === "none" && (!busy || busy.kind === "flick");
    petLevel = clamp(petLevel + (petting ? 0.014 : -0.004));

    // ── Eating the cursor: hold still at her mouth ──
    const md = inp.active ? Math.hypot(inp.x - inp.mouthX, inp.y - inp.mouthY) : Infinity;
    const nearMouth = md < inp.R * 0.32;
    let fakeCursor: Pose["fakeCursor"] = null;
    let hideCursor = false;
    switch (eat.phase) {
      case "none":
        if (nearMouth && inp.speed < 1.5 && !act && !asleep && now > eat.cooldown) {
          if (!eat.dwell) eat.dwell = now;
          else if (now - eat.dwell > 650) {
            eat.phase = "hungry";
            eat.t0 = now;
          }
        } else eat.dwell = 0;
        break;
      case "hungry":
        if (!nearMouth) {
          eat.phase = "none";
          eat.dwell = 0;
          eat.cooldown = now + 800;
        } else if (now - eat.t0 > 900) {
          eat.phase = "chomp";
          eat.t0 = now;
          eat.fromX = inp.x;
          eat.fromY = inp.y;
        }
        break;
      case "chomp": {
        const p = clamp((now - eat.t0) / 220);
        fakeCursor = {
          x: lerp(eat.fromX, inp.mouthX, p),
          y: lerp(eat.fromY, inp.mouthY, p),
          scale: 1 - p * 0.75,
        };
        hideCursor = true;
        if (p >= 1) {
          eat.phase = "chew";
          eat.t0 = now;
          squish = 0.5;
        }
        break;
      }
      case "chew":
        hideCursor = true;
        if (now - eat.t0 > 1600) {
          eat.phase = "spit";
          eat.t0 = now;
          squish = 0.8;
        }
        break;
      case "spit": {
        const p = clamp((now - eat.t0) / 420);
        const tx = inp.active ? inp.x : eat.fromX;
        const ty = inp.active ? inp.y : eat.fromY;
        const e = backOut(p);
        fakeCursor = {
          x: lerp(inp.mouthX, tx, e),
          y: lerp(inp.mouthY, ty, e) - Math.sin(p * Math.PI) * 50,
          scale: 0.25 + 0.75 * p,
        };
        hideCursor = p < 1;
        if (p >= 1) {
          eat.phase = "none";
          eat.cooldown = now + 4000;
          eat.dwell = 0;
          fakeCursor = null;
        }
        break;
      }
    }

    // ── Idle twitches and blinks ──
    if (now > nextTwitch) {
      flick[Math.random() < 0.5 ? 0 : 1] = 1;
      nextTwitch = now + 2500 + Math.random() * 4500;
    }
    if (now > nextWhisker) {
      whisker[Math.random() < 0.5 ? 0 : 1] = 1;
      nextWhisker = now + 1500 + Math.random() * 3000;
    }
    for (let k = 0; k < 2; k++) {
      flick[k] *= 0.88;
      whisker[k] *= 0.85;
    }
    if (blinkStart < 0 && now > nextBlink) {
      blinkStart = now;
      slowBlink = petLevel > 0.3 || (dist < inp.R * 1.7 && Math.random() < 0.35);
    }
    let blink = 1;
    if (blinkStart >= 0) {
      const p = (now - blinkStart) / (slowBlink ? 800 : 170);
      blink = p < 1 ? Math.abs(1 - p * 2) : 1;
      if (p >= 1) {
        blinkStart = -1;
        nextBlink = now + 1800 + Math.random() * 3500;
      }
    }

    // ── Pick a mood and its targets ──
    const nx = inp.active ? clamp((inp.x - inp.cx) / (inp.width * 0.45), -1, 1) : Math.sin(t * 0.4) * 0.35;
    const ny = inp.active ? clamp((inp.y - inp.cy) / (inp.height * 0.5), -1, 1) : Math.cos(t * 0.33) * 0.2;
    const g = {
      open: [1, 1] as [number, number],
      happy: [0, 0] as [number, number],
      squeeze: [0, 0] as [number, number],
      sleep: 0,
      pupil: 1,
      joy: 0.3,
      mouthOpen: 0,
      chew: 0,
      frown: 0,
      earFlat: 0,
      droop: 0,
      yawOffset: 0,
      leanX: 0,
      leanY: 0,
      blush: 0,
      purr: 0,
      shrink: 0,
      tailUp: 0.3,
      tailSwish: 0.15,
      tailCurl: 0,
      tailSpeed: 2,
      lookX: nx,
      lookY: ny,
    };
    let mood = "curious";
    let spin = 0;
    let dizzy = false;
    let zzz = false;
    const toward = (k: number) => {
      g.leanX = clamp((inp.x - inp.cx) * k, -inp.R * 0.15, inp.R * 0.15);
      g.leanY = clamp((inp.y - inp.cy) * k, -inp.R * 0.12, inp.R * 0.12);
    };

    if (eat.phase !== "none") {
      if (eat.phase === "hungry") {
        mood = "hungry";
        g.mouthOpen = 1.3;
        g.pupil = 1.35;
        g.joy = 0;
        g.tailSwish = 0.5;
        g.tailSpeed = 7;
        toward(0.2);
      } else if (eat.phase === "spit") {
        mood = "ptoo";
        g.mouthOpen = 1;
        g.squeeze = [0.6, 0.6];
      } else {
        mood = "nom nom";
        g.chew = 1;
        g.happy = [0.9, 0.9];
        g.blush = 0.9;
        g.tailUp = 0.9;
        g.tailSwish = 0.3;
      }
    } else if (act) {
      const p = (now - act.start) / (act.until - act.start);
      switch (act.kind) {
        case "ow": {
          mood = "ow, my eye";
          const other = act.side === 0 ? 1 : 0;
          g.squeeze[act.side] = 1;
          g.open[other] = 1.25;
          g.pupil = 0.65;
          g.earFlat = 1;
          g.droop = 1;
          g.frown = 1;
          g.joy = 0;
          g.tailSwish = 0.6;
          g.tailSpeed = 9;
          break;
        }
        case "boop":
          mood = "boop";
          g.squeeze = [0.9, 0.9];
          g.joy = 0.7;
          if (p > 0.5 && !act.fired) {
            act.fired = true; // sneeze
            squish = 0.9;
            roll = 0.08;
          }
          if (p > 0.42 && p < 0.55) g.mouthOpen = 0.5;
          break;
        case "flick":
          mood = "ear flick";
          break;
        case "surprised":
        case "startle":
          mood = act.kind === "startle" ? "awake!" : "!";
          g.open = [1.25, 1.25];
          g.pupil = 0.6;
          g.mouthOpen = 0.6;
          g.joy = 0;
          g.tailUp = 1;
          break;
        case "sulk": {
          mood = "sulking";
          const away = nx >= 0 ? -1 : 1;
          g.yawOffset = away * 0.75;
          g.open = [0.45, 0.45];
          g.earFlat = 0.7;
          g.droop = 1;
          g.frown = 0.8;
          g.joy = 0;
          g.lookX = p > 0.6 ? -away * 1.2 : away; // side-eye back at you
          g.tailSwish = 0.5;
          g.tailSpeed = 5;
          break;
        }
        case "dizzy":
          mood = "dizzy";
          dizzy = true;
          spin = 1;
          g.open = [0.9, 0.9];
          g.joy = 0;
          break;
        case "yawn": {
          mood = "yawn";
          const k = Math.sin(clamp(p) * Math.PI);
          g.mouthOpen = 1.45 * k;
          g.squeeze = [k, k];
          g.sleep = 1 - k;
          g.open = [0.05, 0.05];
          g.tailCurl = 1;
          zzz = false;
          break;
        }
      }
    } else if (petLevel > 0.2) {
      mood = petLevel > 0.85 ? "blissed" : "purring";
      g.happy = [1, 1];
      g.blush = 1;
      g.purr = petLevel;
      g.joy = 1;
      g.earFlat = 0.35;
      g.tailUp = 0.9;
      g.tailSwish = 0.08;
      g.tailSpeed = 1.2;
      toward(0.08);
    } else if (asleep) {
      mood = "asleep";
      g.sleep = 1;
      g.open = [0.05, 0.05];
      g.joy = 0.2;
      g.earFlat = 0.2;
      g.tailCurl = 1;
      g.tailSwish = 0.03;
      g.shrink = 0.04;
      zzz = true;
    } else if (idle > SLEEPY_MS) {
      mood = "sleepy";
      g.open = [0.35, 0.35];
      g.joy = 0.1;
      g.tailSwish = 0.08;
    } else if (dist < inp.R * 1.7) {
      mood = "happy";
      g.happy = [0.35, 0.35];
      g.joy = 0.9;
      g.blush = 0.5;
      g.tailUp = 0.8;
      g.tailSwish = 0.22;
    }

    // ── Ease toward targets ──
    const k = 0.16;
    for (let e = 0; e < 2; e++) {
      s.open[e] += (g.open[e] - s.open[e]) * 0.25;
      s.happy[e] += (g.happy[e] - s.happy[e]) * k;
      s.squeeze[e] += (g.squeeze[e] - s.squeeze[e]) * 0.3;
    }
    for (const key of [
      "sleep", "pupil", "joy", "mouthOpen", "chew", "frown", "earFlat", "droop", "yawOffset",
      "leanX", "leanY", "blush", "purr", "shrink", "tailUp", "tailSwish", "tailCurl", "tailSpeed",
    ] as const) {
      s[key] += (g[key] - s[key]) * k;
    }
    s.lookX += (g.lookX - s.lookX) * 0.15;
    s.lookY += (g.lookY - s.lookY) * 0.15;

    // Jelly squish spring; impulses decay.
    squishV = (squishV - squish * 0.3) * 0.78;
    squish += squishV;
    recoil *= 0.88;
    roll *= 0.9;

    let tearOut: Pose["tear"] = null;
    if (tear) {
      const age = now - tear.start;
      if (age > 1300) tear = null;
      else tearOut = { side: tear.side, age };
    }

    const blinkable = s.sleep < 0.5;
    return {
      mood,
      face: {
        open: [s.open[0] * (blinkable ? blink : 1), s.open[1] * (blinkable ? blink : 1)],
        happy: [s.happy[0], s.happy[1]],
        squeeze: [s.squeeze[0], s.squeeze[1]],
        sleep: s.sleep,
        pupil: s.pupil,
        lookX: s.lookX,
        lookY: s.lookY,
        dizzy,
        joy: s.joy,
        mouthOpen: s.mouthOpen,
        chew: s.chew,
        frown: s.frown,
        earFlat: s.earFlat,
        earFlick: [flick[0], flick[1]],
        whiskerDroop: s.droop,
        whiskerTwitch: [whisker[0], whisker[1]],
      },
      yawOffset: s.yawOffset,
      spin,
      leanX: s.leanX,
      leanY: s.leanY,
      recoil,
      squish,
      roll,
      purr: s.purr,
      shrink: s.shrink,
      blush: s.blush,
      tear: tearOut,
      zzz,
      tail: { up: s.tailUp, swish: s.tailSwish, curl: s.tailCurl, speed: s.tailSpeed },
      fakeCursor,
      hideCursor,
      petting: petLevel > 0.2,
      eating: eat.phase !== "none",
    };
  }

  return { click, released, update };
}
