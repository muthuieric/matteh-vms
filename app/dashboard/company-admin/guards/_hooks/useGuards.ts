"use client";

import { useCallback, useEffect, useState } from "react";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";
import { userMessage } from "@/lib/user-message";

export type Gate = { id: string; name: string };

export type GuardProfile = {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  gate_id: string | null;
};

export type NewGuard = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  gateId: string | null;
};

/** Guards and gates of the company. Every action resolves to true when it worked. */
export function useGuards() {
  const { companyId } = useCompanyProfile();
  const { busy, run } = useAction();
  const [data, setData] = useState<{ guards: GuardProfile[]; gates: Gate[] } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(async () => {
    setRetrying(true);
    try {
      const fallback = "Guards and gates could not be loaded.";
      const [guards, gates] = await Promise.all([
        requestJson<{ data: GuardProfile[] }>("/api/guards", fallback),
        requestJson<{ data: Gate[] }>("/api/gates", fallback, {}, { cacheTtlMs: 30000 }),
      ]);
      setData({ guards: guards.data, gates: gates.data });
      setLoadError(null);
    } catch (error) {
      setLoadError(userMessage(error, "Guards and gates could not be loaded."));
    } finally {
      setRetrying(false);
    }
  }, []);

  useEffect(() => {
    if (!companyId) return;
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [companyId, load]);

  const createGate = (name: string) =>
    run(
      "create-gate",
      async () => {
        const result = await requestJson<{ data: Gate }>("/api/gates", "The gate was not added.", {
          method: "POST",
          body: { company_id: companyId, name },
        });
        setData((current) =>
          current ? { ...current, gates: [...current.gates, result.data] } : current
        );
      },
      { success: `${name} added`, failure: "Gate not added" }
    );

  const renameGate = (gate: Gate, name: string) =>
    run(
      "rename-gate",
      async () => {
        await requestJson("/api/gates", "The name was not changed.", {
          method: "PUT",
          body: { id: gate.id, name },
        });
        setData((current) =>
          current
            ? {
                ...current,
                gates: current.gates.map((item) =>
                  item.id === gate.id ? { ...item, name } : item
                ),
              }
            : current
        );
      },
      { success: "Name changed", failure: "Name not changed" }
    );

  const deleteGate = (gate: Gate) =>
    run(
      "delete-gate",
      async () => {
        await requestJson(`/api/gates?id=${gate.id}`, "The gate was not deleted.", {
          method: "DELETE",
        });
        setData((current) =>
          current
            ? {
                gates: current.gates.filter((item) => item.id !== gate.id),
                guards: current.guards.map((guard) =>
                  guard.gate_id === gate.id ? { ...guard, gate_id: null } : guard
                ),
              }
            : current
        );
      },
      { success: `${gate.name} deleted`, failure: "Gate not deleted" }
    );

  const createGuard = (guard: NewGuard) =>
    run(
      "create-guard",
      async () => {
        await requestJson("/api/guards", "The account was not created.", {
          method: "POST",
          body: { ...guard, companyId },
        });
        await load();
      },
      {
        success: `${guard.fullName} can now sign in`,
        failure: "Account not created",
        advice: "What you typed is still in the form. Try again.",
      }
    );

  const updateGuard = (
    id: string,
    changes: { fullName: string; phone: string; gateId: string | null }
  ) =>
    run(
      "update-guard",
      async () => {
        await requestJson("/api/guards", "The changes were not saved.", {
          method: "PUT",
          body: { id, ...changes },
        });
        await load();
      },
      { success: `${changes.fullName} saved`, failure: "Changes not saved" }
    );

  const changeGuardPassword = (guard: GuardProfile, password: string) =>
    run(
      "guard-password",
      () =>
        requestJson(`/api/guards/${guard.id}/password`, "The password was not changed.", {
          method: "PATCH",
          body: { password },
        }),
      {
        success: `New password set for ${guard.full_name}`,
        failure: "Password not changed",
        advice: "The old password still works. Try again.",
      }
    );

  const deleteGuard = (guard: GuardProfile) =>
    run(
      "delete-guard",
      async () => {
        await requestJson(`/api/guards?id=${guard.id}`, "The account was not deleted.", {
          method: "DELETE",
        });
        setData((current) =>
          current
            ? { ...current, guards: current.guards.filter((item) => item.id !== guard.id) }
            : current
        );
      },
      { success: `${guard.full_name}'s account deleted`, failure: "Account not deleted" }
    );

  return {
    data,
    loadError,
    retrying,
    reload: load,
    busy,
    createGate,
    renameGate,
    deleteGate,
    createGuard,
    updateGuard,
    changeGuardPassword,
    deleteGuard,
  };
}
