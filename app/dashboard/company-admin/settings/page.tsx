"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Mail, User, Loader2, CheckCircle2, AlertCircle, ShieldCheck, Trash2, Eye, EyeOff, Image as ImageIcon } from "lucide-react";

export default function SettingsPage() {
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [sessionToken, setSessionToken] = useState<string>("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadingPass, setLoadingPass] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error", text: string } | null>(null);

  useEffect(() => {
    const fetchProfile = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        setSessionToken(session.access_token);
      }
      if (session?.user) {
        setUserEmail(session.user.email || "");

        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, company_id")
          .eq("id", session.user.id)
          .single();

        if (profile) {
          setUserName(profile.full_name || "");
          if (profile.company_id) {
            setCompanyId(profile.company_id);
            const { data: company } = await supabase
              .from("companies")
              .select("logo_url")
              .eq("id", profile.company_id)
              .single();
            if (company) setLogoUrl(company.logo_url || null);
          }
        }
      }
    };
    fetchProfile();
  }, []);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !companyId) return;

    setUploadingLogo(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("companyId", companyId);

      const uploadRes = await fetch("/api/upload", { method: "POST", body: formData });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadJson.error || "Upload failed.");

      const uploadedUrl = uploadJson.url || uploadJson.data?.url;
      if (!uploadedUrl) throw new Error("Upload did not return a URL.");

      const brandRes = await fetch("/api/companies/branding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ companyId, logoUrl: uploadedUrl }),
      });
      const brandJson = await brandRes.json();
      if (!brandRes.ok) throw new Error(brandJson.error || "Failed to save logo.");

      setLogoUrl(uploadedUrl);
      setMessage({ type: "success", text: "Company logo updated successfully." });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Failed to upload logo.";
      setMessage({ type: "error", text });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (!companyId) return;
    setUploadingLogo(true);
    setMessage(null);
    try {
      const res = await fetch("/api/companies/branding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({ companyId, logoUrl: null }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to remove logo.");
      setLogoUrl(null);
      setMessage({ type: "success", text: "Company logo removed." });
    } catch (err) {
      const text = err instanceof Error ? err.message : "Failed to remove logo.";
      setMessage({ type: "error", text });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    if (newPassword.length < 6) return setMessage({ type: "error", text: "Password must be at least 6 characters long." });
    if (newPassword !== confirmPassword) return setMessage({ type: "error", text: "New passwords do not match." });

    setLoadingPass(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setMessage({ type: "error", text: error.message });
    } else {
      setMessage({ type: "success", text: "Password updated successfully!" });
      setNewPassword("");
      setConfirmPassword("");
    }
    setLoadingPass(false);
  };

  // Helper to get initials for the avatar
  const getInitials = (name: string) => {
    if (!name) return "";
    return name.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase();
  };

  return (
    <div className="min-h-screen bg-zinc-50 p-4 md:p-6">
      <div className="max-w-4xl mx-auto space-y-6 md:space-y-8">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-zinc-200 pb-4 gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-zinc-900">Account Settings</h1>
            <p className="text-zinc-500 mt-1 text-sm md:text-base">Manage your profile details and security credentials.</p>
          </div>
        </div>

        {/* Global Message Banner */}
        {message && (
          <div className={`p-4 rounded-xl text-sm font-medium border flex items-start gap-3 animate-in fade-in slide-in-from-top-2 shadow-sm ${
            message.type === 'success' ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-800 border-red-200'
          }`}>
            {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0 text-green-600 mt-0.5" /> : <AlertCircle className="w-5 h-5 shrink-0 text-red-600 mt-0.5" />}
            <div>
              <p className="font-bold">{message.type === 'success' ? 'Success' : 'Action Failed'}</p>
              <p className="mt-0.5">{message.text}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8">
          
          {/* Profile Details Column (Left side on desktop) */}
          <div className="md:col-span-5 lg:col-span-4 space-y-6">
            <Card className="shadow-sm border-zinc-200 bg-white overflow-hidden">
              <div className="h-24 bg-zinc-900 w-full relative">
                 {/* Decorative background pattern */}
                 <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent"></div>
              </div>
              <CardContent className="px-6 pb-6 pt-0 relative">
                
                {/* Floating Avatar */}
                <div className="h-20 w-20 rounded-full bg-white border-4 border-white shadow-md flex items-center justify-center -mt-10 relative z-10 mx-auto md:mx-0 overflow-hidden">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={`${userName || 'Company'} Logo`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-zinc-900 flex items-center justify-center text-white font-bold text-xs">
                      {userName ? getInitials(userName) : "VMS"}
                    </div>
                  )}
                </div>

                <div className="mt-4 text-center md:text-left">
                  <h3 className="text-xl font-bold text-zinc-900">{userName || "Loading..."}</h3>
                  <p className="text-sm font-medium text-blue-600 flex items-center justify-center md:justify-start gap-1.5 mt-1">
                    <ShieldCheck className="w-4 h-4" /> System Administrator
                  </p>
                </div>

                <div className="mt-8 space-y-4">
                  <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-100 flex items-center gap-4 transition-colors hover:bg-zinc-100/80">
                    <div className="h-10 w-10 rounded-full bg-white shadow-sm border border-zinc-200 flex items-center justify-center shrink-0">
                      <User className="h-5 w-5 text-zinc-500" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-0.5">Full Name</p>
                      <p className="font-semibold text-zinc-900 truncate">{userName || "—"}</p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-100 flex items-center gap-4 transition-colors hover:bg-zinc-100/80">
                    <div className="h-10 w-10 rounded-full bg-white shadow-sm border border-zinc-200 flex items-center justify-center shrink-0">
                      <Mail className="h-5 w-5 text-zinc-500" />
                    </div>
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-0.5">Email Address</p>
                      <p className="font-semibold text-zinc-900 truncate">{userEmail || "—"}</p>
                    </div>
                  </div>

                  {/* Company Logo Section */}
                  <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-100 flex flex-col gap-4 transition-colors hover:bg-zinc-100/80">
                    <div className="overflow-hidden">
                      <p className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">Company Logo</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt="Company Logo"
                          className="w-16 h-16 rounded-lg object-cover border border-zinc-200 bg-white shadow-sm"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-zinc-100 flex items-center justify-center border border-zinc-200 text-zinc-400 shrink-0">
                          <ImageIcon className="w-8 h-8" />
                        </div>
                      )}
                      <div className="flex-1">
                        <label className="block cursor-pointer">
                          <Input
                            type="file"
                            accept="image/*"
                            disabled={uploadingLogo || !companyId}
                            onChange={handleLogoUpload}
                            className="block w-full text-sm text-zinc-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-zinc-600 file:bg-zinc-100 file:hover:bg-zinc-200 disabled:file:cursor-not-allowed disabled:file:opacity-50"
                          />
                        </label>
                        {uploadingLogo && (
                          <p className="text-xs text-zinc-500 mt-1">Uploading...</p>
                        )}
                      </div>
                    </div>
                    {logoUrl && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={handleRemoveLogo}
                        disabled={uploadingLogo}
                        className="w-auto"
                      >
                        {uploadingLogo ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Removing...
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4 mr-1.5" /> Remove Logo
                        </>
                      )}
                      </Button>
                    )}
                  </div>
                </div>

              </CardContent>
            </Card>
          </div>

          {/* Password Update Column (Right side on desktop) */}
          <div className="md:col-span-7 lg:col-span-8">
            <Card className="shadow-sm border-zinc-200 bg-white h-full">
              <CardHeader className="pb-6 border-b border-zinc-100/60 mb-6">
                <CardTitle className="flex items-center text-xl font-bold">
                  <KeyRound className="mr-2 h-5 w-5 text-zinc-500" /> Security Settings
                </CardTitle>
                <CardDescription>Ensure your account is using a long, random password to stay secure.</CardDescription>
              </CardHeader>
              <CardContent className="max-w-md">
                <form onSubmit={handleUpdatePassword} className="space-y-5">
                  <div className="space-y-2">
                    <Label className="font-semibold text-zinc-700">New Password</Label>
                    <div className="relative">
                    <Input 
                      type={showNewPassword ? "text" : "password"} 
                      required 
                      value={newPassword} 
                      onChange={(e) => setNewPassword(e.target.value)} 
                      className="h-11 bg-zinc-50 focus:bg-white focus:ring-2 focus:ring-zinc-900 transition-colors pr-10" 
                      placeholder="Enter at least 6 characters"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                      aria-label={showNewPassword ? "Hide password" : "Show password"}
                    >
                      {showNewPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="font-semibold text-zinc-700">Confirm New Password</Label>
                    <div className="relative">
                    <Input 
                      type={showConfirmPassword ? "text" : "password"} 
                      required 
                      value={confirmPassword} 
                      onChange={(e) => setConfirmPassword(e.target.value)} 
                      className="h-11 bg-zinc-50 focus:bg-white focus:ring-2 focus:ring-zinc-900 transition-colors pr-10" 
                      placeholder="Type password again"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 transition-colors"
                      aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                    </div>
                  </div>
                  <div className="pt-4">
                    <Button 
                      type="submit" 
                      disabled={loadingPass || !newPassword || !confirmPassword} 
                      className="w-full sm:w-auto h-11 px-8 text-sm font-bold bg-zinc-900 hover:bg-zinc-800 text-white transition-transform active:scale-[0.98] shadow-sm"
                    >
                      {loadingPass ? (
                        <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Updating...</>
                      ) : (
                        "Update Password"
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

        </div>
      </div>
    </div>
  );
}
