"use client";

import { useCallback, useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Search,
  Pencil,
  Trash2,
  X,
  Loader2,
  Building2,
  Users,
  Plus,
} from "lucide-react";

type Department = { id: string; name: string };
type Host = { id: string; name: string; phone: string; email: string; department_id: string };

export default function DepartmentsPage() {
  const { toast } = useToast();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Confirm Dialog State
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  // Search State
  const [searchQuery, setSearchQuery] = useState("");

  // Create Form States
  const [newDeptName, setNewDeptName] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [newHost, setNewHost] = useState({ name: "", phone: "", email: "" });

  // Edit Department States
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editingDeptName, setEditingDeptName] = useState("");
  const [isUpdatingDept, setIsUpdatingDept] = useState(false);

  // Edit Host States
  const [editingHostId, setEditingHostId] = useState<string | null>(null);
  const [editingHostData, setEditingHostData] = useState({ name: "", phone: "", email: "" });
  const [isUpdatingHost, setIsUpdatingHost] = useState(false);

  const loadDepartmentsAndHosts = useCallback(async (compId: string) => {
    try {
      const [deptsRes, hostsRes] = await Promise.all([
        authedFetch(`/api/departments?company_id=${compId}`, {}, { cacheTtlMs: 30000 }),
        authedFetch(`/api/hosts?company_id=${compId}`, {}, { cacheTtlMs: 30000 }),
      ]);
      if (deptsRes.ok) {
        const deptsJson = await deptsRes.json();
        if (deptsJson.data) setDepartments(deptsJson.data);
      }
      if (hostsRes.ok) {
        const hostsJson = await hostsRes.json();
        if (hostsJson.data) setHosts(hostsJson.data);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load departments and hosts.");
    }
  }, []);

  const fetchCompanyData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();
      if (sessionError || !session) {
        setIsLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", session.user.id)
        .single();

      if (profileError) {
        setErrorMsg(`Error fetching profile: ${profileError.message}`);
        toast({ type: "error", title: "Profile error", description: profileError.message });
        setIsLoading(false);
        return;
      }

      if (profile?.company_id) {
        setCompanyId(profile.company_id);
        await loadDepartmentsAndHosts(profile.company_id);
      } else {
        setErrorMsg("Your profile does not have an assigned building.");
        toast({
          type: "error",
          title: "Missing company",
          description: "Your profile does not have an assigned company.",
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load workspace.");
    } finally {
      setIsLoading(false);
    }
  }, [loadDepartmentsAndHosts, toast]);

  useEffect(() => {
    void fetchCompanyData();
  }, [fetchCompanyData]);

  // --- DEPARTMENT CRUD ---
  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !newDeptName.trim()) return;

    try {
      const response = await authedFetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_id: companyId, name: newDeptName }),
      });

      const result = await response.json();
      if (!response.ok) {
        toast({ type: "error", title: "Save failed", description: result.error || "Could not create department." });
        return;
      }

      if (result.data) {
        setDepartments([...departments, result.data]);
        setNewDeptName("");
        toast({ type: "success", title: "Department created", description: `${result.data.name} added.` });
      }
    } catch {
      toast({ type: "error", title: "Save failed", description: "An unexpected error occurred while saving." });
    }
  };

  const handleUpdateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptId || !editingDeptName.trim()) return;

    setIsUpdatingDept(true);
    try {
      const response = await authedFetch("/api/departments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingDeptId, name: editingDeptName }),
      });

      const result = await response.json();
      if (!response.ok) {
        toast({ type: "error", title: "Update failed", description: result.error || "Failed to update department." });
        return;
      }

      setDepartments(
        departments.map((d) => (d.id === editingDeptId ? { ...d, name: editingDeptName } : d))
      );
      setEditingDeptId(null);
      toast({ type: "success", title: "Department updated", description: "Changes saved." });
    } catch {
      toast({ type: "error", title: "Update failed", description: "An error occurred while updating the department." });
    } finally {
      setIsUpdatingDept(false);
    }
  };

  const handleDeleteDepartment = (id: string, name: string) => {
    setConfirmState({
      title: "Delete Department",
      description: `Are you sure you want to delete the "${name}" department? Any hosts inside this department will also be removed.`,
      onConfirm: async () => {
        try {
          const response = await authedFetch(`/api/departments?id=${id}`, { method: "DELETE" });
          const result = await response.json();

          if (!response.ok) {
            toast({ type: "error", title: "Delete failed", description: result.error || "Failed to delete department." });
            return;
          }

          setDepartments((prev) => prev.filter((d) => d.id !== id));
          setHosts((prev) => prev.filter((h) => h.department_id !== id));
          toast({ type: "success", title: "Department deleted", description: `"${name}" removed.` });
        } catch {
          toast({ type: "error", title: "Delete failed", description: "An error occurred while deleting." });
        }
      },
    });
  };

  // --- HOST CRUD ---
  const handleAddHost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !selectedDeptId || !newHost.name) return;

    try {
      const response = await authedFetch("/api/hosts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          department_id: selectedDeptId,
          name: newHost.name,
          phone: newHost.phone,
          email: newHost.email,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        toast({ type: "error", title: "Save failed", description: result.error || "Failed to save host." });
        return;
      }

      if (result.data) {
        setHosts([...hosts, result.data]);
        setNewHost({ name: "", phone: "", email: "" });
        setSelectedDeptId(null);
        toast({ type: "success", title: "Host added", description: `${result.data.name} saved.` });
      }
    } catch {
      toast({ type: "error", title: "Save failed", description: "An unexpected error occurred while saving." });
    }
  };

  const handleUpdateHost = async (hostId: string) => {
    if (!editingHostData.name.trim()) {
      toast({ type: "error", title: "Validation error", description: "Host name is required." });
      return;
    }

    setIsUpdatingHost(true);
    try {
      const response = await authedFetch("/api/hosts", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: hostId,
          name: editingHostData.name,
          phone: editingHostData.phone,
          email: editingHostData.email,
        }),
      });

      const result = await response.json();
      if (!response.ok) {
        toast({ type: "error", title: "Update failed", description: result.error || "Failed to update host." });
        return;
      }

      setHosts(hosts.map((h) => (h.id === hostId ? { ...h, ...editingHostData } : h)));
      setEditingHostId(null);
      toast({ type: "success", title: "Host updated", description: "Changes saved." });
    } catch {
      toast({ type: "error", title: "Update failed", description: "An error occurred while updating the host." });
    } finally {
      setIsUpdatingHost(false);
    }
  };

  const handleDeleteHost = (id: string, name: string) => {
    setConfirmState({
      title: "Delete Host",
      description: `Are you sure you want to delete the host "${name}"?`,
      onConfirm: async () => {
        try {
          const response = await authedFetch(`/api/hosts?id=${id}`, { method: "DELETE" });
          const result = await response.json();

          if (!response.ok) {
            toast({ type: "error", title: "Delete failed", description: result.error || "Failed to delete host." });
            return;
          }

          setHosts((prev) => prev.filter((h) => h.id !== id));
          toast({ type: "success", title: "Host deleted", description: `"${name}" removed.` });
        } catch {
          toast({ type: "error", title: "Delete failed", description: "An error occurred while deleting." });
        }
      },
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] p-8 flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 text-sm font-medium text-[#4A5B70]">
          <Loader2 className="w-4 h-4 animate-spin text-[#0A6A90]" />
          Loading your workspace...
        </div>
      </div>
    );
  }

  // Smart Filter Logic
  const filteredDepartments = departments
    .map((dept) => {
      const matchesDept = dept.name.toLowerCase().includes(searchQuery.toLowerCase());
      const matchingHosts = hosts.filter(
        (h) =>
          h.department_id === dept.id &&
          (h.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (h.phone && h.phone.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (h.email && h.email.toLowerCase().includes(searchQuery.toLowerCase())))
      );

      const hostsToDisplay = matchesDept
        ? hosts.filter((h) => h.department_id === dept.id)
        : matchingHosts;

      return {
        ...dept,
        hostsToDisplay,
        isVisible: matchesDept || matchingHosts.length > 0,
      };
    })
    .filter((d) => d.isVisible);

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-20 overflow-x-hidden">
      {/* Top Navy Header Band matching RegisterPage, GuardDashboard, BillingPage & BlacklistPage */}
      <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
          style={{ borderWidth: "0 0 120px 120px" }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 sm:px-8 py-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="w-8 h-[3px] bg-[#F68220]" />
                <span className="text-xs tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Host Directory
                </span>
              </div>
              <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-white">
                Departments &amp; Hosts
              </h1>
              <p className="m-0 text-sm text-[#C9D3DF]">
                Organize building departments and staff contacts so visitors can select their host quickly.
              </p>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="rounded-lg bg-[#102A47] border border-[#0A7BA7]/35 px-3.5 py-2 text-xs font-semibold text-[#C9D3DF]">
                <span className="text-white font-bold">{departments.length}</span> Depts &middot;{" "}
                <span className="text-[#F68220] font-bold">{hosts.length}</span> Hosts
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 sm:px-8 py-8 space-y-8">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F68220]/40 bg-[#FFF4EB] px-5 py-4 text-sm font-medium text-[#B4500A]"
          >
            {errorMsg}
          </div>
        )}
        {/* ADD NEW DEPARTMENT CARD */}
        <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden">
          <div className="p-6 sm:p-7 border-b border-[#DCE2EA]">
            <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
              ORGANISATION STRUCTURE
            </p>
            <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0A6A90]" /> Add New Department
            </h2>
          </div>

          <div className="p-6 sm:p-7">
            <form
              onSubmit={handleAddDepartment}
              className="flex flex-col sm:flex-row gap-4 sm:items-end"
            >
              <div className="grid w-full max-w-sm gap-2">
                <Label htmlFor="deptName" className="text-[14px] font-medium text-[#0D2842]">
                  Department Name <span className="text-[#B4500A]">*</span>
                </Label>
                <Input
                  id="deptName"
                  placeholder="e.g. Human Resources"
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  required
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center h-[46px] px-6 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border-b-4 border-b-[#F68220] transition-colors cursor-pointer shrink-0"
              >
                Create
              </button>
            </form>
          </div>
        </div>

        {/* SEARCH FILTER */}
        {departments.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#4A5B70]" />
            <Input
              placeholder="Search by department, host name, phone, or email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-[48px] pl-10 rounded-lg bg-[#FFFFFF] text-sm text-[#0D2842] border-[#DCE2EA] focus:border-[#0A6A90]"
            />
          </div>
        )}

        {/* DEPARTMENTS LIST */}
        <div className="space-y-6">
          {departments.length === 0 && (
            <div className="text-center py-12 text-[#4A5B70] bg-[#FFFFFF] rounded-[12px] border border-dashed border-[#C3CCD8] px-4">
              <div className="w-12 h-12 rounded-xl bg-[#E8EEF4] border border-[#DCE2EA] flex items-center justify-center mx-auto mb-3 text-[#0A6A90]">
                <Users className="w-6 h-6" />
              </div>
              <p className="m-0 font-bold text-[#0D2842]">No departments created yet.</p>
              <p className="m-0 text-sm mt-1">Create one above to start assigning hosts.</p>
            </div>
          )}

          {filteredDepartments.map((dept) => (
            <div
              key={dept.id}
              className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden"
            >
              {/* DEPARTMENT HEADER WITH EDIT/DELETE */}
              <div className="bg-[#F8FAFC] border-b border-[#DCE2EA] py-3.5 px-4 sm:px-6">
                {editingDeptId === dept.id ? (
                  <form
                    onSubmit={handleUpdateDepartment}
                    className="flex flex-1 gap-2 items-center"
                  >
                    <Input
                      value={editingDeptName}
                      onChange={(e) => setEditingDeptName(e.target.value)}
                      className="h-9 max-w-sm bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={isUpdatingDept}
                      className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] cursor-pointer"
                    >
                      {isUpdatingDept ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}
                    </button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditingDeptId(null)}
                      className="h-9 text-[#4A5B70]"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#F68220] shrink-0" />
                      <h3 className="text-base sm:text-lg font-bold text-[#0D2842] m-0">
                        {dept.name}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-[#E8EEF4] text-[#0A6A90] text-xs font-semibold">
                        {dept.hostsToDisplay.length}
                      </span>
                      <div className="flex items-center gap-1 ml-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-[#4A5B70] hover:text-[#0A6A90] hover:bg-[#E8EEF4]"
                          onClick={() => {
                            setEditingDeptId(dept.id);
                            setEditingDeptName(dept.name);
                          }}
                          title="Edit Department"
                        >
                          <Pencil className="w-4 h-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-[#4A5B70] hover:text-[#B4500A] hover:bg-[#FFF4EB]"
                          onClick={() => handleDeleteDepartment(dept.id, dept.name)}
                          title="Delete Department"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelectedDeptId(dept.id)}
                      className="h-9 px-3.5 rounded-lg border-[#0D2842] text-[#0D2842] font-semibold bg-[#FFFFFF] hover:bg-[#E8EEF4] w-fit"
                    >
                      <Plus className="w-3.5 h-3.5 mr-1 text-[#F68220]" /> Add Host
                    </Button>
                  </div>
                )}
              </div>

              <div className="p-0 sm:p-6 sm:pt-5">
                {/* ADD HOST FORM */}
                {selectedDeptId === dept.id && (
                  <form
                    onSubmit={handleAddHost}
                    className="m-4 sm:m-0 sm:mb-6 p-5 bg-[#F8FAFC] rounded-[12px] border border-[#DCE2EA] flex gap-4 items-end flex-wrap"
                  >
                    <div className="grid gap-1.5 flex-1 min-w-[200px]">
                      <Label className="text-xs font-semibold text-[#0D2842]">
                        Host Name <span className="text-[#B4500A]">*</span>
                      </Label>
                      <Input
                        required
                        value={newHost.name}
                        onChange={(e) => setNewHost({ ...newHost, name: e.target.value })}
                        placeholder="John Doe"
                        className="h-10 bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                      />
                    </div>
                    <div className="grid gap-1.5 flex-1 min-w-[200px]">
                      <Label className="text-xs font-semibold text-[#0D2842]">Phone Number</Label>
                      <Input
                        value={newHost.phone}
                        onChange={(e) => setNewHost({ ...newHost, phone: e.target.value })}
                        placeholder="+2547..."
                        className="h-10 bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                      />
                    </div>
                    <div className="grid gap-1.5 flex-1 min-w-[200px]">
                      <Label className="text-xs font-semibold text-[#0D2842]">Email</Label>
                      <Input
                        type="email"
                        value={newHost.email}
                        onChange={(e) => setNewHost({ ...newHost, email: e.target.value })}
                        placeholder="john@example.com"
                        className="h-10 bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                      />
                    </div>
                    <div className="flex gap-2 w-full sm:w-auto">
                      <button
                        type="submit"
                        className="flex-1 sm:flex-none h-10 px-4 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] cursor-pointer"
                      >
                        Save Host
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setSelectedDeptId(null)}
                        className="h-10 text-[#4A5B70]"
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}

                {/* HOSTS TABLE */}
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC]">
                      <TableRow className="border-[#DCE2EA]">
                        <TableHead className="font-semibold text-[#0D2842]">Host Name</TableHead>
                        <TableHead className="font-semibold text-[#0D2842]">Phone</TableHead>
                        <TableHead className="font-semibold text-[#0D2842]">Email</TableHead>
                        <TableHead className="text-right font-semibold text-[#0D2842]">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dept.hostsToDisplay.map((host) =>
                        editingHostId === host.id ? (
                          <TableRow key={host.id} className="bg-[#F8FAFC] border-[#DCE2EA]">
                            <TableCell className="p-2 align-top">
                              <Input
                                value={editingHostData.name}
                                onChange={(e) =>
                                  setEditingHostData({ ...editingHostData, name: e.target.value })
                                }
                                className="h-9 min-w-[120px] bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                              />
                            </TableCell>
                            <TableCell className="p-2 align-top">
                              <Input
                                value={editingHostData.phone}
                                onChange={(e) =>
                                  setEditingHostData({ ...editingHostData, phone: e.target.value })
                                }
                                className="h-9 min-w-[120px] bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                              />
                            </TableCell>
                            <TableCell className="p-2 align-top">
                              <Input
                                value={editingHostData.email}
                                onChange={(e) =>
                                  setEditingHostData({ ...editingHostData, email: e.target.value })
                                }
                                className="h-9 min-w-[120px] bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                              />
                            </TableCell>
                            <TableCell className="p-2 text-right align-top whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleUpdateHost(host.id)}
                                disabled={isUpdatingHost}
                                className="inline-flex items-center justify-center h-9 px-3 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] mr-1.5 cursor-pointer"
                              >
                                {isUpdatingHost ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  "Save"
                                )}
                              </button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setEditingHostId(null)}
                                className="h-9 px-2 text-[#4A5B70]"
                              >
                                <X className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ) : (
                          <TableRow
                            key={host.id}
                            className="border-[#DCE2EA] hover:bg-[#F5F7FA] transition-colors"
                          >
                            <TableCell className="font-semibold text-[#0D2842]">
                              {host.name}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-[#4A5B70]">
                              {host.phone || "—"}
                            </TableCell>
                            <TableCell className="text-sm text-[#4A5B70]">
                              {host.email || "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-2.5 rounded-lg text-[#0A6A90] border-[#DCE2EA] bg-[#FFFFFF] hover:bg-[#E8EEF4]"
                                  onClick={() => {
                                    setEditingHostId(host.id);
                                    setEditingHostData({
                                      name: host.name,
                                      phone: host.phone || "",
                                      email: host.email || "",
                                    });
                                  }}
                                >
                                  <Pencil className="w-3.5 h-3.5 sm:mr-1" />
                                  <span className="hidden sm:inline font-medium">Edit</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 px-2.5 rounded-lg text-[#B4500A] border-[#F68220]/30 bg-[#FFF4EB]/60 hover:bg-[#FFF4EB]"
                                  onClick={() => handleDeleteHost(host.id, host.name)}
                                >
                                  <Trash2 className="w-3.5 h-3.5 sm:mr-1" />
                                  <span className="hidden sm:inline font-medium">Delete</span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      )}
                      {dept.hostsToDisplay.length === 0 && (
                        <TableRow className="border-0">
                          <TableCell
                            colSpan={4}
                            className="text-center text-[#4A5B70] text-sm py-6"
                          >
                            {searchQuery
                              ? "No matching hosts found in this department."
                              : "No hosts added to this department yet."}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          ))}

          {/* Empty state when searching yields no results */}
          {departments.length > 0 && filteredDepartments.length === 0 && (
            <div className="text-center py-10 text-[#4A5B70] bg-[#FFFFFF] rounded-[12px] border border-[#DCE2EA]">
              <p className="font-bold text-[#0D2842] mb-1">No results found</p>
              <p className="text-sm">No departments or hosts matched &ldquo;{searchQuery}&rdquo;</p>
              <Button
                variant="link"
                onClick={() => setSearchQuery("")}
                className="text-[#0A6A90] mt-2 font-semibold"
              >
                Clear search
              </Button>
            </div>
          )}
        </div>
      </main>

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || "Confirm"}
        description={confirmState?.description || ""}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => {
          const action = confirmState?.onConfirm;
          setConfirmState(null);
          if (action) void action();
        }}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}