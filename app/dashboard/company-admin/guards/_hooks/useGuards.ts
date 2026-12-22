"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { authedFetch } from "@/lib/client-api";
import { validatePassword } from "@/lib/password";
import type { GuardProfile } from "../_components/GuardTableSection";

type Gate = {
  id: string;
  name: string;
};

export function useGuards() {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [guards, setGuards] = useState<GuardProfile[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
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
          console.error("Error fetching gates:", error);
        }
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    const initialize = async () => {
      await fetchData();
    };
    void initialize();
  }, []);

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
        alert(`Failed to create gate: ${result.error}`);
        return;
      }
      if (result.data) {
        setGates((prev) => [...prev, result.data]);
      }
    } catch {
      alert("An unexpected error occurred while creating the gate.");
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
        alert(`Failed to update gate: ${result.error}`);
        return;
      }
      setGates((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
    } catch {
      alert("An unexpected error occurred while updating the gate.");
    }
  };

  const handleDeleteGate = async (id: string, gateName: string) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to delete the gate "${gateName}"?\n\nAny guards assigned to this gate will become Unassigned.`
    );
    if (!confirmDelete) return;
    try {
      const response = await authedFetch(`/api/gates?id=${id}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (!response.ok) {
        alert(`Failed to delete gate: ${result.error}`);
        return;
      }
      setGates((prev) => prev.filter((g) => g.id !== id));
      setGuards((prev) => prev.map((g) => (g.gate_id === id ? { ...g, gate_id: null } : g)));
    } catch {
      alert("An unexpected error occurred while deleting the gate.");
    }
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
      alert(check.error);
      return;
    }
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        alert("Session expired. Please log in again.");
        return;
      }
      const response = await authedFetch("/api/guards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json();
      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        await fetchData();
      }
    } catch {
      alert("Something went wrong connecting to the server.");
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
        alert("Session expired. Please log in again.");
        return;
      }
      const response = await authedFetch("/api/guards", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, fullName, phone, gateId }),
      });
      const result = await response.json();
      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        await fetchData();
      }
    } catch {
      alert("Something went wrong updating the guard.");
    }
  };

  const handleDeleteGuard = async (id: string, name: string) => {
    const confirmDelete = window.confirm(
      `Are you sure you want to PERMANENTLY delete ${name}'s account?`
    );
    if (!confirmDelete) return;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        alert("Session expired. Please log in again.");
        return;
      }
      const response = await authedFetch(`/api/guards?id=${id}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (result.error) {
        alert(`Error: ${result.error}`);
      } else {
        setGuards((prev) => prev.filter((g) => g.id !== id));
      }
    } catch {
      alert("Failed to delete guard.");
    }
  };

  const handleChangePassword = async (guardId: string, guardName: string, password: string) => {
    const check = validatePassword(password);
    if (!check.valid) {
      alert(check.error);
      return;
    }
    if (!guardId) return;
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        alert("Session expired. Please log in again.");
        return;
      }
      const response = await authedFetch(`/api/guards/${guardId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const result = await response.json();
      if (!response.ok) {
        alert(`Error: ${result.error || "Failed to change password."}`);
      } else {
        alert(`Password updated successfully for ${guardName}.`);
      }
    } catch {
      alert("Something went wrong changing the password.");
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