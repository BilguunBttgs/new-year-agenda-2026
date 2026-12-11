"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import SignedIn from "@/components/SignedIn";
import ActionBar from "@/components/meet/ActionBar";
import MyQr from "@/components/meet/MyQr";
import NewFriend from "@/components/meet/NewFriend";
import Ring, { friendColor } from "@/components/meet/Ring";
import Scanner from "@/components/meet/Scanner";
import { refusalText, useMeet } from "@/components/meet/useMeet";
import { useBackCloses, useView } from "@/components/meet/useView";
import { GOAL, initial, tokenFrom, type Friend } from "@/lib/game";
import { unlockSfx } from "@/lib/sfx";
import { ROUND } from "@/lib/ui";

// The icebreaker game. Not linked from the globe page: the host shows its QR from /admin ("Game QR").
export default function Page() {
  return (
    <SignedIn>
      <MeetGame />
    </SignedIn>
  );
}

function MeetGame() {
  const { view, open, close } = useView();
  const { state, loadError, offline, celebration, dismiss, fresh, lockLeft, tokenUntil, scan } = useMeet(view === "qr");
  const [checking, setChecking] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  // a friend's QR scanned with the phone's own camera app opens /meet?c=<token>: count it right away
  const [linkChecking, setLinkChecking] = useState(() => new URLSearchParams(window.location.search).has("c"));
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkStarted = useRef(false);

  const friends = state?.friends ?? [];
  const done = friends.length >= GOAL;
  const locked = lockLeft > 0;

  // A meeting that counted takes over the QR/camera screen (useBackCloses below); a lock without one (reloaded on
  // ?view=qr right after a meeting) just closes it: there's nothing to show or scan for 2 minutes.
  useEffect(() => {
    if (locked && !celebration && view !== "home") close();
  }, [celebration, locked, view, close]);
  useBackCloses(!!celebration, dismiss);
  useBackCloses(!!linkError, () => setLinkError(null));

  useEffect(() => {
    if (!linkChecking || linkStarted.current) return;
    linkStarted.current = true;
    const url = new URL(window.location.href);
    const token = tokenFrom(url.searchParams.get("c") ?? "");
    url.searchParams.delete("c"); // a reload must not send it again
    window.history.replaceState({ meetView: !!window.history.state?.meetView }, "", url);
    (token ? scan(token) : Promise.resolve({ code: "qr_invalid" })).then((refused) => {
      setLinkChecking(false);
      setLinkError(refused ? refusalText(refused) : null);
    });
  }, [linkChecking, scan]);

  const onRead = useCallback(
    async (text: string) => {
      const token = tokenFrom(text);
      if (!token) return setScanError("That's not a game QR.");
      setChecking(true);
      const refused = await scan(token);
      setChecking(false);
      setScanError(refused ? refusalText(refused) : null);
    },
    [scan],
  );

  const showQr = () => {
    unlockSfx(); // the celebration's sound needs one tap first
    setScanError(null);
    open("qr");
  };
  const openScanner = () => {
    unlockSfx();
    setScanError(null);
    open("scan");
  };

  return (
    <main className="sky relative min-h-dvh overflow-x-hidden pb-44">
      <header className="relative z-10 flex items-center px-4 pt-4">
        <Link href="/" aria-label="Back to the snow globe" className={ROUND}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </Link>
      </header>

      <div className="mx-auto w-full max-w-md px-5">
        <Title done={done} />
        <div className="mt-4">
          <Ring friends={friends} fresh={fresh} loading={!state} />
        </div>
        {!state && loadError && <p role="alert" className="mt-2 text-center text-sm text-[#ffb4a8]">{loadError}</p>}
        {friends.length > 0 && <FriendList friends={friends} />}
      </div>

      {state && (offline || loadError) && (
        <p role="status" className="fixed top-[calc(env(safe-area-inset-top)+1.6rem)] left-1/2 z-20 max-w-[60vw] -translate-x-1/2 rounded-full bg-[#050816]/70 px-3 py-1.5 text-center text-xs text-white/85 ring-1 ring-white/20 backdrop-blur-md">
          {loadError || "Reconnecting…"}
        </p>
      )}

      <ActionBar lockLeft={lockLeft} disabled={!state} onShowQr={showQr} onScan={openScanner} />

      {view === "qr" && state && <MyQr me={state.me} token={state.token} validUntil={tokenUntil} offline={offline || !!loadError} onScan={openScanner} onClose={close} />}
      {view === "scan" && (
        <Scanner onRead={onRead} checking={checking} error={scanError} onRetry={() => setScanError(null)} onShowQr={showQr} onClose={close} />
      )}
      {(linkChecking || linkError) && <LinkNotice message={linkChecking ? null : linkError} onClose={() => setLinkError(null)} />}
      {celebration && <NewFriend celebration={celebration} onClose={dismiss} />}
    </main>
  );
}

function Title({ done }: { done: boolean }) {
  return (
    <div className="text-center">
      <h1 className="rise text-[#f5eedc] drop-shadow-sm">
        <span className="font-display block text-[clamp(1.5rem,6.5vw,2.2rem)] leading-none">Icebreaker</span>
        {done ? (
          <span className="font-display block text-[clamp(2rem,9.5vw,3.4rem)] leading-[1.1] text-[#ffd36b]">Mission complete</span>
        ) : (
          <span className="font-display block text-[clamp(2.3rem,11vw,3.75rem)] leading-[1.05]">Meet {GOAL} Friends</span>
        )}
      </h1>
      {done ? (
        <p className="rise mt-3 inline-flex items-center gap-1.5 rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] px-4 py-1.5 text-sm font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.45)]">
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
            <path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6-4.9-4.6 6.6-.8z" />
          </svg>
          You&apos;re in the Lucky Draw
        </p>
      ) : (
        <p className="rise mt-2 text-sm text-white/75">Not from your class · Talk 2 min each</p>
      )}
    </div>
  );
}

function FriendList({ friends }: { friends: Friend[] }) {
  return (
    <section className="mt-6" aria-labelledby="friends-title">
      <h2 id="friends-title" className="mb-3 text-center text-xs font-medium tracking-[0.3em] text-white/70 uppercase">My friends</h2>
      <ol className="space-y-2">
        {friends.map((f, i) => (
          <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15 backdrop-blur-md">
            <span className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-semibold text-[#1b1f4a]" style={{ background: friendColor(i) }}>
              {initial(f.name)}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
            {f.className && <span className="shrink-0 rounded-full bg-white/12 px-2.5 py-0.5 text-xs text-white/85">{f.className}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A QR opened from the phone's camera app: "Checking…" (message null), then why it didn't count. */
function LinkNotice({ message, onClose }: { message: string | null; onClose: () => void }) {
  return (
    <div role="dialog" aria-modal="true" aria-label="Scanned QR"
      className="fade-in fixed inset-0 z-[55] flex items-end justify-center bg-[#050816]/70 px-6 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] backdrop-blur-sm">
      <div className="rise w-full max-w-sm rounded-3xl bg-white/15 p-5 text-center text-white ring-1 ring-white/25 backdrop-blur-xl">
        {message === null ? (
          <p role="status" className="flex items-center justify-center gap-3 py-2">
            <span className="size-5 animate-spin rounded-full border-2 border-white/25 border-t-white" />
            Checking the QR…
          </p>
        ) : (
          <>
            <p role="alert" className="text-[15px] leading-snug">{message}</p>
            <button onClick={onClose} autoFocus className="mt-4 w-full rounded-full bg-white py-2.5 font-medium text-indigo-700 active:scale-95">
              OK
            </button>
          </>
        )}
      </div>
    </div>
  );
}
