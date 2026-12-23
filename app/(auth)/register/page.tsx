"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Building2,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";
import { useToast } from "@/components/ui/toast";
import {
  isStrongPassword,
  MIN_PASSWORD_LENGTH,
  PASSWORD_REQUIREMENTS_MESSAGE,
} from "@/lib/policy";
import { isValidKenyanPhone, requireKenyanPhoneNumber } from "@/lib/validation";
import { AuthBrandAside } from "@/components/AuthBrandAside";
import { AuthSplitLayout } from "@/components/AuthSplitLayout";
import { Notice } from "@/components/ui/states";
import { SupportPhoneLink } from "@/components/SupportPhoneLink";
import { userMessage } from "@/lib/user-message";

export default function RegisterPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [consent, setConsent] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    companyName: "",
    address: "",
    fullName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    logoUrl: "",
  });

  const validateField = (
    name: string,
    value: string,
    nextPassword = formData.password,
    nextConsent = consent
  ): string | null => {
    switch (name) {
      case "companyName":
        if (!value.trim()) return "Company / building name is required.";
        break;
      case "address":
        if (!value.trim()) return "Physical address is required.";
        break;
      case "fullName":
        if (!value.trim()) return "Full name is required.";
        break;
      case "email":
        if (!value.trim()) return "Work email is required.";
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
          return "Enter a valid email address.";
        break;
      case "phone":
        if (!value.trim()) return "Mobile number is required.";
        if (!isValidKenyanPhone(value)) {
          return "Enter a valid Kenyan mobile number (e.g. 712 345 678 or 0712345678).";
        }
        break;
      case "password":
        if (!value) return "Password is required.";
        if (!isStrongPassword(value)) return PASSWORD_REQUIREMENTS_MESSAGE;
        break;
      case "confirmPassword":
        if (!value) return "Please confirm your password.";
        if (value !== nextPassword) return "Passwords do not match.";
        break;
      case "consent":
        if (!nextConsent) {
          return "You must confirm authorization and accept the Terms and Privacy Policy.";
        }
        break;
    }
    return null;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (touched[name] && errors[name]) {
      const error = validateField(
        name,
        value,
        name === "password" ? value : formData.password,
        consent
      );
      setErrors((prev) => ({ ...prev, [name]: error || "" }));
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    const error = validateField(name, value, formData.password, consent);
    setErrors((prev) => ({ ...prev, [name]: error || "" }));
  };

  const handleConsentChange = (checked: boolean) => {
    setConsent(checked);
    setTouched((prev) => ({ ...prev, consent: true }));
    const error = validateField("consent", "", formData.password, checked);
    setErrors((prev) => ({ ...prev, consent: error || "" }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setSubmitError(null);

    const fields = [
      "companyName",
      "address",
      "fullName",
      "email",
      "phone",
      "password",
      "confirmPassword",
      "consent",
    ] as const;

    const newErrors: Record<string, string> = {};
    const allTouched: Record<string, boolean> = {};
    let firstInvalidField: string | null = null;

    fields.forEach((key) => {
      allTouched[key] = true;
      const rawValue = key === "consent" ? "" : formData[key];
      const error = validateField(key, rawValue, formData.password, consent);
      if (error) {
        newErrors[key] = error;
        if (!firstInvalidField) firstInvalidField = key;
      }
    });

    setTouched((prev) => ({ ...prev, ...allTouched }));
    setErrors(newErrors);

    if (firstInvalidField) {
      const targetId =
        firstInvalidField === "consent" ? "reg-consent" : `reg-${firstInvalidField}`;
      document.getElementById(targetId)?.focus();
      return;
    }

    const normalizedPhone = requireKenyanPhoneNumber(formData.phone);

    setLoading(true);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          companyName: formData.companyName.trim(),
          address: formData.address.trim(),
          fullName: formData.fullName.trim(),
          email: formData.email.trim(),
          phone: normalizedPhone,
          consent,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error) {
        throw new Error(data.error || "Your registration was not saved. Try again in a moment.");
      }
      setSuccess(true);
      window.scrollTo({ top: 0 });
    } catch (error) {
      setSubmitError(userMessage(error, "Your registration was not saved. Try again in a moment."));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen flex-col bg-[#0D2842] text-[#C9D3DF]">
        <main data-surface="dark" className="flex-1 flex items-center justify-center p-4 sm:p-10">
          <div className="w-full max-w-md rounded-[16px] border border-white/15 border-t-4 border-t-[#0A7BA7] bg-[#102A47] p-8 sm:p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F68220]/40 bg-[#FFF4EB]/10 text-[#F68220]">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <p className="m-0 mt-5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#F68220]">
              Submission complete
            </p>
            <h1 className="m-0 mt-1 text-2xl font-bold tracking-tight text-white">
              Application received
            </h1>
            <p className="m-0 mt-3 text-sm leading-relaxed text-[#C9D3DF]">
              Thank you for registering <strong className="text-white">{formData.companyName}</strong>.
              Your application is under review by our administration team.
            </p>
            <div className="mt-6 rounded-xl border border-[#0A7BA7]/35 bg-[#0D2842] p-4 text-sm leading-relaxed text-[#C9D3DF]">
              Once approved, you will receive an email confirmation and your{" "}
              <strong className="text-[#F68220]">1-Month Free Trial</strong> will activate
              automatically.
            </div>
            <div className="mt-7 flex flex-col gap-2.5">
              <Button
                className="h-11 w-full rounded-lg bg-[#0D2842] border-0 border-b-4 border-b-[#F68220] text-white font-semibold hover:bg-[#0A7BA7] transition-colors cursor-pointer"
                asChild
              >
                <Link href="/login">Return to Sign In</Link>
              </Button>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-[#C9D3DF] hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#F68220]" /> Back to Home Page
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <AuthSplitLayout aside={<AuthBrandAside showEngineeringFooter />}>
            <div className="flex items-center justify-between gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-[#0A6A90] hover:text-[#0A7BA7] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Home Page
              </Link>
              <p className="m-0 text-[13px] text-[#4A5B70]">
                Already registered?{" "}
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center font-semibold text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                >
                  Sign in
                </Link>
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                NEW FACILITY WORKSPACE
              </p>
              <h1 className="m-0 text-[24px] sm:text-[28px] leading-tight font-bold tracking-[-0.01em] text-[#0D2842]">
                Register your building
              </h1>
              <p className="m-0 text-[14px] leading-relaxed text-[#4A5B70]">
                Create your administrator account to start a 1-month free trial. Fields marked{" "}
                <span className="text-[#B4500A] font-semibold">*</span> are required.
              </p>
            </div>

            <div className="bg-[#FFFFFF] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] rounded-[12px] p-5 sm:p-8 flex flex-col gap-6">
              <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
                <fieldset className="border-0 m-0 p-0 flex flex-col gap-4">
                  <legend className="p-0 pb-2 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                    1 &middot; ORGANISATION
                  </legend>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reg-companyName" className="text-[14px] font-medium text-[#0D2842]">
                      Company / building name <span className="text-[#B4500A]">*</span>
                    </Label>
                    <Input
                      id="reg-companyName"
                      autoFocus
                      name="companyName"
                      autoComplete="organization"
                      required
                      placeholder="e.g. Corner House"
                      className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
                      value={formData.companyName}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      aria-invalid={errors.companyName ? "true" : "false"}
                      aria-describedby={errors.companyName ? "org-error" : undefined}
                    />
                    {errors.companyName && (
                      <p id="org-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                        {errors.companyName}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reg-address" className="text-[14px] font-medium text-[#0D2842]">
                      Physical address <span className="text-[#B4500A]">*</span>
                    </Label>
                    <Input
                      id="reg-address"
                      name="address"
                      autoComplete="street-address"
                      required
                      placeholder="Building, street, town"
                      className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
                      value={formData.address}
                      onChange={handleChange}
                      onBlur={handleBlur}
                      aria-invalid={errors.address ? "true" : "false"}
                      aria-describedby={errors.address ? "addr-error" : undefined}
                    />
                    {errors.address && (
                      <p id="addr-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                        {errors.address}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 items-start sm:items-center p-3.5 rounded-xl border border-dashed border-[#C3CCD8] bg-[#F8FAFC]">
                    <span className="shrink-0 w-12 h-12 rounded-lg bg-[#E6F4F9] border border-[#0A7BA7]/25 flex items-center justify-center">
                      <Building2 className="w-5 h-5 text-[#0A6A90]" strokeWidth={2} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="m-0 text-[14px] font-semibold text-[#0D2842]">
                        Company logo <span className="font-normal text-[#4A5B70]">(optional)</span>
                      </p>
                      <p className="m-0 text-[12px] text-[#4A5B70] mt-0.5">
                        JPG, PNG or WebP, up to 5 MB. You can add it later in Settings.
                      </p>
                      {logoFile && (
                        <p className="m-0 mt-1 text-[12px] text-[#0A6A90] font-semibold">
                          Selected: {logoFile.name}
                        </p>
                      )}
                    </div>
                    <Button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="shrink-0 h-[40px] px-4 border border-[#C3CCD8] bg-[#FFFFFF] hover:bg-[#E8EEF4] text-[#0D2842] rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {logoFile ? "Change logo" : "Upload logo"}
                    </Button>
                    <input
                      ref={logoInputRef}
                      id="reg-logo"
                      aria-label="Company logo"
                      tabIndex={-1}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) {
                          toast({
                            type: "error",
                            title: "File too large",
                            description: "Logo must be under 5 MB.",
                          });
                          return;
                        }
                        setLogoFile(file);
                        const reader = new FileReader();
                        reader.onload = () => {
                          setFormData((prev) => ({ ...prev, logoUrl: reader.result as string }));
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </div>
                </fieldset>

                <fieldset className="border-0 m-0 p-0 flex flex-col gap-4">
                  <legend className="p-0 pb-2 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                    2 &middot; ADMINISTRATOR
                  </legend>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="reg-fullName" className="text-[14px] font-medium text-[#0D2842]">
                        Full name <span className="text-[#B4500A]">*</span>
                      </Label>
                      <Input
                        id="reg-fullName"
                        name="fullName"
                        autoComplete="name"
                        required
                        className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
                        placeholder="Jane Mwangi"
                        value={formData.fullName}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={errors.fullName ? "true" : "false"}
                        aria-describedby={errors.fullName ? "name-error" : undefined}
                      />
                      {errors.fullName && (
                        <p id="name-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                          {errors.fullName}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="reg-email" className="text-[14px] font-medium text-[#0D2842]">
                        Work email <span className="text-[#B4500A]">*</span>
                      </Label>
                      <Input
                        id="reg-email"
                        name="email"
                        autoComplete="email"
                        required
                        type="email"
                        inputMode="email"
                        placeholder="name@company.co.ke"
                        className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] placeholder:text-[#4A5B70]/70 focus:bg-white"
                        value={formData.email}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={errors.email ? "true" : "false"}
                        aria-describedby={errors.email ? "email-error" : undefined}
                      />
                      {errors.email && (
                        <p id="email-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reg-phone" className="text-[14px] font-medium text-[#0D2842]">
                      Mobile number <span className="text-[#B4500A]">*</span>
                    </Label>
                    <div className="flex h-12 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] focus-within:bg-white overflow-hidden">
                      <span className="flex items-center px-[14px] bg-[#E8EEF4] border-r border-[#C3CCD8] text-[14px] font-semibold font-mono text-[#0D2842]">
                        +254
                      </span>
                      <Input
                        id="reg-phone"
                        name="phone"
                        autoComplete="tel-national"
                        required
                        type="tel"
                        inputMode="tel"
                        placeholder="712 345 678"
                        className="h-full flex-1 min-w-0 rounded-none border-0 px-[14px] text-[15px] text-[#0D2842] bg-transparent focus-visible:ring-0"
                        value={formData.phone}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={errors.phone ? "true" : "false"}
                        aria-describedby={errors.phone ? "phone-error" : undefined}
                      />
                    </div>
                    {errors.phone && (
                      <p id="phone-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                        {errors.phone}
                      </p>
                    )}
                    <p className="m-0 text-[12px] leading-relaxed text-[#4A5B70]">
                      Used for account security codes and SMS alerts.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="reg-password" className="text-[14px] font-medium text-[#0D2842]">
                        Password <span className="text-[#B4500A]">*</span>
                      </Label>
                      <PasswordInput
                        id="reg-password"
                        name="password"
                        autoComplete="new-password"
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        placeholder="••••••••"
                        className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] pr-11 placeholder:text-[#4A5B70]/70 focus:bg-white"
                        value={formData.password}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={errors.password ? "true" : "false"}
                        aria-describedby={errors.password ? "pw-error" : undefined}
                        toggleButtonClassName="right-3 text-[#4A5B70] hover:text-[#0D2842]"
                        toggleIconClassName="w-4 h-4"
                      />
                      {errors.password && (
                        <p id="pw-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                          {errors.password}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label
                        htmlFor="reg-confirmPassword"
                        className="text-[14px] font-medium text-[#0D2842]"
                      >
                        Confirm password <span className="text-[#B4500A]">*</span>
                      </Label>
                      <PasswordInput
                        id="reg-confirmPassword"
                        name="confirmPassword"
                        autoComplete="new-password"
                        required
                        minLength={MIN_PASSWORD_LENGTH}
                        placeholder="••••••••"
                        className="h-12 px-[14px] rounded-lg border-[#C3CCD8] text-[15px] text-[#0D2842] bg-[#F8FAFC] pr-11 placeholder:text-[#4A5B70]/70 focus:bg-white"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        aria-invalid={errors.confirmPassword ? "true" : "false"}
                        aria-describedby={errors.confirmPassword ? "pw2-error" : undefined}
                        toggleButtonClassName="right-3 text-[#4A5B70] hover:text-[#0D2842]"
                        toggleIconClassName="w-4 h-4"
                      />
                      {errors.confirmPassword && (
                        <p id="pw2-error" role="alert" className="m-0 text-[13px] text-[#B4500A] font-medium">
                          {errors.confirmPassword}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="m-0 text-[12px] leading-relaxed text-[#4A5B70]">
                    {PASSWORD_REQUIREMENTS_MESSAGE}
                  </p>
                </fieldset>

                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex gap-3.5 items-start min-w-0">
                    <div className="relative mt-0.5 shrink-0">
                      <input
                        id="reg-consent"
                        name="consent"
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => handleConsentChange(e.target.checked)}
                        aria-invalid={errors.consent ? "true" : "false"}
                        aria-describedby={errors.consent ? "consent-error" : undefined}
                        className="peer sr-only"
                      />
                      <label
                        htmlFor="reg-consent"
                        className={`flex h-5 w-5 cursor-pointer items-center justify-center rounded border transition-colors ${
                          consent
                            ? "border-[#0D2842] bg-[#0D2842] text-white"
                            : errors.consent
                              ? "border-[#B4500A] bg-[#FFF4EB]"
                              : "border-[#C3CCD8] bg-white hover:border-[#0A6A90]"
                        } peer-focus-visible:ring-2 peer-focus-visible:ring-[#0A7BA7] peer-focus-visible:ring-offset-2`}
                      >
                        {consent && <Check className="h-3.5 w-3.5 stroke-[3] text-[#F68220]" />}
                      </label>
                    </div>
                    <label
                      htmlFor="reg-consent"
                      className="cursor-pointer text-[13px] leading-relaxed text-[#26384D] min-w-0 flex-1 select-none"
                    >
                      I am authorised to register this organisation and I agree to the{" "}
                      <Link
                        href="/terms"
                        target="_blank"
                        className="font-semibold text-[#0A6A90] underline underline-offset-2 hover:text-[#0A7BA7]"
                      >
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link
                        href="/privacy"
                        target="_blank"
                        className="font-semibold text-[#0A6A90] underline underline-offset-2 hover:text-[#0A7BA7]"
                      >
                        Privacy Policy
                      </Link>
                      . Visitor data is processed in line with the Kenya Data Protection Act, 2019.{" "}
                      <span className="text-[#B4500A] font-semibold">*</span>
                    </label>
                  </div>
                  {errors.consent && (
                    <p id="consent-error" role="alert" className="m-0 pl-8 text-[13px] text-[#B4500A] font-medium">
                      {errors.consent}
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-3.5">
                  {submitError && (
                    <Notice tone="error" title="Registration not sent">
                      {submitError}
                    </Notice>
                  )}
                  <Button
                    type="submit"
                    className="h-[50px] rounded-lg bg-[#0D2842] text-white text-[16px] font-semibold flex items-center justify-center gap-3 border-0 border-b-4 border-b-[#F68220] hover:bg-[#0A7BA7] transition-colors cursor-pointer"
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin text-[#F68220]" /> Sending your registration...
                      </>
                    ) : (
                      <>
                        Start free trial
                        <ArrowRight className="w-5 h-5 stroke-[#F68220]" strokeWidth={2.2} />
                      </>
                    )}
                  </Button>
                  <p className="m-0 text-[12px] leading-relaxed text-center text-[#4A5B70]">
                    30 days free &middot; Cancel any time &middot; Support from Matteh engineers
                  </p>
                </div>
              </form>

              <footer className="mt-2 border-t border-[#DCE2EA] pt-6 flex flex-col gap-2 text-[12px] leading-relaxed text-[#4A5B70]">
                <span>
                  &copy; 2026 Matteh Limited &middot; Corner House, 13th Floor, Kimathi Street,
                  Nairobi
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <SupportPhoneLink /> &middot;{" "}
                    <a
                      href="mailto:mattehltd@gmail.com"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                    >
                      mattehltd@gmail.com
                    </a>
                  </span>
                  <span className="flex items-center gap-3">
                    <Link
                      href="/"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                    >
                      Home
                    </Link>
                    <Link
                      href="/privacy"
                        target="_blank"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                    >
                      Privacy
                    </Link>
                    <Link
                      href="/terms"
                        target="_blank"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                    >
                      Terms
                    </Link>
                    <a
                      href="https://www.matteh.co.ke"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 min-w-10 items-center justify-center text-[#0A6A90] hover:text-[#0A7BA7] underline underline-offset-2"
                    >
                      matteh.co.ke
                    </a>
                  </span>
                </div>
              </footer>
            </div>
    </AuthSplitLayout>
  );
}
