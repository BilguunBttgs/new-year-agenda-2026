"use client";

import { playBaa, playBoing, playBonk, playChirp, playMeow, playSqueak, playStep, playSwish, playWoof } from "@/lib/sfx";

// Each prize's spin ends with an animal getting in the way: as the wheel settles on a name, the animal nudges it on
// to the winner the server drew. The penguin's scarf snags it, a cat swats it, a sheep headbutts it, a puppy tugs it
// and a bird lands on it. Which animal comes with which prize is shuffled (twistFor); each arrives at a random moment.
// Drawn in a full-screen SVG in pixels (TwistLayers), animated frame by frame by Wheel.tsx.
export type TwistId = "penguin" | "cat" | "sheep" | "puppy" | "bird";
const ALL: TwistId[] = ["penguin", "cat", "sheep", "puppy", "bird"];

/** This draw's animal for a prize: a random order, kept for the browser tab so a reload doesn't repeat one. */
export function twistFor(prize: number): TwistId {
  const KEY = "lucky-draw-animals";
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
export type Scene = { layer: SVGGElement; cx: number; cy: number; r: number; w: number; h: number; dir: 1 | -1 };
/** frame() may return extra degrees to shake the wheel by. */
export type TwistRun = { frame: (t: number, turned: number) => number | void; stop: () => void };
export type Twist = {
  banner: [number, number, string];
  /** How long before the spin would have stopped the animal arrives (ms), random each time. */
  lead: () => number;
  /** +1 the animal turns the wheel on (clockwise), -1 back; each one pushes the way it physically would. */
  dir: 1 | -1 | null;
  slices: (step: number) => number;
  /** never used by the animals; kept for a twist that swings the wheel a whole turn */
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
const outCubic = (k: number) => 1 - (1 - k) ** 3;
const outBack = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
const between = (a: number, b: number) => a + Math.random() * (b - a);
const byStep = (step: number) => (step >= 20 ? 1 : step >= 8 ? 2 : 3); // a move the room can see, whatever the size
const set = (el: Element, attrs: Record<string, string | number>) => Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
const all = <T extends Element>(root: Element, selector: string) => [...root.querySelectorAll<T>(selector)];
const one = (root: Element, selector: string) => root.querySelector(selector)!;
const f1 = (n: number) => n.toFixed(1);
const bezier = (p: number, a: Pt, b: Pt, c: Pt): Pt => [
  (1 - p) ** 2 * a[0] + 2 * (1 - p) * p * b[0] + p * p * c[0],
  (1 - p) ** 2 * a[1] + 2 * (1 - p) * p * b[1] + p * p * c[1],
];

/** A point on the wheel's rim, `deg` clockwise from the top. */
const rimOf = (s: Scene, deg: number, k = 1): Pt => {
  const a = (deg * Math.PI) / 180;
  return [s.cx + s.r * k * Math.sin(a), s.cy - s.r * k * Math.cos(a)];
};
const groundOf = (s: Scene) => Math.min(s.h - 10, s.cy + s.r * 1.02);
/** Places an animal drawn around its feet; flip turns it to face the other way. */
const place = (el: Element, x: number, y: number, size: number, flip = false) =>
  set(el, { transform: `translate(${f1(x)} ${f1(y)}) scale(${(flip ? -size : size).toFixed(3)} ${size.toFixed(3)})` });

/** Plays each [ms, sound] once, when the twist's clock passes it. */
function cues(list: [number, () => void][]) {
  const done = new Set<number>();
  return (t: number) => list.forEach(([at, play], i) => t >= at && !done.has(i) && (done.add(i), play()));
}

/** A footstep sound every `every` ms while `on`. */
function steps(every: number) {
  let last = -1;
  return (t: number, on: boolean) => {
    const n = Math.floor(t / every);
    if (on && n !== last) playStep();
    last = n;
  };
}

const STAR = "M0 -7C.6 -1.6 1.6 -.6 7 0C1.6 .6 .6 1.6 0 7C-.6 1.6 -1.6 .6 -7 0C-1.6 -.6 -.6 -1.6 0 -7Z";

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


  // A cat walks up, sits, watches the wheel… and swats it with its paw.
  cat: {
    banner: [2100, 3500, "Cat attack!"],
    lead: () => between(500, 1300),
    dir: 1, // the paw sweeps the lower right of the rim down and to the left: clockwise
    slices: byStep,
    duration: 3900,
    move: [2180, 2800],
    ease: outCubic,
    start(s) {
      set(s.layer, { display: "inline" });
      const cat = one(s.layer, "[data-cat]");
      const body = one(s.layer, "[data-catbody]");
      const arm = one(s.layer, "[data-arm]");
      const tail = one(s.layer, "[data-cattail]");
      const size = s.r / 46;
      const ground = groundOf(s);
      const touch = rimOf(s, 140);
      const sitX = touch[0] + 20 * size;
      const cue = cues([[1500, playMeow], [2150, playSwish]]);
      const walk = steps(260);
      return {
        frame(t) {
          cue(t);
          let x = sitX;
          let flip = false;
          let bob = 0;
          if (t < 1300) {
            x = lerp(s.w + 50 * size, sitX, outCubic(t / 1300));
            bob = Math.abs(Math.sin(t * 0.014)) * 2 * size;
          } else if (t >= 3000) {
            x = lerp(sitX, s.w + 60 * size, span(t, 3000, 3900));
            flip = true;
            bob = Math.abs(Math.sin(t * 0.016)) * 2 * size;
          }
          walk(t, (t < 1300 || t >= 3000) && x < s.w);
          place(cat, x, ground - bob, size, flip);
          set(body, { transform: `rotate(${f1(t >= 1300 && t < 2000 ? 3 * Math.sin(t * 0.006) : 0)})` });
          // paw: resting, raised up and forward, then a fast swipe down across the rim
          const paw = t < 2000 ? 10 : t < 2150 ? lerp(10, 150, span(t, 2000, 2150)) : t < 2330 ? lerp(150, 25, outCubic(span(t, 2150, 2330))) : lerp(25, 10, span(t, 2330, 2700));
          set(arm, { transform: `translate(-5 -16) rotate(${f1(paw)})` });
          set(tail, { transform: `rotate(${f1(12 * Math.sin(t * 0.005))} 9 -6)` });
        },
        stop: () => set(s.layer, { display: "none" }),
      };
    },
  },

  // A sheep (2027 is the Year of the Sheep) backs up, charges and headbutts the wheel, then wobbles off dizzy.
  sheep: {
    banner: [2000, 3400, "Headbutt!"],
    lead: () => between(400, 1200),
    dir: -1, // it hits the lower left of the rim going right: anticlockwise
    slices: byStep,
    duration: 3900,
    move: [2000, 2550],
    ease: outBack,
    start(s) {
      set(s.layer, { display: "inline" });
      const sheep = one(s.layer, "[data-sheep]");
      const body = one(s.layer, "[data-sheepbody]");
      const stars = all<SVGPathElement>(s.layer, "[data-dizzy]");
      const size = s.r / 46;
      const ground = groundOf(s);
      const hit = rimOf(s, 228);
      const hitX = hit[0] - 21 * size; // its forehead on the rim
      const cue = cues([[1200, playBaa], [2000, playBonk]]);
      const walk = steps(240);
      return {
        frame(t) {
          cue(t);
          let x: number;
          let flip = false;
          let tilt = 0;
          if (t < 1200) x = lerp(-40 * size, hitX - 26 * size, outCubic(t / 1200));
          else if (t < 1550) {
            x = hitX - 26 * size;
            tilt = 8 * span(t, 1200, 1350);
          } else if (t < 1800) {
            x = lerp(hitX - 26 * size, hitX - 36 * size, inOutSine(span(t, 1550, 1800)));
            tilt = 8;
          } else if (t < 2000) {
            x = lerp(hitX - 36 * size, hitX, span(t, 1800, 2000) ** 2);
            tilt = 10;
          } else if (t < 3100) {
            x = lerp(hitX, hitX - 22 * size, outCubic(span(t, 2000, 2400)));
            tilt = 7 * Math.sin((t - 2000) * 0.02) * (1 - span(t, 2000, 3000));
          } else {
            x = lerp(hitX - 22 * size, -60 * size, span(t, 3100, 3900));
            flip = true;
          }
          const moving = t < 1200 || (t >= 1800 && t < 2000) || t >= 3100;
          walk(t, moving && x > 0);
          const bob = moving ? Math.abs(Math.sin(t * 0.018)) * 2 * size : 0;
          place(sheep, x, ground - bob, size, flip);
          set(body, { transform: `rotate(${f1(tilt)} 4 -4)` });
          const dizzy = t >= 2050 && t < 3100;
          stars.forEach((el, i) => {
            if (!dizzy) return set(el, { opacity: 0 });
            const a = t * 0.008 + (i * Math.PI * 2) / 3;
            set(el, { opacity: 1, transform: `translate(${f1(15 + Math.cos(a) * 9)} ${f1(-34 + Math.sin(a) * 3)}) scale(0.45)` });
          });
        },
        stop: () => set(s.layer, { display: "none" }),
      };
    },
  },

  // A puppy runs in, grabs a rope toy hooked on the wheel and plays tug of war with it, then tumbles back.
  puppy: {
    banner: [1500, 3200, "Tug of war!"],
    lead: () => between(400, 1200),
    dir: 1, // it pulls the lower left of the rim to the left: clockwise
    slices: byStep,
    duration: 3900,
    move: [1500, 2500],
    ease: inOutSine,
    start(s) {
      set(s.layer, { display: "inline" });
      const puppy = one(s.layer, "[data-puppy]");
      const body = one(s.layer, "[data-pupbody]");
      const tail = one(s.layer, "[data-puptail]");
      const toy = one(s.layer, "[data-toy]");
      const size = s.r / 46;
      const ground = groundOf(s);
      const HOOK = 222; // where the toy hangs on the rim
      const grabX = rimOf(s, HOOK)[0] - 30 * size;
      const cue = cues([[1000, playWoof], [2500, playBoing], [2750, playWoof]]);
      const walk = steps(170);
      set(toy, { "stroke-width": f1(3 * size) });
      return {
        frame(t, turned) {
          cue(t);
          let x: number;
          let flip = false;
          let lean = 0;
          let lift = 0;
          if (t < 1000) x = lerp(-40 * size, grabX, outCubic(t / 1000));
          else if (t < 1500) x = grabX;
          else if (t < 2500) {
            x = lerp(grabX, grabX - 0.45 * s.r, inOutSine(span(t, 1500, 2500)));
            lean = -14;
          } else if (t < 2800) {
            const p = span(t, 2500, 2800);
            x = grabX - 0.45 * s.r - 10 * size * p;
            lean = -14 - 16 * Math.sin(Math.PI * p);
            lift = 8 * size * Math.sin(Math.PI * p);
          } else {
            x = lerp(grabX - 0.45 * s.r - 10 * size, -60 * size, span(t, 2800, 3700));
            flip = true;
          }
          const running = t < 1000 || t >= 2800 || (t >= 1500 && t < 2500);
          walk(t, running && x > 0);
          const bob = running ? Math.abs(Math.sin(t * 0.03)) * 1.6 * size : 0;
          place(puppy, x, ground - bob - lift, size, flip);
          set(body, { transform: `rotate(${f1(lean)} 0 -6)` });
          set(tail, { transform: `rotate(${f1(25 * Math.sin(t * 0.04))} -11 -14)` });
          const pulling = t >= 1000 && t < 2500;
          if (!pulling) return set(toy, { display: "none" });
          const [hx, hy] = rimOf(s, HOOK + turned);
          const [mx, my] = [x + 21 * size, ground - bob - 18 * size]; // in its mouth
          set(toy, { display: "inline", d: `M${f1(hx)} ${f1(hy)}Q${f1((hx + mx) / 2)} ${f1((hy + my) / 2 + (t < 1500 ? 10 : 2) * size)} ${f1(mx)} ${f1(my)}` });
        },
        stop: () => set(s.layer, { display: "none" }),
      };
    },
  },

  // A little bird flies in, lands on the wheel's edge, and its weight turns the wheel down; then it flies off.
  bird: {
    banner: [1500, 3200, "Bird on the wheel!"],
    lead: () => between(400, 1200),
    dir: 1, // it sits on the right side, which goes down: clockwise
    slices: byStep,
    duration: 3600,
    move: [1500, 2600],
    ease: inOutSine,
    start(s) {
      set(s.layer, { display: "inline" });
      const bird = one(s.layer, "[data-bird]");
      const wing = one(s.layer, "[data-wing]");
      const size = s.r / 40;
      const PERCH = 64; // where it lands on the rim: right of the name above the wheel
      const from: Pt = [s.w + 60 * size, s.cy - 1.4 * s.r];
      const cue = cues([[250, playChirp], [1300, playChirp], [2700, playChirp]]);
      let leave: Pt | null = null;
      return {
        frame(t, turned) {
          cue(t);
          let pos: Pt;
          let flapping = true;
          if (t < 1300) pos = bezier(outCubic(t / 1300), from, [s.cx + 1.2 * s.r, s.cy - 1.6 * s.r], rimOf(s, PERCH));
          else if (t < 2600) {
            pos = rimOf(s, PERCH + turned);
            flapping = t < 1450 || (t > 1900 && t < 2200); // lands, then flaps to keep its balance as it sinks
          } else {
            leave ??= rimOf(s, PERCH + turned);
            pos = bezier(span(t, 2600, 3500), leave, [leave[0] + 0.3 * s.r, leave[1] - 0.8 * s.r], [s.w + 60 * size, s.cy - 1.6 * s.r]);
          }
          place(bird, pos[0], pos[1], size, t >= 2600);
          const beat = flapping ? Math.sin(t * 0.06) : 0;
          set(wing, { transform: `rotate(${f1(-35 * beat)} 1 -11) scale(1 ${(1 - 0.35 * Math.abs(beat)).toFixed(2)})` });
        },
        stop: () => set(s.layer, { display: "none" }),
      };
    },
  },
};

/** The animals' drawings, hidden until one plays. Inside a full-screen <svg> in front of everything (px units). */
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


      <g data-twist="cat" display="none">
        <g data-cat>
          <g data-catbody>
            <path data-cattail d="M9 -6C24 -8 24 -24 17 -34" stroke="#f0a04b" strokeWidth="4.5" fill="none" strokeLinecap="round" />
            <ellipse cx="3" cy="-13" rx="12" ry="13" fill="#f4a259" />
            <ellipse cx="-2" cy="-11" rx="6.5" ry="9" fill="#ffe3c4" />
            <ellipse cx="7" cy="-1.8" rx="6" ry="2.6" fill="#f4a259" />
            <path d="M6 -21q4 2 8 0M7 -15q4 2 7 0" stroke="#d9833d" strokeWidth="1.6" fill="none" strokeLinecap="round" />
            <g data-arm transform="translate(-5 -16) rotate(10)">
              <path d="M0 0L0 13" stroke="#f4a259" strokeWidth="5.5" strokeLinecap="round" />
              <ellipse cx="0" cy="14" rx="3.6" ry="2.8" fill="#ffe3c4" />
            </g>
            <circle cx="-4" cy="-30" r="10" fill="#f4a259" />
            <path d="M-12.5 -35L-11 -46L-5 -38Z" fill="#f4a259" />
            <path d="M-1 -39L3 -47L5.5 -36Z" fill="#f4a259" />
            <path d="M-11 -37.5L-10.3 -43L-7.3 -39Z" fill="#ffb3c1" />
            <path d="M.5 -38.5L2.8 -43L4 -37Z" fill="#ffb3c1" />
            <path d="M-6 -38l0 3M-3.5 -38.6l0 3" stroke="#d9833d" strokeWidth="1.4" strokeLinecap="round" />
            <ellipse cx="-8.3" cy="-31" rx="1.6" ry="2.3" fill="#1d2142" />
            <ellipse cx="-1.8" cy="-31" rx="1.6" ry="2.3" fill="#1d2142" />
            <circle cx="-8" cy="-31.8" r="0.55" fill="#fff" />
            <circle cx="-1.5" cy="-31.8" r="0.55" fill="#fff" />
            <path d="M-6 -27.5L-4 -27.5L-5 -26.3Z" fill="#ff8fa3" />
            <path d="M-9 -26.5L-16 -27.5M-9 -25.5L-16 -24.5M-1 -26.5L6 -27.5M-1 -25.5L6 -24.5" stroke="#7a4a20" strokeWidth="0.6" />
          </g>
        </g>
      </g>

      <g data-twist="sheep" display="none">
        <g data-sheep>
          <g data-sheepbody>
            {[-10, -4, 3, 8].map((x) => <rect key={x} x={x} y="-7" width="3.2" height="7" rx="1.5" fill="#2b2b3a" />)}
            {([[-9, -15, 7], [-2, -19, 8], [6, -18, 7.5], [-5, -11, 7], [4, -11, 7], [11, -13, 6]] as const).map(([x, y, r]) => (
              <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill="#fbfaf3" stroke="#e4e1d3" strokeWidth="1" />
            ))}
            <ellipse cx="16" cy="-19" rx="6" ry="7.5" fill="#2b2b3a" transform="rotate(-15 16 -19)" />
            <ellipse cx="11.5" cy="-23" rx="4" ry="1.8" fill="#2b2b3a" transform="rotate(25 11.5 -23)" />
            <circle cx="13" cy="-26" r="3.2" fill="#fbfaf3" />
            <circle cx="16.5" cy="-27" r="3" fill="#fbfaf3" />
            <path d="M12 -24q-5 1 -4 6q1 3 4 1" stroke="#d9c39a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <circle cx="18" cy="-21" r="1.5" fill="#fff" />
            <circle cx="18.4" cy="-21" r="0.8" fill="#10132b" />
          </g>
          {[0, 1, 2].map((i) => <path key={i} data-dizzy d={STAR} fill="#ffd36b" opacity="0" />)}
        </g>
      </g>

      <g data-twist="puppy" display="none">
        <path data-toy stroke="#e5484d" fill="none" strokeLinecap="round" display="none" />
        <g data-puppy>
          <g data-pupbody>
            <path data-puptail d="M-11 -14q-6 -6 -4 -12" stroke="#c98a4b" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            {[-9, -4, 4, 8].map((x) => <rect key={x} x={x} y="-7" width="3.4" height="7" rx="1.6" fill="#c98a4b" />)}
            <ellipse cx="-1" cy="-12" rx="12" ry="7.5" fill="#d99a5b" />
            <ellipse cx="2" cy="-9" rx="6" ry="3.5" fill="#f3d2a8" />
            <circle cx="12" cy="-20" r="7.5" fill="#d99a5b" />
            <ellipse cx="18" cy="-18" rx="4.5" ry="3.3" fill="#f3d2a8" />
            <circle cx="21.5" cy="-19" r="1.4" fill="#2b1d12" />
            <circle cx="13.5" cy="-22.5" r="1.3" fill="#2b1d12" />
            <path d="M8 -26q-5 2 -4 10q3 -1 6 -6Z" fill="#a8693a" />
            <path d="M6 -13.5l6 -3" stroke="#e5484d" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
      </g>

      <g data-twist="bird" display="none">
        <g data-bird>
          <path d="M8 -9L17 -13L16 -6Z" fill="#3f6fd0" />
          <ellipse cx="0" cy="-10" rx="11" ry="9.5" fill="#5b8def" />
          <ellipse cx="-3" cy="-7" rx="7" ry="6" fill="#fff3d6" />
          <circle cx="-7" cy="-18" r="6.5" fill="#5b8def" />
          <circle cx="-9" cy="-19" r="1.6" fill="#fff" />
          <circle cx="-9.4" cy="-19" r="0.9" fill="#10132b" />
          <circle cx="-6" cy="-15.5" r="1.4" fill="#ff9fb3" opacity="0.85" />
          <path d="M-13 -18.5L-17.5 -17L-13 -15.8Z" fill="#ff9f43" />
          <path d="M-12 -22.5Q-7 -33 -2 -22.5Z" fill="#e5484d" />
          <circle cx="-12.6" cy="-28" r="1.8" fill="#fff" />
          <path d="M-2 -1L-2 1.5M2 -1L2 1.5" stroke="#ff9f43" strokeWidth="1.3" strokeLinecap="round" />
          <ellipse data-wing cx="3" cy="-11" rx="7" ry="4.5" fill="#3f6fd0" />
        </g>
      </g>
    </>
  );
}
