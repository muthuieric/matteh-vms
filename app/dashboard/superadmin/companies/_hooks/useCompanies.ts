"use client";

import { useCallback, useRef, useState } from "react";
import { useCompanyActivity } from "@/hooks/useCompanyActivity";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";

type Company = {
  id: string;
  name: string;
  logo_url?: string | null;
  address?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  created_at: string;
  subscription_status: string;
  plan_tier?: string;
  is_locked: boolean;
  hard_locked: boolean;
  current_balance?: number;
  amount_paid?: number;
  subscription_ends_at?: string | null;
  isExpired: boolean;
  account_status?: string;
};

type VisitorStats = {
  total: number;
  inside: number;
  departed: number;
  pending: number;
};

function withAccountStatus(company: Omit<Company, "isExpired">): Company {
  const isExpired = company.subscription_ends_at
    ? new Date(company.subscription_ends_at) < new Date()
    : false;
  let accountStatus = company.subscription_status || "unpaid";
  if (company.hard_locked) accountStatus = "hardlocked";
  else if (company.is_locked) accountStatus = "softlocked";
  else if (isExpired && company.subscription_status !== "trial") accountStatus = "expired";

  return {
    ...company,
    subscription_status: company.subscription_status || "unpaid",
    is_locked: Boolean(company.is_locked),
    hard_locked: Boolean(company.hard_locked),
    current_balance: Number(company.current_balance || 0),
    amount_paid: Number(company.amount_paid || 0),
    account_status: accountStatus,
    isExpired,
  };
}

