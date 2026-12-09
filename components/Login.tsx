"use client";

import { useState } from "react";
import { AuthError, sendCode, verifyCode } from "@/lib/auth";

function message(e: unknown) {
  const code = e instanceof AuthError ? e.code.toLowerCase() : "";
  if (code.includes("wrong")) {
    const left = (e as AuthError).triesLeft;
    return left != null ? `Wrong code. ${left} tries left.` : "Wrong code.";
  }
  if (code.includes("expired")) return "That code expired. Send a new one.";
  if (code.includes("limit") || code === "429") return "Too many tries. Wait a minute.";
  if (code === "network") return "No connection. Try again.";
  return "Something went wrong. Try again.";
}

export default function Login({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = (fn: () => Promise<unknown>) => async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(message(err));
    }
    setBusy(false);
  };

  const field = "w-full rounded-full bg-white/10 px-4 py-3.5 text-center text-xl tracking-[0.2em] text-white outline-none ring-1 ring-white/20 placeholder:text-white/30 focus:ring-[#ffd36b]";
  const button = "w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition disabled:opacity-50";

  return (
    <main className="relative grid h-dvh place-items-center overflow-hidden px-6">
      <video src="/media/bg-video.mp4" autoPlay muted loop playsInline aria-hidden className="absolute inset-0 size-full object-cover" />
      <div aria-hidden className="absolute inset-0 bg-[#050816]/45" />
      <div className="rise relative w-full max-w-sm text-center text-[#f5eedc]">
        <h1 className="mb-10">
          <span className="font-display block text-[clamp(1.6rem,7vw,2.4rem)] leading-none">Hello</span>
          <span className="font-display block text-[clamp(2.4rem,12vw,4rem)] leading-[1.05]">PINEBAATARS</span>
        </h1>

        {!sent ? (
          <form onSubmit={run(async () => (await sendCode(phone), setSent(true)))} className="space-y-4">
            <label className="block text-sm text-white/70" htmlFor="phone">Sign in with your phone number</label>
            <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="99112233"
              value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 8))} className={field} />
            <button disabled={busy || phone.length !== 8} className={button}>{busy ? "Sending…" : "Send code"}</button>
          </form>
        ) : (
          <form onSubmit={run(async () => (await verifyCode(phone, code), onDone()))} className="space-y-4">
            <label className="block text-sm text-white/70" htmlFor="code">Enter the code sent to {phone}</label>
            <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" autoFocus
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} className={field} />
            <button disabled={busy || code.length < 4} className={button}>{busy ? "Checking…" : "Sign in"}</button>
            <button type="button" onClick={() => (setSent(false), setCode(""), setError(""))} className="text-sm text-white/60 underline">
              Change number
            </button>
          </form>
        )}

        <p role="alert" className="mt-4 min-h-5 text-sm text-[#ffb4a8]">{error}</p>
      </div>
    </main>
  );
}
