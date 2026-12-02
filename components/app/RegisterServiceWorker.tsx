"use client";

import { useEffect } from "react";
import { captureInstallPrompt } from "@/lib/pwa/install";

export function RegisterServiceWorker() {
  useEffect(() => {
    captureInstallPrompt();
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
