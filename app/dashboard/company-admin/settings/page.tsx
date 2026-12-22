"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/PageHeader";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/components/ui/toast";
import { PASSWORD_RULES, validatePassword } from "@/lib/password";
import {
  KeyRound,
  Mail,
  User,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Trash2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Check,
  Circle,
} from "lucide-react";

export default function SettingsPage() {
  const { toast } = useToast();
  const { user, profile, company, companyId, refresh } = useCompanyProfile();

  const [userEmail, setUserEmail] = useState(profile?.email || "");
  const [userName, setUserName] = useState(profile?.full_name || "");
  const [logoUrl, setLogoUrl] = useState<string | null>(company?.logo_url ?? null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadingPass, setLoadingPass] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    setUserEmail(profile?.email || user?.email || "");
    setUserName(profile?.full_name || "");
  }, [profile?.email, profile?.full_name, user?.email]);

  useEffect(() => {
    setLogoUrl(company?.logo_url ?? null);
  }, [company?.logo_url]);

  const passwordCheck = validatePassword(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const isBusyLogo = uploadingLogo || removingLogo;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!companyId) {
      const text = "Company profile is still loading. Please wait a moment and try again.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Upload failed", description: text });
      return;
    }

    setUploadingLogo(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("companyId", companyId);
      formData.append("company_id", companyId);

      const uploadRes = await authedFetch("/api/upload", { method: "POST", body: formData });
      const uploadJson = await uploadRes.json().catch(() => ({}));
      if (!uploadRes.ok) {
        throw new Error(uploadJson.error || `Upload failed (HTTP ${uploadRes.status}).`);
      }

      const uploadedUrl = uploadJson.url || uploadJson.data?.url;
      if (!uploadedUrl) throw new Error("Upload did not return a URL.");

      const brandRes = await authedFetch("/api/companies/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, company_id: companyId, logoUrl: uploadedUrl }),
      });
      const brandJson = await brandRes.json().catch(() => ({}));
      if (!brandRes.ok) {
        throw new Error(brandJson.error || `Failed to save logo (HTTP ${brandRes.status}).`);
      }

      setLogoUrl(uploadedUrl);
      await refresh?.();
      setMessage({ type: "success", text: "Company logo updated successfully." });
      toast({
        type: "success",
        title: "Logo updated",
        description: "Company logo updated successfully.",
      });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Failed to upload logo.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Upload failed", description: text });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!companyId) return;

    setRemovingLogo(true);
    setMessage(null);
    try {
      const res = await authedFetch("/api/companies/branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, company_id: companyId, logoUrl: null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Failed to remove logo (HTTP ${res.status}).`);

      setLogoUrl(null);
      await refresh?.();
      setMessage({ type: "success", text: "Company logo removed." });
      toast({ type: "success", title: "Logo removed", description: "Company logo removed." });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Failed to remove logo.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Remove failed", description: text });
    } finally {
      setRemovingLogo(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    const check = validatePassword(newPassword);
    if (!check.valid) {
      const text = check.error || "Password does not meet security requirements.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Weak password", description: text });
      return;
    }

    if (newPassword !== confirmPassword) {
      const text = "New passwords do not match.";
      setMessage({ type: "error", text });
      toast({ type: "error", title: "Mismatch", description: text });
      return;
    }

    setLoadingPass(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setMessage({ type: "error", text: error.message });
        toast({ type: "error", title: "Update failed", description: error.message });
      } else {
        setMessage({ type: "success", text: "Password updated successfully!" });
        toast({
          type: "success",
          title: "Password updated",
          description: "Your administrator password has been changed.",
        });
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setLoadingPass(false);
    }
  };

  const getInitials = (name: string) => {
    if (!name) return "";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase();
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-16 overflow-x-hidden">
      <PageHeader
        sectionLabel="FACILITY SETTINGS"
        title="Account Settings"
        description="Manage your administrator profile, building branding, and sign-in security."
      />

      <main className="max-w-4xl mx-auto px-6 sm:px-8 py-8 space-y-6 md:space-y-8">
        {/* Global Message Banner */}
        {message && (
          <div
            className={`p-4 rounded-[12px] text-sm font-medium border flex items-start gap-3 ${
              message.type === "success"
                ? "bg-[#E8EEF4] text-[#0D2842] border-[#0A6A90]/30"
                : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#0A6A90] mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#B4500A] mt-0.5" />
            )}
            <div>
              <p className="m-0 font-bold text-[#0D2842]">
                {message.type === "success" ? "Success" : "Action Failed"}
              </p>
              <p className="m-0 mt-0.5 text-xs text-[#4A5B70]">{message.text}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Profile Details Column */}
          <div className="md:col-span-5 lg:col-span-5 space-y-6">
            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
              <div className="h-24 bg-[#0D2842] w-full relative border-b-4 border-b-[#F68220]">
                <div
                  className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
                  style={{ borderWidth: "0 0 64px 64px" }}
                  aria-hidden="true"
                />
              </div>

              <div className="px-6 pb-6 pt-0 relative">
                {/* Floating Avatar */}
                <div className="h-20 w-20 rounded-xl bg-[#FFFFFF] border-4 border-[#FFFFFF] shadow-md flex items-center justify-center -mt-10 relative z-10 mx-auto md:mx-0 overflow-hidden">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={`${userName || "Company"} Logo`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#0D2842] flex items-center justify-center text-[#F68220] font-bold text-sm tracking-wider">
                      {userName ? getInitials(userName) : "VMS"}
                    </div>
                  )}
                </div>

                <div className="mt-4 text-center md:text-left">
                  <h2 className="m-0 text-xl font-bold text-[#0D2842]">
                    {userName || "Loading..."}
                  </h2>
                  <p className="m-0 text-xs font-semibold text-[#0A6A90] flex items-center justify-center md:justify-start gap-1.5 mt-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0A6A90]" /> System Administrator
                  </p>
                </div>

                <div className="mt-6 space-y-3.5">
                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] flex items-center gap-3.5">
                    <div className="h-10 w-10 rounded-lg bg-[#E8EEF4] border border-[#DCE2EA] flex items-center justify-center shrink-0">
                      <User className="h-5 w-5 text-[#0A6A90]" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                        Full Name
                      </p>
                      <p className="m-0 mt-0.5 text-sm font-semibold text-[#0D2842] truncate">
                        {userName || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] flex items-center gap-3.5">
                    <div className="h-10 w-10 rounded-lg bg-[#E8EEF4] border border-[#DCE2EA] flex items-center justify-center shrink-0">
                      <Mail className="h-5 w-5 text-[#0A6A90]" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                        Email Address
                      </p>
                      <p className="m-0 mt-0.5 text-sm font-semibold text-[#0D2842] truncate">
                        {userEmail || "—"}
                      </p>
                    </div>
                  </div>

                  {/* Company Logo Section */}
                  <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#DCE2EA] flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                        Company Logo
                      </p>
                      {logoUrl && (
                        <span className="text-[11px] font-medium text-[#166534] bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3.5">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Company Logo"
                          className="w-16 h-16 rounded-xl object-cover border border-[#DCE2EA] bg-[#FFFFFF] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-[#E8EEF4] flex items-center justify-center border border-[#DCE2EA] text-[#0A6A90] shrink-0">
                          <ImageIcon className="w-7 h-7" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label
                            htmlFor="company-logo-input"
                            className={`inline-flex items-center justify-center h-9 px-3.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
                              isBusyLogo || !companyId
                                ? "bg-[#E8EEF4] text-[#4A5B70] border-[#DCE2EA] cursor-not-allowed opacity-60"
                                : "bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-[#0D2842] cursor-pointer"
                            }`}
                          >
                            {uploadingLogo ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin text-[#F68220]" />
                                Uploading...
                              </>
                            ) : (
                              <>
                                <ImageIcon className="w-3.5 h-3.5 mr-1.5 text-[#F68220]" />
                                {logoUrl ? "Replace File" : "Choose File"}
                              </>
                            )}
                          </label>

                          <input
                            id="company-logo-input"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            disabled={isBusyLogo || !companyId}
                            onChange={handleLogoUpload}
                            className="sr-only"
                          />

                          {logoUrl && (
                            <button
                              type="button"
                              onClick={handleRemoveLogo}
                              disabled={isBusyLogo}
                              className="inline-flex items-center justify-center h-9 px-3 rounded-lg bg-[#FFF4EB] hover:bg-[#F68220]/20 text-[#B4500A] border border-[#F68220]/35 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {removingLogo ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                  Removing...
                                </>
                              ) : (
                                <>
                                  <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                                  Remove
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <p className="m-0 text-[11px] text-[#4A5B70] leading-snug">
                          PNG, JPG, WebP, or GIF. Square images look best on gate passes.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Password Update Column */}
          <div className="md:col-span-7 lg:col-span-7">
            <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
              <div className="p-6 border-b border-[#DCE2EA]">
                <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                  ACCESS PROTECTION
                </p>
                <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842] flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-[#0A6A90]" /> Security Settings
                </h2>
                <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                  Use at least 8 characters with uppercase, lowercase, a number, and a special
                  character.
                </p>
              </div>

              <div className="p-6 sm:p-7 max-w-md">
                <form onSubmit={handleUpdatePassword} className="space-y-5">
                  <div className="space-y-2">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      New Password <span className="text-[#B4500A]">*</span>
                    </Label>
                    <div className="relative">
                      <Input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="h-[48px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                        placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                        aria-label={showNewPassword ? "Hide password" : "Show password"}
                      >
                        {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                      </button>
                    </div>

                    <ul className="mt-2 space-y-1 text-xs">
                      {PASSWORD_RULES.map((rule) => {
                        const passed = rule.test(newPassword);
                        return (
                          <li
                            key={rule.id}
                            className={`flex items-center gap-1.5 ${
                              passed ? "text-[#166534] font-medium" : "text-[#4A5B70]"
                            }`}
                          >
                            {passed ? (
                              <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                            ) : (
                              <Circle className="w-3 h-3 text-[#94A3B8] shrink-0" />
                            )}
                            <span>{rule.label}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-[14px] font-medium text-[#0D2842]">
                      Confirm New Password <span className="text-[#B4500A]">*</span>
                    </Label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="h-[48px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                        placeholder="Type password again"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                        aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="pt-3">
                    <button
                      type="submit"
                      disabled={loadingPass || !passwordCheck.valid || !passwordsMatch}
                      className="w-full sm:w-auto h-[50px] px-7 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-0 border-b-4 border-b-[#F68220] inline-flex items-center justify-center transition-colors cursor-pointer disabled:bg-[#E8EEF4] disabled:text-[#4A5B70] disabled:border-b-0 disabled:border disabled:border-[#DCE2EA] disabled:cursor-not-allowed"
                    >
                      {loadingPass ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin text-[#F68220]" /> Updating...
                        </>
                      ) : (
                        "Update Password"
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}