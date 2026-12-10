"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AGENDA } from "@/lib/agenda";
import { setMuted, startMusic } from "@/lib/music";
import { setSfxMuted, unlockSfx } from "@/lib/sfx";
import Progress from "@/components/Progress";
import AgendaList, { NightSky } from "@/components/AgendaList";
import SignedIn from "@/components/SignedIn";
import Link from "next/link";
import { ROUND } from "@/lib/ui";

const SnowGlobe = dynamic(() => import("@/components/SnowGlobe"), {
  ssr: false,
  loading: () => (
    <div role="status" className="grid size-full place-items-center text-white/90">
      <span className="text-5xl motion-safe:animate-spin [animation-duration:2.5s]">❄</span>
    </div>
  ),
});

const SHAKE_COOLDOWN = 1500; // ms between reveals
// Reveal sequence after a shake: snow flurry → zoom into the globe → figures swap (puff) → card.
const REVEAL_DELAY = 700; // ms of snow flurry before zooming in
const ZOOM_MS = 1100; // ms for the camera to glide in before the figures swap
const SWAP_TO_CARD_MS = 900; // ms after the swap (puff + pop-in) before the card comes up
const SHAKE_THRESHOLD = 14; // m/s² jump in acceleration that counts as a shake

type MotionPermission = { requestPermission?: () => Promise<string> };

export default function Page() {
  return (
    <SignedIn>
      <Home />
    </SignedIn>
  );
}

