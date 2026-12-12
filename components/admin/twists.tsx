"use client";

import { playBoing, playBoom, playCreak, playDrumroll, playSparkleRise, playSqueak, playStep, playThud, playWhoosh } from "@/lib/sfx";

// Each prize's spin ends with a twist: the wheel slows onto one name, then something happens and it moves on to
// another. The winner is still the one the server drew; the first name is only where the wheel pauses for the show.
// Drawn in the wheel's SVG (centre 0,0, rim radius 99, pointer on top), animated frame by frame by Wheel.tsx.
export type TwistId = "wind" | "penguin" | "snowball" | "slip" | "star";

/** One per prize, in order; the last prize gets the biggest show. */
export const PRIZE_TWISTS: TwistId[] = ["wind", "penguin", "snowball", "slip", "star"];

export type TwistRun = { frame: (t: number, wheelTurned: number) => void; stop: () => void };
export type Twist = {
  /** +1: the wheel goes on turning (clockwise) to the winner; -1: it's pushed back. */
  dir: 1 | -1;
  /** How many slices it moves, for slices `step` degrees wide. */
  slices: (step: number) => number;
  duration: number;
  /** When the wheel moves from the paused name to the winner (ms into the twist), and how. */
  move: [number, number];
  ease: (k: number) => number;
  caption: [number, number, string];
  start: (layer: SVGGElement, wheel: SVGGElement, pointer: SVGPathElement) => TwistRun;
};

