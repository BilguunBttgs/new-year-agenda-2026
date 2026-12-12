"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

// A page's full-screen views live in the URL (?view=…): reload keeps them, and the phone's Back button closes one
// instead of leaving the page. Used by /meet (qr, scan) and /admin (qr, draw).
const CHANGED = "url-view";
const param = () => new URLSearchParams(window.location.search).get("view");

function subscribe(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

function homeUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("view");
  return url;
}

function go(view: string | null, push: boolean) {
  const url = homeUrl();
  if (view) url.searchParams.set("view", view);
  if (push) window.history.pushState({ urlView: true }, "", url);
  // Next.js keeps its own router state in history entries; it adds it back to whatever we pass, so pass only ours
  else window.history.replaceState({ urlView: !!window.history.state?.urlView }, "", url);
  window.dispatchEvent(new Event(CHANGED));
}

/** The open view, one of `views`, or "home". */
export function useUrlView<V extends string>(views: readonly V[]) {
  const read = useCallback((): V | "home" => {
    const v = param();
    return views.includes(v as V) ? (v as V) : "home";
  }, [views]);
  const view = useSyncExternalStore(subscribe, read, () => "home" as const);
  // from the page: a new history entry; from another view: replace it, so Back always returns to the page
  const open = useCallback((v: V) => go(v, !param()), []);
  // Back when this page opened the view (keeps history tidy); otherwise (a pasted link) just drop the param.
  const close = useCallback(() => {
    if (!param()) return;
    if (window.history.state?.urlView) window.history.back();
    else go(null, false);
  }, []);
  return { view, open, close };
}

/**
 * While `open`, the phone's Back button closes this overlay (the new-friend card, a message) instead of leaving the
 * page: the overlay takes the history entry of the view it replaces, or adds one. Closing it any other way gives the
 * entry back.
 */
export function useBackCloses(open: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    if (window.history.state?.urlView) go(null, false);
    else go(null, true);
    let popped = false;
    const onPop = () => {
      popped = true;
      close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && window.history.state?.urlView && !param()) window.history.back();
    };
  }, [open]);
}
