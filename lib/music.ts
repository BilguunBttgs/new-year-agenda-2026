// 30-minute background track, streamed (not downloaded up front) and looped.
const SRC = "/media/bg-music.m4a";
const VOLUME = 0.35; // quiet background so speech and sound effects carry

let audio: HTMLAudioElement | null = null;

/** Call from a user gesture (browsers block autoplay). Safe to call repeatedly: retries if play was blocked. */
export function startMusic() {
  if (!audio) {
    audio = new Audio(SRC);
    audio.loop = true;
    audio.volume = VOLUME;
  }
  if (audio.paused) audio.play().catch(() => {});
}

export function setMuted(muted: boolean) {
  if (audio) audio.muted = muted;
}
