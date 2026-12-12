// Sound effects made with Web Audio (no files): a soft "poof" for the figure-swap puff, then a sparkly chime.
const VOLUME = 1.0; // louder than the music so the swap is heard over it
const CHIME = [1046.5, 1174.7, 1318.5, 1568, 1760, 2093, 2349.3, 2637]; // C6 pentatonic-ish, bright and festive

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;
let muted = false;

/** Call from a user gesture (browsers keep audio locked until one). Safe to call repeatedly. */
export function unlockSfx() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return;
  }
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : VOLUME;
  out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

export function setSfxMuted(m: boolean) {
  muted = m;
  if (ctx) out.gain.value = m ? 0 : VOLUME;
}

/** Envelope helper: quick attack to `peak`, exponential fade out over `len` seconds. */
function env(g: GainNode, at: number, peak: number, len: number) {
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + len);
}

/** Puff of smoke (filtered noise sweeping down + a low thump), then sparkles twinkling as the figures pop up. */
export function playPuff(sparkleDelay = 0.18) {
  if (!ctx || ctx.state !== "running") return; // nothing until the user has tapped once
  const t = ctx.currentTime;

  const src = ctx.createBufferSource();
  src.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.8;
  band.frequency.setValueAtTime(2200, t);
  band.frequency.exponentialRampToValueAtTime(350, t + 0.35);
  const ng = ctx.createGain();
  env(ng, t, 0.55, 0.4);
  src.connect(band).connect(ng).connect(out);
  src.start(t);
  src.stop(t + 0.45);

  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(150, t);
  thump.frequency.exponentialRampToValueAtTime(55, t + 0.18);
  const tg = ctx.createGain();
  env(tg, t, 0.35, 0.2);
  thump.connect(tg).connect(out);
  thump.start(t);
  thump.stop(t + 0.22);

  for (let i = 0; i < 6; i++) {
    const at = t + sparkleDelay + i * 0.055 + Math.random() * 0.03;
    const osc = ctx.createOscillator();
    osc.type = i % 2 ? "sine" : "triangle";
    osc.frequency.value = CHIME[Math.floor(Math.random() * CHIME.length)];
    const g = ctx.createGain();
    env(g, at, 0.09, 0.28);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + 0.3);
  }
}

/** A short wooden click: the Lucky Draw wheel passing a name. */
export function playTick() {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1800, t);
  osc.frequency.exponentialRampToValueAtTime(600, t + 0.03);
  const g = ctx.createGain();
  env(g, t, 0.25, 0.05);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + 0.06);
}

/** Rising major arpeggio with a sparkle on top: a winner is announced. */
export function playFanfare() {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const at = t + i * 0.12;
    const osc = ctx!.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = f;
    const g = ctx!.createGain();
    env(g, at, 0.22, i === 3 ? 1.2 : 0.35);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + (i === 3 ? 1.25 : 0.4));
  });
  for (let i = 0; i < 8; i++) {
    const at = t + 0.45 + i * 0.07 + Math.random() * 0.03;
    const osc = ctx.createOscillator();
    osc.frequency.value = CHIME[Math.floor(Math.random() * CHIME.length)];
    const g = ctx.createGain();
    env(g, at, 0.08, 0.3);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + 0.32);
  }
}

// ---- Lucky Draw twists (components/admin/twists.tsx) ----

let longNoise: AudioBuffer | null = null;

/** Filtered white noise: `type` filter sweeping `from` → `to` Hz, shaped by env(). */
function noiseSweep(at: number, len: number, peak: number, type: BiquadFilterType, from: number, to: number, q = 1) {
  if (!ctx) return;
  if (!longNoise) {
    longNoise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = longNoise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = longNoise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + len);
  const g = ctx.createGain();
  env(g, at, peak, len);
  src.connect(filter).connect(g).connect(out);
  src.start(at);
  src.stop(at + len + 0.05);
}

/** A tone gliding `from` → `to` Hz. */
function glide(at: number, len: number, peak: number, type: OscillatorType, from: number, to: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + len);
  const g = ctx.createGain();
  env(g, at, peak, len);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + len + 0.05);
}

const ready = () => ctx && ctx.state === "running";

/** A little waddling step. */
export function playStep() {
  if (!ready()) return;
  noiseSweep(ctx!.currentTime, 0.07, 0.12, "lowpass", 900, 300);
}

/** Fabric stretching (the scarf catches). */
export function playSqueak() {
  if (!ready()) return;
  glide(ctx!.currentTime, 0.45, 0.12, "triangle", 420, 1150);
}

/** The scarf snapping free. */
export function playBoing() {
  if (!ready()) return;
  const t = ctx!.currentTime;
  glide(t, 0.12, 0.35, "sine", 170, 640);
  glide(t + 0.1, 0.45, 0.3, "sine", 640, 210);
}

/** A cartoon "meow": a tone rising and falling with a nasal filter. */
export function playMeow() {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(420, t);
  osc.frequency.exponentialRampToValueAtTime(820, t + 0.18);
  osc.frequency.exponentialRampToValueAtTime(480, t + 0.55);
  const nose = c.createBiquadFilter();
  nose.type = "bandpass";
  nose.frequency.setValueAtTime(900, t);
  nose.frequency.exponentialRampToValueAtTime(1800, t + 0.2);
  nose.frequency.exponentialRampToValueAtTime(700, t + 0.55);
  nose.Q.value = 4;
  const g = c.createGain();
  env(g, t, 0.3, 0.6);
  osc.connect(nose).connect(g).connect(out);
  osc.start(t);
  osc.stop(t + 0.65);
}

/** A sheep's "baa": a bleat wobbling fast. */
export function playBaa() {
  if (!ready()) return;
  const c = ctx!;
  const t = c.currentTime;
  const osc = c.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(300, t);
  osc.frequency.linearRampToValueAtTime(260, t + 0.7);
  const bleat = c.createOscillator();
  bleat.frequency.value = 22;
  const depth = c.createGain();
  depth.gain.value = 18;
  bleat.connect(depth).connect(osc.frequency);
  const mouth = c.createBiquadFilter();
  mouth.type = "bandpass";
  mouth.frequency.value = 1100;
  mouth.Q.value = 2;
  const g = c.createGain();
  env(g, t, 0.35, 0.75);
  osc.connect(mouth).connect(g).connect(out);
  osc.start(t);
  bleat.start(t);
  osc.stop(t + 0.8);
  bleat.stop(t + 0.8);
}

/** Something round and woolly hitting the wheel. */
export function playBonk() {
  if (!ready()) return;
  const t = ctx!.currentTime;
  glide(t, 0.22, 0.6, "sine", 320, 110);
  noiseSweep(t, 0.12, 0.3, "lowpass", 1500, 300);
}

/** Two short barks. */
export function playWoof() {
  if (!ready()) return;
  const t = ctx!.currentTime;
  [0, 0.22].forEach((at) => {
    glide(t + at, 0.14, 0.4, "square", 260, 150);
    noiseSweep(t + at, 0.1, 0.25, "bandpass", 900, 400, 1.5);
  });
}

/** A little bird chirping. */
export function playChirp() {
  if (!ready()) return;
  const t = ctx!.currentTime;
  [0, 0.12, 0.3].forEach((at, i) => glide(t + at, 0.09, 0.12, "sine", 2600 + i * 300, 4200 + i * 200));
}

/** A quick swipe through the air. */
export function playSwish() {
  if (!ready()) return;
  noiseSweep(ctx!.currentTime, 0.25, 0.35, "bandpass", 800, 3200, 1.2);
}
