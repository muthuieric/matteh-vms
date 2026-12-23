"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Empty: CAPTCHA is not used. Set it BEFORE switching CAPTCHA on in Supabase, or nobody can
// sign in (docs/runbooks/login-protection.md).
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile did not start"));
    script.onerror = () => reject(new Error("Turnstile did not load"));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loading = null; // the next visit to the form may try again
    throw error;
  });
  return loading;
}

const NOT_LOADED =
  "The security check did not load. Check your connection, switch off any ad blocker, then reload the page.";

/**
 * Cloudflare Turnstile for calls the browser makes to Supabase Auth, which checks the
 * token itself. Each token works once: call reset() after every attempt.
 */
export function useCaptcha() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    if (!container) return;
    let active = true;
    loadTurnstile().then(
      (turnstile) => {
        if (!active) return;
        widget.current = turnstile.render(container, {
          sitekey: SITE_KEY,
          theme: "light",
          size: "flexible",
          callback: (value: string) => {
            setFailed(false);
            setToken(value);
          },
          "expired-callback": () => setToken(null),
          "error-callback": () => {
            setToken(null);
            setFailed(true);
          },
        });
      },
      () => active && setFailed(true)
    );
    return () => {
      active = false;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [container]);

  const reset = useCallback(() => {
    setToken(null);
    if (widget.current) window.turnstile?.reset(widget.current);
  }, []);

  return {
    /** Undefined when CAPTCHA is not used. */
    token: token ?? undefined,
    reset,
    /** What to tell someone who submits too early. Null when the form may be sent. */
    problem:
      !SITE_KEY || token
        ? null
        : failed
          ? NOT_LOADED
          : "Wait for the security check to finish, then try again.",
    field: SITE_KEY ? (
      <div>
        <div ref={setContainer} className="min-h-[65px]" />
        {failed && (
          <p role="alert" className="m-0 mt-1.5 text-sm font-medium text-[#B4500A]">
            {NOT_LOADED}
          </p>
        )}
      </div>
    ) : null,
  };
}
