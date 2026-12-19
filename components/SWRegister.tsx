"use client";

import { useEffect } from "react";

export function SWRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then(() => {
        console.log("[PWA] Service worker registered.");
      })
      .catch((err) => {
        console.error("[PWA] Service worker registration failed:", err);
      });
  }, []);
  return null;
}