function Home() {
  const [index, setIndex] = useState(0);
  const [shake, setShake] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [muted, setMute] = useState(false);
  const [revealing, setRevealing] = useState(false); // camera zoomed into the globe
  const [card, setCard] = useState(false); // agenda card showing (comes up after the zoom and the swap)
  const seq = useRef(0); // bumps to cancel a reveal sequence that is still running
  const lastShake = useRef(0);
  const started = useRef(false);
  const busy = useRef(false); // true from the reveal-triggering shake until the card is closed
  const indexRef = useRef(0);
  const listingRef = useRef(false);
  useEffect(() => {
    indexRef.current = index;
    listingRef.current = showAll;
  }, [index, showAll]);

  const doShake = useCallback(() => {
    const now = Date.now();
    if (busy.current || listingRef.current || now - lastShake.current < SHAKE_COOLDOWN) return;
    lastShake.current = now;
    setShake((s) => s + 1);
    if (indexRef.current >= AGENDA.length - 1) return; // nothing left to reveal: just snow
    busy.current = true;
    const my = ++seq.current;
    const later = (ms: number, step: () => void) => setTimeout(() => seq.current === my && step(), ms);
    later(REVEAL_DELAY, () => {
      setRevealing(true); // 1. zoom in
      later(ZOOM_MS, () => {
        setIndex((i) => i + 1); // 2. the figures swap once the camera is inside
        later(SWAP_TO_CARD_MS, () => setCard(true)); // 3. then the card
      });
    });
  }, []);

  const closeReveal = () => {
    seq.current++; // cancel any steps still pending
    setCard(false);
    setRevealing(false);
    lastShake.current = Date.now(); // a stray shake right after closing doesn't skip ahead
    setTimeout(() => (busy.current = false), 800); // wait for the zoom-out
  };

  // Phone shake detection
  useEffect(() => {
    let prev = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0);
      if (prev && Math.abs(mag - prev) > SHAKE_THRESHOLD) doShake();
      prev = mag;
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [doShake]);

  // Taps start the music (retried on each tap in case the browser blocked it); the first also asks iOS for motion access
  const start = () => {
    startMusic();
    unlockSfx();
    if (started.current) return;
    started.current = true;
    (DeviceMotionEvent as unknown as MotionPermission).requestPermission?.().catch(() => {});
  };

  const toggleMute = () => {
    setMuted(!muted);
    setSfxMuted(!muted);
    setMute(!muted);
  };

  const last = index === AGENDA.length - 1;
  const closeList = useCallback(() => setShowAll(false), []);
  const hide = revealing || showAll; // title, hint and progress step aside for the reveal and the list

  return (
    <main onClick={start} className="sky relative flex h-dvh flex-col overflow-hidden select-none">
      <NightSky open={showAll} />

      <header className="relative z-30 flex items-center justify-between px-4 pt-4">
        <RoundButton label={muted ? "Unmute music" : "Mute music"} onClick={toggleMute}>
          {/* speaker icon: sound waves when playing, a cross when muted */}
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
            {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
          </svg>
        </RoundButton>
        <div className="flex gap-2">
        {/* labelled pill, not a bare icon: the pen alone doesn't say what it does */}
        <Link href="/resolution"
          className="flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#ffe08a] to-[#ffb547] pr-4 pl-3.5 text-sm font-medium text-[#2a1a00] shadow-[0_0_20px_rgb(255_200_90/0.45)] active:scale-95">
          {/* pen */}
          <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
            <path d="m13.5 6.5 4 4" />
          </svg>
          Letter to 2027
        </Link>
        <RoundButton label={showAll ? "Close agenda" : "Show all agenda"} onClick={() => {
          if (busy.current) closeReveal(); // a reveal is running or showing: cancel/dismiss it like Continue first
          setShowAll(!showAll);
        }}>
          {/* list icon turns into a cross */}
          <svg viewBox="0 0 24 24" className="size-5 overflow-visible" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <g className={`origin-center transition duration-500 ${showAll ? "scale-50 rotate-90 opacity-0" : ""}`}>
              <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
            </g>
            <g className={`origin-center transition duration-500 ${showAll ? "" : "scale-50 -rotate-90 opacity-0"}`}>
              <path d="M6 6l12 12M18 6L6 18" />
            </g>
          </svg>
        </RoundButton>
        </div>
      </header>

      <div className={`relative transition-opacity duration-500 ${hide ? "opacity-0" : ""}`}>
        <h1 className="rise px-4 pt-2 text-center text-[#f5eedc] drop-shadow-sm">
          <span className="inline-block text-left">
            <span className="font-display block pl-[6%] text-[clamp(1.75rem,8vw,2.75rem)] leading-none">Hello</span>
            <span className="font-display block text-[clamp(2.6rem,13vw,4.75rem)] leading-[1.05]">PINEBAATARS</span>
          </span>
          {/* trailing letter-spacing is cancelled by the negative right margin so the line stays centred */}
          <span className="mt-2 mr-[-0.55em] block text-[clamp(0.8rem,3.6vw,1.1rem)] font-light tracking-[0.55em]">
            NEW YEAR PARTY
          </span>
        </h1>
      </div>

      {/* globe: slides left on desktop to make room for the list, fades back on phones where the list covers it */}
      <div className={`relative min-h-0 flex-1 transition-[opacity,translate,scale] [will-change:translate,scale,opacity] duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] [mask-image:linear-gradient(transparent,black_10%,black_88%,transparent)] ${
        showAll ? "pointer-events-none max-lg:scale-90 max-lg:opacity-0 lg:-translate-x-[21vw] lg:scale-[1.15]" : ""}`}>
        <SnowGlobe shake={shake} onShake={doShake} zoom={revealing} scene={AGENDA[index].scene} />
      </div>

      <div className={`relative pb-2 text-center transition-opacity duration-500 ${hide ? "opacity-0" : ""}`}>
        <p className="pulse-soft font-medium text-white/90">
          {last ? "Happy New Year! ✨" : "Shake the Snow Globe…"}
        </p>
        {!last && <p className="mt-0.5 text-xs text-white/60">Grab it and shake, or flick it with your finger</p>}
      </div>

      <div className={`relative transition-opacity duration-500 ${showAll ? "pointer-events-none opacity-0" : ""}`}>
        <Progress index={index} onSelect={setIndex} />
      </div>

      {card && <Reveal index={index} onClose={closeReveal} />}

      <AgendaList open={showAll} index={index} onSelect={setIndex} onClose={closeList} />
    </main>
  );
}

/** Shown while the camera is inside the globe; shaking is locked until "Continue". */
function Reveal({ index, onClose }: { index: number; onClose: () => void }) {
  const item = AGENDA[index];
  return (
    // card sits at the top, under the header buttons, so the zoomed-in scene below stays in view;
    // only the top of the screen is shaded, behind the card
    <div className="fade-in fixed inset-0 z-20 flex justify-center bg-[linear-gradient(rgb(30_20_80/0.55),transparent_45%)] px-5 pt-[calc(env(safe-area-inset-top)+4.5rem)]"
      role="dialog" aria-modal="true" aria-labelledby="reveal-title">
      <div className="reveal-card h-fit w-full max-w-sm rounded-3xl bg-white/15 px-5 py-5 text-center shadow-2xl ring-1 ring-white/30 backdrop-blur-2xl backdrop-saturate-150">
        <p className="text-xs font-medium tracking-[0.3em] text-white/70 uppercase">
          Next up · {index + 1}/{AGENDA.length}
        </p>
        {/* time as a glowing gold pill so it stands out from the title */}
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ffe08a] to-[#ffb547] px-4 py-1.5 text-base font-medium text-[#2a1b6b] tabular-nums shadow-[0_0_24px_rgb(255_200_90/0.55)]">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {item.time}
        </p>
        <h2 id="reveal-title" className="font-display mt-2 text-[clamp(2rem,9vw,2.75rem)] leading-[1.05] drop-shadow">{item.title}</h2>
        {item.text && <p className="mt-3 text-white/90">{item.text}</p>}
        <button onClick={onClose} autoFocus
          className="mt-5 w-full rounded-full bg-white py-2.5 font-medium text-indigo-700 shadow-lg active:scale-95">
          Continue
        </button>
      </div>
    </div>
  );
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={ROUND}
    >
      {children}
    </button>
  );
}
