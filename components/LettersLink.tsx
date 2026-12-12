import Link from "next/link";

/** The gold "Letter to 2027" pill in the page headers: opens the letters (/resolution). Not shown in the game. */
export default function LettersLink() {
  return (
    // labelled pill, not a bare icon: the pen alone doesn't say what it does
    <Link href="/resolution"
      className="flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#ffe08a] to-[#ffb547] pr-4 pl-3.5 text-sm font-medium text-[#2a1a00] shadow-[0_0_20px_rgb(255_200_90/0.45)] active:scale-95">
      {/* pen */}
      <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
        <path d="m13.5 6.5 4 4" />
      </svg>
      Letter to 2027
    </Link>
  );
}
