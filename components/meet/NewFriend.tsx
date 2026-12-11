"use client";

import { useEffect } from "react";
import Confetti from "@/components/Confetti";
import { Figure, friendColor, ME_COLOR } from "@/components/meet/Ring";
import { GOAL, initial } from "@/lib/game";
import { playPuff } from "@/lib/sfx";
import type { Celebration } from "@/components/meet/useMeet";

/** Shown on both phones the moment a meeting counts: the two of them holding hands, and how far the student is. */
export default function NewFriend({ celebration, onClose }: { celebration: Celebration; onClose: () => void }) {
  const { friend, count } = celebration;
  const completed = count === GOAL; // this meeting finished the mission
  const left = GOAL - count;

  useEffect(() => {
    playPuff();
    navigator.vibrate?.(completed ? [80, 60, 80, 60, 200] : [60, 40, 120]);
  }, [completed]);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="new-friend-name"
      className="fade-in fixed inset-0 z-[60] flex flex-col items-center justify-end bg-[#050816]/80 px-6 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-white backdrop-blur-md">
      {completed && <Confetti />}
      <div className="reveal-card flex w-full max-w-sm flex-col items-center text-center">
        <svg viewBox="-60 -36 120 70" className="w-44" aria-hidden>
          <path d="M-22 0Q0 9 22 0" fill="none" stroke={completed ? "#ffd36b" : "#fff"} strokeWidth="3" strokeLinecap="round" />
          <circle r="4" fill={completed ? "#ffd36b" : "#fff"} cy="4.5" />
          <g transform="translate(-30 0) scale(1.15)"><Figure color={ME_COLOR} /></g>
          <g transform="translate(30 0) scale(1.15)"><Figure color={friendColor(count - 1)} letter={initial(friend.name)} /></g>
        </svg>

        <div className="mt-6">
          <p className="text-xs font-medium tracking-[0.3em] text-white/70 uppercase">New friend</p>
          <h2 id="new-friend-name" className="mt-2 text-[clamp(2rem,10vw,2.75rem)] leading-tight font-medium break-words">{friend.name}</h2>
          {friend.className && <p className="mt-2 inline-block rounded-full bg-white/15 px-3 py-1 text-sm ring-1 ring-white/20">{friend.className}</p>}
        </div>

        {completed ? (
          <div className="mt-6 w-full rounded-3xl bg-[linear-gradient(135deg,#ffe08a,#ffb547)] px-5 py-4 text-[#2a1a00] shadow-[0_0_32px_rgb(255_200_90/0.45)]">
            <p className="text-xl font-medium">Mission complete!</p>
            <p className="text-sm">You&apos;re in the Lucky Draw</p>
          </div>
        ) : (
          <p className="mt-6 text-white/85">
            {count > GOAL ? `${count} friends` : <>{count} of {GOAL} · <span className="font-medium">{left} more to go</span></>}
          </p>
        )}

        <button onClick={onClose} autoFocus
          className="mt-8 w-full rounded-full bg-white py-3.5 font-medium text-indigo-700 shadow-lg active:scale-95">
          Nice!
        </button>
      </div>
    </div>
  );
}
