import type { CSSProperties } from "react";

const COLORS = ["#ffd36b", "#ff9ec4", "#7fe3c4", "#94c8ff", "#c9a8ff", "#ffffff"];
// fixed spread (no Math.random in render): x position, drift, delay, fall time, start angle
const PIECES = Array.from({ length: 36 }, (_, i) => ({
  "--x": `${(i * 37) % 100}%`,
  "--dx": `${((i * 29) % 120) - 60}px`,
  "--d": `${(i % 9) * 0.09}s`,
  "--t": `${2.3 + (i % 5) * 0.35}s`,
  "--r": `${(i * 53) % 360}deg`,
  "--c": COLORS[i % COLORS.length],
})) as CSSProperties[];

/** One burst of falling paper confetti over the whole screen. */
export default function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {PIECES.map((style, i) => (
        <i key={i} className="confetti" style={style} />
      ))}
    </div>
  );
}
