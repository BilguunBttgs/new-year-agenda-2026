"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { TWISTS, TwistLayers, type TwistId, type TwistRun } from "@/components/admin/twists";
import type { Person } from "@/lib/game";
import { playTick } from "@/lib/sfx";

// The Lucky Draw wheel: one slice per student in the draw. The server has already picked the winner; the wheel only
// spins to them. With many names the slices get thin, so the name under the pointer is shown big above the wheel.
// With a twist (components/admin/twists.tsx) a "natural disaster" hits as it's settling on a neighbouring name and
// knocks it on to the winner.
// A game-show wheel in the party's colours: navy and gold slices with every name written on them, a gold rim with a
// peg between slices, and a red flapper on top that flicks as each peg passes.
const SLICE = [
  { fill: "#1f2a6b", text: "#fff3c4" },
  { fill: "#f3c64f", text: "#1b1f4a" },
];
const ODD_LAST = { fill: "#34449a", text: "#fff3c4" }; // with an odd count, the last slice would touch one of its colour
const SPIN_MS = 8000; // a plain spin (a respin after "Not here")
const TWIST_SPIN_MS = 7500; // the spin a twist interrupts
const TURNS = 6;
const R = 96;
const VIEW = 224; // the wheel's square viewBox, centred on the wheel…
const VIEW_DROP = 2; // …moved up a little to leave room for the flapper on top
const NAMES_ON_SLICES = 90; // more than this and the slices are too thin to write on

