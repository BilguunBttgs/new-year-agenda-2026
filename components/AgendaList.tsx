"use client";

import { useEffect, type CSSProperties } from "react";
import { AGENDA } from "@/lib/agenda";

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
            <li key={a.title} style={{ "--i": i + 1 } as CSSProperties} aria-current={i === index ? "step" : undefined}>
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xl font-medium leading-8">
                  <button className="text-left hover:underline underline-offset-4" onClick={() => { onSelect(i); onClose(); }}>
                    {i === index && <span className="mr-2 text-[#f5eedc]">❄</span>}
                    {a.title}
                  </button>
                </h3>
                <span className="shrink-0 text-sm font-medium leading-8">{a.time}</span>
              </div>
              <p className="max-w-[90%] pb-5 text-[15px] leading-snug text-white/70">{a.text}</p>
            </li>
          ))}
        </ol>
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
