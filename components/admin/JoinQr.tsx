"use client";

import QrCode from "@/components/QrCode";
import { GOAL } from "@/lib/game";

/** For the projector before the icebreaker: the QR that opens the game. */
export default function JoinQr({ onClose }: { onClose: () => void }) {
  const url = `${window.location.origin}/meet`;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="join-title"
      className="sky fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 px-6 py-8 text-center text-[#f5eedc]">
      <h2 id="join-title" className="font-display text-[clamp(2.5rem,7vw,5rem)] leading-none">Meet {GOAL} Friends</h2>
      <div className="rounded-[32px] bg-white p-5 shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]">
        <QrCode text={url} label="QR that opens the game" className="size-[min(78vw,62svh)]" />
      </div>
      <p className="text-[clamp(1.1rem,2.4vw,1.75rem)] text-white/85">Scan to play · <span className="font-medium">{url.replace(/^https?:\/\//, "")}</span></p>
      <button onClick={onClose} autoFocus
        className="fixed top-[calc(env(safe-area-inset-top)+1rem)] right-4 h-11 rounded-full bg-white/15 px-5 font-medium text-white ring-1 ring-white/30 backdrop-blur-md active:scale-95">
        Close
      </button>
    </div>
  );
}
