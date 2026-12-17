"use client";
import { useEffect, useState } from "react";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
/** Must match CACHE in public/sw.js. */
const CACHE = "course-finder-v1";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Offline support: registers the service worker (production builds only) and tracks install and online state. */
export function usePwa() {
  const [online, setOnline] = useState(true);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    const offer = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const done = () => {
      setInstalled(true);
      setInstallEvent(null);
    };
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", done);
    setInstalled(window.matchMedia?.("(display-mode: standalone)").matches ?? false);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker
        .register(`${BASE}/sw.js`, { scope: `${BASE}/` })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          // save the files this first visit already loaded, so the next visit works offline too
          const own = performance
            .getEntriesByType("resource")
            .map((e) => e.name)
            .filter((u) => u.startsWith(`${location.origin}${BASE}/_next/static/`));
          return caches.open(CACHE).then((c) => Promise.all(own.map((u) => c.match(u).then((hit) => (hit ? undefined : c.add(u))).catch(() => undefined))));
        })
        .catch(() => {
          /* offline mode unavailable; the site still works online */
        });
    }
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice.catch(() => null);
    setInstallEvent(null);
  };
  return { online, canInstall: !!installEvent && !installed, installed, install };
}
