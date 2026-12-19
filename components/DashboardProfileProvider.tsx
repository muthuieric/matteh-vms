"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  useCompanyProfileState,
  type UseCompanyProfileResult,
} from "@/components/useCompanyProfile";

const DashboardProfileContext = createContext<UseCompanyProfileResult | null>(null);

export function DashboardProfileProvider({ children }: { children: ReactNode }) {
  const profile = useCompanyProfileState();

  return (
    <DashboardProfileContext.Provider value={profile}>
      {children}
    </DashboardProfileContext.Provider>
  );
}

export function useDashboardProfile(): UseCompanyProfileResult {
  const context = useContext(DashboardProfileContext);

  if (!context) {
    throw new Error("useDashboardProfile must be used within a DashboardProfileProvider.");
  }

  return context;
}