type Pt = [number, number];
const rim = (deg: number, r = 99): Pt => {
  const a = (deg * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};
const span = (t: number, start: number, end: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
const bezier = (p: number, a: Pt, b: Pt, c: Pt): Pt => [
  (1 - p) ** 2 * a[0] + 2 * (1 - p) * p * b[0] + p * p * c[0],
  (1 - p) ** 2 * a[1] + 2 * (1 - p) * p * b[1] + p * p * c[1],
];
const inOutCubic = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const inOutSine = (k: number) => -(Math.cos(Math.PI * k) - 1) / 2;
const outBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
const byStep = (step: number) => (step >= 20 ? 1 : step >= 8 ? 2 : 3); // a move the room can see, whatever the size
const set = (el: Element, attrs: Record<string, string | number>) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
const all = <T extends Element>(root: Element, selector: string) => [...root.querySelectorAll<T>(selector)];

/** Plays each [ms, sound] once, when the twist's clock passes it. */
function cues(list: [number, () => void][]) {
  const done = new Set<number>();
  return (t: number) => list.forEach(([at, play], i) => t >= at && !done.has(i) && (done.add(i), play()));
}

// fixed pseudo-random spreads (no Math.random in render)
const seq = (n: number, f: (i: number) => object) => Array.from({ length: n }, (_, i) => f(i));
const STREAKS = seq(16, (i) => ({ y: -92 + ((i * 113) % 184), delay: (i * 137) % 650, len: 38 + ((i * 29) % 46), dur: 520 + ((i * 53) % 260) })) as { y: number; delay: number; len: number; dur: number }[];
const FLAKES = seq(36, (i) => ({ y: -110 + ((i * 67) % 220), delay: (i * 97) % 900, r: 1.6 + (i % 3) * 0.8, dur: 1000 + ((i * 71) % 500), amp: 6 + ((i * 13) % 14) })) as { y: number; delay: number; r: number; dur: number; amp: number }[];
const BITS = seq(18, (i) => ({ a: -80 + (i * 160) / 17 + ((i * 7) % 9), speed: 30 + ((i * 37) % 40), r: 1.8 + (i % 4) * 0.7 })) as { a: number; speed: number; r: number }[];
const SPARKS = seq(6, (i) => ({ a: -150 + i * 60 })) as { a: number }[];
const BURSTS: { at: number; x: number; y: number; color: string }[] = [
  { at: 2400, x: -150, y: -60, color: "#ffd36b" },
  { at: 2560, x: 152, y: -82, color: "#ff8fb8" },
  { at: 2720, x: -142, y: 86, color: "#7fe3c4" },
  { at: 2880, x: 150, y: 72, color: "#8ec5ff" },
];
const BURST_PARTS = 20;
const TRAIL = 14;
const STAR = "M0 -7C.6 -1.6 1.6 -.6 7 0C1.6 .6 .6 1.6 0 7C-.6 1.6 -1.6 .6 -7 0C-1.6 -.6 -.6 -1.6 0 -7Z";

export const TWISTS: Record<TwistId, Twist> = {
  // A gust of snow blows across and pushes the wheel on.
  wind: {
    dir: 1,
    slices: byStep,
    duration: 2700,
    move: [900, 2100],
    ease: inOutCubic,
    caption: [500, 2300, "A gust of wind!"],
    start(layer) {
      set(layer, { display: "inline" });
      const streaks = all<SVGLineElement>(layer, "[data-streak]");
      const flakes = all<SVGCircleElement>(layer, "[data-flake]");
      const cue = cues([[450, playWhoosh]]);
      return {
        frame(t) {
          cue(t);
          streaks.forEach((el, i) => {
            const s = STREAKS[i];
            const p = (t - 450 - s.delay) / s.dur;
            if (p < 0 || p > 1) return set(el, { opacity: 0 });
            const x = -250 + p * 520;
            set(el, { x1: x - s.len, x2: x, y1: s.y, y2: s.y + s.len * 0.08, opacity: Math.sin(p * Math.PI) * 0.85 });
          });
          flakes.forEach((el, i) => {
            const f = FLAKES[i];
            const p = (t - 500 - f.delay) / f.dur;
            if (p < 0 || p > 1) return set(el, { opacity: 0 });
            set(el, { cx: -240 + p * 490, cy: f.y + Math.sin(p * Math.PI * 3) * f.amp + p * 24, opacity: Math.sin(p * Math.PI) });
          });
        },
        stop: () => set(layer, { display: "none" }),
      };
    },
  },

  // A penguin in a Santa hat waddles past in front; its scarf snags the wheel and drags it, then snaps free.
  penguin: {
    dir: -1,
    slices: byStep,
    duration: 4000,
    move: [1800, 2700],
    ease: inOutSine,
    caption: [1700, 3300, "Tangled scarf!"],
    start(layer) {
      set(layer, { display: "inline" });
      const penguin = layer.querySelector("[data-penguin]")!;
      const body = layer.querySelector("[data-body]")!;
      const tail = layer.querySelector("[data-tail]")!;
      const rope = layer.querySelector("[data-rope]")!;
      const cue = cues([[1700, playSqueak], [2700, playBoing]]);
      const SNAG = 216; // where on the rim the scarf catches (degrees from the top), behind the penguin
      const SIZE = 1.35;
      let lastStep = -1;
      return {
        frame(t, turned) {
          cue(t);
          let x = 0;
          let y = 112;
          let lean = 0;
          let speed = 0.012;
          let sway = 7;
          if (t < 1700) x = -230 + 220 * (t / 1700);
          else if (t < 2700) {
            x = -10 + 60 * inOutSine(span(t, 1700, 2700));
            lean = 14;
            sway = 3;
          } else if (t < 3000) {
            const p = span(t, 2700, 3000);
            x = 50 + 15 * p;
            y -= 12 * Math.sin(Math.PI * p);
            lean = 24 * (1 - p);
          } else {
            x = 65 + 230 * span(t, 3000, 3800);
            speed = 0.026;
          }
          const walking = t < 1700 || t >= 3000;
          const step = Math.floor(t / (walking && t >= 3000 ? 150 : 280));
          if (walking && step !== lastStep && x < 200) playStep();
          lastStep = step;
          set(penguin, { transform: `translate(${x.toFixed(1)} ${(y - Math.abs(Math.sin(t * speed)) * 2).toFixed(1)}) scale(${SIZE})` });
          set(body, { transform: `rotate(${(sway * Math.sin(t * speed) + lean).toFixed(1)})` });
          const snagged = t >= 1700 && t < 2700;
          set(tail, {
            display: snagged ? "none" : "inline",
            d: `M-8 -19Q-18 ${(-21 + 3 * Math.sin(t * 0.02)).toFixed(1)} -27 ${(-13 + 4 * Math.sin(t * 0.02 + 1.2)).toFixed(1)}`,
          });
          if (!snagged) return set(rope, { display: "none" });
          const [sx, sy] = rim(SNAG + turned);
          const [nx, ny] = [x - 6 * SIZE, y - 19 * SIZE]; // the scarf's knot at the neck
          set(rope, { display: "inline", d: `M${sx.toFixed(1)} ${sy.toFixed(1)}Q${((sx + nx) / 2).toFixed(1)} ${((sy + ny) / 2 + 3).toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}` });
        },
        stop: () => set(layer, { display: "none" }),
      };
    },
  },

  // A snowball flies in, smacks the rim and knocks the wheel back.
  snowball: {
    dir: -1,
    slices: byStep,
    duration: 2300,
    move: [1000, 1650],
    ease: outBack,
    caption: [1000, 2200, "Snowball!"],
    start(layer, wheel) {
      set(layer, { display: "inline" });
      const ball = layer.querySelector("[data-ball]")!;
      const bits = all<SVGCircleElement>(layer, "[data-bit]");
      const hit = rim(55);
      const cue = cues([[1000, playThud]]);
      return {
        frame(t) {
          cue(t);
          if (t >= 400 && t < 1000) {
            const p = span(t, 400, 1000);
            const [x, y] = bezier(p, [260, -170], [190, -230], hit);
            set(ball, { display: "inline", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(0.6 + 0.9 * p).toFixed(2)})` });
          } else set(ball, { display: "none" });
          const p = span(t, 1000, 1750);
          bits.forEach((el, i) => {
            const b = BITS[i];
            if (p <= 0 || p >= 1) return set(el, { opacity: 0 });
            const a = ((55 + b.a) * Math.PI) / 180;
            const d = b.speed * (1 - (1 - p) ** 2);
            set(el, { cx: hit[0] + Math.sin(a) * d, cy: hit[1] - Math.cos(a) * d + 40 * p * p, opacity: 1 - p });
          });
          const since = t - 1000;
          const shake = since > 0 && since < 500 ? 4 * Math.sin(since * 0.09) * Math.exp(-since / 160) : 0;
          if (shake) set(wheel, { transform: `translate(${shake.toFixed(2)} ${(shake * 0.4).toFixed(2)})` });
          else wheel.removeAttribute("transform");
        },
        stop: () => {
          set(layer, { display: "none" });
          wheel.removeAttribute("transform");
        },
      };
    },
  },

  // The wheel stops. Drumroll… and it creaks over one more notch.
  slip: {
    dir: 1,
    slices: () => 1,
    duration: 3700,
    move: [2000, 3300],
    ease: inOutSine,
    caption: [1900, 3500, "Wait… it's still moving!"],
    start(layer, _wheel, pointer) {
      set(layer, { display: "inline" });
      const sparks = all<SVGPathElement>(layer, "[data-spark]");
      const cue = cues([[150, () => playDrumroll(1.6)], [1900, playCreak]]);
      return {
        frame(t) {
          cue(t);
          const k = t - 1900;
          if (k > 0 && k < 1400) set(pointer, { transform: `rotate(${(13 * Math.sin(k * 0.025) * Math.exp(-k / 500)).toFixed(2)} 0 -97)` });
          else pointer.removeAttribute("transform");
          const p = span(t, 1900, 2600);
          sparks.forEach((el, i) => {
            if (p <= 0 || p >= 1) return set(el, { opacity: 0 });
            const a = (SPARKS[i].a * Math.PI) / 180;
            const d = 6 + 16 * p;
            set(el, { opacity: 1 - p, transform: `translate(${(Math.sin(a) * d).toFixed(1)} ${(-100 - Math.cos(a) * d).toFixed(1)}) scale(${(0.7 - 0.4 * p).toFixed(2)})` });
          });
        },
        stop: () => {
          set(layer, { display: "none" });
          pointer.removeAttribute("transform");
        },
      };
    },
  },

  // A shooting star circles the wheel, drags it along past the pointer, and bursts into fireworks.
  star: {
    dir: 1,
    slices: byStep,
    duration: 3900,
    move: [1350, 2100],
    ease: inOutCubic,
    caption: [300, 2300, "A shooting star!"],
    start(layer) {
      set(layer, { display: "inline" });
      const star = layer.querySelector("[data-star]")!;
      const trail = all<SVGCircleElement>(layer, "[data-trail]");
      const parts = all<SVGCircleElement>(layer, "[data-part]");
      const history: Pt[] = [];
      const cue = cues([[300, playSparkleRise], ...BURSTS.map((b): [number, () => void] => [b.at, playBoom])]);
      return {
        frame(t) {
          cue(t);
          let pos: Pt | null = null;
          if (t >= 300 && t < 900) pos = bezier(span(t, 300, 900), [-250, -190], [-215, -30], rim(270, 114));
          else if (t >= 900 && t < 2100) pos = rim(270 + 180 * inOutCubic(span(t, 900, 2100)), 114);
          else if (t >= 2100 && t < 2450) pos = bezier(span(t, 2100, 2450), rim(90, 114), [170, -30], [240, -150]);
          if (pos) {
            history.unshift(pos);
            set(star, { display: "inline", transform: `translate(${pos[0].toFixed(1)} ${pos[1].toFixed(1)}) rotate(${(t * 0.4).toFixed(0)})` });
          } else {
            history.pop(); // the tail catches up and fades out
            set(star, { display: "none" });
          }
          history.length = Math.min(history.length, TRAIL);
          trail.forEach((el, i) => {
            const h = history[i];
            if (!h) return set(el, { opacity: 0 });
            set(el, { cx: h[0].toFixed(1), cy: h[1].toFixed(1), r: (5.5 * (1 - i / TRAIL)).toFixed(2), opacity: (0.9 * (1 - i / TRAIL)).toFixed(2) });
          });
          parts.forEach((el, j) => {
            const b = BURSTS[Math.floor(j / BURST_PARTS)];
            const p = span(t, b.at, b.at + 1000);
            if (p <= 0 || p >= 1) return set(el, { opacity: 0 });
            const a = (((j % BURST_PARTS) * 360) / BURST_PARTS + b.at) * (Math.PI / 180);
            const d = 72 * (0.55 + (0.45 * ((j * 7) % 5)) / 4) * (1 - (1 - p) ** 3); // uneven speeds: a burst, not a ring
            set(el, { cx: (b.x + Math.sin(a) * d).toFixed(1), cy: (b.y - Math.cos(a) * d + 26 * p * p).toFixed(1), opacity: (1 - p * p).toFixed(2), r: (3.6 * (1 - p * 0.55)).toFixed(2) });
          });
        },
        stop: () => set(layer, { display: "none" }),
      };
    },
  },
};

/** The twists' drawings, hidden until one plays. Goes last inside the wheel's <svg>, so it's in front of the wheel. */
export function TwistLayers() {
  return (
    <>
      <g data-twist="wind" display="none" pointerEvents="none">
        {STREAKS.map((_, i) => <line key={i} data-streak stroke="#fff" strokeWidth={1.6 + (i % 3) * 0.7} strokeLinecap="round" opacity="0" />)}
        {FLAKES.map((f, i) => <circle key={i} data-flake r={f.r} fill="#fff" opacity="0" />)}
      </g>

      <g data-twist="penguin" display="none" pointerEvents="none">
        <path data-rope stroke="#e5484d" strokeWidth="3" fill="none" strokeLinecap="round" display="none" />
        <g data-penguin>
          <g data-body>
            <path data-tail stroke="#e5484d" strokeWidth="3.4" fill="none" strokeLinecap="round" />
            <ellipse cx="-4.5" cy="-0.8" rx="4.2" ry="1.9" fill="#ff9f43" />
            <ellipse cx="4.5" cy="-0.8" rx="4.2" ry="1.9" fill="#ff9f43" />
            <ellipse cx="-10" cy="-14" rx="3" ry="8.5" fill="#141831" transform="rotate(16 -10 -14)" />
            <ellipse cx="0" cy="-16" rx="12" ry="16" fill="#1d2142" />
            <ellipse cx="1.8" cy="-13" rx="8" ry="11.5" fill="#fbf7ea" />
            <ellipse cx="10.5" cy="-13" rx="3" ry="8.5" fill="#141831" transform="rotate(-22 10.5 -13)" />
            <rect x="-10.5" y="-21.5" width="21" height="4.4" rx="2.2" fill="#e5484d" />
            <circle cx="2.4" cy="-25.6" r="2.3" fill="#fff" />
            <circle cx="3.1" cy="-25.6" r="1.15" fill="#10132b" />
            <circle cx="7.4" cy="-25" r="2" fill="#fff" />
            <circle cx="8" cy="-25" r="1" fill="#10132b" />
            <path d="M9 -22.6L14.6 -21L9 -19.6Z" fill="#ff9f43" />
            <path d="M-9.5 -30.5Q-1 -45 9.5 -30.5Z" fill="#e5484d" />
            <path d="M-1 -38Q-7 -45 -12.5 -40.5" stroke="#e5484d" strokeWidth="3" fill="none" strokeLinecap="round" />
            <circle cx="-13" cy="-40.3" r="2.6" fill="#fff" />
            <rect x="-10.5" y="-32.2" width="21" height="3.4" rx="1.7" fill="#fff" />
          </g>
        </g>
      </g>

      <g data-twist="snowball" display="none" pointerEvents="none">
        <g data-ball display="none">
          <circle r="7" fill="#fdfdff" />
          <circle r="7" fill="none" stroke="#c9d4f5" strokeWidth="1.2" />
          <circle cx="-2.2" cy="-2.4" r="2" fill="#fff" />
        </g>
        {BITS.map((b, i) => <circle key={i} data-bit r={b.r} fill="#fff" opacity="0" />)}
      </g>

      <g data-twist="slip" display="none" pointerEvents="none">
        {SPARKS.map((_, i) => <path key={i} data-spark d={STAR} fill="#ffe9a8" opacity="0" />)}
      </g>

      <g data-twist="star" display="none" pointerEvents="none">
        {Array.from({ length: TRAIL }, (_, i) => <circle key={i} data-trail fill="#fff1c2" opacity="0" />)}
        <g data-star display="none">
          <circle r="16" fill="#ffd36b" opacity="0.3" />
          <circle r="9" fill="#ffe9a8" opacity="0.55" />
          <path d={STAR} fill="#fffbea" transform="scale(2.1)" />
        </g>
        <g filter="drop-shadow(0 0 3px rgb(255 255 255 / 0.6))">
          {BURSTS.flatMap((b, bi) => Array.from({ length: BURST_PARTS }, (_, i) => <circle key={`${bi}-${i}`} data-part fill={b.color} opacity="0" />))}
        </g>
      </g>
    </>
  );
}
