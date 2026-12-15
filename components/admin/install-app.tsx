"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/** Registers the staff app's service worker once per page load. */
export function AppServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/admin/sw.js", { scope: "/admin" }).catch(() => {});
  }, []);
  return null;
}

const standalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIos = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);

/**
 * "Install app" button. Android and computers get the browser's own install box;
 * iPhone (which has no install box) gets the two taps to do in Safari.
 */
export function InstallApp({ className, variant = "button" }: { className?: string; variant?: "button" | "card" }) {
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    setInstalled(standalone());
    setIos(isIos());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as PromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === "accepted") setInstalled(true);
      setPrompt(null);
    } else setHelp((h) => !h);
  };

  return (
    <div className={className} data-testid="install-app">
      {variant === "card" ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-bold">Put this on your home screen</p>
          <p className="mt-0.5 text-sm text-muted">Opens straight to today&apos;s bookings, like any other app.</p>
          <button type="button" onClick={install} className="mt-3 min-h-11 rounded-full bg-brand px-5 text-sm font-bold text-white hover:bg-brand-deep">
            Install app
          </button>
        </div>
      ) : (
        <button type="button" onClick={install} className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-full bg-brand px-3 text-xs font-bold text-white hover:bg-brand-deep lg:w-full lg:justify-center lg:text-sm")}>
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          Install app
        </button>
      )}
      {help && (
        <div role="dialog" aria-label="Add to Home Screen" className="fixed inset-x-3 bottom-24 z-50 rounded-2xl border border-line bg-surface p-4 shadow-xl">
          <p className="font-bold">Add to your iPhone home screen</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[15px]">
            <li>Tap the <strong>Share</strong> button at the bottom of Safari (the square with an arrow).</li>
            <li>Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
          </ol>
          <button type="button" onClick={() => setHelp(false)} className="mt-3 min-h-11 w-full rounded-full border border-line text-sm font-bold">
            Got it
          </button>
        </div>
      )}
    </div>
  );
}
