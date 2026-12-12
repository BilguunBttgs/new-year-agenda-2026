"use client";

import { useEffect, useState } from "react";
import QrCode from "@/components/QrCode";
import { signOut } from "@/lib/auth";
import type { Person } from "@/lib/game";

type WakeLock = { release(): Promise<void> };
type WakeLockApi = { request(type: "screen"): Promise<WakeLock> };

// A QR this close to its end is hidden until a fresh one arrives: the friend still needs a few seconds to scan it.
const MARGIN_MS = 10_000;

/**
 * validUntil: Date.now() after which the server no longer takes this token. offline: the last refresh failed.
 * Both matter after the phone slept or lost Wi-Fi: the token on screen may be minutes old.
 */
type Props = { me: Person; token: string; validUntil: number; offline: boolean; onScan: () => void; onClose: () => void };

const isOld = (validUntil: number) => Date.now() > validUntil - MARGIN_MS;

/** The student's QR, big on white, for a friend to scan. Keeps the screen awake while it's open. */
export default function MyQr({ me, token, validUntil, offline, onScan, onClose }: Props) {
  // only the token, not a /meet?c= address: a short QR has big squares, and a phone reads it off another phone's
  // screen much faster (the in-game scanner takes either)
  const [old, setOld] = useState(() => isOld(validUntil));

  useEffect(() => {
    const check = () => setOld(isOld(validUntil));
    const now = setTimeout(check);
    const timer = setInterval(check, 500);
    return () => {
      clearTimeout(now);
      clearInterval(timer);
    };
  }, [validUntil]);

  useEffect(() => {
    let lock: WakeLock | null = null;
    let closed = false;
    (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock
      ?.request("screen")
      .then((l) => {
        if (closed) l.release().catch(() => {});
        else lock = l;
      })
      .catch(() => {});
    return () => {
      closed = true;
      lock?.release().catch(() => {});
    };
  }, []);

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="my-qr-title"
      className="sky fixed inset-0 z-50 flex flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+2.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)] text-white">
      <p id="my-qr-title" className="text-lg font-medium">Let your friend scan this</p>

      <div className="flex w-full flex-1 flex-col items-center justify-center">
        <div className="rise rounded-[28px] bg-white p-4 pb-5 text-center shadow-[0_24px_60px_-12px_rgb(0_0_0/0.6)]">
          {old ? (
            <div role="status" className="grid size-[min(82vw,360px,50svh)] place-items-center text-[#141a45]">
              <span className="flex flex-col items-center gap-3 text-sm">
                <span className="size-8 animate-spin rounded-full border-[3px] border-[#141a45]/15 border-t-[#141a45]" />
                Refreshing your QR…
              </span>
            </div>
          ) : (
            <QrCode text={token} label={`Game QR of ${me.name}`} className="size-[min(82vw,360px,50svh)]" />
          )}
          <p className="mt-3 text-xl font-medium text-[#141a45]">{me.name}</p>
          {me.className && <p className="text-sm text-[#141a45]/60">{me.className}</p>}
          <button onClick={signOut} className="mt-2 text-xs text-[#141a45]/55 underline underline-offset-4">Not you? Sign out</button>
        </div>
        <p role="status" className={`pulse-soft mt-6 min-h-5 text-sm ${offline ? "text-[#ffb4a8]" : "text-white/75"}`}>
          {offline ? "No connection. Reconnecting…" : old ? "" : "Waiting for the scan…"}
        </p>
      </div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        <button onClick={onScan} className="h-13 rounded-full bg-white/15 font-medium ring-1 ring-white/30 backdrop-blur-md active:scale-95">
          Scan theirs
        </button>
        <button onClick={onClose} className="h-13 rounded-full bg-white/15 font-medium ring-1 ring-white/30 backdrop-blur-md active:scale-95">
          Close
        </button>
      </div>
    </div>
  );
}
