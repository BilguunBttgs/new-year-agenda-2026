// "Auld Lang Syne" (traditional, public domain) played as a music box with Web Audio — no audio file needed.
const HZ = { C4: 261.63, D4: 293.66, F4: 349.23, G4: 392, A4: 440, C5: 523.25, D5: 587.33, F5: 698.46 };
type Note = [keyof typeof HZ, number]; // [pitch, beats]
const bar = (a: Note[0], b: Note[0], c: Note[0], d: Note[0]): Note[] => [[a, 1.5], [b, 0.5], [c, 1], [d, 1]];
const SONG: Note[] = [
  ["C4", 1], ...bar("F4", "F4", "F4", "A4"), ...bar("G4", "F4", "G4", "A4"), ...bar("F4", "F4", "A4", "C5"), ["D5", 3],
  ["D5", 1], ...bar("C5", "A4", "A4", "F4"), ...bar("G4", "F4", "G4", "A4"), ...bar("F4", "D4", "D4", "C4"), ["F4", 3],
  ["D5", 1], ...bar("C5", "A4", "A4", "F4"), ...bar("G4", "F4", "G4", "D5"), ...bar("C5", "A4", "A4", "C5"), ["D5", 3],
  ["F5", 1], ...bar("C5", "A4", "A4", "F4"), ...bar("G4", "F4", "G4", "A4"), ...bar("F4", "D4", "D4", "C4"), ["F4", 4],
];
const BEAT = 0.5;
const VOLUME = 0.35;

let ctx: AudioContext | null = null;
let master: GainNode;

function bell(freq: number, at: number) {
  for (const [mult, level] of [[1, 1], [2, 0.3], [3, 0.1]]) {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.frequency.value = freq * mult;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.25 * level, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    osc.connect(gain).connect(master);
    osc.start(at);
    osc.stop(at + 1.7);
  }
}

function play() {
  let at = ctx!.currentTime + 0.05;
  for (const [note, beats] of SONG) {
    bell(HZ[note], at);
    at += beats * BEAT;
  }
  setTimeout(play, (at - ctx!.currentTime) * 1000); // loop
}

/** Must be called from a user gesture (browsers block autoplay). */
export function startMusic() {
  if (ctx) return;
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  play();
}

export function setMuted(muted: boolean) {
  if (ctx) master.gain.value = muted ? 0 : VOLUME;
}
