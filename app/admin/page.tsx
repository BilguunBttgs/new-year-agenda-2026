"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AdminLogin from "@/components/admin/AdminLogin";
import JoinQr from "@/components/admin/JoinQr";
import Wheel from "@/components/admin/Wheel";
import WinnerCard from "@/components/admin/WinnerCard";
import { GOAL, PRIZES, type Draw, type DrawState, type Person } from "@/lib/game";
import { playFanfare, unlockSfx } from "@/lib/sfx";

// Lucky Draw for the icebreaker: PRIZES spins among the students who met GOAL friends. Opened with ADMIN_CODE.
const JSON_HEADERS = { "content-type": "application/json" };
const PILL = "h-11 shrink-0 rounded-full bg-white/15 px-3.5 text-sm font-medium whitespace-nowrap text-white ring-1 ring-white/30 backdrop-blur-md active:scale-95 sm:px-4";
const GOLD = "bg-[linear-gradient(135deg,#ffe08a,#ffb547)] text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)]";
const SPIN_ERRORS: Record<string, string> = {
  pool_empty: "No one is in the draw yet.",
  already_drawn: "That prize was already drawn. The list is up to date now.",
};

export default function Page() {
  const [auth, setAuth] = useState<"checking" | "out" | "in">("checking");
  const [data, setData] = useState<DrawState | null>(null);
  const [error, setError] = useState("");
  const [spin, setSpin] = useState<{ draw: Draw; pool: Person[]; key: number } | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<Draw | null>(null);
  const [skipping, setSkipping] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [clearing, setClearing] = useState<"ask" | "busy" | null>(null);
  const busy = spinning || !!winner;

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/draw", { cache: "no-store" }).catch(() => null);
    if (res?.status === 401) return setAuth("out");
    if (!res?.ok) return setError("No connection. Retrying…");
    setData(await res.json());
    setAuth("in");
    setError("");
  }, []);

  // live numbers while nothing is happening; frozen during a spin so the list can't give the winner away
  useEffect(() => {
    if (busy || auth === "out") return;
    const now = setTimeout(load);
    const timer = setInterval(load, 4000);
    return () => {
      clearTimeout(now);
      clearInterval(timer);
    };
  }, [load, busy, auth]);

  const spinFor = useCallback(
    async (prize: number) => {
      unlockSfx(); // ticks and fanfare need a tap first
      setSpinning(true);
      setError("");
      const res = await fetch("/api/admin/draw", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ prize }) }).catch(() => null);
      const body = await res?.json().catch(() => null);
      if (res?.ok && body) return setSpin({ draw: body.draw, pool: body.pool, key: Date.now() });
      setSpinning(false);
      setSpin(null); // a failed respin must not leave the skipped student's name above the wheel
      if (res?.status === 401) return setAuth("out");
      setError(res ? SPIN_ERRORS[body?.code] ?? "Couldn't spin. Try again." : "No connection. Try again.");
      load();
    },
    [load],
  );

  const onSpinEnd = useCallback(() => {
    playFanfare();
    setSpinning(false);
    setWinner(spin?.draw ?? null);
  }, [spin]);

  async function skipWinner() {
    if (!winner) return;
    setSkipping(true);
    setError("");
    const res = await fetch("/api/admin/draw", { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ id: winner.id }) }).catch(() => null);
    setSkipping(false);
    if (!res?.ok) return setError("Couldn't skip them. Try again.");
    setData(await res.json());
    setWinner(null);
    spinFor(winner.prize);
  }

  function closeWinner() {
    setWinner(null);
    setSpin(null);
  }

  async function clearDraw() {
    setClearing("busy");
    const res = await fetch("/api/admin/draw", { method: "DELETE" }).catch(() => null);
    if (res?.ok) setData(await res.json());
    else setError("Couldn't clear the winners. Try again.");
    setClearing(null);
  }

  async function signOut() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => null);
    setData(null);
    setAuth("out");
  }

  const target = useMemo(() => (spin ? { id: spin.draw.person.id, key: spin.key } : null), [spin]);

  if (auth === "out") return <AdminLogin onDone={() => (setAuth("checking"), load())} />;
  if (!data) {
    return (
      <main className="sky grid min-h-dvh place-items-center">
        <p role="status" className="text-white/70">{error || "Loading…"}</p>
      </main>
    );
  }

  const won = new Set(data.draws.filter((d) => d.status === "won").map((d) => d.prize));
  const next = Array.from({ length: PRIZES }, (_, i) => i + 1).find((p) => !won.has(p)) ?? null;

  return (
    <main className="sky min-h-dvh px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] text-white lg:px-10">
      <header className="flex items-center justify-between gap-3 pt-4">
        <h1 className="font-display text-[clamp(1.6rem,5vw,3rem)] leading-none whitespace-nowrap text-[#f5eedc]">Lucky Draw</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowQr(true)} className={PILL}>Game QR</button>
          <button onClick={signOut} className={PILL}>Sign out</button>
        </div>
      </header>

      <div className="mx-auto mt-6 grid max-w-6xl items-center gap-8 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Wheel pool={spin?.pool ?? data.pool} target={target} idleText={next ? `Prize ${next}` : "All prizes drawn"} onEnd={onSpinEnd} />

        <aside className="mx-auto w-full max-w-md space-y-4">
          <div className="rounded-3xl bg-white/10 p-5 ring-1 ring-white/20 backdrop-blur-md">
            <p className="text-5xl font-medium tabular-nums">{data.pool.length}</p>
            <p className="text-white/80">in the draw now</p>
            <p className="mt-3 text-sm text-white/60">
              {data.done} met {GOAL} friends · {data.playing} playing
            </p>
          </div>

          {next ? (
            <button onClick={() => spinFor(next)} disabled={busy || !data.pool.length}
              className={`h-16 w-full rounded-full text-xl font-medium transition active:scale-95 disabled:opacity-50 ${GOLD}`}>
              {spinning ? "Spinning…" : data.pool.length ? `Spin for prize ${next}` : "No one in the draw yet"}
            </button>
          ) : (
            <p className={`rounded-3xl px-5 py-4 text-center text-lg font-medium ${GOLD}`}>All {PRIZES} prizes drawn</p>
          )}
          {error && !winner && <p role="alert" className="text-center text-sm text-[#ffb4a8]">{error}</p>}

          <PrizeList draws={data.draws} next={next} onOpen={busy ? undefined : setWinner} />
          {data.draws.length > 0 && !busy && (
            <button onClick={() => setClearing("ask")} className="mx-auto block text-sm text-white/55 underline underline-offset-4">
              Clear winners (after a test run)
            </button>
          )}
        </aside>
      </div>

      {winner && <WinnerCard draw={winner} busy={skipping} error={error} onAbsent={skipWinner} onDone={closeWinner} />}
      {showQr && <JoinQr onClose={() => setShowQr(false)} />}
      {clearing && <ClearDialog busy={clearing === "busy"} onCancel={() => setClearing(null)} onClear={clearDraw} />}
    </main>
  );
}