const label = (p: Person) => (p.className ? `${p.name} · ${p.className}` : p.name);
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`;
};
const mod = (a: number, m: number) => ((a % m) + m) % m;
const span = (t: number, start: number, end: number) => Math.max(0, Math.min(1, (t - start) / (end - start)));

type Props = {
  pool: Person[];
  /** Spin to this student; a new `key` starts a new spin. twist: the show at the end, or null for a plain spin. */
  target: { id: string; key: number; twist: TwistId | null } | null;
  /** Shown above the wheel while it isn't spinning. */
  idleText: string;
  onEnd: () => void;
};

const noop = () => () => {};

export default function Wheel({ pool, target, idleText, onEnd }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const inBrowser = useSyncExternalStore(noop, () => true, () => false);
  const turning = useRef<SVGGElement>(null);
  const flapper = useRef<SVGGElement>(null);
  const name = useRef<HTMLParagraphElement>(null);
  const angle = useRef(0); // degrees, clockwise; slice i sits under the pointer when angle ≡ -i·step
  const ended = useRef(onEnd);
  const [banner, setBanner] = useState<string | null>(null);
  const n = pool.length;
  const step = n ? 360 / n : 360;

  useEffect(() => {
    ended.current = onEnd;
  });

  const slices = useMemo(
    () =>
      pool.map((p, i) => {
        // never two neighbours of one colour, also where the circle closes
        const look = i === n - 1 && n % 2 === 1 && n > 1 ? ODD_LAST : SLICE[i % 2];
        const d = n === 1 ? "" : `M0 0L${at((i - 0.5) * step, R)}A${R} ${R} 0 0 1 ${at((i + 0.5) * step, R)}Z`;
        return { id: p.id, text: p.name, color: look.fill, ink: look.text, d, rotate: i * step - 90, peg: at((i + 0.5) * step, 100.2) };
      }),
    [pool, n, step],
  );

  useEffect(() => {
    if (!target) return;
    const winner = pool.findIndex((p) => p.id === target.id);
    if (winner < 0) return ended.current();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const twist = target.twist && n > 1 && !reduce ? TWISTS[target.twist] : null;
    const dir: 1 | -1 = twist?.dir ?? (Math.random() < 0.5 ? 1 : -1);

    // The spin heads for a slice k away from the winner; the twist strikes while it's settling there and moves the
    // wheel those k slices on (or back), plus a whole turn for a tornado.
    const k = twist ? Math.max(1, Math.min(twist.slices(step), n - 1)) : 0;
    const first = twist ? mod(winner + dir * k, n) : winner;
    const jitterFirst = (Math.random() - 0.5) * step * (twist ? 0.3 : 0.6);
    const jitterWinner = (Math.random() - 0.5) * step * 0.6;
    const from = angle.current;
    const spinTo = from + TURNS * 360 + mod(-first * step + jitterFirst - from, 360);
    const twistTurn = twist ? dir * (k * step + (twist.extraTurn ? 360 : 0)) - jitterFirst + jitterWinner : 0;
    const spinMs = reduce ? 800 : twist ? TWIST_SPIN_MS : SPIN_MS;
    const strikeAt = twist ? spinMs - twist.lead() : spinMs; // a random moment in the last slow crawl
    const total = twist ? strikeAt + twist.duration : spinMs;

    const start = performance.now();
    let frame = 0;
    let shown = -1;
    let lastTick = 0;
    let run: TwistRun | null = null;
    let flickAt = -1e9;
    let flickWay = -1;
    let broken = false;
    let bannerState: "before" | "on" | "off" = "before";

    const draw = (now: number) => {
      const t = now - start;
      let a = t < spinMs ? from + (spinTo - from) * (1 - (1 - t / spinMs) ** 4) : spinTo; // fast start, long slow finish
      if (twist && t >= strikeAt) {
        const tt = t - strikeAt;
        const moved = twistTurn * twist.ease(span(tt, ...twist.move));
        let wobble = 0;
        // a broken effect must never stall the draw: the wheel still moves on to the winner without it
        if (!broken) {
          try {
            if (!run) run = startTwist(twist, target.twist!, dir);
            wobble = run?.frame(tt, a + moved - spinTo) || 0; // degrees the wheel has turned since the strike
          } catch (error) {
            console.error("Lucky Draw effect failed", error);
            broken = true;
            run?.stop();
            run = null;
          }
        }
        a += moved + wobble;
        const [show, hide, text] = twist.banner;
        if (bannerState === "before" && tt >= show) {
          bannerState = "on";
          setBanner(text);
        }
        if (bannerState === "on" && tt >= hide) {
          bannerState = "off";
          setBanner(null);
        }
      }

      const turnedBy = a - angle.current;
      angle.current = a;
      turning.current?.setAttribute("transform", `rotate(${a.toFixed(3)})`);
      const under = Math.round(mod(-a, 360) / step) % n;
      if (under !== shown) {
        shown = under;
        flickAt = now;
        flickWay = turnedBy >= 0 ? -1 : 1; // pegs moving right push the flapper's tip right
        if (name.current) name.current.textContent = label(pool[under]);
        if (now - lastTick > 45) {
          lastTick = now;
          playTick();
        }
      }
      // the flapper is kicked by each peg and falls back; harder the faster the wheel goes
      const flick = 24 * Math.exp(-(now - flickAt) / 90) * Math.min(1, Math.abs(turnedBy) * 4 + 0.35);
      flapper.current?.setAttribute("transform", `rotate(${(flickWay * flick).toFixed(2)} 0 -103)`);

      if (t < total) frame = requestAnimationFrame(draw);
      else {
        run?.stop();
        setBanner(null);
        if (name.current) name.current.textContent = label(pool[winner]);
        ended.current();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      run?.stop();
    };

    /** Where the wheel is on screen now, for the animal to aim at. */
    function startTwist(t: NonNullable<typeof twist>, id: TwistId, d: 1 | -1) {
      const layer = overlay.current?.querySelector<SVGGElement>(`[data-twist="${id}"]`);
      const box = svg.current?.getBoundingClientRect();
      if (!layer || !box) return null;
      const scale = box.width / VIEW;
      return t.start({
        layer,
        cx: box.left + box.width / 2,
        cy: box.top + (VIEW / 2 + VIEW_DROP) * scale,
        r: 101 * scale, // the gold rim
        w: window.innerWidth,
        h: window.innerHeight,
        dir: d,
      });
    }
  }, [target, pool, step, n]);

  return (
    <div className="flex flex-col items-center">
      {/* re-mounted per spin: during a spin its text is written straight from the animation frame */}
      <p key={target?.key ?? "idle"} ref={name} aria-live="polite"
        className="mb-3 min-h-[1.3em] max-w-full truncate px-2 text-center text-[clamp(1.75rem,4.6vw,3.25rem)] leading-tight font-medium text-[#f5eedc] drop-shadow">
        {target ? "" : idleText}
      </p>

      <div className="relative mb-8 aspect-square w-[min(90vw,50svh)] lg:w-[min(44vw,64svh)]">
        <div aria-hidden className="absolute inset-[-8%] rounded-full bg-[radial-gradient(closest-side,rgb(255_200_90/0.28),transparent)]" />
        <svg ref={svg} viewBox={`${-VIEW / 2} ${-VIEW / 2 - VIEW_DROP} ${VIEW} ${VIEW}`} className="relative size-full overflow-visible drop-shadow-[0_28px_40px_rgba(0,0,0,0.55)]" role="img"
          aria-label={`Wheel with ${n} ${n === 1 ? "name" : "names"}`}>
          <defs>
            <linearGradient id="wheel-gold" x1="0" y1="-1" x2="0" y2="1" gradientUnits="objectBoundingBox">
              <stop offset="0" stopColor="#fff2b8" />
              <stop offset="0.45" stopColor="#e8b343" />
              <stop offset="1" stopColor="#a8711c" />
            </linearGradient>
            <radialGradient id="wheel-shade">
              <stop offset="0" stopColor="#fff" stopOpacity="0.12" />
              <stop offset="0.7" stopColor="#000" stopOpacity="0" />
              <stop offset="1" stopColor="#000" stopOpacity="0.32" />
            </radialGradient>
            <linearGradient id="wheel-sheen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>

          <circle r="107" fill="#0e1440" />
          <g ref={turning}>
            {n === 0 ? (
              <circle r={R} fill="#1f2a6b" />
            ) : n === 1 ? (
              <circle r={R} fill={slices[0].color} />
            ) : (
              slices.map((s) => <path key={s.id} d={s.d} fill={s.color} />)
            )}
            {n > 0 && n <= NAMES_ON_SLICES &&
              slices.map((s) => (
                <text key={`t-${s.id}`} transform={`rotate(${s.rotate}) translate(${R - 7} 0)`} textAnchor="end" dominantBaseline="middle"
                  fontSize={Math.max(3.4, Math.min(8.5, 250 / n))} fontWeight="600" fill={s.ink}>
                  {s.text.length > 14 ? `${s.text.slice(0, 13)}…` : s.text}
                </text>
              ))}
            <circle r="101" fill="none" stroke="url(#wheel-gold)" strokeWidth="7" />
            {n > 1 &&
              slices.map((s) => {
                const [x, y] = s.peg.split(" ");
                return <circle key={`p-${s.id}`} cx={x} cy={y} r={Math.max(0.8, Math.min(1.8, 80 / n))} fill="#fff8e1" stroke="#7a5212" strokeWidth="0.4" />;
              })}
          </g>
          {/* light from the top left, fixed while the wheel turns under it */}
          <circle r={R} fill="url(#wheel-shade)" pointerEvents="none" />
          <ellipse cx="-28" cy="-42" rx="62" ry="34" transform="rotate(-32 -28 -42)" fill="url(#wheel-sheen)" pointerEvents="none" />
          <circle r="17" fill="url(#wheel-gold)" />
          <circle r="13" fill="#151b45" />
          <text textAnchor="middle" dominantBaseline="central" fontSize="7.5" fontWeight="600" fill="#ffd36b">2027</text>
          {n === 0 && <text y="36" textAnchor="middle" fontSize="8" fill="rgb(255 255 255 / 0.7)">No one yet</text>}
          {/* the flapper, pinned above the rim */}
          <g ref={flapper}>
            <path d="M0 -86C-5 -94 -7.5 -99 -7.5 -103A7.5 7.5 0 0 1 7.5 -103C7.5 -99 5 -94 0 -86Z" fill="#e5484d" stroke="#7c1d24" strokeWidth="0.8" />
            <path d="M-3 -101C-3 -98 -2 -95 0 -92" stroke="#ffb3b8" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.7" />
          </g>
          <circle cy="-103" r="3.4" fill="url(#wheel-gold)" stroke="#7a5212" strokeWidth="0.6" />
        </svg>
      </div>
      {inBrowser &&
        createPortal(
          // in front of the whole page: the animals walk in from the screen's edges
          <>
            <svg ref={overlay} aria-hidden className="pointer-events-none fixed inset-0 z-40 size-full overflow-visible">
              <TwistLayers />
            </svg>
            {banner && (
              // beside the wheel, over the prize list: the wheel, the name and the animal stay in view
              <p key={banner} role="status"
                className="label-pop pointer-events-none fixed top-[40%] right-[5vw] z-50 rounded-[2rem] bg-[#fff6e0] px-[2.2vw] py-[1.6svh] text-[clamp(1.75rem,3.6vw,3.75rem)] leading-none font-medium whitespace-nowrap text-[#1b1f4a] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6)] ring-4 ring-[#ffd36b] max-lg:top-auto max-lg:right-1/2 max-lg:bottom-[4svh] max-lg:translate-x-1/2">
                {banner}
              </p>
            )}
          </>,
          document.body,
        )}
    </div>
  );
}
