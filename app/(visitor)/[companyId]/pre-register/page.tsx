"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PassQr } from "@/components/PassQr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle2, CalendarCheck2, ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "@/lib/brand";
import { VisitorClient } from "@/lib/visitor-client";
import { passPath } from "@/lib/visitors/pass-link";

export default function PreRegisterPage() {
  const params = useParams();
  const rawCompanyId = params?.companyId;
  const companyId = Array.isArray(rawCompanyId) ? rawCompanyId[0] : (rawCompanyId as string);

  const client = useMemo(() => new VisitorClient(companyId), [companyId]);

  const [loading, setLoading] = useState(false);
  const [pass, setPass] = useState<{ token: string; code: string } | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    purpose: "",
    visitDate: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const result = await client.post<{ visitor: { pass: { token: string; code: string } } }>(
        "/api/visitors/register",
        { ...form, preRegistration: true },
        "Registration failed. Please try again."
      );
      setPass(result.visitor.pass);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  if (pass) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0D2842] p-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
          style={{ borderWidth: "0 0 220px 220px" }}
          aria-hidden="true"
        />

        <div className="max-w-md w-full rounded-[16px] border border-white/15 border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] text-[#26384D] p-8 text-center relative z-10">
          <div className="w-16 h-16 rounded-2xl bg-[#E6F4F9] border border-[#0A7BA7]/30 flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-9 h-9 text-[#0A6A90]" />
          </div>
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#0A6A90]">
            PASS ISSUED
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Pre-Registered!
          </h1>
          <p className="m-0 mt-2 text-sm text-[#4A5B70] font-medium leading-relaxed">
            Your visit has been scheduled. Save your pass and show its QR code at the gate on the day of your visit. You will not need to wait for an SMS.
          </p>

          <div className="mt-6">
            <PassQr token={pass.token} />
          </div>
          <div className="mt-5 rounded-xl bg-[#0D2842] text-white p-5 border-b-4 border-b-[#F68220]">
            <p className="m-0 text-[10px] font-semibold text-[#F68220] uppercase tracking-[0.14em] mb-1.5">
              Pass Code
            </p>
            <p className="m-0 text-3xl font-mono font-bold tracking-[0.3em] text-white">
              {pass.code}
            </p>
          </div>
          <Link
            href={passPath(pass.token)}
            className="mt-5 inline-block text-sm font-semibold text-[#0A6A90] hover:text-[#0A7BA7]"
          >
            Open my visitor pass
          </Link>
        </div>

        <p className="relative z-10 text-[#C9D3DF] text-[11px] font-semibold uppercase tracking-[0.14em] mt-6 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#F68220]" /> {BRAND_NAME} Pre-Registration
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0D2842] p-4 py-8 relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 240px 240px" }}
        aria-hidden="true"
      />

      <div className="max-w-md w-full rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] relative z-10 overflow-hidden">
        <div className="h-2.5 w-full bg-[#F68220]" />

        <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
          <div className="mx-auto w-12 h-12 bg-[#0D2842] text-[#F68220] rounded-xl flex items-center justify-center mb-3.5">
            <CalendarCheck2 className="w-6 h-6" />
          </div>
          <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
            VISITOR SCHEDULING
          </p>
          <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
            Pre-Register Your Visit
          </h1>
          <p className="m-0 text-sm text-[#4A5B70] mt-1.5">
            Complete your details ahead of time for express gate clearance.
          </p>
        </div>

        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div
                role="alert"
                className="bg-[#FFF4EB] text-[#B4500A] border border-[#F68220]/40 p-3.5 rounded-lg text-sm font-medium"
              >
                {error}
              </div>
            )}

            <div>
              <Label htmlFor="prereg-name" className="mb-1.5 block font-semibold text-[#0D2842]">
                Full Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                id="prereg-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="John Doe"
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              />
            </div>

            <div>
              <Label htmlFor="prereg-phone" className="mb-1.5 block font-semibold text-[#0D2842]">
                Phone Number <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                id="prereg-phone"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0712345678"
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              />
            </div>

            <div>
              <Label htmlFor="prereg-purpose" className="mb-1.5 block font-semibold text-[#0D2842]">
                Purpose of Visit
              </Label>
              <Input
                id="prereg-purpose"
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="Meeting, Delivery, etc."
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              />
            </div>

            <div>
              <Label htmlFor="prereg-date" className="mb-1.5 block font-semibold text-[#0D2842]">
                Visit Date <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                id="prereg-date"
                type="date"
                required
                value={form.visitDate}
                onChange={(e) => setForm({ ...form, visitDate: e.target.value })}
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white"
              />
            </div>

            <Button
              type="submit"
              className="w-full mt-2 h-12 text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin text-[#F68220]" /> Scheduling...
                </>
              ) : (
                "Pre-Register"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}