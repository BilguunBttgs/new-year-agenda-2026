"use client";

import { useEffect, useState } from "react";
import LettersLink from "@/components/LettersLink";
import SignedIn from "@/components/SignedIn";
import { apiFetch, signOut } from "@/lib/auth";
import { VOTE_CLASSES } from "@/lib/classes";

// Opened by the host on /admin (stage "vote"): then it's all students see, besides their letters.
// three to a row; a short last row shares the full width (5 classes: 3 on top, 2 wider ones below)
const LAST_ROW = VOTE_CLASSES.length % 3;
const span = (i: number) =>
  i < VOTE_CLASSES.length - LAST_ROW ? "col-span-2" : LAST_ROW === 2 ? "col-span-3" : "col-span-6";

export default function Page() {
  return (
    <SignedIn page="vote" agendaMenu={false}>
      <Vote />
    </SignedIn>
  );
}

const ERRORS: Record<string, string> = {
  own_class: "You can't vote for your own class.",
  already_voted: "You've already voted.",
  read_only: "This account can't vote.",
};

function Vote() {
  const [state, setState] = useState<{ myClass: string | null; voted: string | null } | null>(null); // null = loading
  const [pick, setPick] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/vote")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setState)
      .catch(() => setError("Couldn't load the vote. Reload to try again."));
  }, []);

  async function vote() {
    setBusy(true);
    setError("");
    const res = await apiFetch("/api/vote", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ class: pick }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (res?.ok) setState((s) => ({ myClass: s?.myClass ?? null, voted: body.voted }));
    else if (res?.status === 401) setError("Your sign-in ran out. Reload to sign in again.");
    else setError(ERRORS[body?.code] ?? "Couldn't save your vote. Try again.");
    if (body?.code === "already_voted") apiFetch("/api/vote").then((r) => r.json()).then(setState).catch(() => {});
    setBusy(false);
  }

  const voted = state?.voted;

  return (
    <main className="sky relative min-h-dvh overflow-x-hidden pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <header className="relative z-10 flex items-center justify-end px-4 pt-4">
        <LettersLink />
      </header>

      <div className="mx-auto w-full max-w-md px-5 pt-4">
        <h1 className="rise text-center text-[#f5eedc] drop-shadow-sm">
          <span className="font-display block text-[clamp(1.6rem,7vw,2.4rem)] leading-none">Best class</span>
          <span className="font-display block text-[clamp(2.6rem,13vw,4.2rem)] leading-[1.05]">Performance</span>
        </h1>
        <p className="rise mt-3 text-center text-sm text-white/75 [animation-delay:0.05s]">
          {voted ? "Thanks! Your vote is in." : "One vote each, and not for your own class."}
        </p>

        {state && (
          <ul className="rise mt-8 grid grid-cols-6 gap-3 [animation-delay:0.1s]">
            {VOTE_CLASSES.map(({ name }, i) => {
              const mine = name === state.myClass;
              const chosen = voted ? name === voted : name === pick;
              return (
                <li key={name} className={span(i)}>
                  <button type="button" disabled={mine || !!voted} aria-pressed={chosen} onClick={() => setPick(name)}
                    className={`relative grid h-20 w-full place-items-center rounded-2xl text-lg font-medium ring-1 backdrop-blur-md transition active:scale-95 ${
                      chosen
                        ? "bg-[linear-gradient(135deg,#ffe08a,#ffb547)] text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.45)] ring-[#ffe08a]"
                        : "bg-white/12 text-white ring-white/25 disabled:opacity-40"
                    }`}>
                    {name}
                    {mine && <span className="absolute bottom-1.5 text-[0.65rem] font-normal tracking-wide text-white/80">Your class</span>}
                    {chosen && voted && <span className="absolute bottom-1.5 text-[0.65rem] tracking-wide">★ Your vote</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {state && !voted && (
          <button onClick={vote} disabled={busy || !pick}
            className="mt-8 w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition active:scale-95 disabled:opacity-50">
            {busy ? "Voting…" : pick ? `Vote for ${pick}` : "Pick a class"}
          </button>
        )}
        {state && !voted && pick && <p className="mt-3 text-center text-xs text-white/60">You can&apos;t change it after voting.</p>}
        <p role="alert" className="mt-3 min-h-5 text-center text-sm text-[#ffb4a8]">{error}</p>
        <button onClick={signOut} className="mx-auto mt-10 block text-sm text-white/50 underline underline-offset-4">Not you? Sign out</button>
      </div>
    </main>
  );
}
