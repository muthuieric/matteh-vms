"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { AlertOctagon, LogOut, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GuardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState<string>("");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    const verifyGuardAccess = async () => {
      const { data: authData } = await supabase.auth.getUser();
      
      if (authData?.user) {
        // Parallel: profile + company
        const [profileRes, companyRes] = await Promise.all([
          supabase.from("profiles").select("company_id").eq("id", authData.user.id).single(),
          supabase.from("companies").select("is_locked, subscription_ends_at, logo_url, name").eq("id", authData.user.id).single(),
        ]);

        const profile = profileRes.data;
        const company = companyRes.data;

        if (profile?.company_id && company) {
          setCompanyName(company.name || "");
          setLogoUrl(company.logo_url || null);

          const isExpired = company.subscription_ends_at 
            ? new Date(company.subscription_ends_at) < new Date() 
            : false; 
          if (company.is_locked || isExpired) {
            setIsLocked(true);
          }
        }
      }
      setLoading(false);
    };

    verifyGuardAccess();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950">
        <p className="text-zinc-500 font-medium animate-pulse">Initializing Scanner...</p>
      </div>
    );
  }

  // SOFT LOCKOUT: Show a banner but still render the system
  if (isLocked) {
    return (
      <div className="flex flex-col h-screen overflow-hidden">
        <div className="bg-red-600 text-white text-center py-2 text-sm font-semibold flex items-center justify-center gap-2 shrink-0 z-50">
          <AlertOctagon className="w-4 h-4" /> System Unpaid - Limited Functionality. Please contact administration.
        </div>
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Guard Header with Company Branding */}
      <div className="bg-zinc-900 text-white p-4 shrink-0 z-20 shadow-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <Image src={logoUrl} alt={`${companyName} Logo`} width={32} height={32} className="h-8 w-auto rounded border border-zinc-700 bg-white" />
            ) : (
              <div className="h-8 w-8 bg-amber-500 rounded-lg flex items-center justify-center text-white font-bold text-xs">
                {companyName?.[0] || "V"}
              </div>
            )}
            <div>
              <h2 className="text-sm font-bold text-zinc-100 tracking-tight">{companyName || "Guard Station"}</h2>
              <p className="text-[10px] text-zinc-400 uppercase tracking-wider">Visitor Management</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Button variant="outline" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4" /> Sign Out
            </Button>
          </div>
        </div>
      </div>
      <main className="flex-1 overflow-y-auto bg-zinc-50">
        {children}
      </main>
    </div>
  );
}
