import { useCallback, useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface AppShellState {
  canInstall: boolean;
  installed: boolean;
  offlineReady: boolean;
  offline: boolean;
  install: () => void;
}

/** Регистрирует service worker и следит за состоянием «как у приложения». */
export function useAppShell(): AppShellState {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches);
  const [offlineReady, setOfflineReady] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const onDisplayChange = (event: MediaQueryListEvent) => setInstalled(event.matches);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);

    standaloneQuery.addEventListener("change", onDisplayChange);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).then((registration) => {
        if (registration.active || navigator.serviceWorker.controller) setOfflineReady(true);
        registration.addEventListener("updatefound", () => setOfflineReady(true));
      }).catch(() => setOfflineReady(false));
    }

    return () => {
      standaloneQuery.removeEventListener("change", onDisplayChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const install = useCallback(() => {
    if (!prompt) return;
    void prompt.prompt().then(() => prompt.userChoice).then((choice) => {
      if (choice.outcome === "accepted") setInstalled(true);
      setPrompt(null);
    }).catch(() => setPrompt(null));
  }, [prompt]);

  return { canInstall: Boolean(prompt) && !installed, installed, offlineReady, offline, install };
}
