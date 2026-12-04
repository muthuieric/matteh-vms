import { createClient } from "@supabase/supabase-js";
import { verifyVisitorPassToken } from "@/lib/visitor-pass";
import { decryptField } from "@/lib/crypto-fields";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, Clock, LogOut, AlertOctagon } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function VisitorPassPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const visitorId = verifyVisitorPassToken(token);

  if (!visitorId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <AlertOctagon className="w-12 h-12 text-red-500 mx-auto mb-2" />
            <CardTitle>Invalid Pass</CardTitle>
          </CardHeader>
          <CardContent className="text-center text-zinc-500">
            This visitor pass is invalid or has been tampered with.
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: visitor } = await supabaseAdmin
    .from("visitors")
    .select("*")
    .eq("id", visitorId)
    .single();

  if (!visitor) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader className="text-center">
            <AlertOctagon className="w-12 h-12 text-red-500 mx-auto mb-2" />
            <CardTitle>Pass Not Found</CardTitle>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const status = visitor.status;
  const statusConfig: Record<
    string,
    { label: string; color: string; icon: typeof Clock }
  > = {
    pending: { label: "Pending Approval", color: "amber", icon: Clock },
    pre_registered: { label: "Pre-Registered", color: "blue", icon: Clock },
    checked_in: { label: "Checked In", color: "green", icon: CheckCircle2 },
    checked_out: { label: "Checked Out", color: "zinc", icon: LogOut },
    auto_checked_out: { label: "Auto Checked Out", color: "zinc", icon: LogOut },
    denied: { label: "Entry Denied", color: "red", icon: AlertOctagon },
  };
  const cfg = statusConfig[status] || statusConfig.pending;
  const StatusIcon = cfg.icon;

  const phone = visitor.phone_encrypted
    ? decryptField(visitor.phone_encrypted)
    : visitor.phone;

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
      <Card className="max-w-md w-full shadow-lg">
        <CardHeader className="text-center pb-2">
          <div
            className={`mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-3 ${
              cfg.color === "green"
                ? "bg-green-100"
                : cfg.color === "red"
                ? "bg-red-100"
                : cfg.color === "amber"
                ? "bg-amber-100"
                : "bg-zinc-100"
            }`}
          >
            <StatusIcon
              className={`w-8 h-8 ${
                cfg.color === "green"
                  ? "text-green-600"
                  : cfg.color === "red"
                  ? "text-red-600"
                  : cfg.color === "amber"
                  ? "text-amber-600"
                  : "text-zinc-600"
              }`}
            />
          </div>
          <CardTitle className="text-xl">{cfg.label}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-4">
          <div className="bg-zinc-50 rounded-lg p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-zinc-500">Name</span>
              <span className="font-semibold text-zinc-900">
                {visitor.name}
              </span>
            </div>
            {phone && (
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Phone</span>
                <span className="font-medium text-zinc-700">{phone}</span>
              </div>
            )}
            {visitor.host_name && (
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Host</span>
                <span className="font-medium text-zinc-700">
                  {visitor.host_name}
                </span>
              </div>
            )}
            {visitor.purpose && (
              <div className="flex justify-between text-sm">
                <span className="text-zinc-500">Purpose</span>
                <span className="font-medium text-zinc-700">
                  {visitor.purpose}
                </span>
              </div>
            )}
            {visitor.pass_code && (
              <div className="flex justify-between text-sm border-t border-zinc-200 pt-2 mt-2">
                <span className="text-zinc-500">Pass Code</span>
                <span className="font-mono font-bold text-lg tracking-widest text-zinc-900">
                  {visitor.pass_code}
                </span>
              </div>
            )}
          </div>
          <p className="text-xs text-center text-zinc-400">
            Show this pass at reception for entry/exit.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}