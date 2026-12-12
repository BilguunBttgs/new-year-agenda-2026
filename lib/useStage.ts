"use client";

import { useEffect, useSyncExternalStore } from "react";
import { isStage, type Stage } from "@/lib/stage";

// What students see now (lib/stage.ts), kept for the whole tab so moving between pages doesn't wait for it again.
// "loading" until the first answer; "unknown" if that failed (pages then open as asked: better than a blank screen).
type Snapshot = Stage | "loading" | "unknown";
const POLL_MS = 8000;

let snapshot: Snapshot = "loading";
let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: Snapshot) {
  if (next === snapshot) return;
  snapshot = next;
  listeners.forEach((l) => l());
}

function load() {
  inFlight ??= fetch("/api/stage", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((body) => {
      if (isStage(body?.stage)) set(body.stage);
      else if (snapshot === "loading") set("unknown");
    })
    .catch(() => {
      if (snapshot === "loading") set("unknown");
    })
    .finally(() => (inFlight = null));
  return inFlight;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** The admin just switched it: show it here at once. */
export const setStageHere = (stage: Stage) => set(stage);

/** The current stage, refreshed every 8 s while the page is in view and whenever it comes back into view. */
export function useStage() {
  const stage = useSyncExternalStore(subscribe, () => snapshot, () => "loading" as Snapshot);
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && load();
    const now = setTimeout(tick);
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearTimeout(now);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, []);
  return stage;
}
