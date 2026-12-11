"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

// Which screen of /meet is open lives in the URL (?view=qr | ?view=scan): reload keeps it, and the phone's Back button
// closes the QR or the camera instead of leaving the game.
export type View = "home" | "qr" | "scan";
const CHANGED = "meet-view";

function read(): View {
  const v = new URLSearchParams(window.location.search).get("view");
  return v === "qr" || v === "scan" ? v : "home";
}

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

function go(view: View, push: boolean) {
  const url = homeUrl();
  if (view !== "home") url.searchParams.set("view", view);
  if (push) window.history.pushState({ meetView: true }, "", url);
  // Next.js keeps its own router state in history entries; it adds it back to whatever we pass, so pass only ours
  else window.history.replaceState({ meetView: !!window.history.state?.meetView }, "", url);
  window.dispatchEvent(new Event(CHANGED));
}

export function useView() {
  const view = useSyncExternalStore(subscribe, read, () => "home" as View);
  const open = useCallback((v: View) => go(v, read() === "home"), []);
  // Back when this page opened the screen (keeps history tidy); otherwise (a pasted link) just drop the param.
  const close = useCallback(() => {
    if (read() === "home") return;
    if (window.history.state?.meetView) window.history.back();
    else go("home", false);
  }, []);
  return { view, open, close };
}

/**
 * While `open`, the phone's Back button closes this overlay (the new-friend card, a message) instead of leaving the
 * game: the overlay takes the history entry of the QR/camera screen it replaces, or adds one. Closing it any other way
 * gives the entry back.
 */
export function useBackCloses(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    if (window.history.state?.meetView) go("home", false);
    else {
      window.history.pushState({ meetView: true }, "", homeUrl());
      window.dispatchEvent(new Event(CHANGED));
    }
    let popped = false;
    const onPop = () => {
      popped = true;
      close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && window.history.state?.meetView && read() === "home") window.history.back();
    };
  }, [open]);
}

function homeUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("view");
  return url;
}
