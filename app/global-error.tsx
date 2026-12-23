"use client";

import "./globals.css";
import { useEffect } from "react";
import { CrashFallback } from "@/components/CrashFallback";

/** Replaces the root layout, so it brings its own document. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en">
      <body>
        <CrashFallback onRetry={reset} />
      </body>
    </html>
  );
}
