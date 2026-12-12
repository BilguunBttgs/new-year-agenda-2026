"use client";

import QrCode from "@/components/QrCode";
import { STAGE_TEXT, type Stage } from "@/lib/stage";

/**
 * For the big screen: the QR of the site itself. It always opens what's on now (the agenda, the game, the vote), so
 * this one QR serves the whole evening.
 */
export default function JoinQr({ stage, onClose }: { stage: Stage | null; onClose: () => void }) {
  const url = `${window.location.origin}/`;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="join-title"
      className="sky fixed inset-0 z-50 flex flex-col items-center justify-center gap-[3svh] px-6 py-8 text-center text-[#f5eedc]">
      <h2 id="join-title" className="font-display text-[clamp(2.5rem,7vw,5.5rem)] leading-none">{STAGE_TEXT[stage ?? "agenda"].scan}</h2>
      <div className="rounded-[32px] bg-white p-[min(2.5vw,1.5rem)] shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]">
        <QrCode text={url} label="QR that opens the New Year page" className="size-[min(80vw,68svh)]" />
      </div>
      <p className="text-[clamp(1.1rem,2.6vw,2rem)] font-medium text-white/90">{url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</p>
      <button onClick={onClose} autoFocus
        className="fixed top-[calc(env(safe-area-inset-top)+1rem)] right-4 h-11 rounded-full bg-white/15 px-5 font-medium text-white ring-1 ring-white/30 backdrop-blur-md active:scale-95">
        Close
      </button>
    </div>
  );
}
