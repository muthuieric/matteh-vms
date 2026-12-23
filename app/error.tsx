"use client";

import { useEffect } from "react";
import { CrashFallback } from "@/components/CrashFallback";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <CrashFallback onRetry={reset} />;
}
