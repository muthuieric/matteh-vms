"use client";

import { useCallback, useEffect, useState } from "react";
import type { DepartmentOption, HostOption } from "@/components/HostPicker";
import { VisitorForm, type VisitorDetails, type VisitorFormRules } from "@/components/VisitorForm";
import { Modal } from "@/components/ui/modal";
import { LoadError, LoadingState } from "@/components/ui/states";
import { authedFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";
import { userMessage } from "@/lib/user-message";

interface AddVisitorModalProps {
  companyId: string | null;
  guardGateId: string | null;
  rules: VisitorFormRules;
  onClose: () => void;
  onCreated: (visitor: { id: string; codeSent: boolean | null }) => void;
}

type HostList = { departments: DepartmentOption[]; hosts: HostOption[] };

async function getList<T>(path: string): Promise<T[]> {
  const response = await authedFetch(path);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The list of hosts could not be loaded.");
  return result.data ?? [];
}

/** Mount it only while open, so that every visitor starts with an empty form. */
export default function AddVisitorModal({
  companyId,
  guardGateId,
  rules,
  onClose,
  onCreated,
}: AddVisitorModalProps) {
  const needsHosts = rules.askHost;
  const [list, setList] = useState<HostList | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const loadHosts = useCallback(async () => {
    if (!companyId || !needsHosts) return;
    setListError(null);
    try {
      const [departments, hosts] = await Promise.all([
        getList<DepartmentOption>(`/api/departments?company_id=${companyId}`),
        getList<HostOption>(`/api/hosts?company_id=${companyId}`),
      ]);
      setList({ departments, hosts });
    } catch (error) {
      setListError(userMessage(error, "The list of hosts could not be loaded."));
    }
  }, [companyId, needsHosts]);

  useEffect(() => {
    const timer = setTimeout(() => void loadHosts(), 0);
    return () => clearTimeout(timer);
  }, [loadHosts]);

  const readId = async (file: File) => {
    const form = new FormData();
    form.append("file", await compressImage(file));
    form.append("companyId", companyId ?? "");
    const response = await authedFetch("/api/ocr", { method: "POST", body: form });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.data) {
      throw new Error("The card could not be read. Type the details below.");
    }
    return result.data as { name?: string; id_number?: string };
  };

  const register = async (details: VisitorDetails, photo: File | null) => {
    if (!companyId) {
      throw new Error("Your building could not be identified. Refresh the page and try again.");
    }

    let photoKey: string | null = null;
    if (photo) {
      const form = new FormData();
      form.append("file", await compressImage(photo));
      form.append("companyId", companyId);
      const upload = await authedFetch("/api/upload", { method: "POST", body: form });
      const uploaded = await upload.json().catch(() => ({}));
      if (!upload.ok) throw new Error(uploaded.error || "The photo could not be saved. Try again.");
      photoKey = uploaded.photoKey;
    }

    // The server applies the building rules and the restriction list, and
    // refuses the visit if either cannot be checked.
    const response = await authedFetch("/api/visitors/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...details, companyId, photoKey, gateId: guardGateId }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The visit was not registered. Try again.");
    onClose();
    onCreated(result.visitor);
  };

  return (
    <Modal eyebrow="At the gate" title="New visitor" onClose={onClose} closeOnBackdrop={false}>
      {needsHosts && listError ? (
        <LoadError title="Hosts not loaded" message={listError} onRetry={() => void loadHosts()} />
      ) : needsHosts && !list ? (
        <LoadingState label="Loading the list of hosts..." />
      ) : (
        <VisitorForm
          rules={rules}
          departments={list?.departments ?? []}
          hosts={list?.hosts ?? []}
          filledBy="guard"
          onReadId={readId}
          onSubmit={register}
          submitLabel="Register visitor"
        />
      )}
    </Modal>
  );
}
