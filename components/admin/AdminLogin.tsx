"use client";

import { useState } from "react";

const ERRORS: Record<string, string> = {
  wrong_code: "Wrong code.",
  too_many: "Too many tries. Wait a minute.",
  not_configured: "The admin code isn't set on the server yet (ADMIN_CODE, GAME_SECRET).",
};

/** The admin page's door: one secret code. */
export default function AdminLogin({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => null);
    if (res?.ok) return onDone();
    const body = await res?.json().catch(() => null);
    setError(res ? ERRORS[body?.code] ?? "Something went wrong. Try again." : "No connection. Try again.");
    setBusy(false);
  }

  return (
    <main className="sky grid min-h-dvh place-items-center px-6">
      <form onSubmit={submit} className="rise w-full max-w-sm text-center text-[#f5eedc]">
        <h1 className="mb-10">
          <span className="font-display block text-[clamp(1.6rem,7vw,2.4rem)] leading-none">Admin</span>
          <span className="font-display block text-[clamp(2.6rem,12vw,4rem)] leading-[1.05]">Lucky Draw</span>
        </h1>
        <label htmlFor="admin-code" className="mb-4 block text-sm text-white/70">Enter the admin code</label>
        <input id="admin-code" type="password" autoComplete="off" autoFocus value={code} onChange={(e) => setCode(e.target.value)}
          className="w-full rounded-full bg-white/10 px-4 py-3.5 text-center text-xl tracking-[0.2em] text-white ring-1 ring-white/20 outline-none placeholder:text-white/30 focus:ring-[#ffd36b]" />
        <button disabled={busy || !code.trim()}
          className="mt-4 w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition active:scale-95 disabled:opacity-50">
          {busy ? "Checking…" : "Open"}
        </button>
        <p role="alert" className="mt-4 min-h-5 text-sm text-[#ffb4a8]">{error}</p>
      </form>
    </main>
  );
}
