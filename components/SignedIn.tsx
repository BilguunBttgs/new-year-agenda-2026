"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Login from "@/components/Login";
import { AgendaMenu } from "@/components/AgendaList";
import { checkSession } from "@/lib/auth";
import { isStage, pageOpen, STAGE_PATH, STAGE_TEXT, type Page, type Stage } from "@/lib/stage";
import { useStage } from "@/lib/useStage";

/**
 * Shows its children only to a signed-in student; everyone else gets the sign-in page. It also keeps the student on
 * the stage the host has on (lib/stage.ts): a page that isn't open now sends them to the stage's page, and when the
 * host switches, every phone follows. Signed-in pages get the agenda menu unless `agendaMenu` is false.
 */
export default function SignedIn({ page, children, agendaMenu = true }: { page: Page; children: React.ReactNode; agendaMenu?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null); // null = still checking
  const snapshot = useStage();
  const stage = isStage(snapshot) ? snapshot : null;
  const router = useRouter();
  const seen = useRef<Stage | null>(null);

  useEffect(() => {
    checkSession().then(setSignedIn);
  }, []);

  useEffect(() => {
    if (!signedIn || !stage) return;
    const switched = seen.current !== null && seen.current !== stage;
    seen.current = stage;
    if ((switched || !pageOpen(page, stage)) && window.location.pathname !== STAGE_PATH[stage]) router.replace(STAGE_PATH[stage]);
  }, [signedIn, stage, page, router]);

  if (signedIn === null || snapshot === "loading") return <Waiting />;
  if (!signedIn) return <Login onDone={() => setSignedIn(true)} />;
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
