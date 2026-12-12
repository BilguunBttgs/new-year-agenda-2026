"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Login from "@/components/Login";
import { AgendaMenu } from "@/components/AgendaList";
import { apiFetch, checkSession, signOut } from "@/lib/auth";
import { isStage, pageOpen, STAGE_PATH, STAGE_TEXT, type Page, type Stage } from "@/lib/stage";
import { useStage } from "@/lib/useStage";

/**
 * Shows its children only to a signed-in student; everyone else gets the sign-in page. It also keeps the student on
 * the stage the host has on (lib/stage.ts): a page that isn't open now sends them to the stage's page, and when the
 * host switches, every phone follows. Signed-in pages get the agenda menu unless `agendaMenu` is false.
 */
// Whether this tab's sign-in belongs to a student, checked once per tab (a number that isn't on the list signs in fine
// but every page would fail: those students get a way out instead).
let knownStudent: boolean | null = null;

export default function SignedIn({ page, children, agendaMenu = true }: { page: Page; children: React.ReactNode; agendaMenu?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const [student, setStudent] = useState<boolean | null>(knownStudent);
  const snapshot = useStage();
  const stage = isStage(snapshot) ? snapshot : null;
  const router = useRouter();
  const seen = useRef<Stage | null>(null);

  useEffect(() => {
    checkSession().then(setSignedIn);
  }, []);

  useEffect(() => {
    if (!signedIn || student !== null) return;
    apiFetch("/api/me")
      .then((res) => {
        if (res.status === 401) return setSignedIn(false);
        knownStudent = res.status !== 403;
        setStudent(knownStudent);
      })
      .catch(() => setStudent(true)); // no connection: let the page try (and say so) rather than block it
  }, [signedIn, student]);

  useEffect(() => {
    if (!signedIn || !stage) return;
    const switched = seen.current !== null && seen.current !== stage;
    seen.current = stage;
    if ((switched || !pageOpen(page, stage)) && window.location.pathname !== STAGE_PATH[stage]) router.replace(STAGE_PATH[stage]);
  }, [signedIn, stage, page, router]);

  if (signedIn === null || snapshot === "loading") return <Waiting />;
  if (!signedIn) return <Login onDone={() => setSignedIn(true)} />;
  if (student === null) return <Waiting />;
  if (!student) return <NotAStudent />;
  if (stage && !pageOpen(page, stage)) return <Moving stage={stage} />;
  return (
    <>
      {children}
      {agendaMenu && <AgendaMenu />}
    </>
  );
}

/** Checking the sign-in and the stage: blank for a quick load, a spinner if it takes a while (venue Wi-Fi). */
function Waiting() {
  return (
    <main className="sky grid min-h-dvh place-items-center">
      <span role="status" aria-label="Loading" className="late size-8 animate-spin rounded-full border-[3px] border-white/25 border-t-white" />
    </main>
  );
}

/** Signed in with a number that isn't a student's (a typo, a friend's phone): say so and let them try another. */
function NotAStudent() {
  return (
    <main className="sky grid min-h-dvh place-items-center px-6">
      <div className="rise w-full max-w-sm text-center text-white">
        <h1 className="text-[clamp(1.6rem,7vw,2rem)] leading-tight font-medium">This number isn&apos;t on our student list</h1>
        <p className="mt-3 text-white/75">Sign in with the phone number Pinecone has for you: yours or your parent&apos;s.</p>
        <button onClick={signOut}
          className="mt-8 w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] active:scale-95">
          Use another number
        </button>
      </div>
    </main>
  );
}

/** The moment between the host's switch (or a closed page) and the stage's page. */
function Moving({ stage }: { stage: Stage }) {
  return (
    <main className="sky grid min-h-dvh place-items-center px-6">
      <p role="status" className="flex flex-col items-center gap-4 text-white/85">
        <span className="size-8 animate-spin rounded-full border-[3px] border-white/25 border-t-white" />
        {STAGE_TEXT[stage].moving}
      </p>
    </main>
  );
}
