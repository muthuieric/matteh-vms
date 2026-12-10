"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog, PromptDialog } from "@/components/ui/dialogs";
import { useToast } from "@/components/ui/toast";
import {
  Plus,
  X,
  Eye,
  Lock,
  Unlock,
  Ban,
  UserPlus,
  Building2,
  Loader2,
  Search,
  CalendarDays,
  Clock,
  LogIn,
  LogOut,
  CheckCircle,
  Mail,
  Phone,
  User,
  MapPin,
  EyeOff,
  Trash2,
} from "lucide-react";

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

export default function ManageCompaniesPage() {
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
  const [visitorStats, setVisitorStats] = useState({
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

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Client Companies"
        description="Manage organizations, subscription states, and admin accounts across the platform."
        actions={
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-[44px] items-center justify-center rounded-lg bg-[#102A47] hover:bg-[#0A7BA7] px-5 text-sm font-semibold text-white border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="mr-2 h-4 w-4 text-[#F68220]" /> New Company
          </button>
        }
      />

      <div className="mx-auto max-w-7xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 border-b border-[#DCE2EA] space-y-5">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                ORGANIZATIONS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">
                Registered Buildings / Companies
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                All organizations currently onboarded on the platform.
              </p>
            </div>

            <div className="relative w-full md:max-w-sm">
              <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
              <Input
                placeholder="Search by company or email..."
                className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>

          <div>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14 text-[#4A5B70] px-4">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
                <p className="m-0 text-sm font-medium">Loading companies...</p>
              </div>
            ) : companies.length === 0 ? (
              <div className="text-center py-16 text-[#4A5B70] px-4">
                <div className="bg-[#F8FAFC] border border-[#DCE2EA] w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Building2 className="w-8 h-8 text-[#0A6A90]" />
                </div>
                <p className="m-0 font-bold text-[#0D2842] text-lg">No companies found</p>
                <p className="m-0 text-sm mt-1 max-w-sm mx-auto">
                  Click &ldquo;New Company&rdquo; to onboard your first client.
                </p>
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="text-center py-14 text-[#4A5B70] px-4">
                <p className="m-0 font-bold text-[#0D2842]">No matching companies</p>
                <p className="m-0 text-sm mt-1">Try adjusting your search query.</p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
                      <TableRow>
                        <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Company Info
                        </TableHead>
                        <TableHead className="py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Contact Details
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Status
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Date Added
                        </TableHead>
                        <TableHead className="pr-6 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-[#DCE2EA]">
                      {filteredCompanies.map((company) => (
                        <TableRow
                          key={company.id}
                          className="hover:bg-[#F8FAFC] transition-colors align-top"
                        >
                          <TableCell className="pl-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              {company.logo_url ? (
                                <img
                                  src={company.logo_url}
                                  alt={`${company.name} logo`}
                                  className="w-9 h-9 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0">
                                  {company.name?.[0] || "M"}
                                </div>
                              )}
                              <div>
                                <div className="font-bold text-[#0D2842] flex items-center gap-2">
                                  <span className="truncate max-w-[200px]">{company.name}</span>
                                  {company.is_locked && (
                                    <span title="Account Locked">
                                      <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0" />
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#4A5B70] truncate max-w-[200px] flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3 h-3 text-[#0A6A90]" />{" "}
                                  {company.address || "No address provided"}
                                </div>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="py-4 whitespace-nowrap">
                            <div className="space-y-1">
                              <div className="text-xs font-semibold text-[#0D2842] flex items-center gap-1.5">
                                <User className="w-3.5 h-3.5 text-[#0A6A90]" />
                                {company.contact_name || "N/A"}
                              </div>
                              <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-[#0A6A90]" />
                                {company.contact_email || "N/A"}
                              </div>
                              <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
                                <Phone className="w-3.5 h-3.5 text-[#0A6A90]" />
                                {company.contact_phone || "N/A"}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold border ${getAccountStatusColor(
                                company.subscription_status,
                                company.isExpired,
                                company.hard_locked,
                                company.is_locked
                              )}`}
                            >
                              {getAccountStatusLabel(
                                company.subscription_status,
                                company.isExpired,
                                company.hard_locked,
                                company.is_locked
                              )}
                            </span>
                          </TableCell>

                          <TableCell className="py-4 text-sm text-[#26384D] whitespace-nowrap">
                            {new Date(company.created_at).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </TableCell>

                          <TableCell className="pr-6 py-4 text-right whitespace-nowrap">
                            <div className="flex flex-wrap justify-end items-center gap-2 max-w-[440px] ml-auto">
                              {company.subscription_status === "pending_approval" ? (
                                <button
                                  type="button"
                                  onClick={() => approveCompany(company.id)}
                                  className="inline-flex h-8 items-center rounded-lg bg-[#0A6A90] hover:bg-[#0A7BA7] px-3 text-xs font-semibold text-white transition-colors cursor-pointer"
                                >
                                  <CheckCircle className="h-3.5 w-3.5 mr-1 text-[#F68220]" /> Approve &amp; Start Trial
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openAdminModal(company.id)}
                                    className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] px-2.5 text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer"
                                  >
                                    <UserPlus className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> Add Admin
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => viewCompanyVisitors(company.id, company.name)}
                                    className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] px-2.5 text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> View Data
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => toggleCompanyLock(company.id, company.is_locked)}
                                    className={
                                      company.is_locked
                                        ? "inline-flex h-8 items-center rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] px-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                                        : "inline-flex h-8 items-center rounded-lg bg-[#FFF4EB] hover:bg-[#F68220]/15 border border-[#F68220]/35 px-2.5 text-xs font-semibold text-[#B4500A] transition-colors cursor-pointer"
                                    }
                                  >
                                    {company.is_locked ? (
                                      <>
                                        <Unlock className="h-3.5 w-3.5 mr-1 text-[#F68220]" /> Unlock
                                      </>
                                    ) : (
                                      <>
                                        <Lock className="h-3.5 w-3.5 mr-1" /> Lock
                                      </>
                                    )}
                                  </button>
                                  {company.is_locked && !company.hard_locked && (
                                    <button
                                      type="button"
                                      onClick={() => toggleHardLock(company.id, company.hard_locked)}
                                      className="inline-flex h-8 items-center rounded-lg bg-[#B4500A] hover:bg-[#994206] px-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                                    >
                                      <Ban className="h-3.5 w-3.5 mr-1" /> Hard Lock
                                    </button>
                                  )}
                                  {company.hard_locked && (
                                    <button
                                      type="button"
                                      onClick={() => toggleHardLock(company.id, company.hard_locked)}
                                      className="inline-flex h-8 items-center rounded-lg bg-[#FFF4EB] hover:bg-[#E8EEF4] border border-[#B4500A]/35 px-2.5 text-xs font-semibold text-[#B4500A] transition-colors cursor-pointer"
                                    >
                                      <Ban className="h-3.5 w-3.5 mr-1" /> Remove Hard Lock
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => deleteCompany(company.id, company.name)}
                                    className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#FFF4EB] border border-[#DCE2EA] hover:border-[#B4500A]/40 px-2.5 text-xs font-semibold text-[#4A5B70] hover:text-[#B4500A] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden divide-y divide-[#DCE2EA]">
                  {filteredCompanies.map((company) => (
                    <div
                      key={company.id}
                      className="p-4 space-y-4 hover:bg-[#F8FAFC] transition-colors"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="font-semibold text-[#0D2842] flex items-start gap-2.5 leading-tight">
                          {company.logo_url ? (
                            <img
                              src={company.logo_url}
                              alt={`${company.name} logo`}
                              className="w-6 h-6 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0 mt-0.5"
                            />
                          ) : (
                            <div className="w-6 h-6 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0 mt-0.5">
                              {company.name?.[0] || "M"}
                            </div>
                          )}
                          <div>
                            <span className="line-clamp-2 font-bold">{company.name}</span>
                            <span className="text-[11px] font-normal text-[#4A5B70] block mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#0A6A90]" />{" "}
                              {company.address || "No address"}
                            </span>
                          </div>
                          {company.is_locked && (
                            <span title="Account Locked">
                              <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0 mt-0.5" />
                            </span>
                          )}
                        </div>
                        <div>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${getAccountStatusColor(
                              company.subscription_status,
                              company.isExpired,
                              company.hard_locked,
                              company.is_locked
                            )}`}
                          >
                            {getAccountStatusLabel(
                              company.subscription_status,
                              company.isExpired,
                              company.hard_locked,
                              company.is_locked
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#DCE2EA] space-y-1.5">
                        <div className="text-xs font-semibold text-[#0D2842] flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-[#0A6A90]" />
                          {company.contact_name || "N/A"}
                        </div>
                        <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-[#0A6A90]" />
                          {company.contact_email || "N/A"}
                        </div>
                        <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-[#0A6A90]" />
                          {company.contact_phone || "N/A"}
                        </div>
                      </div>

                      <div className="flex items-center text-xs text-[#4A5B70] gap-1.5">
                        <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#0A6A90]" />
                        Applied:{" "}
                        {new Date(company.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-3 border-t border-[#DCE2EA]">
                        {company.subscription_status === "pending_approval" ? (
                          <button
                            type="button"
                            onClick={() => approveCompany(company.id)}
                            className="w-full h-9 rounded-lg bg-[#0A6A90] hover:bg-[#0A7BA7] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <CheckCircle className="h-4 w-4 mr-1.5 text-[#F68220]" /> Approve &amp; Start Trial
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openAdminModal(company.id)}
                              className="flex-1 min-w-[120px] h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] text-[#0D2842] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> Add Admin
                            </button>
                            <button
                              type="button"
                              onClick={() => viewCompanyVisitors(company.id, company.name)}
                              className="flex-1 min-w-[120px] h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] text-[#0D2842] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> View Data
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompanyLock(company.id, company.is_locked)}
                              className={
                                company.is_locked
                                  ? "w-full h-9 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                                  : "w-full h-9 rounded-lg bg-[#FFF4EB] hover:bg-[#F68220]/15 border border-[#F68220]/35 text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                              }
                            >
                              {company.is_locked ? (
                                <>
                                  <Unlock className="h-3.5 w-3.5 mr-1.5 text-[#F68220]" /> Unlock Account
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3.5 w-3.5 mr-1.5" /> Lock Account
                                </>
                              )}
                            </button>
                            {company.is_locked && !company.hard_locked && (
                              <button
                                type="button"
                                onClick={() => toggleHardLock(company.id, company.hard_locked)}
                                className="w-full h-9 rounded-lg bg-[#B4500A] hover:bg-[#994206] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Ban className="h-3.5 w-3.5 mr-1.5" /> Hard Lock
                              </button>
                            )}
                            {company.hard_locked && (
                              <button
                                type="button"
                                onClick={() => toggleHardLock(company.id, company.hard_locked)}
                                className="w-full h-9 rounded-lg bg-[#FFF4EB] hover:bg-[#E8EEF4] border border-[#B4500A]/35 text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Ban className="h-3.5 w-3.5 mr-1.5" /> Remove Hard Lock
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => deleteCompany(company.id, company.name)}
                              className="w-full h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#FFF4EB] border border-[#DCE2EA] text-[#4A5B70] hover:text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete Company
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Add Company Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative overflow-hidden">
            <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
              <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                SUPER ADMIN ONBOARDING
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-white">Onboard New Company</h2>
            </div>

            <div className="p-6">
              <form onSubmit={handleCreateCompany} className="space-y-4">
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Company / Building Name <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    placeholder="e.g. Skyline Towers"
                    value={newCompanyName}
                    onChange={(e) => setNewCompanyName(e.target.value)}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Initial Subscription Plan
                  </Label>
                  <select
                    value={planType}
                    onChange={(e) => setPlanType(e.target.value as "trial_1" | "trial_2" | "basic" | "none")}
                    className="w-full border border-[#C3CCD8] rounded-lg h-[46px] px-3 bg-[#F8FAFC] focus:bg-white text-sm text-[#0D2842] focus:border-[#0A6A90] outline-none transition-colors"
                  >
                    <option value="trial_1">1 Month Free Trial</option>
                    <option value="trial_2">2 Months Free Trial</option>
                    <option value="basic">Basic Plan (KES 1,500/month)</option>
                    <option value="none">No Trial (Starts Unpaid &amp; Locked)</option>
                  </select>
                </div>
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating...
                      </>
                    ) : (
                      "Create Workspace"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Create Company Admin Modal */}
      {showAdminModal && (
        <div className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative overflow-hidden">
            <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
              <button
                type="button"
                onClick={() => setShowAdminModal(false)}
                className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
              <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                ACCESS PROVISIONING
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-white">Create Company Admin</h2>
              <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
                Generate credentials for the Building Manager.
              </p>
            </div>

            <div className="p-6">
              <form onSubmit={handleCreateAdmin} className="space-y-4">
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Admin Full Name <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    placeholder="e.g. Jane Doe"
                    value={adminForm.fullName}
                    onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Email Address <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    type="email"
                    placeholder="manager@building.com"
                    value={adminForm.email}
                    onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Initial Password <span className="text-[#B4500A]">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      required
                      type={showAdminPassword ? "text" : "password"}
                      placeholder="Min 6 characters"
                      minLength={6}
                      value={adminForm.password}
                      onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                      className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPassword(!showAdminPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                      aria-label={showAdminPassword ? "Hide password" : "Show password"}
                    >
                      {showAdminPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isCreatingAdmin}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isCreatingAdmin ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating...
                      </>
                    ) : (
                      "Create Admin Account"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Visitor Analytics Snapshot Modal */}
      {showVisitorsModal && (
        <div className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative overflow-hidden">
            <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
              <button
                type="button"
                onClick={() => setShowVisitorsModal(false)}
                className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
              <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                VISITOR SNAPSHOT
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-white truncate pr-8">
                {viewingCompanyName}
              </h2>
              <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
                Real-time visitor activity across this workspace.
              </p>
            </div>

            <div className="p-6 bg-[#F5F7FA]">
              {loadingVisitors ? (
                <div className="flex flex-col items-center justify-center py-8">
                  <Loader2 className="w-8 h-8 animate-spin text-[#0A6A90] mb-3" />
                  <p className="m-0 text-sm text-[#4A5B70] font-medium">Aggregating data...</p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="bg-[#FFFFFF] p-6 rounded-[12px] border border-[#DCE2EA] text-center">
                    <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em] mb-1">
                      Total Lifetime Visitors
                    </p>
                    <div className="text-5xl font-bold font-mono text-[#0A6A90] tracking-tight">
                      {visitorStats.total.toLocaleString()}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#F68220]">
                      <div className="w-8 h-8 bg-[#FFF4EB] text-[#B4500A] rounded-full flex items-center justify-center mb-2">
                        <Clock className="w-4 h-4 text-[#F68220]" />
                      </div>
                      <div className="text-xl font-bold font-mono text-[#0D2842]">
                        {visitorStats.pending}
                      </div>
                      <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                        Pending
                      </p>
                    </div>

                    <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#0A6A90]">
                      <div className="w-8 h-8 bg-[#E6F4F9] text-[#0A6A90] rounded-full flex items-center justify-center mb-2">
                        <LogIn className="w-4 h-4" />
                      </div>
                      <div className="text-xl font-bold font-mono text-[#0D2842]">
                        {visitorStats.inside}
                      </div>
                      <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                        Inside
                      </p>
                    </div>

                    <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#0D2842]">
                      <div className="w-8 h-8 bg-[#E8EEF4] text-[#0D2842] rounded-full flex items-center justify-center mb-2">
                        <LogOut className="w-4 h-4" />
                      </div>
                      <div className="text-xl font-bold font-mono text-[#0D2842]">
                        {visitorStats.departed}
                      </div>
                      <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                        Departed
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={showConfirmDialog}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
        onConfirm={() => {
          if (confirmAction) {
            void confirmAction();
          }
          setConfirmAction(null);
        }}
        onClose={() => {
          setShowConfirmDialog(false);
          setConfirmAction(null);
        }}
      />
      <PromptDialog
        isOpen={showPromptDialog}
        title={promptTitle}
        label={promptLabel}
        placeholder={promptPlaceholder}
        onConfirm={(value) => {
          if (promptAction) {
            void promptAction(value);
          }
          setPromptAction(null);
        }}
        onClose={() => {
          setShowPromptDialog(false);
          setPromptAction(null);
        }}
      />
    </div>
  );
}