/** onOpen: a won row brings the winner card back (big on the projector, and "Not here" if they don't come). */
function PrizeList({ draws, next, onOpen }: { draws: Draw[]; next: number | null; onOpen?: (draw: Draw) => void }) {
  return (
    <ol className="space-y-2" aria-label="Prizes">
      {Array.from({ length: PRIZES }, (_, i) => i + 1).map((prize) => {
        const won = draws.find((d) => d.prize === prize && d.status === "won");
        const skipped = draws.filter((d) => d.prize === prize && d.status === "absent");
        return (
          <li key={prize} className={`rounded-2xl px-4 py-3 ring-1 ${prize === next ? "bg-white/15 ring-[#ffd36b]/70" : "bg-white/8 ring-white/15"}`}>
            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ffd36b] text-sm font-semibold text-[#2a1a00]">{prize}</span>
              {won ? (
                <button onClick={() => onOpen?.(won)} disabled={!onOpen} aria-label={`Show ${won.person.name} again`}
                  className="-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left enabled:hover:bg-white/8">
                  <span className="min-w-0 flex-1 truncate font-medium">{won.person.name}</span>
                  {won.person.className && <span className="shrink-0 rounded-full bg-white/12 px-2.5 py-0.5 text-xs">{won.person.className}</span>}
                  <svg viewBox="0 0 24 24" className="size-4 shrink-0 text-white/50" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              ) : (
                <span className="flex-1 text-white/55">{prize === next ? "Next" : "—"}</span>
              )}
            </div>
            {skipped.length > 0 && <p className="mt-1 pl-11 text-xs text-white/50">Not here: {skipped.map((s) => s.person.name).join(", ")}</p>}
          </li>
        );
      })}
    </ol>
  );
}

function ClearDialog({ busy, onCancel, onClear }: { busy: boolean; onCancel: () => void; onClear: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="clear-title"
      className="fade-in fixed inset-0 z-50 flex items-end justify-center bg-[#050816]/75 px-6 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] backdrop-blur-sm sm:items-center">
      <div className="rise w-full max-w-sm rounded-3xl bg-white/15 p-6 text-center text-white ring-1 ring-white/25 backdrop-blur-xl">
        <h2 id="clear-title" className="text-lg font-medium">Clear all winners?</h2>
        <p className="mt-2 text-sm text-white/75">Only after a test run. Everyone goes back into the draw; the game&apos;s meetings stay.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button onClick={onCancel} disabled={busy} autoFocus className="h-12 rounded-full bg-white/15 font-medium ring-1 ring-white/30 active:scale-95">Cancel</button>
          <button onClick={onClear} disabled={busy} className="h-12 rounded-full bg-[#ff8f80] font-medium text-[#2a0d08] active:scale-95 disabled:opacity-50">
            {busy ? "Clearing…" : "Clear"}
          </button>
        </div>
      </div>
    </div>
  );
}
