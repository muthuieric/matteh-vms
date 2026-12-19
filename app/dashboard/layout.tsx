import type { ReactNode } from "react";
import { DashboardProfileProvider } from "@/components/DashboardProfileProvider";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardProfileProvider>{children}</DashboardProfileProvider>;
}