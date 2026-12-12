"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TWISTS, TwistLayers, type TwistId, type TwistRun } from "@/components/admin/twists";
import type { Person } from "@/lib/game";
import { playTick } from "@/lib/sfx";

// The Lucky Draw wheel: one slice per student in the draw. The server has already picked the winner; the wheel only
// spins to them. With many names the slices get thin, so the name under the pointer is shown big above the wheel.
// With a twist (components/admin/twists.tsx) the wheel first slows onto a neighbouring name, then the twist moves it
// on to the winner.
const COLORS = ["#ffd36b", "#ff8fb8", "#7fe3c4", "#8ec5ff", "#c3a3ff", "#ffaa80"];
const SPIN_MS = 8000; // a plain spin (a respin after "Not here")
const TWIST_SPIN_MS = 7000; // the spin before a twist
const TURNS = 6;
const R = 96;
const NAMES_ON_SLICES = 24; // more than this and the slices are too thin to write on
const BULBS = Array.from({ length: 24 }, (_, i) => (i * 360) / 24);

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

export default function Wheel({ pool, target, idleText, onEnd }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const turning = useRef<SVGGElement>(null);
  const body = useRef<SVGGElement>(null);
  const pointer = useRef<SVGPathElement>(null);
  const name = useRef<HTMLParagraphElement>(null);
  const angle = useRef(0); // degrees, clockwise; slice i sits under the pointer when angle ≡ -i·step
  const ended = useRef(onEnd);
  const [caption, setCaption] = useState<string | null>(null);
  const n = pool.length;
  const step = n ? 360 / n : 360;

  useEffect(() => {
    ended.current = onEnd;
  });

  const slices = useMemo(
    () =>
      pool.map((p, i) => {
        // never two neighbours of one colour, also where the circle closes
        const color = COLORS[(i === n - 1 && n % COLORS.length === 1 ? 1 : i) % COLORS.length];
        const d = n === 1 ? "" : `M0 0L${at((i - 0.5) * step, R)}A${R} ${R} 0 0 1 ${at((i + 0.5) * step, R)}Z`;
        return { id: p.id, text: p.name, color, d, rotate: i * step - 90 };
      }),
    [pool, n, step],
  );

  useEffect(() => {
    if (!target) return;
    const winner = pool.findIndex((p) => p.id === target.id);
    if (winner < 0) return ended.current();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const twist = target.twist && n > 1 && !reduce ? TWISTS[target.twist] : null;

    // The spin stops k slices short of (or past) the winner; the twist then moves the wheel those k slices.
    const k = twist ? Math.max(1, Math.min(twist.slices(step), n - 1)) : 0;
    const first = twist ? mod(winner + twist.dir * k, n) : winner;
    const jitterFirst = (Math.random() - 0.5) * step * (twist ? 0.3 : 0.6); // a pause clearly inside that slice
    const jitterWinner = (Math.random() - 0.5) * step * 0.6;
    const from = angle.current;
    const spinTo = from + TURNS * 360 + mod(-first * step + jitterFirst - from, 360);
    const finalTo = twist ? spinTo + twist.dir * k * step - jitterFirst + jitterWinner : spinTo;
    const spinMs = reduce ? 800 : twist ? TWIST_SPIN_MS : SPIN_MS;
    const total = spinMs + (twist?.duration ?? 0);

    const start = performance.now();
    let frame = 0;
    let shown = -1;
    let lastTick = 0;
    let run: TwistRun | null = null;
    let captionState: "before" | "on" | "off" = "before";

    const draw = (now: number) => {
      const t = now - start;
      let a: number;
      if (t < spinMs) a = from + (spinTo - from) * (1 - (1 - t / spinMs) ** 4); // fast start, long slow finish
      else if (twist) {
        const tt = t - spinMs;
        a = spinTo + (finalTo - spinTo) * twist.ease(span(tt, ...twist.move));
        const layer = svg.current?.querySelector<SVGGElement>(`[data-twist="${target.twist}"]`);
        if (!run && layer && body.current && pointer.current) run = twist.start(layer, body.current, pointer.current);
        run?.frame(tt, a - spinTo);
        const [show, hide, text] = twist.caption;
        if (captionState === "before" && tt >= show) {
          captionState = "on";
          setCaption(text);
        }
        if (captionState === "on" && tt >= hide) {
          captionState = "off";
          setCaption(null);
        }
      } else a = spinTo;

      angle.current = a;
      turning.current?.setAttribute("transform", `rotate(${a.toFixed(3)})`);
      const under = Math.round(mod(-a, 360) / step) % n;
      if (under !== shown) {
        shown = under;
        if (name.current) name.current.textContent = label(pool[under]);
        if (now - lastTick > 45) {
          lastTick = now;
          playTick();
        }
      }

      if (t < total) frame = requestAnimationFrame(draw);
      else {
        run?.stop();
        setCaption(null);
        if (name.current) name.current.textContent = label(pool[winner]);
        ended.current();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      run?.stop();
    };
  }, [target, pool, step, n]);

  return (
    <div className="flex flex-col items-center">
      {/* re-mounted per spin: during a spin its text is written straight from the animation frame */}
      <p key={target?.key ?? "idle"} ref={name} aria-live="polite"
        className="mb-3 min-h-[1.3em] max-w-full truncate px-2 text-center text-[clamp(1.75rem,4.6vw,3.25rem)] leading-tight font-medium text-[#f5eedc] drop-shadow">
        {target ? "" : idleText}
      </p>

      <div className="relative mb-8 aspect-square w-[min(90vw,50svh)] lg:w-[min(44vw,64svh)]">
        {/* overflow visible: the twists come in from beside and below the wheel */}
        <svg ref={svg} viewBox="-104 -104 208 208" className="size-full overflow-visible" role="img" aria-label={`Wheel with ${n} ${n === 1 ? "name" : "names"}`}>
          <g ref={body}>
            <circle r="103" fill="#0b1030" />
            <g ref={turning}>
              {n === 0 ? (
                <circle r={R} fill="none" stroke="rgb(255 255 255 / 0.3)" strokeDasharray="4 5" />
              ) : n === 1 ? (
                <circle r={R} fill={slices[0].color} />
              ) : (
                slices.map((s) => <path key={s.id} d={s.d} fill={s.color} stroke="#0b1030" strokeWidth={n > 80 ? 0.15 : 0.5} />)
              )}
              {n > 0 && n <= NAMES_ON_SLICES &&
                slices.map((s) => (
                  <text key={`t-${s.id}`} transform={`rotate(${s.rotate}) translate(${R - 8} 0)`} textAnchor="end" dominantBaseline="middle"
                    fontSize={Math.min(9, 4 + 90 / n)} fontWeight="600" fill="#1b1f4a">
                    {s.text.length > 16 ? `${s.text.slice(0, 15)}…` : s.text}
                  </text>
                ))}
            </g>
            <circle r="99" fill="none" stroke="#ffd36b" strokeWidth="3" />
            {BULBS.map((deg, i) => (
              <circle key={deg} cx={Math.sin((deg * Math.PI) / 180) * 99} cy={-Math.cos((deg * Math.PI) / 180) * 99} r="1.8"
                fill={i % 2 ? "#fff6d6" : "#ffd36b"} className={i % 2 ? "pulse-soft" : undefined} />
            ))}
            <circle r="15" fill="#151b45" stroke="#ffd36b" strokeWidth="2.5" />
            <path d="M0 -8C.6 -1.9 1.9 -.6 8 0C1.9 .6 .6 1.9 0 8C-.6 1.9 -1.9 .6 -8 0C-1.9 -.6 -.6 -1.9 0 -8Z" fill="#ffd36b" />
            {n === 0 && <text y="34" textAnchor="middle" fontSize="9" fill="rgb(255 255 255 / 0.7)">No one yet</text>}
            <path ref={pointer} d="M-8 -106L8 -106L0 -88Z" fill="#ffd36b" stroke="#0b1030" strokeWidth="1.5" strokeLinejoin="round" />
          </g>
          <TwistLayers />
        </svg>
        {caption && (
          <p key={caption} role="status"
            className="caption-pop pointer-events-none absolute inset-x-0 top-[60%] mx-auto w-fit max-w-[90%] rounded-full bg-[#050816]/75 px-5 py-2 text-center text-[clamp(1.1rem,2.6vw,2rem)] font-medium whitespace-nowrap text-[#ffd36b] ring-1 ring-[#ffd36b]/50 backdrop-blur-md">
            {caption}
          </p>
        )}
      </div>
    </div>
  );
}
