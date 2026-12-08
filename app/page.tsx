"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { AGENDA } from "@/lib/agenda";
import { setMuted, startMusic } from "@/lib/music";

const SnowGlobe = dynamic(() => import("@/components/SnowGlobe"), { ssr: false });

const SHAKE_COOLDOWN = 1500; // ms between reveals
const SHAKE_THRESHOLD = 14; // m/s² jump in acceleration that counts as a shake

type MotionPermission = { requestPermission?: () => Promise<string> };

export default function Home() {
  const [index, setIndex] = useState(0);
  const [shake, setShake] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [muted, setMute] = useState(false);
  const lastShake = useRef(0);
  const started = useRef(false);

  const doShake = useCallback(() => {
    const now = Date.now();
    if (now - lastShake.current < SHAKE_COOLDOWN) return;
    lastShake.current = now;
    setShake((s) => s + 1);
    setTimeout(() => setIndex((i) => Math.min(i + 1, AGENDA.length - 1)), 900);
  }, []);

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

  // First tap: start the music and ask iOS for motion access (both need a user gesture)
  const start = () => {
    if (started.current) return;
    started.current = true;
    startMusic();
    (DeviceMotionEvent as unknown as MotionPermission).requestPermission?.().catch(() => {});
  };

  const toggleMute = () => {
    setMuted(!muted);
    setMute(!muted);
  };

  const item = AGENDA[index];
  const last = index === AGENDA.length - 1;

  return (
    <main onClick={start} className="relative flex h-dvh flex-col overflow-hidden select-none">
      <header className="flex items-center justify-between px-4 pt-4">
        <RoundButton label={muted ? "Unmute music" : "Mute music"} onClick={toggleMute}>
          {muted ? "🔇" : "🔊"}
        </RoundButton>
        <RoundButton label="Show all agenda" onClick={() => setShowAll(true)}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
          </svg>
        </RoundButton>
      </header>

      <section key={index} className="rise px-6 pt-6 text-center" aria-live="polite">
        <p className="text-sm font-medium tracking-widest text-white/70">{item.time}</p>
        <h1 className="mt-1 text-3xl font-bold drop-shadow-sm">{item.title}</h1>
        <p className="mx-auto mt-2 max-w-xs text-white/85">{item.text}</p>
      </section>

      <div className="min-h-0 flex-1">
        <SnowGlobe shake={shake} onTap={doShake} />
      </div>

      <p className="pulse-soft pb-2 text-center font-semibold text-white/90">
        {last ? "Happy New Year! ✨" : "Shake the Snow Globe…"}
      </p>

      <Progress index={index} onSelect={setIndex} />

      {showAll && <AllAgenda index={index} onClose={() => setShowAll(false)} onSelect={setIndex} />}
    </main>
  );
}

function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-full bg-white/20 text-white shadow-lg ring-1 ring-white/30 backdrop-blur-md active:scale-95"
    >
      {children}
    </button>
  );
}

/** Dots along a curved line, one per agenda item (as in the design). */
function Progress({ index, onSelect }: { index: number; onSelect: (i: number) => void }) {
  const W = 360, n = AGENDA.length;
  const point = (t: number) => {
    // quadratic bezier: starts high-left, dips in the middle, ends high-right
    const [x0, y0, x1, y1, x2, y2] = [30, 22, 180, 78, 330, 6];
    const u = 1 - t;
    return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
  };
  const [ax, ay] = point(index / (n - 1));
  return (
    <nav aria-label="Agenda progress" className="relative mx-auto w-full max-w-md px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <svg viewBox={`0 0 ${W} 80`} className="w-full overflow-visible">
        <path d="M30 22 Q180 78 330 6" fill="none" stroke="white" strokeOpacity="0.25" strokeWidth="1.5" />
        {AGENDA.map((a, i) => {
          const [x, y] = point(i / (n - 1));
          return i === index ? null : (
            <circle key={a.title} cx={x} cy={y} r="5" fill="none" stroke="white" strokeOpacity="0.6" strokeWidth="1.5"
              className="cursor-pointer" onClick={() => onSelect(i)}>
              <title>{a.title}</title>
            </circle>
          );
        })}
        <text x={ax} y={ay + 7} textAnchor="middle" fontSize="22" fill="white">❄</text>
      </svg>
      <p className="absolute text-sm font-medium whitespace-nowrap -translate-x-1/2"
        style={{ left: `${Math.min(86, Math.max(14, (ax / W) * 100))}%`, top: `${((ay + 18) / 80) * 100}%` }}>
        {AGENDA[index].title}
      </p>
    </nav>
  );
}

function AllAgenda({ index, onClose, onSelect }: { index: number; onClose: () => void; onSelect: (i: number) => void }) {
  return (
    <div className="fixed inset-0 z-10 flex items-end bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-label="Agenda" onClick={(e) => e.stopPropagation()}
        className="rise max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-white/95 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Agenda</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-slate-100">✕</button>
        </div>
        <ol className="space-y-2">
          {AGENDA.map((a, i) => (
            <li key={a.title}>
              <button onClick={() => { onSelect(i); onClose(); }}
                className={`flex w-full gap-4 rounded-2xl p-3 text-left ${i === index ? "bg-indigo-100" : "hover:bg-slate-100"}`}>
                <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold text-indigo-600">{a.time}</span>
                <span>
                  <span className="block font-semibold">{a.title}</span>
                  <span className="block text-sm text-slate-600">{a.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
