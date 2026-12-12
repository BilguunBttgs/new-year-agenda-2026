"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SignedIn from "@/components/SignedIn";
import { apiFetch } from "@/lib/auth";
import { isStage, STAGE_PATH } from "@/lib/stage";
import { ROUND } from "@/lib/ui";
import { useStage } from "@/lib/useStage";

const MAX = 500; // same cap as the API
type Resolution = { id: string; resolution: string; createdAt: string };

export default function Page() {
  return (
    <SignedIn page="letters">
      <Resolutions />
    </SignedIn>
  );
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });

// The note being written is kept on the phone: the host switching stages (everyone's phone moves) or a reload
// mustn't lose it.
const DRAFT = "letter-draft";
const readDraft = () => {
  try {
    return localStorage.getItem(DRAFT) ?? "";
  } catch {
    return "";
  }
};
const keepDraft = (text: string) => {
  try {
    if (text) localStorage.setItem(DRAFT, text);
    else localStorage.removeItem(DRAFT);
  } catch {}
};

function Resolutions() {
  const [text, setTextState] = useState(readDraft);
  const setText = (value: string) => {
    setTextState(value);
    keepDraft(value);
  };
  const stage = useStage();
  const [saved, setSaved] = useState<Resolution[] | null>(null); // null = loading
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/resolutions")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setSaved)
      .catch(() => (setSaved([]), setError("Couldn't load your notes. Reload to try again.")));
  }, []);

  async function pin(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await apiFetch("/api/resolutions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ resolution: text }),
    }).catch(() => null);
    if (res?.ok) {
      const note: Resolution = await res.json();
      setSaved((s) => [note, ...(s ?? [])]);
      setText("");
    } else {
      setError(res?.status === 401 ? "Your sign-in ran out. Reload to sign in again." : "Couldn't pin it. Try again.");
    }
    setBusy(false);
  }

  return (
    <main className="sky relative min-h-dvh overflow-x-hidden pb-[calc(env(safe-area-inset-bottom)+2rem)]">
      <header className="relative z-10 flex items-center px-4 pt-4">
        <Link href={isStage(stage) ? STAGE_PATH[stage] : "/"} aria-label="Back" className={ROUND}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      </header>

      <div className="mx-auto w-full max-w-md px-5">
        <h1 className="rise text-center text-[#f5eedc] drop-shadow-sm">
          <span className="font-display block text-[clamp(1.6rem,7vw,2.4rem)] leading-none">My promise for</span>
          <span className="font-display block text-[clamp(3rem,16vw,5rem)] leading-[1.05]">2027</span>
        </h1>

        <form onSubmit={pin} className="rise mt-8 [animation-delay:0.1s]">
          <div className="paper px-4 pt-6 pb-4">
            <p className="font-hand pl-10 text-2xl leading-none text-[#23305e]/70">Dear future me,</p>
            <label htmlFor="resolution" className="sr-only">Your New Year resolution</label>
            <textarea id="resolution" rows={6} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="In 2027 I will…"
              className="paper-lines font-hand mt-2 block w-full resize-none bg-transparent pl-10 pr-1 text-[1.65rem] text-[#1f2a5c] outline-none placeholder:text-[#23305e]/35" />
            <p className="mt-1 text-right text-xs text-[#23305e]/45 tabular-nums">{text.length}/{MAX}</p>
          </div>

          <button disabled={busy || !text.trim()}
            className="mt-6 w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition active:scale-95 disabled:opacity-50">
            {busy ? "Pinning…" : "Pin my promise"}
          </button>
          <p role="alert" className="mt-3 min-h-5 text-center text-sm text-[#ffb4a8]">{error}</p>
        </form>

        {saved && saved.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-5 text-center text-xs font-medium tracking-[0.3em] text-white/70 uppercase">My pinned promises</h2>
            <ul className="space-y-6">
              {saved.map((note, i) => (
                <li key={note.id} className="paper rise px-5 pt-5 pb-3" style={{ rotate: `${i % 2 ? 1.4 : -0.8}deg` }}>
                  <p className="paper-lines font-hand pl-8 text-2xl break-words whitespace-pre-wrap">{note.resolution}</p>
                  <p className="mt-1 text-right text-xs text-[#23305e]/50">{day(note.createdAt)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
