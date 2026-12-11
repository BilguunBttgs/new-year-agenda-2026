"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Person } from "@/lib/game";
import { playTick } from "@/lib/sfx";

// The Lucky Draw wheel: one slice per student in the draw. The server has already picked the winner; the wheel only
// spins to them. With many names the slices get thin, so the name under the pointer is shown big above the wheel.
const COLORS = ["#ffd36b", "#ff8fb8", "#7fe3c4", "#8ec5ff", "#c3a3ff", "#ffaa80"];
const SPIN_MS = 8000;
const TURNS = 6;
const R = 96;
const NAMES_ON_SLICES = 24; // more than this and the slices are too thin to write on
const BULBS = Array.from({ length: 24 }, (_, i) => (i * 360) / 24);

const label = (p: Person) => (p.className ? `${p.name} · ${p.className}` : p.name);
const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(3)} ${(-r * Math.cos(a)).toFixed(3)}`;
};

type Props = {
  pool: Person[];
  /** Spin to this student; a new `key` starts a new spin. */
  target: { id: string; key: number } | null;
  /** Shown above the wheel while it isn't spinning. */
  idleText: string;
  onEnd: () => void;
};

export default function Wheel({ pool, target, idleText, onEnd }: Props) {
  const group = useRef<SVGGElement>(null);
  const name = useRef<HTMLParagraphElement>(null);
  const angle = useRef(0); // degrees, clockwise; slice i sits under the pointer when angle ≡ -i·step
  const ended = useRef(onEnd);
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
    const index = pool.findIndex((p) => p.id === target.id);
    if (index < 0) return ended.current();
    const from = angle.current;
    const land = -index * step + (Math.random() - 0.5) * step * 0.6; // somewhere inside the winner's slice
    const to = from + TURNS * 360 + ((((land - from) % 360) + 360) % 360);
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 800 : SPIN_MS;
    const start = performance.now();
    let frame = 0;
    let shown = -1;
    let lastTick = 0;
    const draw = (now: number) => {
      const k = Math.min(1, (now - start) / duration);
      const a = from + (to - from) * (1 - (1 - k) ** 4); // fast start, long slow finish
      angle.current = a;
      group.current?.setAttribute("transform", `rotate(${a.toFixed(3)})`);
      const under = Math.round((((-a % 360) + 360) % 360) / step) % n;
      if (under !== shown) {
        shown = under;
        if (name.current) name.current.textContent = label(pool[under]);
        if (now - lastTick > 45) {
          lastTick = now;
          playTick();
        }
      }
      if (k < 1) frame = requestAnimationFrame(draw);
      else {
        if (name.current) name.current.textContent = label(pool[index]);
        ended.current();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [target, pool, step, n]);

  return (
    <div className="flex flex-col items-center">
      {/* re-mounted per spin: during a spin its text is written straight from the animation frame */}
      <p key={target?.key ?? "idle"} ref={name} aria-live="polite"
        className="mb-3 min-h-[1.3em] max-w-full truncate px-2 text-center text-[clamp(1.75rem,4.6vw,3.25rem)] leading-tight font-medium text-[#f5eedc] drop-shadow">
        {target ? "" : idleText}
      </p>

      <div className="relative aspect-square w-[min(90vw,50svh)] lg:w-[min(44vw,64svh)]">
        <svg viewBox="-104 -104 208 208" className="size-full" role="img" aria-label={`Wheel with ${n} ${n === 1 ? "name" : "names"}`}>
          <circle r="103" fill="#0b1030" />
          <g ref={group}>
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
          {/* pointer */}
          <path d="M-8 -106L8 -106L0 -88Z" fill="#ffd36b" stroke="#0b1030" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      </div>
    </div>
  );
}
