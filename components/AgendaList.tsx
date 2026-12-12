"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { ROUND } from "@/lib/ui";
import { AGENDA, EVENT } from "@/lib/agenda";
import { signOut } from "@/lib/auth";

type Props = { open: boolean; index: number; onSelect: (i: number) => void; onClose: () => void };

/** Night-sky backdrop that fades in behind the globe while the list is open. Render it before the page content. */
export function NightSky({ open }: { open: boolean }) {
  return <div aria-hidden className={`night-sky fixed inset-0 transition-opacity duration-700 ${open ? "opacity-100" : "opacity-0"}`} />;
}

/**
 * Full-screen agenda list: a column on the right on desktop, the whole screen on phones.
 * Rows slide in from the right one after another, and slip out quickly in reverse when closed.
 */
export default function AgendaList({ open, index, onSelect, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <section aria-label="Agenda" inert={!open} data-open={open} className="agenda fixed inset-0 z-20"
      style={{ "--n": AGENDA.length } as CSSProperties}>
      <div className="agenda-inner">
        <div className="agenda-head" style={{ "--i": 0 } as CSSProperties}>
          <h2 className="font-display pt-3 text-5xl text-[#f5eedc]">Agenda</h2>
          <Ornament />
        </div>
        <ol>
          {AGENDA.map((a, i) => (
            <li key={a.title} className="pb-4" style={{ "--i": i + 1 } as CSSProperties} aria-current={i === index ? "step" : undefined}>
              <div className="flex items-start justify-between gap-4">
                <h3 className="text-xl font-medium leading-snug">
                  <button className="text-left hover:underline underline-offset-4" onClick={() => { onSelect(i); onClose(); }}>
                    {i === index && <span className="mr-2 text-[#f5eedc]">❄</span>}
                    {a.title}
                  </button>
                </h3>
                <span className="shrink-0 pt-1 text-sm font-medium text-white/80 tabular-nums">{a.time}</span>
              </div>
              {a.text && <p className="mt-1 max-w-[90%] text-[15px] leading-snug text-white/70">{a.text}</p>}
            </li>
          ))}
        </ol>
        <footer className="agenda-foot pt-8 text-center" style={{ "--i": AGENDA.length + 1 } as CSSProperties}>
          <span aria-hidden className="text-[#f5eedc]">✦</span>
          <p className="mt-1 text-lg font-medium">{EVENT.date}</p>
          <p className="text-sm text-white/70">{EVENT.venue}</p>
          <button onClick={signOut} className="mt-8 text-sm text-white/55 underline underline-offset-4">Sign out</button>
        </footer>
      </div>
    </section>
  );
}

/** Bauble hanging off the top rule; swings when the list opens. */
function Ornament() {
  return (
    <div aria-hidden className="ornament">
      <i className="h-11 w-px bg-white/50" />
      <i className="ornament-cap" />
      <span className="ornament-ball">
        <span className="rotate-[-12deg] text-xs font-medium tracking-wider text-[#f5eedc]">2027</span>
      </span>
    </div>
  );
}

/** List icon that turns into a cross while the agenda is open. */
export function ListIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 overflow-visible" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <g className={`origin-center transition duration-500 ${open ? "scale-50 rotate-90 opacity-0" : ""}`}>
        <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
      </g>
      <g className={`origin-center transition duration-500 ${open ? "" : "scale-50 -rotate-90 opacity-0"}`}>
        <path d="M6 6l12 12M18 6L6 18" />
      </g>
    </svg>
  );
}

/** The agenda button (top right) and list for pages other than the snow globe. Tapping a row just closes the list. */
export function AgendaMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <div className={`fixed inset-0 z-20 ${open ? "" : "pointer-events-none"}`}>
        <NightSky open={open} />
      </div>
      <AgendaList open={open} index={-1} onSelect={() => {}} onClose={close} />
      <button aria-label={open ? "Close agenda" : "Show all agenda"} onClick={() => setOpen(!open)}
        className={`${ROUND} fixed top-[calc(env(safe-area-inset-top)+1rem)] right-4 z-30`}>
        <ListIcon open={open} />
      </button>
    </>
  );
}
