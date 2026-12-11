"use client";

import { GOAL, initial, type Friend } from "@/lib/game";

// The game board: the student and their friends holding hands in a circle, like the round dance around the New Year
// tree. Empty places are dashed until someone joins; with GOAL friends the circle closes and turns gold.
const PALETTE = ["#ffd36b", "#ff9ec4", "#7fe3c4", "#94c8ff", "#c9a8ff", "#ffad85"];
export const friendColor = (i: number) => PALETTE[i % PALETTE.length];
export const ME_COLOR = "#f5eedc";
const GOLD = "#ffd36b";
const INK = "#1b1f4a";

const SIZE = 300;
const C = SIZE / 2;
const R = 104;
// figure drawn around its hands line (y = 0): head above, coat below
const BODY = "M-8 -2C-8 -6 8 -6 8 -2L12.5 21C12.5 25 -12.5 25 -12.5 21Z";

type FigureProps = { color: string | null; letter?: string; className?: string };

/** One person. color null = an empty place. Draw it inside a <g transform="translate(...)">. */
export function Figure({ color, letter, className }: FigureProps) {
  const empty = !color;
  // an empty place is a shadow (filled, so the dashed arms don't show through it)
  const paint = empty ? { fill: "rgb(12 16 46 / 0.92)", stroke: "rgb(255 255 255 / 0.4)", strokeWidth: 1.4, strokeDasharray: "3 3" } : { fill: color };
  return (
    <g className={className}>
      <path d={BODY} {...paint} />
      <circle cy={-15} r={10} {...paint} />
      {letter && (
        <text y={-15} dy="0.36em" textAnchor="middle" fontSize="11" fontWeight="600" fill={INK}>
          {letter}
        </text>
      )}
    </g>
  );
}

const point = (a: number) => [C + R * Math.cos(a), C + R * Math.sin(a)];
const arc = (a0: number, a1: number) => {
  const [x0, y0] = point(a0);
  const [x1, y1] = point(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/** fresh: friend ids that joined while the page was open, so only they pop in. */
export default function Ring({ friends, fresh, loading }: { friends: Friend[]; fresh: ReadonlySet<string>; loading?: boolean }) {
  const done = friends.length >= GOAL;
  const n = Math.max(GOAL + 1, friends.length + 1);
  const step = (2 * Math.PI) / n;
  const angle = (i: number) => Math.PI / 2 + i * step; // the student at the bottom, friends join clockwise
  const scale = Math.max(0.42, Math.min(1, 7 / n));
  const slots = Array.from({ length: n }, (_, i) =>
    i === 0 ? { id: "me", color: ME_COLOR, letter: "" } : friends[i - 1] ? { id: friends[i - 1].id, color: friendColor(i - 1), letter: initial(friends[i - 1].name) } : null,
  );

  return (
    <div className="relative mx-auto aspect-square w-[min(100%,340px,44svh)]">
      {done && <div aria-hidden className="ring-done absolute inset-[12%] rounded-full bg-[radial-gradient(closest-side,rgb(255_211_107/0.35),transparent)]" />}
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="relative size-full overflow-visible" aria-hidden>
        <defs>
          <filter id="ring-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* arms: each person reaches half-way to both neighbours */}
        {slots.map((s, i) => (
          <path key={`arm-${i}`} d={arc(angle(i) - step / 2, angle(i) + step / 2)} fill="none" strokeLinecap="round"
            stroke={s ? (done ? GOLD : s.color) : "rgb(255 255 255 / 0.28)"} strokeWidth={s ? 3 : 1.5}
            strokeDasharray={s ? undefined : "4 5"} filter={s && done ? "url(#ring-glow)" : undefined} />
        ))}

        {/* hands: joined (filled) only where both neighbours are there */}
        {slots.map((s, i) => {
          const joined = !!s && !!slots[(i + 1) % n];
          const [x, y] = point(angle(i) + step / 2);
          return joined
            ? <circle key={`hand-${i}`} cx={x} cy={y} r={4} fill={done ? GOLD : "#fff"} filter="url(#ring-glow)" />
            : <circle key={`hand-${i}`} cx={x} cy={y} r={2.6} fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="1.2" />;
        })}

        {slots.map((s, i) => {
          const [x, y] = point(angle(i));
          return (
            <g key={s?.id ?? `empty-${i}`} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale})`}>
              <Figure color={s?.color ?? null} letter={s?.letter} className={s && fresh.has(s.id) ? "figure-in" : undefined} />
              {i === 0 && (
                <text y={40} textAnchor="middle" fontSize="12" fontWeight="500" fill="rgb(255 255 255 / 0.85)">You</text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className={`text-[clamp(3.25rem,16vw,4.75rem)] leading-none font-medium tabular-nums ${done ? "text-[#ffd36b]" : "text-white"} ${loading ? "opacity-40" : ""}`}>
            {friends.length}
          </p>
          <p className="mt-1 text-sm text-white/75">{done ? (friends.length === 1 ? "friend" : "friends") : `of ${GOAL} friends`}</p>
        </div>
      </div>
    </div>
  );
}
