"use client";

import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";

type Detect = (video: HTMLVideoElement) => Promise<string | null>;
type NativeDetector = { detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type NativeDetectorClass = { new (options: { formats: string[] }): NativeDetector; getSupportedFormats?: () => Promise<string[]> };

/**
 * The phone's own QR reader where there is one (Android Chrome), else jsQR on the middle square of the frame (iPhones).
 * jsQR is bundled with the page rather than loaded on first scan: a late download can fail on the venue's Wi-Fi.
 */
async function makeDetector(): Promise<Detect> {
  const Native = (window as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  const formats = Native ? await Native.getSupportedFormats?.().catch(() => []) : [];
  if (Native && formats?.includes("qr_code")) {
    const detector = new Native({ formats: ["qr_code"] });
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  return async (video) => {
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!ctx || !side) return null;
    const size = Math.min(side, 480); // small enough to decode several times a second on an older iPhone
    canvas.width = canvas.height = size;
    ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
    return jsQR(ctx.getImageData(0, 0, size, size).data, size, size, { inversionAttempts: "dontInvert" })?.data || null;
  };
}

type Camera = "starting" | "on" | "blocked" | "missing";

type Props = {
  /** A QR was read. The scanner stops reading until `checking` and `error` are both cleared again. */
  onRead: (text: string) => void;
  checking: boolean;
  error: string | null;
  onRetry: () => void;
  onShowQr: () => void;
  onClose: () => void;
};

/** Full-screen camera with a square to aim at. Reads a QR as often as the phone can decode it. */
export default function Scanner({ onRead, checking, error, onRetry, onShowQr, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<Camera>("starting");
  const paused = useRef(false);
  const read = useRef(onRead);

  useEffect(() => {
    read.current = onRead;
    paused.current = checking || !!error;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        if (!stopped) setCamera(e instanceof DOMException && e.name === "NotAllowedError" ? "blocked" : "missing");
        return;
      }
      const v = video.current;
      if (stopped || !v) return stream.getTracks().forEach((t) => t.stop());
      v.srcObject = stream;
      await v.play().catch(() => {});
      const detect = await makeDetector().catch(() => null);
      if (stopped) return;
      if (!detect) return setCamera("missing");
      setCamera("on");
      const loop = async () => {
        if (stopped) return;
        if (!paused.current && v.readyState >= 2) {
          const text = await detect(v).catch(() => null);
          if (text && !paused.current && !stopped) {
            paused.current = true;
            navigator.vibrate?.(40);
            read.current(text);
          }
        }
        timer = window.setTimeout(loop, 30); // try again almost at once: each try is a chance to catch a sharp frame
      };
      loop();
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const noCamera = camera === "blocked" || camera === "missing";

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan your friend's QR" className="fixed inset-0 z-50 overflow-hidden bg-[#050816] text-white">
      <video ref={video} playsInline muted autoPlay aria-hidden
        className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${camera === "on" ? "opacity-100" : "opacity-0"}`} />

      <div className="relative flex h-full flex-col items-center px-6 pt-[calc(env(safe-area-inset-top)+2.5rem)] pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <p className="relative z-10 text-lg font-medium drop-shadow">{noCamera ? "Camera is off" : "Scan your friend's QR"}</p>

        <div className="flex w-full flex-1 flex-col items-center justify-center">
          {noCamera ? (
            <NoCamera blocked={camera === "blocked"} onShowQr={onShowQr} />
          ) : (
            <>
              {/* the square to aim at; its huge shadow darkens the rest of the picture */}
              <div className="relative aspect-square w-[min(72vw,320px,46svh)] rounded-[28px] shadow-[0_0_0_100vmax_rgb(5_8_22/0.55)]">
                <Corners />
                {(camera === "starting" || checking) && (
                  <div role="status" className="absolute inset-0 grid place-items-center rounded-[28px] bg-[#050816]/55 backdrop-blur-sm">
                    <span className="flex flex-col items-center gap-3 text-sm text-white/90">
                      <span className="size-8 animate-spin rounded-full border-[3px] border-white/25 border-t-white" />
                      {checking ? "Checking…" : "Opening camera…"}
                    </span>
                  </div>
                )}
              </div>
              <div className="relative z-10 mt-6 min-h-28 w-full max-w-sm">
                {error ? (
                  <div role="alert" className="rise rounded-3xl bg-white/15 p-4 text-center ring-1 ring-white/25 backdrop-blur-xl">
                    <p className="text-[15px] leading-snug">{error}</p>
                    <button onClick={onRetry} autoFocus
                      className="mt-3 w-full rounded-full bg-white py-2.5 font-medium text-indigo-700 active:scale-95">
                      Scan again
                    </button>
                  </div>
                ) : (
                  camera === "on" && !checking && <p className="text-center text-sm text-white/75 drop-shadow">Hold the QR inside the square</p>
                )}
              </div>
            </>
          )}
        </div>

        <div className={`relative z-10 grid w-full max-w-sm gap-3 ${noCamera ? "" : "grid-cols-2"}`}>
          {!noCamera && (
            <button onClick={onShowQr} className="h-13 rounded-full bg-white/15 font-medium ring-1 ring-white/30 backdrop-blur-md active:scale-95">
              Show my QR
            </button>
          )}
          <button onClick={onClose} className="h-13 rounded-full bg-white/15 font-medium ring-1 ring-white/30 backdrop-blur-md active:scale-95">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function NoCamera({ blocked, onShowQr }: { blocked: boolean; onShowQr: () => void }) {
  return (
    <div className="rise w-full max-w-sm rounded-3xl bg-white/12 p-6 text-center ring-1 ring-white/25 backdrop-blur-xl">
      <svg viewBox="0 0 24 24" className="mx-auto size-10 text-white/80" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 3l18 18M9.5 5h5l1.5 2h3a2 2 0 0 1 2 2v8M17 19H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2" />
        <path d="M9.9 10.2a3 3 0 0 0 4 4" />
      </svg>
      <p className="mt-3 text-[15px] leading-snug text-white/90">
        {blocked ? "Your browser blocked the camera. Let your friend scan your QR instead." : "This phone has no camera we can use. Let your friend scan your QR instead."}
      </p>
      <button onClick={onShowQr} autoFocus
        className="mt-5 w-full rounded-full bg-[linear-gradient(135deg,#ffe08a,#ffb547)] py-3.5 font-medium text-[#2a1a00] shadow-[0_0_24px_rgb(255_200_90/0.35)] active:scale-95">
        Show my QR
      </button>
    </div>
  );
}

/** Gold corner brackets of the aiming square. */
function Corners() {
  const corner = "absolute size-10 border-[#ffd36b]";
  return (
    <>
      <i className={`${corner} top-0 left-0 rounded-tl-[28px] border-t-4 border-l-4`} />
      <i className={`${corner} top-0 right-0 rounded-tr-[28px] border-t-4 border-r-4`} />
      <i className={`${corner} bottom-0 left-0 rounded-bl-[28px] border-b-4 border-l-4`} />
      <i className={`${corner} right-0 bottom-0 rounded-br-[28px] border-r-4 border-b-4`} />
    </>
  );
}
