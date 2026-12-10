"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Shield,
  ShieldAlert,
  Trash2,
  X,
  Plus,
  Loader2,
  UserX,
  DoorOpen,
  Pencil,
  KeyRound,
  Eye,
  EyeOff,
} from "lucide-react";

type GuardProfile = {
  id: string;
  full_name: string;
  role: string;
  gate_id: string | null;
};

type Gate = {
  id: string;
  name: string;
};

export default function ManageGuards() {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [guards, setGuards] = useState<GuardProfile[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [loading, setLoading] = useState(true);

  // Add Guard Modal State
  const [showModal, setShowModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newGuard, setNewGuard] = useState({ name: "", email: "", password: "", gateId: "" });
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  // Edit Guard Modal State
  const [showEditGuardModal, setShowEditGuardModal] = useState(false);
  const [isEditingGuard, setIsEditingGuard] = useState(false);
  const [editingGuardData, setEditingGuardData] = useState({ id: "", name: "", gateId: "" });

  // Change Password Modal State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordGuard, setPasswordGuardData] = useState({ id: "", name: "" });
  const [newGuardPassword, setNewGuardPassword] = useState("");
  const [showChangePassword, setShowChangePassword] = useState(false);

  // Gate Form State
  const [newGateName, setNewGateName] = useState("");
  const [isCreatingGate, setIsCreatingGate] = useState(false);

  // Gate Edit State
  const [editingGateId, setEditingGateId] = useState<string | null>(null);
  const [editingGateName, setEditingGateName] = useState("");
  const [isUpdatingGate, setIsUpdatingGate] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    const { data: authData } = await supabase.auth.getUser();

    if (authData?.user) {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", authData.user.id)
        .single();

      if (profileData?.company_id) {
        setCompanyId(profileData.company_id);

        const { data: guardsData } = await supabase
          .from("profiles")
          .select("*")
          .eq("company_id", profileData.company_id)
          .eq("role", "guard")
          .order("created_at", { ascending: false });

        setGuards(guardsData || []);

        try {
          const gatesRes = await fetch(`/api/gates?company_id=${profileData.company_id}`);
          if (gatesRes.ok) {
            const gatesJson = await gatesRes.json();
            if (gatesJson.data) setGates(gatesJson.data);
          }
        } catch (error) {
          console.error("Error fetching gates:", error);
        }
      }
    }
    setLoading(false);
  };

  // --- GATE CRUD FUNCTIONS ---
  const handleCreateGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !newGateName.trim()) return;

    setIsCreatingGate(true);
    try {
      const response = await fetch("/api/gates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_id: companyId, name: newGateName }),
      });

      const result = await response.json();

      if (!response.ok) {
        console.error("API Error:", result.error);
        alert(`Failed to create gate: ${result.error}`);
        return;
      }

      if (result.data) {
        setGates([...gates, result.data]);
        setNewGateName("");
      }
    } catch (err) {
      console.error("Unexpected error:", err);
      alert("An unexpected error occurred while creating the gate.");
    } finally {
      setIsCreatingGate(false);
    }
  };

  const handleUpdateGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGateId || !editingGateName.trim()) return;

    setIsUpdatingGate(true);
    try {
      const response = await fetch("/api/gates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingGateId, name: editingGateName }),
      });

      const result = await response.json();

      if (!response.ok) {
        alert(`Failed to update gate: ${result.error}`);
        return;
      }

      setGates(gates.map((g) => (g.id === editingGateId ? { ...g, name: editingGateName } : g)));
      setEditingGateId(null);
      setEditingGateName("");
    } catch (error) {
      console.error("Unexpected error:", error);
      alert("An unexpected error occurred while updating the gate.");
    } finally {
      setIsUpdatingGate(false);
    }
  };

  const handleDeleteGate = async (id: string, name: string) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete the gate "${name}"?\n\nAny guards assigned to this gate will become Unassigned.`
    );
    if (!confirmDelete) return;

    try {
      const response = await fetch(`/api/gates?id=${id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        alert(`Failed to delete gate: ${result.error}`);
        return;
      }

      setGates((prev) => prev.filter((g) => g.id !== id));
      setGuards((prev) => prev.map((g) => (g.gate_id === id ? { ...g, gate_id: null } : g)));
    } catch (error) {
      console.error("Unexpected error:", error);
      alert("An unexpected error occurred while deleting the gate.");
    }
  };

  // --- GUARD CRUD FUNCTIONS ---
  const handleCreateGuard = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        alert("Session expired. Please log in again.");
        return;
      }

      const response = await fetch("/api/guards", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          fullName: newGuard.name,
          email: newGuard.email,
          password: newGuard.password,
          companyId: companyId,
          gateId: newGuard.gateId === "" ? null : newGuard.gateId,
        }),
      });

      const result = await response.json();

      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        setNewGuard({ name: "", email: "", password: "", gateId: "" });
        setShowModal(false);
        fetchData();
      }
    } catch (error) {
      console.error(error);
      alert("Something went wrong connecting to the server.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateGuard = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsEditingGuard(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        alert("Session expired. Please log in again.");
        return;
      }

      const response = await fetch("/api/guards", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          id: editingGuardData.id,
          fullName: editingGuardData.name,
          gateId: editingGuardData.gateId === "" ? null : editingGuardData.gateId,
        }),
      });

      const result = await response.json();

      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        setShowEditGuardModal(false);
        fetchData();
      }
    } catch (error) {
      console.error(error);
      alert("Something went wrong updating the guard.");
    } finally {
      setIsEditingGuard(false);
    }
  };

  const handleDeleteGuard = async (id: string, name: string) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to PERMANENTLY delete ${name}'s account?`
    );
    if (!confirmDelete) return;

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        alert("Session expired. Please log in again.");
        return;
      }

      const response = await fetch(`/api/guards?id=${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
      });

      const result = await response.json();

      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        setGuards((prev) => prev.filter((g) => g.id !== id));
      }
    } catch (error) {
      console.error(error);
      alert("Failed to delete guard.");
    }
  };

  const getGateName = (gateId: string | null) => {
    if (!gateId) return "Unassigned";
    const gate = gates.find((g) => g.id === gateId);
    return gate ? gate.name : "Unknown Gate";
  };

  const openEditGuardModal = (guard: GuardProfile) => {
    setEditingGuardData({
      id: guard.id,
      name: guard.full_name,
      gateId: guard.gate_id || "",
    });
    setShowEditGuardModal(true);
  };

  const openPasswordModal = (guard: GuardProfile) => {
    setPasswordGuardData({ id: guard.id, name: guard.full_name });
    setNewGuardPassword("");
    setShowPasswordModal(true);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordGuard.id || !newGuardPassword.trim()) return;
    setIsChangingPassword(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        alert("Session expired. Please log in again.");
        return;
      }

      const response = await fetch(`/api/guards/${passwordGuard.id}/password`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ password: newGuardPassword }),
      });

      const result = await response.json();

      if (!response.ok) {
        alert(`Error: ${result.error || "Failed to change password."}`);
      } else {
        setShowPasswordModal(false);
        setNewGuardPassword("");
        alert(`Password updated successfully for ${passwordGuard.name}.`);
      }
    } catch (error) {
      console.error(error);
      alert("Something went wrong changing the password.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (!companyId && !loading) {
    return (
      <div className="min-h-screen bg-[#0D2842] p-6 md:p-10 flex items-center justify-center">
        <div className="bg-[#102A47] text-white p-8 rounded-[12px] border border-[#0A7BA7]/40 flex flex-col items-center max-w-md text-center shadow-2xl">
          <div className="w-12 h-12 rounded-lg bg-[#FFF4EB] text-[#B4500A] flex items-center justify-center mb-3">
            <ShieldAlert className="w-6 h-6 text-[#F68220]" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            Session Notice
          </p>
          <h2 className="font-bold text-lg text-white mt-1">Profile Error</h2>
          <p className="text-sm text-[#C9D3DF] mt-1.5">
            Could not verify your building manager profile. Please try logging out and back in.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-16 overflow-x-hidden">
      {/* Top Navy Header Band matching RegisterPage, GuardDashboard, BillingPage, BlacklistPage & DepartmentsPage */}
      <header className="relative bg-[#0D2842] text-white border-b border-white/10 overflow-hidden">
        <div
          className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/40"
          style={{ borderWidth: "0 0 120px 120px" }}
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-6 sm:px-8 py-8">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-5">
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <span className="px-2.5 py-1 rounded border border-white/25 bg-white/10 text-[11px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
                  MATTEH VMS
                </span>
                <span className="w-8 h-[3px] bg-[#F68220]" />
                <span className="text-xs tracking-[0.14em] text-[#B8C4D2] uppercase">
                  Access &amp; Gate Roster
                </span>
              </div>
              <h1 className="m-0 text-2xl sm:text-3xl font-bold tracking-[-0.01em] text-white">
                Security Team
              </h1>
              <p className="m-0 text-sm text-[#C9D3DF]">
                Manage building entry gates and security guard login accounts.
              </p>
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="hidden md:flex items-center gap-2 rounded-lg bg-[#102A47] border border-[#0A7BA7]/35 px-3.5 py-2.5 text-xs font-semibold text-[#C9D3DF]">
                <Shield className="w-4 h-4 text-[#F68220]" />
                <span>
                  <strong className="text-white">{guards.length}</strong> Guards &middot;{" "}
                  <strong className="text-white">{gates.length}</strong> Gates
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowModal(true)}
                className="inline-flex items-center justify-center h-11 px-5 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-sm font-semibold border border-white/20 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
              >
                <Plus className="mr-2 h-4 w-4 text-[#F68220]" /> Add New Guard
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 sm:px-8 py-8 space-y-6 md:space-y-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          {/* Gates Management Section */}
          <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden md:col-span-1">
            <div className="p-6 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                ENTRY POINTS
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842] flex items-center gap-2">
                <DoorOpen className="h-5 w-5 text-[#0A6A90]" /> Building Gates
              </h2>
              <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                Define physical gates for guard assignment.
              </p>
            </div>

            <div className="p-6">
              <form onSubmit={handleCreateGate} className="flex gap-2 mb-6">
                <Input
                  placeholder="e.g. Main Gate"
                  value={newGateName}
                  onChange={(e) => setNewGateName(e.target.value)}
                  className="h-[42px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  required
                />
                <button
                  type="submit"
                  disabled={isCreatingGate || !newGateName.trim()}
                  className="inline-flex items-center justify-center h-[42px] px-4 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isCreatingGate ? <Loader2 className="h-4 w-4 animate-spin" /> : "Add"}
                </button>
              </form>

              <div className="space-y-2.5 max-h-[400px] overflow-y-auto pr-1">
                {gates.length === 0 ? (
                  <p className="m-0 text-sm text-[#4A5B70] text-center py-6 border border-dashed border-[#C3CCD8] rounded-lg bg-[#F8FAFC]">
                    No gates created yet.
                  </p>
                ) : (
                  gates.map((gate) => (
                    <div
                      key={gate.id}
                      className="p-3 border border-[#DCE2EA] rounded-lg bg-[#F8FAFC] flex flex-col justify-center transition-colors"
                    >
                      {editingGateId === gate.id ? (
                        <form onSubmit={handleUpdateGate} className="flex gap-2 w-full items-center">
                          <Input
                            value={editingGateName}
                            onChange={(e) => setEditingGateName(e.target.value)}
                            className="h-8 text-sm bg-[#FFFFFF] border-[#C3CCD8] text-[#0D2842]"
                            autoFocus
                          />
                          <button
                            type="submit"
                            disabled={isUpdatingGate}
                            className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold border-b-2 border-b-[#F68220] cursor-pointer"
                          >
                            Save
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingGateId(null)}
                            className="h-8 px-2 text-[#4A5B70]"
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </form>
                      ) : (
                        <div className="flex items-center justify-between w-full">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-xs bg-[#F68220] shrink-0" />
                            <span className="font-semibold text-sm text-[#0D2842]">{gate.name}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingGateId(gate.id);
                                setEditingGateName(gate.name);
                              }}
                              className="h-7 w-7 p-0 text-[#4A5B70] hover:text-[#0A6A90] hover:bg-[#E8EEF4] transition-colors"
                              title="Edit Gate"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteGate(gate.id, gate.name)}
                              className="h-7 w-7 p-0 text-[#4A5B70] hover:text-[#B4500A] hover:bg-[#FFF4EB] transition-colors"
                              title="Delete Gate"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Guards Table Section */}
          <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] overflow-hidden md:col-span-2">
            <div className="p-6 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                PERSONNEL DIRECTORY
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">Active Guard Accounts</h2>
              <p className="m-0 mt-1 text-xs text-[#4A5B70]">
                Personnel authorized to sign in to the Gate Dashboard.
              </p>
            </div>

            <div className="p-0 sm:p-6">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-12 text-[#4A5B70]">
                  <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#0A6A90]" />
                  <p className="m-0 font-medium text-sm">Loading security profiles...</p>
                </div>
              ) : guards.length === 0 ? (
                <div className="text-center py-16 bg-[#F8FAFC] sm:rounded-xl sm:border border-dashed border-[#C3CCD8] m-0 sm:m-2 px-4">
                  <div className="bg-[#E8EEF4] w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-3 border border-[#DCE2EA]">
                    <UserX className="w-7 h-7 text-[#0A6A90]" />
                  </div>
                  <p className="m-0 text-[#0D2842] font-bold text-lg">No guards registered</p>
                  <p className="m-0 text-sm text-[#4A5B70] mt-1 max-w-sm mx-auto">
                    Click &ldquo;Add New Guard&rdquo; to create sign-in credentials for your security team.
                  </p>
                </div>
              ) : (
                <div className="rounded-none sm:rounded-[12px] border-y sm:border border-[#DCE2EA] overflow-x-auto bg-[#FFFFFF]">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC]">
                      <TableRow className="border-[#DCE2EA]">
                        <TableHead className="whitespace-nowrap pl-4 sm:pl-6 font-semibold text-[#0D2842]">
                          Guard Details
                        </TableHead>
                        <TableHead className="whitespace-nowrap font-semibold text-[#0D2842]">
                          Assigned Gate
                        </TableHead>
                        <TableHead className="whitespace-nowrap text-right pr-4 sm:pr-6 font-semibold text-[#0D2842]">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {guards.map((guard) => {
                        const isAssigned = Boolean(guard.gate_id);
                        return (
                          <TableRow
                            key={guard.id}
                            className="border-[#DCE2EA] hover:bg-[#F5F7FA] transition-colors"
                          >
                            <TableCell className="pl-4 sm:pl-6">
                              <div className="font-bold whitespace-nowrap text-[#0D2842]">
                                {guard.full_name}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${
                                  isAssigned
                                    ? "bg-[#E8EEF4] text-[#0A6A90] border-[#0A6A90]/25"
                                    : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/30"
                                }`}
                              >
                                {getGateName(guard.gate_id)}
                              </span>
                            </TableCell>

                            <TableCell className="text-right pr-4 sm:pr-6 whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openEditGuardModal(guard)}
                                  className="h-8 px-2.5 rounded-lg text-[#0A6A90] border-[#DCE2EA] bg-[#FFFFFF] hover:bg-[#E8EEF4]"
                                  title="Edit Guard"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openPasswordModal(guard)}
                                  className="h-8 px-2.5 rounded-lg text-[#B4500A] border-[#F68220]/30 bg-[#FFF4EB]/60 hover:bg-[#FFF4EB]"
                                  title="Change Password"
                                >
                                  <KeyRound className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDeleteGuard(guard.id, guard.full_name)}
                                  className="h-8 px-2.5 rounded-lg text-[#B4500A] border-[#DCE2EA] bg-[#FFFFFF] hover:bg-[#FFF4EB]"
                                  title="Permanently Delete"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* --- ADD GUARD MODAL --- */}
      {showModal && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#F68220]" />
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                SECURITY CREDENTIALS
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Create Guard Account</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Guards use these credentials to sign in to the gate tablet.
              </p>
            </div>

            <div className="p-7">
              <form onSubmit={handleCreateGuard} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Full Name <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    placeholder="e.g. David Ochieng"
                    value={newGuard.name}
                    onChange={(e) => setNewGuard({ ...newGuard, name: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Email Address <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    type="email"
                    placeholder="david@building.com"
                    value={newGuard.email}
                    onChange={(e) => setNewGuard({ ...newGuard, email: e.target.value })}
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Initial Password <span className="text-[#B4500A]">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      required
                      type={showCreatePassword ? "text" : "password"}
                      placeholder="Min 6 characters"
                      minLength={6}
                      value={newGuard.password}
                      onChange={(e) => setNewGuard({ ...newGuard, password: e.target.value })}
                      className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword(!showCreatePassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                      aria-label={showCreatePassword ? "Hide password" : "Show password"}
                    >
                      {showCreatePassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">Assign to Gate</Label>
                  <select
                    className="flex h-[46px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0D2842] focus:bg-white focus:outline-none focus:border-[#0A6A90]"
                    value={newGuard.gateId}
                    onChange={(e) => setNewGuard({ ...newGuard, gateId: e.target.value })}
                  >
                    <option value="">Unassigned (Can access all)</option>
                    {gates.map((gate) => (
                      <option key={gate.id} value={gate.id}>
                        {gate.name}
                      </option>
                    ))}
                  </select>
                  <p className="m-0 text-xs text-[#4A5B70]">
                    Select which gate this guard will manage.
                  </p>
                </div>

                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Creating Account...
                      </>
                    ) : (
                      "Create Guard Account"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* --- EDIT GUARD MODAL --- */}
      {showEditGuardModal && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowEditGuardModal(false)}
        >
          <div
            className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#0A6A90]" />
            <button
              type="button"
              onClick={() => setShowEditGuardModal(false)}
              className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#0A6A90] uppercase">
                GUARD ASSIGNMENT
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Edit Guard Profile</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Update the guard&apos;s name or assigned gate location.
              </p>
            </div>

            <div className="p-7">
              <form onSubmit={handleUpdateGuard} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    Full Name <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    value={editingGuardData.name}
                    onChange={(e) =>
                      setEditingGuardData({ ...editingGuardData, name: e.target.value })
                    }
                    className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">Assigned Gate</Label>
                  <select
                    className="flex h-[46px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0D2842] focus:bg-white focus:outline-none focus:border-[#0A6A90]"
                    value={editingGuardData.gateId}
                    onChange={(e) =>
                      setEditingGuardData({ ...editingGuardData, gateId: e.target.value })
                    }
                  >
                    <option value="">Unassigned (Can access all)</option>
                    {gates.map((gate) => (
                      <option key={gate.id} value={gate.id}>
                        {gate.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isEditingGuard}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isEditingGuard ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Saving...
                      </>
                    ) : (
                      "Save Changes"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* --- CHANGE PASSWORD MODAL --- */}
      {showPasswordModal && (
        <div
          className="fixed inset-0 bg-[#0D2842]/75 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          onClick={() => setShowPasswordModal(false)}
        >
          <div
            className="w-full max-w-md shadow-2xl relative border border-[#DCE2EA] rounded-[12px] overflow-hidden bg-[#FFFFFF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-[#F68220]" />
            <button
              type="button"
              onClick={() => setShowPasswordModal(false)}
              className="absolute top-5 right-4 text-[#4A5B70] hover:text-[#0D2842] bg-[#F5F7FA] hover:bg-[#E8EEF4] rounded-lg p-1.5 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="pt-7 px-7 pb-4 border-b border-[#DCE2EA]">
              <p className="m-0 text-[11px] font-semibold tracking-[0.14em] text-[#B4500A] uppercase">
                ACCOUNT SECURITY
              </p>
              <h2 className="m-0 mt-1 text-xl font-bold text-[#0D2842]">Change Guard Password</h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Set a new sign-in password for <strong className="text-[#0D2842]">{passwordGuard.name}</strong>.
              </p>
            </div>

            <div className="p-7">
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium text-[#0D2842]">
                    New Password <span className="text-[#B4500A]">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      required
                      type={showChangePassword ? "text" : "password"}
                      placeholder="Enter a strong password"
                      minLength={6}
                      value={newGuardPassword}
                      onChange={(e) => setNewGuardPassword(e.target.value)}
                      className="h-[46px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowChangePassword(!showChangePassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4A5B70] hover:text-[#0D2842] transition-colors cursor-pointer"
                      aria-label={showChangePassword ? "Hide password" : "Show password"}
                    >
                      {showChangePassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                  <p className="m-0 text-xs text-[#4A5B70]">
                    Use at least 6 characters with a mix of letters, numbers &amp; symbols.
                  </p>
                </div>
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isChangingPassword || !newGuardPassword.trim()}
                    className="w-full h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isChangingPassword ? (
                      <>
                        <Loader2 className="w-5 h-5 mr-2 animate-spin text-[#F68220]" /> Updating...
                      </>
                    ) : (
                      "Update Password"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}