"use client";

import { useEffect, useState } from "react";
import Confetti from "@/components/Confetti";
import { PRIZES, type Draw } from "@/lib/game";

type Props = { draw: Draw; busy: boolean; error: string; onAbsent: () => void; onDone: () => void };

/** The winner, big enough for the back of the room. "Not here" needs a second tap: it takes the prize away. */
export default function WinnerCard({ draw, busy, error, onAbsent, onDone }: Props) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), 4000);
    return () => clearTimeout(timer);
  }, [confirming]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="winner-name"
      className="fade-in fixed inset-0 z-50 grid place-items-center bg-[#050816]/80 px-6 backdrop-blur-md">
      <Confetti />
      <div className="reveal-card w-full max-w-2xl rounded-[32px] bg-white/12 px-6 py-8 text-center text-white ring-1 ring-white/25 backdrop-blur-2xl sm:px-10 sm:py-10">
        <p className="text-sm font-medium tracking-[0.3em] text-white/75 uppercase">Prize {draw.prize} of {PRIZES}</p>
        <h2 id="winner-name" className="mt-4 text-[clamp(2.5rem,8vw,5.5rem)] leading-[1.05] font-medium break-words text-[#ffd36b] drop-shadow">
          {draw.person.name}
        </h2>
        {draw.person.className && (
          <p className="mt-4 inline-block rounded-full bg-white/15 px-5 py-1.5 text-[clamp(1.1rem,2.6vw,1.6rem)] ring-1 ring-white/25">{draw.person.className}</p>
        )}
        <p className="mt-6 text-white/80">Come to the stage!</p>
        <div className="mx-auto mt-8 grid max-w-md grid-cols-2 gap-3">
          <button onClick={() => (confirming ? onAbsent() : setConfirming(true))} disabled={busy}
            className={`h-14 rounded-full font-medium ring-1 transition active:scale-95 disabled:opacity-50 ${
              confirming ? "bg-[#ff8f80]/25 text-[#ffd0c8] ring-[#ff8f80]/60" : "bg-white/12 text-white ring-white/30"}`}>
            {busy ? "Skipping…" : confirming ? "Tap again: skip" : "Not here"}
          </button>
          <button onClick={onDone} disabled={busy}
            className="h-14 rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition active:scale-95 disabled:opacity-50">
            Done
          </button>
        </div>
        {confirming && !error && <p className="mt-3 text-sm text-white/70">They lose the prize and the wheel spins again.</p>}
        {error && <p role="alert" className="mt-3 text-sm text-[#ffb4a8]">{error}</p>}
      </div>
    </div>
  );
}
