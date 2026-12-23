import type { ReactNode } from "react";
import { AccountStateGate } from "@/components/AccountStateGate";
import { DashboardProfileProvider } from "@/components/DashboardProfileProvider";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardProfileProvider>
      <AccountStateGate>{children}</AccountStateGate>
    </DashboardProfileProvider>
  );
}