export function useCompanies() {
  const { toast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const companiesRef = useRef<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [planType, setPlanType] = useState<"trial_1" | "trial_2" | "basic" | "none">("trial_1");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showVisitorsModal, setShowVisitorsModal] = useState(false);
  const [visitorStats, setVisitorStats] = useState<VisitorStats>({
    total: 0,
    inside: 0,
    departed: 0,
    pending: 0,
  });
  const [loadingVisitors, setLoadingVisitors] = useState(false);
  const [viewingCompanyName, setViewingCompanyName] = useState("");

  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showPromptDialog, setShowPromptDialog] = useState(false);
  const [confirmTitle, setConfirmTitle] = useState("");
  const [confirmDescription, setConfirmDescription] = useState("");
  const [confirmAction, setConfirmAction] = useState<(() => Promise<void> | void) | null>(null);
  const [promptTitle, setPromptTitle] = useState("");
  const [promptLabel, setPromptLabel] = useState("");
  const [promptPlaceholder, setPromptPlaceholder] = useState("");
  const [promptAction, setPromptAction] = useState<((value: string) => Promise<void> | void) | null>(null);

  const fetchCompanies = useCallback(async () => {
    try {
      const response = await authedFetch("/api/superadmin/companies");
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Companies could not be loaded.");

      const loaded = (result.companies as Omit<Company, "isExpired">[]).map(withAccountStatus);
      companiesRef.current = loaded;
      setCompanies(loaded);
    } catch (err) {
      toast({
        type: "error",
        title: "Load failed",
        description: err instanceof Error ? err.message : "Please refresh and try again.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useCompanyActivity(fetchCompanies);

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await authedFetch("/api/superadmin/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCompanyName, plan: planType }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "The company could not be created.");

      setNewCompanyName("");
      setPlanType("trial_1");
      setShowAddModal(false);
      await fetchCompanies();
      toast({
        type: "success",
        title: "Company created",
        description: "The new company workspace has been onboarded.",
      });
    } catch (err) {
      toast({
        type: "error",
        title: "Create failed",
        description: err instanceof Error ? err.message : "The company could not be created.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const viewCompanyVisitors = async (companyId: string, companyName: string) => {
    setViewingCompanyName(companyName);
    setShowVisitorsModal(true);
    setLoadingVisitors(true);

    try {
      const response = await authedFetch(`/api/superadmin/companies/${companyId}/visitor-stats`);
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Visitor stats could not be loaded.");
      setVisitorStats(result);
    } catch (err) {
      toast({
        type: "error",
        title: "Visitor stats unavailable",
        description: err instanceof Error ? err.message : "Please try again.",
      });
      setVisitorStats({ total: 0, inside: 0, departed: 0, pending: 0 });
    } finally {
      setLoadingVisitors(false);
    }
  };

  const toggleCompanyLock = (companyId: string, currentLockStatus: boolean) => {
    const nextLocked = !currentLockStatus;
    const actionLabel = nextLocked ? "Lock" : "Unlock";

    setConfirmTitle(`${actionLabel} Company`);
    setConfirmDescription(
      `Are you sure you want to ${actionLabel.toLowerCase()} this company's account?`
    );
    setConfirmAction(() => async () => {
      const latest = companiesRef.current.find((c) => c.id === companyId);
      const targetLocked = latest ? !latest.is_locked : nextLocked;

      try {
        const response = await authedFetch(`/api/superadmin/companies/${companyId}/lock`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_locked: targetLocked }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.error) {
          throw new Error(data.error || "Failed to update lock status.");
        }

        await fetchCompanies();
        toast({
          type: "success",
          title: "Lock updated",
          description: `Company ${targetLocked ? "locked" : "unlocked"}.`,
        });
      } catch (err) {
        toast({
          type: "error",
          title: "Update failed",
          description: err instanceof Error ? err.message : "Failed to update lock status.",
        });
      }
    });
    setShowConfirmDialog(true);
  };

  const toggleHardLock = (companyId: string, currentHardLock: boolean) => {
    const nextHardLock = !currentHardLock;
    const actionLabel = nextHardLock ? "Hard Lock" : "Remove Hard Lock";

    setConfirmTitle(`${actionLabel} Company`);
    setConfirmDescription(
      `Are you sure you want to ${actionLabel.toLowerCase()} this company's account? This will completely block all access.`
    );
    setConfirmAction(() => async () => {
      const latest = companiesRef.current.find((c) => c.id === companyId);
      const targetHardLock = latest ? !latest.hard_locked : nextHardLock;

      try {
        const response = await authedFetch(`/api/superadmin/companies/${companyId}/lock`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ hard_locked: targetHardLock, is_locked: true }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.error) {
          throw new Error(data.error || "Failed to update hard lock status.");
        }

        await fetchCompanies();
        toast({
          type: "success",
          title: "Lock updated",
          description: `Hard lock ${targetHardLock ? "applied" : "removed"}.`,
        });
      } catch (err) {
        toast({
          type: "error",
          title: "Update failed",
          description: err instanceof Error ? err.message : "Failed to update hard lock status.",
        });
      }
    });
    setShowConfirmDialog(true);
  };

  const approveCompany = (companyId: string) => {
    setConfirmTitle("Approve Company");
    setConfirmDescription(
      "Are you sure you want to approve this company and start their 1-month free trial?"
    );
    setConfirmAction(() => async () => {
      try {
        const response = await authedFetch("/api/companies/approve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId }),
        });

        const data = await response.json();

        if (!response.ok || data.error) {
          toast({
            type: "error",
            title: "Approval failed",
            description: data.error || "Approval failed.",
          });
          return;
        }

        await fetchCompanies();
        toast({
          type: "success",
          title: "Company approved",
          description: "Company approved and notification email sent!",
        });
      } catch (error) {
        toast({
          type: "error",
          title: "Connection failed",
          description:
            error instanceof Error ? error.message : "Failed to connect to approval service.",
        });
      }
    });
    setShowConfirmDialog(true);
  };

  const deleteCompany = (companyId: string, companyName: string) => {
    setPromptTitle("Confirm Archive (Soft Delete)");
    setPromptLabel("Type the company name to archive this company:");
    setPromptPlaceholder(companyName);
    setPromptAction(() => async (value: string) => {
      if (value !== companyName) {
        toast({
          type: "error",
          title: "Confirmation failed",
          description: "The company name did not match. Archive cancelled.",
        });
        return;
      }

      try {
        const response = await authedFetch(`/api/companies/${companyId}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok || data.error) {
          toast({
            type: "error",
            title: "Archive failed",
            description: data.error || "Could not archive company.",
          });
          return;
        }

        await fetchCompanies();
        toast({
          type: "success",
          title: "Company archived",
          description:
            data.message ||
            `${companyName} has been soft-deleted and hidden from active lists.`,
        });
      } catch (error) {
        toast({
          type: "error",
          title: "Connection failed",
          description:
            error instanceof Error ? error.message : "Failed to connect to archive service.",
        });
      }
    });
    setShowPromptDialog(true);
  };

  const getAccountStatusColor = (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => {
    if (hardLocked) return "bg-[#FFF4EB] text-[#B4500A] border-[#B4500A]/35";
    if (isLocked) return "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35";
    if (isExpired && status !== "trial") return "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35";
    if (status === "paid") return "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30";
    if (status === "trial") return "bg-[#E8EEF4] text-[#0D2842] border-[#C3CCD8]";
    return "bg-[#FFF4EB] text-[#B4500A] border-[#B4500A]/30";
  };

  const getAccountStatusLabel = (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => {
    if (hardLocked) return "HARDLOCKED";
    if (isLocked) return "SOFTLOCKED";
    if (isExpired && status !== "trial") return "EXPIRED";
    if (status === "paid") return "PAID";
    if (status === "trial") return "TRIAL";
    return status.toUpperCase();
  };

  return {
    companies,
    loading,
    searchTerm,
    setSearchTerm,
    showAddModal,
    setShowAddModal,
    newCompanyName,
    setNewCompanyName,
    planType,
    setPlanType,
    isSubmitting,
    showVisitorsModal,
    setShowVisitorsModal,
    visitorStats,
    loadingVisitors,
    viewingCompanyName,
    showConfirmDialog,
    setShowConfirmDialog,
    showPromptDialog,
    setShowPromptDialog,
    confirmTitle,
    confirmDescription,
    confirmAction,
    setConfirmAction,
    promptTitle,
    promptLabel,
    promptPlaceholder,
    promptAction,
    setPromptAction,
    fetchCompanies,
    handleCreateCompany,
    viewCompanyVisitors,
    toggleCompanyLock,
    toggleHardLock,
    approveCompany,
    deleteCompany,
    getAccountStatusColor,
    getAccountStatusLabel,
  };
}