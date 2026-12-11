"use client";

import { clock, LOCK_MS } from "@/lib/game";

const GOLD = "bg-[linear-gradient(135deg,#ffe08a,#ffb547)] text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)]";
const GLASS = "bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md";
const BUTTON = "flex h-14 items-center justify-center gap-2 rounded-full font-medium transition active:scale-95 disabled:opacity-50";

type Props = { lockLeft: number; disabled: boolean; onShowQr: () => void; onScan: () => void };

/** Bottom of the game, under the thumb: show my QR / scan theirs, or the countdown to the next meeting. */
export default function ActionBar({ lockLeft, disabled, onShowQr, onScan }: Props) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 bg-[linear-gradient(transparent,#121a44_40%)] px-5 pt-10 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <div className="mx-auto max-w-md">
        {lockLeft > 0 ? (
          <div role="timer" aria-label={`Next friend in ${clock(lockLeft)}`}>
            <div className="relative h-14 overflow-hidden rounded-full bg-white/10 ring-1 ring-white/25">
              <div className="absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-300 ease-linear" style={{ width: `${(1 - lockLeft / LOCK_MS) * 100}%` }} />
              <p className="relative flex h-full items-center justify-center gap-2 text-white">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                  <circle cx="12" cy="13" r="8" />
                  <path d="M12 9v4l2.5 1.5M9.5 2.5h5" />
                </svg>
                Next friend in <span className="font-medium tabular-nums">{clock(lockLeft)}</span>
              </p>
            </div>
            <p className="mt-2 text-center text-xs text-white/65">Start talking with someone new</p>
          </div>
        ) : (
          <div className="rise grid grid-cols-2 gap-3">
            <button onClick={onShowQr} disabled={disabled} className={`${BUTTON} ${GLASS}`}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
                <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
                <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
                <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
                <path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5" />
              </svg>
              My QR
            </button>
            <button onClick={onScan} disabled={disabled} className={`${BUTTON} ${GOLD}`}>
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16" />
              </svg>
              Scan QR
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
