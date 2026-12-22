"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";
import { validatePassword } from "@/lib/policy";
import type { GuardProfile } from "../_components/GuardTableSection";

type Gate = {
  id: string;
  name: string;
};

type ConfirmPrompt = {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

export function useGuards() {
  const { toast } = useToast();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [guards, setGuards] = useState<GuardProfile[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmState, setConfirmState] = useState<ConfirmPrompt | null>(null);

  const fetchData = useCallback(async () => {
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
          .select("id, full_name, email, phone, role, gate_id")
          .eq("company_id", profileData.company_id)
          .eq("role", "guard")
          .order("created_at", { ascending: false });

        setGuards(guardsData || []);

        try {
          const gatesRes = await authedFetch(
            `/api/gates?company_id=${profileData.company_id}`,
            {},
            { cacheTtlMs: 30000 }
          );
          if (gatesRes.ok) {
            const gatesJson = await gatesRes.json();
            if (gatesJson.data) setGates(gatesJson.data);
          }
        } catch (error) {
          toast({
            type: "error",
            title: "Unable to load gates",
            description: error instanceof Error ? error.message : "Please refresh and try again.",
          });
        }
      }
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      if (active) await fetchData();
    };
    void init();
    return () => {
      active = false;
    };
  }, [fetchData]);

  const handleCreateGate = async (name: string) => {
    if (!companyId || !name.trim()) return;
    try {
      const response = await authedFetch("/api/gates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_id: companyId, name }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast({
          type: "error",
          title: "Gate creation failed",
          description: result.error || "Could not create gate.",
        });
        return;
      }
      if (result.data) {
        setGates((prev) => [...prev, result.data]);
        toast({ type: "success", title: "Gate created", description: `${result.data.name} added.` });
      }
    } catch {
      toast({
        type: "error",
        title: "Gate creation failed",
        description: "An unexpected error occurred while creating the gate.",
      });
    }
  };

  const handleUpdateGate = async (id: string, name: string) => {
    if (!id || !name.trim()) return;
    try {
      const response = await authedFetch("/api/gates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, name }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast({
          type: "error",
          title: "Update failed",
          description: result.error || "Failed to update gate.",
        });
        return;
      }
      setGates((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
      toast({ type: "success", title: "Gate updated", description: "Gate name saved." });
    } catch {
      toast({
        type: "error",
        title: "Update failed",
        description: "An unexpected error occurred while updating the gate.",
      });
    }
  };

  const handleDeleteGate = (id: string, gateName: string) => {
    setConfirmState({
      title: "Delete Gate",
      description: `Are you sure you want to delete the gate "${gateName}"? Any guards assigned to this gate will become Unassigned.`,
      confirmLabel: "Delete Gate",
      onConfirm: async () => {
        try {
          const response = await authedFetch(`/api/gates?id=${id}`, {
            method: "DELETE",
          });
          const result = await response.json();
          if (!response.ok) {
            toast({
              type: "error",
              title: "Delete failed",
              description: result.error || "Failed to delete gate.",
            });
            return;
          }
          setGates((prev) => prev.filter((g) => g.id !== id));
          setGuards((prev) => prev.map((g) => (g.gate_id === id ? { ...g, gate_id: null } : g)));
          toast({ type: "success", title: "Gate deleted", description: `"${gateName}" removed.` });
        } catch {
          toast({
            type: "error",
            title: "Delete failed",
            description: "An unexpected error occurred while deleting the gate.",
          });
        }
      },
    });
  };

  const handleCreateGuard = async (data: {
    fullName: string;
    email: string;
    phone: string;
    password: string;
    companyId: string | null;
    gateId: string | null;
  }) => {
    const check = validatePassword(data.password);
    if (!check.valid) {
      toast({
        type: "error",
        title: "Invalid password",
        description: check.error || "Password does not meet security requirements.",
      });
      return;
    }
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        toast({
          type: "error",
          title: "Session expired",
          description: "Please log in again.",
        });
        return;
      }
      const response = await authedFetch("/api/guards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (!response.ok || result.error) {
        toast({
          type: "error",
          title: "Create failed",
          description: result.error || "Failed to create guard.",
        });
      } else {
        await fetchData();
        toast({
          type: "success",
          title: "Guard created",
          description: `${data.fullName} can now sign in.`,
        });
      }
    } catch {
      toast({
        type: "error",
        title: "Connection failed",
        description: "Something went wrong connecting to the server.",
      });
    }
  };

  const handleUpdateGuard = async (
    id: string,
    fullName: string,
    phone: string,
    gateId: string | null
  ) => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        toast({
          type: "error",
          title: "Session expired",
          description: "Please log in again.",
        });
        return;
      }
      const response = await authedFetch("/api/guards", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, fullName, phone, gateId }),
      });
      const result = await response.json();
      if (!response.ok || result.error) {
        toast({
          type: "error",
          title: "Update failed",
          description: result.error || "Failed to update guard.",
        });
      } else {
        await fetchData();
        toast({
          type: "success",
          title: "Guard updated",
          description: `${fullName}'s profile has been updated.`,
        });
      }
    } catch {
      toast({
        type: "error",
        title: "Update failed",
        description: "Something went wrong updating the guard.",
      });
    }
  };

  const handleDeleteGuard = (id: string, name: string) => {
    setConfirmState({
      title: "Delete Guard",
      description: `Are you sure you want to PERMANENTLY delete ${name}'s account?`,
      confirmLabel: "Delete Guard",
      onConfirm: async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData?.session) {
            toast({
              type: "error",
              title: "Session expired",
              description: "Please log in again.",
            });
            return;
          }
          const response = await authedFetch(`/api/guards?id=${id}`, {
            method: "DELETE",
          });
          const result = await response.json();
          if (!response.ok || result.error) {
            toast({
              type: "error",
              title: "Delete failed",
              description: result.error || "Failed to delete guard.",
            });
          } else {
            setGuards((prev) => prev.filter((g) => g.id !== id));
            toast({
              type: "success",
              title: "Guard deleted",
              description: `${name}'s account was removed.`,
            });
          }
        } catch {
          toast({
            type: "error",
            title: "Delete failed",
            description: "Failed to delete guard.",
          });
        }
      },
    });
  };

  const handleChangePassword = async (guardId: string, guardName: string, password: string) => {
    const check = validatePassword(password);
    if (!check.valid) {
      toast({
        type: "error",
        title: "Invalid password",
        description: check.error || "Password does not meet security requirements.",
      });
      return;
    }
    if (!guardId) return;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        toast({
          type: "error",
          title: "Session expired",
          description: "Please log in again.",
        });
        return;
      }
      const response = await authedFetch(`/api/guards/${guardId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast({
          type: "error",
          title: "Password update failed",
          description: result.error || "Failed to change password.",
        });
      } else {
        toast({
          type: "success",
          title: "Password updated",
          description: `Password updated successfully for ${guardName}.`,
        });
      }
    } catch {
      toast({
        type: "error",
        title: "Password update failed",
        description: "Something went wrong changing the password.",
      });
    }
  };

  const getGateName = (gateId: string | null) => {
    if (!gateId) return "Unassigned";
    const gate = gates.find((g) => g.id === gateId);
    return gate ? gate.name : "Unknown Gate";
  };

  return {
    companyId,
    guards,
    gates,
    loading,
    confirmState,
    setConfirmState,
    fetchData,
    handleCreateGate,
    handleUpdateGate,
    handleDeleteGate,
    handleCreateGuard,
    handleUpdateGuard,
    handleDeleteGuard,
    handleChangePassword,
    getGateName,
  };
}
