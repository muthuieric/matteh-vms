"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AuthBrandAside } from "@/components/AuthBrandAside";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { useCaptcha } from "@/components/Captcha";
import { PasswordInput } from "@/components/PasswordInput";
import { ActionButton } from "@/components/ui/action-button";
import { controlClass, Field, focusFirstInvalid } from "@/components/ui/field";
import { Notice } from "@/components/ui/states";
import { signOut } from "@/lib/client-auth";
import { supabase } from "@/lib/supabase";
import { isLockBrokenError } from "@/lib/supabase-error-handler";
import { userMessage } from "@/lib/user-message";

const DASHBOARDS: Record<string, string> = {
  super_admin: "/dashboard/superadmin",
  superadmin: "/dashboard/superadmin",
  admin: "/dashboard/company-admin",
  company_admin: "/dashboard/company-admin",
  guard: "/dashboard/guard",
};

export default function LoginPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const captcha = useCaptcha();

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError(null);

    const missing = {
      email: !email.trim()
        ? "Enter your email address."
        : !/^[^\s@]+@[^\s@]+$/.test(email.trim())
          ? "This does not look like an email address."
          : undefined,
      password: password ? undefined : "Enter your password.",
    };
    setFieldErrors(missing);
    if (missing.email || missing.password) {
      focusFirstInvalid(formRef.current);
      return;
    }

    if (captcha.problem) {
      setError(captcha.problem);
      return;
    }

    setLoading(true);
    // Stays true while the dashboard opens, so the form cannot be sent twice.
    let opening = false;
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
        options: { captchaToken: captcha.token },
      });
      if (authError) throw authError;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", data.user.id)
        .maybeSingle();
      if (profileError) {
        console.error("Profile lookup failed:", profileError);
        throw new Error("Your account details could not be loaded. Try again in a moment.");
      }

      const dashboard = DASHBOARDS[(profile?.role ?? "").trim().toLowerCase()];
      if (!dashboard) {
        await signOut();
        throw new Error(
          "This account is not set up for a dashboard yet. Ask your administrator to check it."
        );
      }
      opening = true;
      router.replace(dashboard);
    } catch (err) {
      if (!isLockBrokenError(err)) {
        setError(userMessage(err, "Sign-in did not work. Try again in a moment."));
      }
    } finally {
      if (!opening) {
        setLoading(false);
        captcha.reset();
      }
    }
  };

  return (
    <AuthSplitLayout aside={<AuthBrandAside compact />}>
      <Link
        href="/"
        className="hidden min-h-10 items-center gap-1.5 self-start text-sm font-semibold text-[#0A6A90] hover:underline lg:inline-flex"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Home page
      </Link>

      <div>
        <h1 className="m-0 text-2xl font-bold leading-tight text-[#0D2842]">Sign in</h1>
        <p className="m-0 mt-1 text-sm text-[#4A5B70]">For administrators and guards.</p>
      </div>

      <div className="flex flex-col gap-3 rounded-[12px] border border-t-4 border-[#DCE2EA] border-t-[#0A6A90] bg-white p-5 sm:p-7">
        <form ref={formRef} onSubmit={handleLogin} className="flex flex-col gap-4" noValidate>
          {error && <Notice tone="error">{error}</Notice>}

          <Field id="email" label="Email address" required error={fieldErrors.email}>
            {(control) => (
              <input
                {...control}
                name="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setFieldErrors((current) => ({ ...current, email: undefined }));
                }}
                placeholder="name@company.co.ke"
                className={controlClass}
              />
            )}
          </Field>

          <Field id="password" label="Password" required error={fieldErrors.password}>
            {(control) => (
              <PasswordInput
                {...control}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setFieldErrors((current) => ({ ...current, password: undefined }));
                }}
                className={controlClass}
              />
            )}
          </Field>

          {captcha.field}

          <ActionButton type="submit" size="lg" busy={loading} busyLabel="Signing in...">
            Sign in <ArrowRight aria-hidden="true" />
          </ActionButton>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
          <Link
            href="/forgot-password"
            className="inline-flex min-h-11 items-center font-semibold text-[#0A6A90] underline underline-offset-4"
          >
            Forgot password?
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-11 items-center font-semibold text-[#0A6A90] underline underline-offset-4"
          >
            Register a building
          </Link>
        </div>
      </div>
    </AuthSplitLayout>
  );
}
