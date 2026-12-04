"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Loader2, CheckCircle2, XCircle, RefreshCcw, ArrowRight } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";

function VerifyContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "failed">("loading");
  const [message, setMessage] = useState("Checking your PayHero payment status...");

  const verifyPayment = async () => {
    setStatus("loading");
    setMessage("Checking your PayHero payment status...");

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || "";

    // PayHero may append a reference to the return URL; if absent, we cannot verify automatically.
    const reference =
      searchParams.get("reference") ||
      searchParams.get("CheckoutRequestID") ||
      searchParams.get("checkout_request_id");

    if (!reference) {
      setStatus("failed");
      setMessage(
        "Complete the M-Pesa prompt on your phone, then return to the dashboard. Your account unlocks automatically once payment is confirmed."
      );
      return;
    }

    try {
      const res = await fetch(`/api/payhero/status?reference=${encodeURIComponent(reference)}&nocache=${Date.now()}`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();

      if (res.ok && data.success && data.status === "paid") {
        setStatus("success");
        setMessage("Payment verified! Your account has been securely unlocked.");
      } else if (res.ok && data.success) {
        setStatus("failed");
        setMessage(`Payment is still ${data.status || "pending"}. Complete the M-Pesa prompt and try again.`);
      } else {
        setStatus("failed");
        setMessage(`Verification failed: ${data.error || "Please contact support."}`);
      }
    } catch (error) {
      setStatus("failed");
      setMessage("A network error occurred while verifying the payment.");
    }
  };

  useEffect(() => {
    verifyPayment();
  }, [searchParams]);

  return (
    <Card className="max-w-md w-full bg-zinc-900 border-zinc-800 shadow-2xl text-center">
      <CardHeader>
        <div className="mx-auto mb-4 flex justify-center">
          {status === "loading" && <Loader2 className="w-16 h-16 text-amber-500 animate-spin" />}
          {status === "success" && <CheckCircle2 className="w-16 h-16 text-green-500" />}
          {status === "failed" && <XCircle className="w-16 h-16 text-red-500" />}
        </div>
        <CardTitle className="text-2xl font-bold text-white">
          {status === "loading" ? "Verifying Payment..." : status === "success" ? "Payment Successful" : "Verification Failed"}
        </CardTitle>
        <CardDescription className="text-zinc-400 mt-2 text-base">
          {message}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {status === "success" && (
          <div className="mt-6">
            <Button 
              onClick={() => window.location.href = "/dashboard/company-admin"} 
              className="bg-green-600 hover:bg-green-700 text-white w-full flex items-center justify-center gap-2"
            >
              Continue to Dashboard <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        )}
        {status === "failed" && (
          <div className="space-y-3 mt-6">
            <Button 
              onClick={verifyPayment} 
              className="bg-amber-600 hover:bg-amber-700 text-white w-full flex items-center justify-center gap-2"
            >
              <RefreshCcw className="w-4 h-4" /> Try Verifying Again
            </Button>
            <Button 
              variant="outline"
              onClick={() => window.location.href = "/dashboard/company-admin"} 
              className="bg-transparent border-zinc-700 text-white hover:bg-zinc-800 w-full"
            >
              Return to Dashboard
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function PaymentSuccessPage() {
  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
      <Suspense fallback={
        <Card className="max-w-md w-full bg-zinc-900 border-zinc-800 shadow-2xl p-8 text-center">
          <Loader2 className="w-12 h-12 animate-spin text-amber-500 mx-auto" />
        </Card>
      }>
        <VerifyContent />
      </Suspense>
    </div>
  );
}