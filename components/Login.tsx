"use client";

import { useEffect, useRef, useState } from "react";
import { AuthError, sendCode, verifyCode } from "@/lib/auth";

// Sign-in in two clearly different steps: the phone number, then the 6-digit code from the SMS ("123456 is your
// Pinebaatars code"). The code step says the SMS went out, shows six boxes, checks the code as soon as it's complete,
// and offers a new code after a minute.
const CODE_LENGTH = 6;
const RESEND_AFTER_S = 60;
const GOLD = "w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] transition active:scale-95 disabled:opacity-50";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** What to tell the student, for a failed send or check. */
function message(e: unknown) {
  const err = e instanceof AuthError ? e : null;
  const code = err?.code.toLowerCase() ?? "";
  if (code === "wrong_code") {
    const left = err?.triesLeft;
    if (left === 0) return "Wrong code, and no tries left. Send a new code.";
    return left != null ? `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.` : "Wrong code. Check the SMS and try again.";
  }
  if (code === "code_expired") return "This code has expired. Send a new one.";
  if (code === "too_many" || code === "429") {
    const wait = err?.retryAfter ?? 0;
    // the auth service allows 60 codes an hour per internet address: at the venue that's the shared Wi-Fi
    if (wait > 180) return "Too many sign-ins on this Wi-Fi. Turn Wi-Fi off, use mobile data, and send the code again.";
    return wait ? `Too many codes for this number. Try again in ${clock(wait)}.` : "Too many tries. Wait a minute.";
  }
  if (code === "bad_phone") return "That number doesn't look right. Enter the 8 digits.";
  if (code === "sms_failed") return "The SMS couldn't be sent. Try again.";
  if (code === "network") return "No connection. Check your internet and try again.";
  return "Something went wrong. Try again.";
}

/** Digits of a Mongolian mobile number; a pasted "+976 9911 2233" loses the country code. */
function phoneDigits(text: string) {
  const digits = text.replace(/\D/g, "");
  return (digits.length > 8 && digits.startsWith("976") ? digits.slice(3) : digits).slice(0, 8);
}
const prettyPhone = (digits: string) => (digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits);

export default function Login({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-6 py-10">
      <video src="/media/bg-video.mp4" autoPlay muted loop playsInline aria-hidden className="absolute inset-0 size-full object-cover" />
      <div aria-hidden className="absolute inset-0 bg-[#050816]/55" />
      {step === "phone" ? (
        <PhoneStep phone={phone} setPhone={setPhone} onSent={() => setStep("code")} />
      ) : (
        <CodeStep phone={phone} onDone={onDone} onChangeNumber={() => setStep("phone")} />
      )}
    </main>
  );
}

