"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authedFetch } from "@/lib/client-api";
import { BRAND_NAME } from "@/lib/brand";

type OtpStatus = {
  required: boolean;
  configured: boolean;
  verified: boolean;
  email: string | null;
};

type ApiResult = {
  error?: string;
  cooldownSeconds?: number;
};

export function AdminOtpGate({
  children,
  onSignOut,
}: {
  children: ReactNode;
  onSignOut: () => void;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<OtpStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const loadStatus = useCallback(async () => {
    try {
      const response = await authedFetch("/api/auth/otp/status");
      const result = (await response.json().catch(() => null)) as
        | (OtpStatus & ApiResult)
        | null;
      if (!response.ok || !result) {
        throw new Error(result?.error || "Could not check verification status.");
      }
      setStatus(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check verification status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadStatus(), 0);
    return () => window.clearTimeout(timer);
  }, [loadStatus]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendCode() {
    setSending(true);
    setError(null);
    try {
      const response = await authedFetch("/api/auth/otp/send", { method: "POST" });
      const result = (await response.json().catch(() => null)) as ApiResult | null;
      if (!response.ok) throw new Error(result?.error || "Could not send verification code.");
      setCooldown(result?.cooldownSeconds ?? 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send verification code.");
    } finally {
      setSending(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setVerifying(true);
    setError(null);
    try {
      const response = await authedFetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result = (await response.json().catch(() => null)) as ApiResult | null;
      if (!response.ok) throw new Error(result?.error || "Could not verify the code.");
      setStatus((current) => (current ? { ...current, verified: true } : current));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the code.");
    } finally {
      setVerifying(false);
    }
  }

  if (status?.verified) return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
      <section
        aria-labelledby="admin-otp-title"
        className="w-full max-w-md rounded-2xl border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-white p-7 shadow-sm"
      >
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-[#0D2842] text-white">
          {loading ? (
            <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
          ) : (
            <LockKeyhole className="h-6 w-6" aria-hidden="true" />
          )}
        </div>
        <p className="m-0 text-xs font-semibold uppercase tracking-[0.14em] text-[#B4500A]">
          ADMIN ACCOUNT SECURITY
        </p>
        <h1 id="admin-otp-title" className="mb-2 mt-2 text-2xl font-bold text-[#0D2842]">
          Verify your email
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-[#4A5B70]">
          {status?.email
            ? `Enter the 6-digit code sent to ${status.email} to continue.`
            : "Verify your administrator email to continue to the dashboard."}
        </p>

        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status" className="text-sm text-[#4A5B70]">
            Checking verification status...
          </p>
        ) : !status ? (
          <Button type="button" onClick={() => void loadStatus()} className="w-full">
            Try again
          </Button>
        ) : !status.configured ? (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Admin email verification is not configured. Contact your system administrator.
          </p>
        ) : (
          <div className="space-y-4">
            <Button
              type="button"
              onClick={() => void sendCode()}
              disabled={sending || cooldown > 0}
              className="w-full bg-[#0D2842] text-white hover:bg-[#0A7BA7]"
            >
              {sending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <Mail aria-hidden="true" />
              )}
              {cooldown > 0 ? `Send another code in ${cooldown}s` : "Send verification code"}
            </Button>

            <form onSubmit={verifyCode} className="space-y-3">
              <label htmlFor="admin-otp-code" className="block text-sm font-medium text-[#0D2842]">
                Verification code
              </label>
              <input
                id="admin-otp-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                required
                className="h-12 w-full rounded-lg border border-[#DCE2EA] px-4 text-center text-lg tracking-[0.35em] text-[#0D2842] outline-none focus:border-[#0A6A90] focus:ring-2 focus:ring-[#0A6A90]/20"
              />
              <Button
                type="submit"
                disabled={verifying || code.length !== 6}
                className="w-full bg-[#F68220] font-bold text-[#0D2842] hover:bg-[#ff9338]"
              >
                {verifying && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                Verify and continue
              </Button>
            </form>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE2EA] pt-4">
          <span className="text-xs text-[#64748B]">{BRAND_NAME} admin sign-in</span>
          <Button type="button" variant="ghost" onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </section>
    </main>
  );
}
