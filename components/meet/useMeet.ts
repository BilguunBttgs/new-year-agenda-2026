"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/auth";
import { clock, type Friend, type MeetRefusal, type MeetState, type Person } from "@/lib/game";

const LOAD_ERRORS: Record<string, string> = {
  sign_in_required: "Your sign-in ran out. Reload to sign in again.",
  not_a_student: "This game is for Pinecone students.",
  not_configured: "The game isn't open yet.",
};

/** What to tell the student when a scan doesn't count. */
export function refusalText(r: MeetRefusal) {
  switch (r.code) {
    case "same_class":
      return `${r.name} is in your class. Meet someone from another class.`;
    case "already_met":
      return `You already met ${r.name}.`;
    case "self":
      return "That's your own QR.";
    case "qr_expired":
      return "This QR is too old. Ask your friend to open theirs again.";
    case "qr_invalid":
      return "That's not a game QR.";
    case "locked_me":
      return `Wait ${clock(r.lockMs ?? 0)} before your next friend.`;
    case "locked_them":
      return `${r.name} just met someone. Try again in ${clock(r.lockMs ?? 0)}.`;
    case "read_only":
      return "This account can't play.";
    case "game_closed":
      return "The game has ended.";
    case "sign_in_required":
      return LOAD_ERRORS.sign_in_required;
    case "network":
      return "No connection. Try again.";
    default:
      return "Couldn't save it. Try again.";
  }
}

export type Celebration = { friend: Friend | Person; count: number };

// Friends already celebrated, per student, shared by the browser's tabs: a QR opened from the camera app comes up in
// a new tab, and the game tab must not celebrate the same friend again when the student switches back.
const celebratedKey = (me: string) => `meet-celebrated:${me}`;
function storedCelebrated(me: string): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(celebratedKey(me)) ?? "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}
function storeCelebrated(me: string, ids: string[]) {
  try {
    localStorage.setItem(celebratedKey(me), JSON.stringify([...new Set([...storedCelebrated(me), ...ids])]));
  } catch {} // private mode / full storage: only this tab remembers
}

/**
 * The student's game, kept fresh: polls every 8 s, every 2 s while their QR is open (so both phones celebrate the
 * moment it's scanned), and on coming back to the tab. A friend who wasn't there before is celebrated.
 */
export function useMeet(fast: boolean) {
  const [state, setState] = useState<MeetState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [offline, setOffline] = useState(false);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [lockLeft, setLockLeft] = useState(0);
  const [tokenUntil, setTokenUntil] = useState(0); // Date.now() after which the server no longer takes the QR
  const lockEnd = useRef(0);
  const shownCount = useRef(-1);
  const known = useRef<Set<string> | null>(null); // every friend id seen since the page opened
  const celebrated = useRef(new Set<string>());
  const polling = useRef(false);

  const apply = useCallback((s: MeetState, met?: Person) => {
    // Friends only ever grow, so an answer with fewer than shown was read earlier (a poll racing a scan): skip it.
    if (s.friends.length >= shownCount.current) {
      shownCount.current = s.friends.length;
      setState(s);
      lockEnd.current = Date.now() + s.lockMs;
      setLockLeft(s.lockMs);
      setTokenUntil(Date.now() + s.tokenMs);
    }
    setLoadError("");
    setOffline(false);

    // Celebrate whoever is new: friends that appeared since the last answer (not on the first load), and the
    // friend a scan just added (even if a poll showed them a moment earlier). Each one only once.
    const before = known.current;
    known.current = new Set([...(before ?? []), ...s.friends.map((f) => f.id)]);
    const added: (Friend | Person)[] = before ? s.friends.filter((f) => !before.has(f.id)) : [];
    if (met) added.push(s.friends.find((f) => f.id === met.id) ?? met);
    storedCelebrated(s.me.id).forEach((id) => celebrated.current.add(id));
    const fresh = added.filter((f) => !celebrated.current.has(f.id));
    const newest = fresh.at(-1);
    if (!newest) return;
    fresh.forEach((f) => celebrated.current.add(f.id));
    storeCelebrated(s.me.id, fresh.map((f) => f.id));
    setFresh((ids) => new Set([...ids, ...fresh.map((f) => f.id)]));
    setCelebration({ friend: newest, count: s.friends.length });
  }, []);

  const refresh = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    const res = await apiFetch("/api/meet").catch(() => null);
    polling.current = false;
    if (res?.ok) return apply(await res.json());
    if (!res) return setOffline(true);
    const body = await res.json().catch(() => null);
    setLoadError(LOAD_ERRORS[body?.code] ?? "Couldn't load the game. Trying again…");
  }, [apply]);

  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && refresh();
    const now = setTimeout(tick); // at once (and again when switching to fast: the QR gets a fresh token)
    const timer = setInterval(tick, fast ? 2000 : 8000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      clearTimeout(now);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [refresh, fast]);

  const locked = lockLeft > 0;
  useEffect(() => {
    if (!locked) return;
    const timer = setInterval(() => {
      const left = Math.max(0, lockEnd.current - Date.now());
      setLockLeft(left);
      if (!left) navigator.vibrate?.(150);
    }, 250);
    return () => clearInterval(timer);
  }, [locked]);

  /** Sends a scanned token. null = it counted (the celebration shows), else why not. */
  const scan = useCallback(
    async (token: string): Promise<MeetRefusal | null> => {
      const res = await apiFetch("/api/meet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => null);
      const body = await res?.json().catch(() => null);
      if (res?.ok && body) {
        apply(body, body.met);
        return null;
      }
      if (body?.code === "locked_me") refresh(); // show the countdown
      return res ? body ?? { code: "unknown" } : { code: "network" };
    },
    [apply, refresh],
  );

  const dismiss = useCallback(() => setCelebration(null), []);

  return { state, loadError, offline, celebration, dismiss, fresh, lockLeft, tokenUntil, scan };
}
