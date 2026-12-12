"use client";

import { useCallback, useEffect, useState } from "react";
import AdminLogin from "@/components/admin/AdminLogin";
import ControlPanel from "@/components/admin/ControlPanel";
import JoinQr from "@/components/admin/JoinQr";
import LuckyDraw from "@/components/admin/LuckyDraw";
import type { DrawState } from "@/lib/game";
import { isStage, type Stage } from "@/lib/stage";
import { setStageHere, useStage } from "@/lib/useStage";
import { useUrlView } from "@/lib/useUrlView";

// The host's page, opened with ADMIN_CODE: what students see now, the join QR (?view=qr) and the Lucky Draw (?view=draw).
const VIEWS = ["qr", "draw"] as const;

export default function Page() {
  const { view, open, close } = useUrlView(VIEWS);
  const [auth, setAuth] = useState<"checking" | "out" | "in">("checking");
  const [draw, setDraw] = useState<DrawState | null>(null);
  const snapshot = useStage();
  const [switching, setSwitching] = useState<Stage | null>(null);
  const [stageError, setStageError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/draw", { cache: "no-store" }).catch(() => null);
    if (res?.status === 401) return setAuth("out");
    if (!res?.ok) return;
    setDraw(await res.json());
    setAuth("in");
  }, []);

  // once on every view (that's also the sign-in check), then live numbers while the panel is open
  useEffect(() => {
    if (auth === "out") return;
    const now = setTimeout(load);
    const timer = view === "draw" ? undefined : setInterval(load, 5000);
    return () => {
      clearTimeout(now);
      clearInterval(timer);
    };
  }, [load, auth, view]);

  async function switchTo(stage: Stage) {
    setSwitching(stage);
    setStageError("");
    const res = await fetch("/api/admin/stage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage }),
    }).catch(() => null);
    setSwitching(null);
    if (res?.ok) return setStageHere(stage);
    if (res?.status === 401) return setAuth("out");
    setStageError(res ? "Couldn't switch. Try again." : "No connection. Try again.");
  }

  async function signOut() {
    await fetch("/api/admin/session", { method: "DELETE" }).catch(() => null);
    setDraw(null);
    setAuth("out");
  }

  const signedOut = useCallback(() => setAuth("out"), []);

  if (auth === "out") return <AdminLogin onDone={() => (setAuth("checking"), load())} />;
  if (auth === "checking") {
    return (
      <main className="sky grid min-h-dvh place-items-center">
        <p role="status" className="text-white/70">Loading…</p>
      </main>
    );
  }
  if (view === "draw") return <LuckyDraw onBack={close} onSignedOut={signedOut} />;

  const stage = isStage(snapshot) ? snapshot : null;
  return (
    <>
      <ControlPanel stage={stage} switching={switching} stageError={stageError} draw={draw}
        onSwitch={switchTo} onShowQr={() => open("qr")} onOpenDraw={() => open("draw")} onSignOut={signOut} />
      {view === "qr" && <JoinQr stage={stage} onClose={close} />}
    </>
  );
}
