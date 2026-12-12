"use client";

import { playBoing, playHowl, playRoar, playRumble, playSqueak, playStep, playThunder } from "@/lib/sfx";

// Each prize's spin is hit by a "natural disaster" just as it's settling: the wheel is nudged off the name it was
// about to stop on, onto the winner the server drew. Big and full-screen, so the room sees nature did it, not us.
// Which disaster comes with which prize is shuffled (twistFor), each strikes at a random moment and in a random
// direction. Drawn in a full-screen SVG in pixels (TwistLayers), animated frame by frame by Wheel.tsx.
export type TwistId = "penguin" | "earthquake" | "lightning" | "avalanche" | "tornado";
const ALL: TwistId[] = ["penguin", "earthquake", "lightning", "avalanche", "tornado"];

/** This draw's disaster for a prize: a random order, kept for the browser tab so a reload doesn't repeat one. */
export function twistFor(prize: number): TwistId {
  const KEY = "lucky-draw-twists";
  let order: TwistId[] = [];
  try {
    order = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
  } catch {}
  if (order.length !== ALL.length || !ALL.every((t) => order.includes(t))) {
    order = [...ALL].sort(() => Math.random() - 0.5);
    try {
      sessionStorage.setItem(KEY, JSON.stringify(order));
    } catch {}
  }
  return order[(prize - 1) % order.length];
}

/** Where things are on screen, in CSS pixels: the wheel's centre and rim radius, and the viewport. */
export type Scene = { layer: SVGGElement; page: HTMLElement | null; cx: number; cy: number; r: number; w: number; h: number; dir: 1 | -1 };
/** frame() may return extra degrees to shake the wheel by. */
export type TwistRun = { frame: (t: number, turned: number) => number | void; stop: () => void };
export type Twist = {
  banner: [number, number, string];
  /** How long before the spin would have stopped it strikes (ms), random each time. */
  lead: () => number;
  /** Fixed direction, or null for a random one: +1 the wheel turns on (clockwise), -1 it's pushed back. */
  dir: 1 | -1 | null;
  slices: (step: number) => number;
  /** A tornado also swings it a whole turn round. */
  extraTurn?: boolean;
  duration: number;
  move: [number, number];
  ease: (k: number) => number;
  start: (scene: Scene) => TwistRun;
};