function PhoneStep({ phone, setPhone, onSent }: { phone: string; setPhone: (p: string) => void; onSent: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await sendCode(phone);
      onSent();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rise relative w-full max-w-sm text-center text-[#f5eedc]">
      <h1 className="mb-10">
        <span className="font-display block text-[clamp(1.6rem,7vw,2.4rem)] leading-none">Hello</span>
        <span className="font-display block text-[clamp(2.4rem,12vw,4rem)] leading-[1.05]">PINEBAATARS</span>
      </h1>

      <label htmlFor="phone" className="mb-3 block text-white/85">Sign in with your phone number</label>
      <div className="flex items-center rounded-full bg-white/12 ring-1 ring-white/25 backdrop-blur-md focus-within:ring-2 focus-within:ring-[#ffd36b]">
        <span className="py-3.5 pr-3 pl-5 text-lg text-white/60">+976</span>
        <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="9911 2233"
          value={prettyPhone(phone)} onChange={(e) => setPhone(phoneDigits(e.target.value))}
          className="min-w-0 flex-1 bg-transparent py-3.5 pr-5 text-xl tracking-[0.12em] text-white outline-none placeholder:text-white/30" />
      </div>
      <button disabled={busy || phone.length !== 8} className={`mt-4 ${GOLD}`}>{busy ? "Sending the code…" : "Send code"}</button>
      <p role="alert" className="mt-4 min-h-5 text-sm text-[#ffb4a8]">{error}</p>
      {!error && <p className="text-sm text-white/60">We&apos;ll text you a {CODE_LENGTH}-digit code.</p>}
    </form>
  );
}

function CodeStep({ phone, onDone, onChangeNumber }: { phone: string; onDone: () => void; onChangeNumber: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [focused, setFocused] = useState(true);
  const [wait, setWait] = useState(RESEND_AFTER_S); // seconds until a new code can be asked for
  const [resent, setResent] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const checking = useRef(false);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function check(value: string) {
    if (checking.current) return;
    checking.current = true;
    setBusy(true);
    setError("");
    try {
      await verifyCode(phone, value);
      onDone();
    } catch (err) {
      setError(message(err));
      setCode("");
      setShake((s) => s + 1);
      const code = err instanceof AuthError ? err.code : "";
      if (code === "code_expired" || (code === "wrong_code" && err instanceof AuthError && err.triesLeft === 0)) setWait(0);
      setTimeout(() => input.current?.focus()); // after the input is enabled again
    }
    checking.current = false;
    setBusy(false);
  }

  function type(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, CODE_LENGTH);
    setCode(digits);
    if (error) setError("");
    if (digits.length === CODE_LENGTH) check(digits); // no extra tap: the code checks itself when complete
  }

  async function resend() {
    setError("");
    setResent(false);
    setWait(RESEND_AFTER_S);
    try {
      await sendCode(phone);
      setResent(true);
      setCode("");
      setTimeout(() => input.current?.focus());
    } catch (err) {
      setError(message(err));
      setWait(0);
    }
  }

  const active = Math.min(code.length, CODE_LENGTH - 1);

  return (
    <form onSubmit={(e) => (e.preventDefault(), code.length === CODE_LENGTH && check(code))}
      className="rise relative w-full max-w-sm text-center text-[#f5eedc]">
      <p className="mx-auto inline-flex items-center gap-2 rounded-full bg-[#7fe3c4]/15 px-4 py-1.5 text-sm text-[#b8f5e1] ring-1 ring-[#7fe3c4]/40">
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        {resent ? "New code sent" : "Code sent"} to {prettyPhone(phone)}
      </p>
      <h1 className="mt-5 text-[clamp(1.75rem,8vw,2.25rem)] leading-tight font-medium text-white">Enter the code</h1>
      <p className="mt-2 text-white/75">from the SMS we just sent you</p>

      <div key={shake} className={`relative mx-auto mt-7 w-fit ${shake ? "code-shake" : ""}`}>
        {/* one real input (so the phone can fill the code from the SMS) over six boxes that show it */}
        <input ref={input} value={code} onChange={(e) => type(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH} autoFocus disabled={busy}
          aria-label={`${CODE_LENGTH}-digit code`}
          className="absolute inset-0 z-10 w-full bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent" />
        <div aria-hidden className="flex gap-1.5">
          {Array.from({ length: CODE_LENGTH }, (_, i) => {
            const now = focused && !busy && i === active && code.length < CODE_LENGTH;
            return (
              <span key={i}
                className={`grid h-[3.6rem] w-[min(12vw,3rem)] place-items-center rounded-2xl text-[1.75rem] font-medium tabular-nums text-white backdrop-blur-md transition ${i === 3 ? "ml-2" : ""} ${
                  now ? "bg-white/20 ring-2 ring-[#ffd36b]" : code[i] ? "bg-white/18 ring-1 ring-white/40" : "bg-white/8 ring-1 ring-white/20"}`}>
                {code[i] ?? (now ? <i className="caret-blink h-7 w-0.5 rounded-full bg-[#ffd36b]" /> : "")}
              </span>
            );
          })}
        </div>
      </div>

      <div className="mt-5 min-h-12">
        {busy ? (
          <p role="status" className="flex items-center justify-center gap-2 text-white/85">
            <span className="size-5 animate-spin rounded-full border-2 border-white/25 border-t-white" />
            Checking the code…
          </p>
        ) : (
          <p role="alert" className="text-sm text-[#ffb4a8]">{error}</p>
        )}
      </div>

      <div className="space-y-3 text-sm">
        {wait > 0 ? (
          <p className="text-white/60">Didn&apos;t get it? You can ask for a new code in {clock(wait)}</p>
        ) : (
          <button type="button" onClick={resend} className="w-full rounded-full bg-white/12 py-3 font-medium text-white ring-1 ring-white/25 backdrop-blur-md active:scale-95">
            Send a new code
          </button>
        )}
        <button type="button" onClick={onChangeNumber} className="text-white/70 underline underline-offset-4">
          Wrong number? Change it
        </button>
      </div>
    </form>
  );
}
