"use client";

import { GOAL, PRIZES, type DrawState } from "@/lib/game";
import { STAGES, STAGE_TEXT, type Stage } from "@/lib/stage";

const GOLD = "bg-[linear-gradient(135deg,#ffe08a,#ffb547)] text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)]";
const PILL = "h-11 shrink-0 rounded-full bg-white/15 px-4 text-sm font-medium whitespace-nowrap text-white ring-1 ring-white/30 backdrop-blur-md active:scale-95";

type Props = {
  /** null while it loads */
  stage: Stage | null;
  switching: Stage | null;
  stageError: string;
  draw: DrawState | null;
  onSwitch: (stage: Stage) => void;
  onShowQr: () => void;
  onOpenDraw: () => void;
  onSignOut: () => void;
};

/** The host's page for the evening: what students see now, the join QR for the big screen, and the Lucky Draw. */
export default function ControlPanel({ stage, switching, stageError, draw, onSwitch, onShowQr, onOpenDraw, onSignOut }: Props) {
  const prizesWon = draw?.draws.filter((d) => d.status === "won").length ?? 0;

  return (
    <main className="sky min-h-dvh px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] text-white lg:px-10">
      <header className="flex items-center justify-between gap-3 pt-4">
        <h1 className="font-display text-[clamp(2rem,6vw,3rem)] leading-none text-[#f5eedc]">Admin</h1>
        <button onClick={onSignOut} className={PILL}>Sign out</button>
      </header>

      <div className="mx-auto mt-8 grid max-w-4xl gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section aria-labelledby="stage-title">
          <h2 id="stage-title" className="mb-3 text-xs font-medium tracking-[0.3em] text-white/70 uppercase">Students see now</h2>
          <div role="radiogroup" aria-labelledby="stage-title" className="space-y-2">
            {STAGES.map((s) => (
              <StageOption key={s} stage={s} live={stage === s} switching={switching} onSwitch={onSwitch}
                extra={s === "meet" && draw ? `${draw.playing} playing · ${draw.done} met ${GOAL}` : null} />
            ))}
          </div>
          {stageError ? (
            <p role="alert" className="mt-3 text-sm text-[#ffb4a8]">{stageError}</p>
          ) : (
            <p className="mt-3 text-sm text-white/60">Phones switch by themselves within 10 seconds. No need to reload.</p>
          )}
        </section>

        <div className="space-y-3">
          <button onClick={onShowQr} className={`flex h-24 w-full items-center justify-center gap-3 rounded-3xl text-2xl font-medium transition active:scale-[0.98] ${GOLD}`}>
            <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
              <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.2" />
              <rect x="14" y="3.5" width="6.5" height="6.5" rx="1.2" />
              <rect x="3.5" y="14" width="6.5" height="6.5" rx="1.2" />
              <path d="M14 14h2.5v2.5H14zM18 18h2.5v2.5H18zM18 14h2.5M14 18v2.5" />
            </svg>
            Show QR
          </button>
          <button onClick={onOpenDraw}
            className="flex w-full items-center gap-4 rounded-3xl bg-white/12 px-5 py-4 text-left ring-1 ring-white/25 backdrop-blur-md transition hover:bg-white/15 active:scale-[0.98]">
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-medium">Lucky Draw</span>
              <span className="block text-sm text-white/65">
                {draw ? `${draw.pool.length} in the draw · ${prizesWon} of ${PRIZES} prizes drawn` : "Loading…"}
              </span>
            </span>
            <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-white/60" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </main>
  );
}

type OptionProps = { stage: Stage; live: boolean; switching: Stage | null; extra: string | null; onSwitch: (stage: Stage) => void };

function StageOption({ stage, live, switching, extra, onSwitch }: OptionProps) {
  const busy = switching === stage;
  return (
    <button role="radio" aria-checked={live} disabled={!!switching} onClick={() => !live && onSwitch(stage)}
      className={`flex w-full items-center gap-4 rounded-3xl px-5 py-4 text-left transition active:scale-[0.99] disabled:cursor-wait ${
        live ? "bg-white/15 ring-2 ring-[#ffd36b] shadow-[0_0_28px_rgb(255_200_90/0.25)]" : "bg-white/8 ring-1 ring-white/15 enabled:hover:bg-white/12"}`}>
      <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full ring-2 ${live ? "ring-[#ffd36b]" : "ring-white/40"}`}>
        {busy ? <span className="size-4 animate-spin rounded-full border-2 border-white/25 border-t-white" /> : live && <span className="size-3 rounded-full bg-[#ffd36b]" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-medium">{STAGE_TEXT[stage].label}</span>
        <span className="block text-sm text-white/65">{STAGE_TEXT[stage].detail}</span>
        {extra && <span className="mt-0.5 block text-sm font-medium text-white/85 tabular-nums">{extra}</span>}
      </span>
      {busy ? (
        <span className="shrink-0 text-sm text-white/75">Switching…</span>
      ) : (
        live && <span className="shrink-0 rounded-full bg-[#ffd36b] px-2.5 py-1 text-xs font-semibold tracking-wider text-[#2a1a00]">LIVE</span>
      )}
    </button>
  );
}
