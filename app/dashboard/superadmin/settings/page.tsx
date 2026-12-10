"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/PageHeader";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Mail, User, Loader2, CheckCircle2, AlertCircle, Eye, EyeOff } from "lucide-react";

export default function SuperadminSettingsPage() {
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (authData?.user) {
        setUserEmail(authData.user.email || "");

        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", authData.user.id)
          .single();

        if (profile) setUserName(profile.full_name || "Superadmin");
      }
    };
    fetchProfile();
  }, []);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (newPassword.length < 6) {
      setMessage({ type: "error", text: "Password must be at least 6 characters long." });
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage({ type: "error", text: "Passwords do not match." });
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      setMessage({ type: "error", text: error.message });
    } else {
      setMessage({ type: "success", text: "Password updated successfully!" });
      setNewPassword("");
      setConfirmPassword("");
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="SUPER ADMIN ACCOUNT"
        title="Account Settings"
        description="Manage your Super Admin profile details and security credentials."
      />

      <div className="mx-auto max-w-5xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {/* Global Message Banner */}
        {message && (
          <div
            className={`p-4 rounded-[12px] text-sm font-medium border flex items-start gap-3 ${
              message.type === "success"
                ? "bg-[#E6F4F9] text-[#0D2842] border-[#0A7BA7]/35"
                : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/40"
            }`}
          >
            {message.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#0A6A90] mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 shrink-0 text-[#F68220] mt-0.5" />
            )}
            <div>
              <p className="m-0 font-bold text-[#0D2842]">
                {message.type === "success" ? "Success" : "Action Failed"}
              </p>
              <p className="m-0 mt-0.5">{message.text}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Profile Overview Card */}
          <div className="md:col-span-1 rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-6 h-fit space-y-4">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                IDENTITY
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Profile Details</h2>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sm text-[#0D2842] bg-[#F8FAFC] p-3.5 rounded-lg border border-[#DCE2EA]">
                <User className="h-4 w-4 text-[#0A6A90] shrink-0" />
                <span className="font-semibold truncate">{userName || "Loading..."}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-[#0D2842] bg-[#F8FAFC] p-3.5 rounded-lg border border-[#DCE2EA]">
                <Mail className="h-4 w-4 text-[#0A6A90] shrink-0" />
                <span className="font-semibold truncate">{userEmail || "Loading..."}</span>
              </div>
            </div>
          </div>

          {/* Change Password Card */}
          <div className="md:col-span-2 rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden h-fit">
            <div className="px-6 py-5 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                CREDENTIALS
              </p>
              <h2 className="m-0 mt-1 flex items-center text-xl font-bold text-[#0D2842]">
                <KeyRound className="mr-2 h-5 w-5 text-[#F68220]" /> Security
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Update your account password to keep platform access secure.
              </p>
            </div>

            <div className="p-6">
              <form onSubmit={handleUpdatePassword} className="space-y-5 max-w-md">
                <div className="space-y-1.5">
                  <Label htmlFor="newPassword" className="text-[14px] font-medium text-[#0D2842]">
                    New Password <span className="text-[#B4500A]">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="newPassword"
                      type={showNewPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="h-[48px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                      placeholder="Enter at least 6 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                      aria-label={showNewPassword ? "Hide password" : "Show password"}
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="confirmPassword"
                    className="text-[14px] font-medium text-[#0D2842]"
                  >
                    Confirm New Password <span className="text-[#B4500A]">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      required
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

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading || !newPassword || !confirmPassword}
                    className="w-full md:w-auto px-8 h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] inline-flex items-center justify-center transition-colors cursor-pointer disabled:bg-[#E8EEF4] disabled:text-[#4A5B70] disabled:border-b-0 disabled:border disabled:border-[#DCE2EA] disabled:cursor-not-allowed"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Updating...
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
    </div>
  );
}