type Pt = [number, number];
const span = (t: number, start: number, end: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const inOutSine = (k: number) => -(Math.cos(Math.PI * k) - 1) / 2;
const inOutCubic = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const outCubic = (k: number) => 1 - (1 - k) ** 3;
const outBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const byStep = (step: number) => (step >= 20 ? 1 : step >= 8 ? 2 : 3); // a move the room can see, whatever the size
const set = (el: Element, attrs: Record<string, string | number>) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
const all = <T extends Element>(root: Element, selector: string) => [...root.querySelectorAll<T>(selector)];
const f1 = (n: number) => n.toFixed(1);

/** A point on the wheel's rim, `deg` clockwise from the top. */
const rimOf = (s: Scene, deg: number, k = 1): Pt => {
  const a = (deg * Math.PI) / 180;
  return [s.cx + s.r * k * Math.sin(a), s.cy - s.r * k * Math.cos(a)];
};

/** Plays each [ms, sound] once, when the twist's clock passes it. */
function cues(list: [number, () => void][]) {
  const done = new Set<number>();
  return (t: number) => list.forEach(([at, play], i) => t >= at && !done.has(i) && (done.add(i), play()));
}

/** Shakes the whole page; amplitude in px. */
function shakePage(page: HTMLElement | null, t: number, amp: number) {
  if (!page) return;
  if (amp < 0.3) return void (page.style.transform = "");
  const x = amp * (0.6 * Math.sin(t * 0.061) + 0.4 * Math.sin(t * 0.137));
  const y = amp * 0.7 * (0.6 * Math.sin(t * 0.083 + 1) + 0.4 * Math.sin(t * 0.191));
  page.style.transform = `translate(${f1(x)}px, ${f1(y)}px) rotate(${((amp / 30) * 0.8 * Math.sin(t * 0.047)).toFixed(2)}deg)`;
}

// fixed pseudo-random spreads (no Math.random in render)
const seq = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
const DEBRIS = seq(46, (i) => ({ x: ((i * 61) % 100) / 100, delay: 150 + ((i * 113) % 1100), size: 7 + ((i * 7) % 12), spin: ((i * 37) % 7) - 3, ice: i % 3 === 0 }));
const SPARKS = seq(26, (i) => ({ a: (i * 360) / 26 + ((i * 11) % 9), len: 40 + ((i * 29) % 70) }));
const SMOKE = seq(7, (i) => ({ dx: ((i * 23) % 50) - 25, dy: -((i * 17) % 40), delay: 80 * i }));
const SPRAY = seq(54, (i) => ({ dy: ((i * 37) % 100) / 100, vx: 0.25 + ((i * 13) % 50) / 100, vy: 0.5 + ((i * 29) % 60) / 100, size: 4 + ((i * 7) % 9), delay: (i * 41) % 900 }));
// the avalanche's front: lumps stacked from its top to the floor (dy 0..1), poking forward by dx (in wheel radii)
const BOULDERS = seq(9, (i) => ({ dy: i / 8, r: 0.24 + ((i * 17) % 22) / 100, dx: ((i * 23) % 26) / 100 }));
// and its rolling top surface behind the front, spaced back across the screen
const CREST = seq(16, (i) => ({ back: i * 0.11, dy: ((i * 13) % 7) / 7, r: 0.17 + (((i * 7) % 5) / 5) * 0.15 }));
const RINGS = 18;
const SWIRL = seq(36, (i) => ({ level: ((i * 37) % 100) / 100, phase: (i * 2.4) % (Math.PI * 2), speed: 0.006 + ((i * 7) % 5) * 0.0012, size: 4 + ((i * 11) % 9), kind: i % 6 }));
const SWIRL_COLORS = ["#ffffff", "#e8eeff", "#ffd36b", "#ffffff", "#ff8fb8", "#cfd9f7"];

export const TWISTS: Record<TwistId, Twist> = {
  // A penguin in a Santa hat waddles past in front; its scarf snags the wheel and drags it, then snaps free.
  penguin: {
    banner: [1700, 3400, "Penguin crossing!"],
    lead: () => between(400, 1200),
    dir: -1, // it walks to the right, dragging the bottom of the wheel with it
    slices: byStep,
    duration: 4000,
    move: [1800, 2700],
    ease: inOutSine,
    start(s) {
      set(s.layer, { display: "inline" });
      const penguin = s.layer.querySelector("[data-penguin]")!;
      const body = s.layer.querySelector("[data-body]")!;
      const tail = s.layer.querySelector("[data-tail]")!;
      const rope = s.layer.querySelector("[data-rope]")!;
      const cue = cues([[1700, playSqueak], [2700, playBoing]]);
      const size = s.r / 52; // the penguin stands most of the wheel's radius tall
      const ground = Math.min(s.h - 10, s.cy + s.r * 1.02);
      const SNAG = 216; // where on the rim the scarf catches (degrees from the top), behind the penguin
      set(rope, { "stroke-width": f1(3.2 * size) });
      let lastStep = -1;
      return {
        frame(t, turned) {
          cue(t);
          let x: number;
          let y = ground;
          let lean = 0;
          let speed = 0.012;
          let sway = 7;
          if (t < 1700) x = lerp(-60 * size, s.cx - 0.2 * s.r, t / 1700);
          else if (t < 2700) {
            x = lerp(s.cx - 0.2 * s.r, s.cx + 0.6 * s.r, inOutSine(span(t, 1700, 2700)));
            lean = 14;
            sway = 3;
          } else if (t < 3000) {
            const p = span(t, 2700, 3000);
            x = s.cx + 0.6 * s.r + 0.15 * s.r * p;
            y -= 14 * size * Math.sin(Math.PI * p);
            lean = 24 * (1 - p);
          } else {
            x = lerp(s.cx + 0.75 * s.r, s.w + 70 * size, span(t, 3000, 3900));
            speed = 0.026;
          }
          const walking = t < 1700 || t >= 3000;
          const step = Math.floor(t / (t >= 3000 ? 150 : 280));
          if (walking && step !== lastStep && x < s.w) playStep();
          lastStep = step;
          set(penguin, { transform: `translate(${f1(x)} ${f1(y - Math.abs(Math.sin(t * speed)) * 2 * size)}) scale(${size.toFixed(3)})` });
          set(body, { transform: `rotate(${f1(sway * Math.sin(t * speed) + lean)})` });
          const snagged = t >= 1700 && t < 2700;
          set(tail, { display: snagged ? "none" : "inline", d: `M-8 -19Q-18 ${f1(-21 + 3 * Math.sin(t * 0.02))} -27 ${f1(-13 + 4 * Math.sin(t * 0.02 + 1.2))}` });
          if (!snagged) return set(rope, { display: "none" });
          const [sx, sy] = rimOf(s, SNAG + turned);
          const [nx, ny] = [x - 6 * size, y - 19 * size]; // the scarf's knot at the neck
          set(rope, { display: "inline", d: `M${f1(sx)} ${f1(sy)}Q${f1((sx + nx) / 2)} ${f1((sy + ny) / 2 + 4 * size)} ${f1(nx)} ${f1(ny)}` });
        },
        stop: () => set(s.layer, { display: "none" }),
      };
    },
  },

  // The ground shakes: the whole screen, the wheel with it; snow and ice fall, the floor cracks.
  earthquake: {
    banner: [250, 2400, "Earthquake!"],
    lead: () => between(300, 1000),
    dir: null,
    slices: byStep,
    duration: 2700,
    move: [350, 1700],
    ease: inOutSine,
    start(s) {
      set(s.layer, { display: "inline" });
      const debris = all<SVGRectElement>(s.layer, "[data-debris]");
      const crack = s.layer.querySelector("[data-crack]")!;
      const floor = Math.min(s.h - 20, s.cy + s.r * 1.08);
      // a jagged crack across the floor under the wheel
      const pts: Pt[] = seq(15, (i) => [lerp(s.cx - 2 * s.r, s.cx + 2 * s.r, i / 14), floor + (i % 2 ? -1 : 1) * (6 + ((i * 7) % 12))]);
      const d = `M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}`;
      all<SVGPathElement>(crack, "path").forEach((p) => set(p, { d, "stroke-dasharray": 4 * s.r, "stroke-dashoffset": 4 * s.r }));
      const cue = cues([[0, () => playRumble(2.3)]]);
      return {
        frame(t) {
          cue(t);
          const strength = span(t, 0, 300) * (1 - span(t, 1300, 2100));
          shakePage(s.page, t, 30 * strength);
          debris.forEach((el, i) => {
            const b = DEBRIS[i];
            const p = (t - b.delay) / 1300;
            if (p < 0 || p > 1) return set(el, { opacity: 0 });
            const x = b.x * s.w + Math.sin(p * 6 + i) * 12;
            const y = -30 + p * p * (s.h + 60);
            set(el, { opacity: 1, transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(p * 400 * b.spin)})` });
          });
          set(crack, { opacity: f1(1 - span(t, 2000, 2700)) });
          all<SVGPathElement>(crack, "path").forEach((p) => set(p, { "stroke-dashoffset": f1(4 * s.r * (1 - outCubic(span(t, 350, 1000)))) }));
          return 4 * strength * Math.sin(t * 0.09);
        },
        stop: () => {
          set(s.layer, { display: "none" });
          shakePage(s.page, 0, 0);
        },
      };
    },
  },

  // The sky goes dark, a bolt hits the rim with a flash, sparks and smoke, and knocks the wheel.
  lightning: {
    banner: [520, 2300, "Lightning strike!"],
    lead: () => between(200, 900),
    dir: null,
    slices: byStep,
    duration: 2400,
    move: [520, 1150],
    ease: outBack,
    start(s) {
      set(s.layer, { display: "inline" });
      const dark = s.layer.querySelector("[data-dark]")!;
      const flash = s.layer.querySelector("[data-flash]")!;
      const bolts = all<SVGPathElement>(s.layer, "[data-bolt]");
      const sparks = all<SVGLineElement>(s.layer, "[data-spark]");
      const smoke = all<SVGCircleElement>(s.layer, "[data-smoke]");
      // it hits the side the wheel is pushed from
      const hit = rimOf(s, s.dir > 0 ? -50 : 50);
      const bolt: Pt[] = [[hit[0] + s.dir * s.r * 0.6, -20]];
      for (let i = 1; i < 10; i++) bolt.push([lerp(bolt[0][0], hit[0], i / 10) + between(-45, 45), lerp(-20, hit[1], i / 10)]);
      bolt.push(hit);
      const branch: Pt[] = [bolt[4], [bolt[4][0] + between(40, 90) * -s.dir, bolt[4][1] + 70], [bolt[4][0] + between(70, 130) * -s.dir, bolt[4][1] + 150]];
      const d = `M${bolt.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}M${branch.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}`;
      bolts.forEach((b) => set(b, { d }));
      set(flash, { width: s.w, height: s.h });
      set(dark, { width: s.w, height: s.h });
      const cue = cues([[500, playThunder]]);
      return {
        frame(t) {
          cue(t);
          set(dark, { opacity: f1(0.62 * span(t, 0, 450) * (1 - span(t, 1300, 2000))) });
          const flashes = Math.max(t >= 500 ? 0.95 * (1 - span(t, 500, 720)) : 0, t >= 740 ? 0.6 * (1 - span(t, 740, 860)) : 0);
          set(flash, { opacity: flashes.toFixed(2) });
          const on = (t >= 500 && t < 660) || (t >= 740 && t < 820);
          bolts.forEach((b) => set(b, { opacity: on ? 1 : 0 }));
          const p = span(t, 500, 1050);
          sparks.forEach((el, i) => {
            if (p <= 0 || p >= 1) return set(el, { opacity: 0 });
            const a = (SPARKS[i].a * Math.PI) / 180;
            const near = 10 + SPARKS[i].len * p * 0.6;
            const far = near + SPARKS[i].len * (1 - p) * 0.8;
            set(el, { x1: f1(hit[0] + Math.sin(a) * near), y1: f1(hit[1] - Math.cos(a) * near), x2: f1(hit[0] + Math.sin(a) * far), y2: f1(hit[1] - Math.cos(a) * far), opacity: f1(1 - p) });
          });
          smoke.forEach((el, i) => {
            const q = span(t, 600 + SMOKE[i].delay, 1700 + SMOKE[i].delay);
            if (q <= 0 || q >= 1) return set(el, { opacity: 0 });
            set(el, { cx: f1(hit[0] + SMOKE[i].dx * (1 + q)), cy: f1(hit[1] + SMOKE[i].dy - 60 * q), r: f1(12 + 55 * q), opacity: f1(0.5 * (1 - q)) });
          });
          shakePage(s.page, t, t >= 500 && t < 900 ? 14 * (1 - span(t, 500, 900)) : 0);
        },
        stop: () => {
          set(s.layer, { display: "none" });
          shakePage(s.page, 0, 0);
        },
      };
    },
  },

  // A wall of snow slides down from one side, buries the bottom of the wheel and shoves it round, then melts away.
  avalanche: {
    banner: [500, 2700, "Avalanche!"],
    lead: () => between(300, 1000),
    dir: null,
    slices: byStep,
    duration: 3300,
    move: [700, 1800],
    ease: outCubic,
    start(s) {
      set(s.layer, { display: "inline" });
      const mass = s.layer.querySelector("[data-mass]")!;
      const boulders = all<SVGCircleElement>(s.layer, "[data-boulder]");
      const shades = all<SVGCircleElement>(s.layer, "[data-shade]");
      const crest = all<SVGCircleElement>(s.layer, "[data-crest]");
      const back = s.layer.querySelector("[data-back]")!;
      const spray = all<SVGCircleElement>(s.layer, "[data-spray]");
      // pushed back (-1) = it comes from the left and drags the bottom of the wheel to the right; +1 from the right
      const from = s.dir < 0 ? -1 : 1;
      // the snow buries the lower third of the wheel: the top of it, the pointer and the name stay in view
      const top = s.cy + 0.3 * s.r;
      const height = s.h - top + 40;
      set(back, { x: from < 0 ? -3 * s.w : 0, y: top + 0.14 * s.r, width: 3 * s.w, height });
      crest.forEach((el, i) => {
        const c = CREST[i];
        set(el, { cx: f1(from * c.back * s.w), cy: f1(top + 0.1 * s.r + c.dy * 0.12 * s.r), r: f1(c.r * s.r) });
      });
      boulders.forEach((el, i) => set(el, { cx: f1(-from * BOULDERS[i].dx * s.r), cy: f1(top + BOULDERS[i].dy * height), r: f1(BOULDERS[i].r * s.r * 1.3) }));
      shades.forEach((el, i) => set(el, { cx: f1(-from * (BOULDERS[i].dx * s.r - 0.12 * s.r)), cy: f1(top + BOULDERS[i].dy * height + 0.16 * s.r), r: f1(BOULDERS[i].r * s.r * 1.15) }));
      const cue = cues([[0, () => playRoar(2.6)]]);
      return {
        frame(t) {
          cue(t);
          const offscreen = from < 0 ? -0.4 * s.w : s.w + 0.4 * s.w;
          const reach = s.cx - from * 0.35 * s.r;
          const deep = s.cx + from * 0.05 * s.r;
          const front = t < 1100 ? lerp(offscreen, reach, outCubic(t / 1100)) : lerp(reach, deep, inOutSine(span(t, 1100, 2300)));
          set(mass, { transform: `translate(${f1(front)} ${f1(30 * span(t, 2300, 3300))})`, opacity: f1(1 - span(t, 2300, 3300)) });
          spray.forEach((el, i) => {
            const b = SPRAY[i];
            const p = (t - b.delay) / 900;
            if (p < 0 || p > 1 || t > 2400) return set(el, { opacity: 0 });
            const x = front - from * (b.vx * 260 * p);
            const y = top + b.dy * 0.4 * height - b.vy * 240 * p + 300 * p * p;
            set(el, { cx: f1(x), cy: f1(y), r: f1(b.size), opacity: f1(1 - p) });
          });
          shakePage(s.page, t, t >= 600 && t < 1800 ? 9 * Math.sin(Math.PI * span(t, 600, 1800)) : 0);
        },
        stop: () => {
          set(s.layer, { display: "none" });
          shakePage(s.page, 0, 0);
        },
      };
    },
  },

  // A tornado crosses the screen, catches the wheel and whirls it a whole turn round, then moves on.
  tornado: {
    banner: [600, 3100, "Tornado!"],
    lead: () => between(300, 1100),
    dir: null,
    slices: byStep,
    extraTurn: true,
    duration: 3700,
    move: [1100, 2400],
    ease: inOutCubic,
    start(s) {
      set(s.layer, { display: "inline" });
      const rings = all<SVGEllipseElement>(s.layer, "[data-ring]");
      const bits = all<SVGCircleElement>(s.layer, "[data-swirl]");
      const ground = Math.min(s.h - 10, s.cy + s.r * 1.05);
      const wide = s.r * 0.95;
      const cue = cues([[0, () => playHowl(3.4)]]);
      // it comes in from the side it turns the wheel away from
      const enter = s.dir > 0 ? s.w + wide * 1.3 : -wide * 1.3;
      const leave = s.dir > 0 ? -wide * 1.3 : s.w + wide * 1.3;
      return {
        frame(t) {
          cue(t);
          const x = t < 1200 ? lerp(enter, s.cx, outCubic(t / 1200)) : t < 2400 ? s.cx + Math.sin((t - 1200) * 0.004) * 0.15 * s.r : lerp(s.cx, leave, span(t, 2400, 3600) ** 2);
          const level = (k: number) => lerp(-30, ground, k);
          const radius = (k: number) => lerp(wide, wide * 0.1, k ** 0.75);
          const sway = (k: number) => Math.sin(t * 0.004 + k * 4) * (10 + 30 * k);
          rings.forEach((el, i) => {
            const k = i / (RINGS - 1);
            set(el, { cx: f1(x + sway(k)), cy: f1(level(k)), rx: f1(radius(k)), ry: f1(radius(k) * 0.24) });
          });
          bits.forEach((el, i) => {
            const b = SWIRL[i];
            const k = b.level;
            const a = b.phase + t * b.speed * 1.6;
            const behind = Math.sin(a) < 0;
            set(el, { cx: f1(x + sway(k) + Math.cos(a) * radius(k) * 1.15), cy: f1(level(k) + Math.sin(a) * radius(k) * 0.28), r: b.size, opacity: behind ? 0.45 : 1 });
          });
          shakePage(s.page, t, t >= 1100 && t < 2500 ? 7 : 0);
          set(s.layer, { opacity: f1(1 - span(t, 3300, 3700)) });
        },
        stop: () => {
          set(s.layer, { display: "none", opacity: 1 });
          shakePage(s.page, 0, 0);
        },
      };
    },
  },
};

/** The disasters' drawings, hidden until one plays. Inside a full-screen <svg> in front of everything (px units). */
export function TwistLayers() {
  return (
    <>
      <g data-twist="penguin" display="none">
        <path data-rope stroke="#e5484d" fill="none" strokeLinecap="round" display="none" />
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

      <g data-twist="earthquake" display="none">
        <g data-crack>
          <path stroke="#c3cdf5" strokeWidth="9" fill="none" strokeLinejoin="round" opacity="0.35" />
          <path stroke="#05070f" strokeWidth="5" fill="none" strokeLinejoin="round" />
        </g>
        {DEBRIS.map((b, i) => (
          <rect key={i} data-debris x={-b.size / 2} y={-b.size / 2} width={b.size} height={b.size * (b.ice ? 1.6 : 0.8)} rx={b.ice ? 2 : b.size / 2}
            fill={b.ice ? "#cfe3ff" : "#ffffff"} opacity="0" />
        ))}
      </g>

      <g data-twist="lightning" display="none">
        <rect data-dark fill="#02030a" opacity="0" />
        {SMOKE.map((_, i) => <circle key={i} data-smoke fill="#9aa3b8" opacity="0" />)}
        <path data-bolt stroke="#a9b9ff" strokeWidth="22" fill="none" strokeLinejoin="round" strokeLinecap="round" opacity="0" style={{ filter: "blur(8px)" }} />
        <path data-bolt stroke="#ffffff" strokeWidth="6" fill="none" strokeLinejoin="round" strokeLinecap="round" opacity="0" />
        {SPARKS.map((_, i) => <line key={i} data-spark stroke="#fff2a8" strokeWidth="3" strokeLinecap="round" opacity="0" />)}
        <rect data-flash fill="#ffffff" opacity="0" />
      </g>

      <g data-twist="avalanche" display="none">
        <defs>
          {/* each lump lit from above: white on top, blue-grey underneath */}
          <linearGradient id="snow-lump" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.65" stopColor="#eef2fd" />
            <stop offset="1" stopColor="#c4cfee" />
          </linearGradient>
        </defs>
        <g data-mass>
          <rect data-back fill="url(#snow-lump)" />
          {CREST.map((_, i) => <circle key={`c${i}`} data-crest fill="url(#snow-lump)" />)}
          {BOULDERS.map((_, i) => <circle key={`s${i}`} data-shade fill="#b9c5e8" />)}
          {BOULDERS.map((_, i) => <circle key={`b${i}`} data-boulder fill="url(#snow-lump)" />)}
        </g>
        {SPRAY.map((_, i) => <circle key={i} data-spray fill="#ffffff" opacity="0" />)}
      </g>

      <g data-twist="tornado" display="none">
        {Array.from({ length: RINGS }, (_, i) => (
          <ellipse key={i} data-ring fill="rgb(150 165 210 / 0.22)" stroke="rgb(230 236 255 / 0.8)" strokeWidth={7 - (i / RINGS) * 3} />
        ))}
        {SWIRL.map((b, i) => <circle key={i} data-swirl fill={SWIRL_COLORS[b.kind]} />)}
      </g>
    </>
  );
}
