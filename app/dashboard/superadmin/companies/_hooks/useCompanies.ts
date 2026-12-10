"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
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

export function useCompanies() {
  const { toast } = useToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const [showAddModal, setShowAddModal] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  const [planType, setPlanType] = useState<"trial_1" | "trial_2" | "basic" | "none">("trial_1");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showAdminModal, setShowAdminModal] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [adminForm, setAdminForm] = useState({ fullName: "", email: "", password: "" });
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);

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

  useEffect(() => {
    fetchCompanies();
  }, []);

  const fetchCompanies = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("companies")
      .select("*")
      .order("created_at", { ascending: false });

    const formattedCompanies = (data || []).map((c: Company) => {
      const isExpired = c.subscription_ends_at
        ? new Date(c.subscription_ends_at) < new Date()
        : false;
      let accountStatus = c.subscription_status || "unpaid";
      if (c.hard_locked) accountStatus = "hardlocked";
      else if (c.is_locked) accountStatus = "softlocked";
      else if (isExpired && c.subscription_status !== "trial") accountStatus = "expired";

      return {
        ...c,
        subscription_status: c.subscription_status || "unpaid",
        plan_tier: c.plan_tier || undefined,
        is_locked: c.is_locked || false,
        hard_locked: c.hard_locked || false,
        current_balance: c.current_balance || 0,
        amount_paid: c.amount_paid || 0,
        subscription_ends_at: c.subscription_ends_at || null,
        account_status: accountStatus,
        isExpired,
      };
    });

    setCompanies(formattedCompanies);
    setLoading(false);
  };

  const handleCreateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    let status = "unpaid";
    let endsAt: string | null = null;
    let startLocked = true;
    let amountPaid = 0;

    if (planType === "trial_1" || planType === "trial_2") {
      status = "trial";
      startLocked = false;
      const expiryDate = new Date();
      const monthsToAdd = planType === "trial_1" ? 1 : 2;
      expiryDate.setMonth(expiryDate.getMonth() + monthsToAdd);
      endsAt = expiryDate.toISOString();
    } else if (planType === "basic") {
      status = "paid";
      startLocked = false;
      const expiryDate = new Date();
      expiryDate.setMonth(expiryDate.getMonth() + 1);
      endsAt = expiryDate.toISOString();
      amountPaid = 1500;
    }

    const { error } = await supabase.from("companies").insert([
      {
        name: newCompanyName,
        subscription_status: status,
        subscription_ends_at: endsAt,
        is_locked: startLocked,
        hard_locked: status === "unpaid",
        plan_tier: planType === "basic" ? "basic" : undefined,
        amount_paid: amountPaid,
      },
    ]);

    if (error) {
      console.error("Database Insert Error:", error);
      toast({ type: "error", title: "Create failed", description: `Failed to create company: ${error.message}` });
    } else {
      setNewCompanyName("");
      setPlanType("trial_1");
      setShowAddModal(false);
      fetchCompanies();
      toast({ type: "success", title: "Company created", description: "The new company workspace has been onboarded." });
    }
    setIsSubmitting(false);
  };

  const openAdminModal = (companyId: string) => {
    setSelectedCompanyId(companyId);
    setAdminForm({ fullName: "", email: "", password: "" });
    setShowAdminPassword(false);
    setShowAdminModal(true);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingAdmin(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch("/api/admins", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({ ...adminForm, companyId: selectedCompanyId }),
      });

      const contentType = response.headers.get("content-type");
      if (contentType && contentType.indexOf("application/json") !== -1) {
        const result = await response.json();

        if (result.error) {
          toast({ type: "error", title: "Create failed", description: result.error });
        } else {
          toast({ type: "success", title: "Admin created", description: "Admin account created successfully! They can now log in." });
          setShowAdminModal(false);
        }
      } else {
        toast({ type: "error", title: "Server Error", description: `Unexpected response (${response.status})` });
      }
    } catch (error) {
      toast({ type: "error", title: "Connection failed", description: error instanceof Error ? error.message : "Network/Connection failed." });
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const viewCompanyVisitors = async (companyId: string, companyName: string) => {
    setViewingCompanyName(companyName);
    setShowVisitorsModal(true);
    setLoadingVisitors(true);

    const { data, error } = await supabase
      .from("visitors")
      .select("status")
      .eq("company_id", companyId);

    if (error) {
      console.error("Error fetching stats:", error);
      setVisitorStats({ total: 0, inside: 0, departed: 0, pending: 0 });
    } else {
      setVisitorStats({
        total: data.length,
        inside: data.filter((v) => v.status === "checked_in").length,
        departed: data.filter((v) => v.status === "checked_out").length,
        pending: data.filter((v) => v.status === "pending").length,
      });
    }
    setLoadingVisitors(false);
  };

  const toggleCompanyLock = async (companyId: string, currentLockStatus: boolean) => {
    const action = currentLockStatus ? "Unlock" : "Lock";
    setConfirmTitle(`${action} Company`);
    setConfirmDescription(`Are you sure you want to ${action.toLowerCase()} this company's account?`);
    setConfirmAction(async () => {
      const { error } = await supabase
        .from("companies")
        .update({ is_locked: !currentLockStatus })
        .eq("id", companyId);

      if (error) {
        toast({ type: "error", title: "Update failed", description: `Failed to update lock status: ${error.message}` });
      } else {
        toast({ type: "success", title: "Lock updated", description: `Company ${action.toLowerCase()}ed.` });
        fetchCompanies();
      }
    });
    setShowConfirmDialog(true);
  };

  const toggleHardLock = async (companyId: string, currentHardLock: boolean) => {
    const action = currentHardLock ? "Remove Hard Lock" : "Hard Lock";
    setConfirmTitle(`${action} Company`);
    setConfirmDescription(
      `Are you sure you want to ${action.toLowerCase()} this company's account? This will completely block all access.`
    );
    setConfirmAction(async () => {
      const { error } = await supabase
        .from("companies")
        .update({ hard_locked: !currentHardLock, is_locked: true })
        .eq("id", companyId);

      if (error) {
        toast({ type: "error", title: "Update failed", description: `Failed to update hard lock status: ${error.message}` });
      } else {
        toast({ type: "success", title: "Lock updated", description: `Hard lock ${currentHardLock ? "removed" : "applied"}.` });
        fetchCompanies();
      }
    });
    setShowConfirmDialog(true);
  };

  const approveCompany = async (companyId: string) => {
    setConfirmTitle("Approve Company");
    setConfirmDescription(
      "Are you sure you want to approve this company and start their 1-month free trial?"
    );
    setConfirmAction(async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const response = await fetch("/api/companies/approve", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
          },
          body: JSON.stringify({ companyId }),
        });

        const data = await response.json();

        if (data.error) {
          toast({ type: "error", title: "Approval failed", description: data.error });
        } else {
          toast({ type: "success", title: "Company approved", description: "Company approved and notification email sent!" });
          fetchCompanies();
        }
      } catch (error) {
        console.error("Network Error:", error);
        toast({ type: "error", title: "Connection failed", description: "Failed to connect to approval service." });
      }
    });
    setShowConfirmDialog(true);
  };

  const deleteCompany = async (companyId: string, companyName: string) => {
    setPromptTitle("Confirm Deletion");
    setPromptLabel("Type the company name to confirm deletion:");
    setPromptPlaceholder(companyName);
    setPromptAction(async (value: string) => {
      if (value !== companyName) {
        toast({ type: "error", title: "Confirmation failed", description: "The company name did not match. Deletion cancelled." });
        return;
      }

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const response = await fetch(`/api/companies/${companyId}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
          },
        });

        const data = await response.json();

        if (data.error) {
          toast({ type: "error", title: "Delete failed", description: data.error });
        } else {
          toast({ type: "success", title: "Company deleted", description: data.message || "Company deleted successfully" });
          fetchCompanies();
        }
      } catch (error) {
        console.error("Network Error:", error);
        toast({ type: "error", title: "Connection failed", description: "Failed to connect to delete service." });
      }
    });
    setShowPromptDialog(true);
  };

  const filteredCompanies = companies.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.contact_email && c.contact_email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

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
    filteredCompanies,
    showAddModal,
    setShowAddModal,
    newCompanyName,
    setNewCompanyName,
    planType,
    setPlanType,
    isSubmitting,
    showAdminModal,
    setShowAdminModal,
    selectedCompanyId,
    adminForm,
    setAdminForm,
    isCreatingAdmin,
    showAdminPassword,
    setShowAdminPassword,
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
    setConfirmTitle,
    confirmDescription,
    setConfirmDescription,
    confirmAction,
    setConfirmAction,
    promptTitle,
    setPromptTitle,
    promptLabel,
    setPromptLabel,
    promptPlaceholder,
    setPromptPlaceholder,
    promptAction,
    setPromptAction,
    fetchCompanies,
    handleCreateCompany,
    openAdminModal,
    handleCreateAdmin,
    viewCompanyVisitors,
    toggleCompanyLock,
    toggleHardLock,
    approveCompany,
    deleteCompany,
    getAccountStatusColor,
    getAccountStatusLabel,
  };
}
