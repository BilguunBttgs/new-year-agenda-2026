"use client";

import { useEffect, useRef, useState } from "react";
import { AGENDA } from "@/lib/agenda";

// Curve (quadratic bezier: starts high-left, dips in the middle, ends high-right), sampled so
// dots and the glowing line are spaced by real distance along the curve, not by bezier t.
const W = 360, H = 80;
const [X0, Y0, X1, Y1, X2, Y2] = [30, 22, 180, 78, 330, 6];
const PTS = Array.from({ length: 241 }, (_, i) => {
  const t = i / 240, u = 1 - t;
  return [u * u * X0 + 2 * u * t * X1 + t * t * X2, u * u * Y0 + 2 * u * t * Y1 + t * t * Y2];
});
const CUM = PTS.reduce<number[]>((acc, p, i) => {
  acc.push(i ? acc[i - 1] + Math.hypot(p[0] - PTS[i - 1][0], p[1] - PTS[i - 1][1]) : 0);
  return acc;
}, []).map((d, _, a) => d / a[a.length - 1]);

/** Point at fraction s (0..1) of the curve's length, plus the polyline from the start up to it. */
function along(s: number) {
  let i = CUM.findIndex((c) => c >= s);
  if (i <= 0) i = Math.max(i, 1);
  const k = (s - CUM[i - 1]) / (CUM[i] - CUM[i - 1] || 1);
  const head = [PTS[i - 1][0] + (PTS[i][0] - PTS[i - 1][0]) * k, PTS[i - 1][1] + (PTS[i][1] - PTS[i - 1][1]) * k];
  const trail = [...PTS.slice(0, i), head].map(([x, y], j) => `${j ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  return { head, trail };
}

const BASE = PTS.map(([x, y], j) => `${j ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const STAR = "M0 -11C.8 -2.6 2.6 -.8 11 0C2.6 .8 .8 2.6 0 11C-.8 2.6 -2.6 .8 -11 0C-2.6 -.8 -.8 -2.6 0 -11Z";
// glints around the head: [dx, dy, radius]
const GLINTS = [[-13, -7, 1.8], [-22, 3, 1.3], [-9, 8, 1.1], [9, -10, 1.4], [15, 6, 1], [-31, -3, 1.1], [3, 13, 1.2], [-19, -13, 0.9], [22, -4, 0.8]];
const MOVE_MS = 1400;

export default function Progress({ index, onSelect }: { index: number; onSelect: (i: number) => void }) {
  const n = AGENDA.length;
  const target = index / (n - 1);
  const [s, setS] = useState(target);
  const sRef = useRef(target);

  // glide the head to the new step (ease in-out); jump if the user prefers reduced motion
  useEffect(() => {
    const from = sRef.current;
    if (from === target) return;
    const dur = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : MOVE_MS;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      sRef.current = from + (target - from) * e;
      setS(sRef.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  const { head, trail } = along(s);
  const moving = Math.abs(s - target) > 0.001;

  return (
    <nav aria-label="Agenda progress" className="relative mx-auto w-full max-w-md px-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
        <defs>
          <filter id="glow" filterUnits="userSpaceOnUse" x="-40" y="-60" width={W + 80} height={H + 120}>
            <feGaussianBlur stdDeviation="2.4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="halo">
            <stop offset="0" stopColor="white" stopOpacity="0.55" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* faint road ahead */}
        <path d={BASE} fill="none" stroke="white" strokeOpacity="0.3" strokeWidth="1" />

        {/* steps: passed = small solid dots, ahead = rings (click to jump) */}
        {AGENDA.map((a, i) => {
          if (i === 0) return null;
          const [x, y] = along(i / (n - 1)).head;
          const passed = i / (n - 1) <= s + 0.001;
          return (
            <g key={a.title} className="cursor-pointer" onClick={() => onSelect(i)}>
              <circle cx={x} cy={y} r="12" fill="transparent" />
              {passed
                ? <circle cx={x} cy={y} r="2.6" fill="white" filter="url(#glow)" />
                : <circle cx={x} cy={y} r="4.5" fill="none" stroke="white" strokeOpacity="0.6" strokeWidth="1.3" />}
              <title>{a.title}</title>
            </g>
          );
        })}

        {/* glowing trail from the start to the head */}
        <path d={trail} fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" filter="url(#glow)" />
        <circle cx={X0} cy={Y0} r="5.5" fill="white" filter="url(#glow)" className="cursor-pointer" onClick={() => onSelect(0)} />

        {/* sparkling head */}
        <g transform={`translate(${head[0]} ${head[1]})`} pointerEvents="none">
          <circle r={moving ? 22 : 16} fill="url(#halo)" />
          {GLINTS.map(([dx, dy, r], i) => (
            <circle key={i} cx={dx} cy={dy} r={r} fill="white" className="glint" style={{ animationDelay: `${i * 0.21}s` }} />
          ))}
          <g className="sparkle" filter="url(#glow)">
            <path d={STAR} fill="white" />
            <path d={STAR} fill="white" transform="rotate(45) scale(0.55)" />
          </g>
        </g>
      </svg>
      {/* anchored left at the start, centred mid-way, right at the end, so long names never run off screen */}
      <p className="absolute text-sm font-medium whitespace-nowrap transition-opacity"
        style={{ left: `${(head[0] / W) * 100}%`, top: `${((head[1] + 20) / H) * 100}%`, translate: `${-s * 100}% 0`, opacity: moving ? 0.4 : 1 }}>
        {AGENDA[index].title}
      </p>
    </nav>
  );
}
