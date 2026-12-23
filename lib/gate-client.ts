"use client";

import type { DepartmentOption, HostOption } from "@/components/HostPicker";
import { authedFetch } from "@/lib/client-api";
import { compressImage } from "@/lib/image-compression";

export type HostList = { departments: DepartmentOption[]; hosts: HostOption[] };

async function getList<T>(path: string): Promise<T[]> {
  const response = await authedFetch(path);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The list of hosts could not be loaded.");
  return result.data ?? [];
}

export async function loadHostList(companyId: string): Promise<HostList> {
  const [departments, hosts] = await Promise.all([
    getList<DepartmentOption>(`/api/departments?company_id=${companyId}`),
    getList<HostOption>(`/api/hosts?company_id=${companyId}`),
  ]);
  return { departments, hosts };
}

/** Stores a visitor photo as signed-in staff and returns its key. */
export async function uploadVisitorPhoto(companyId: string, photo: File): Promise<string> {
  const form = new FormData();
  form.append("file", await compressImage(photo));
  form.append("companyId", companyId);
  const response = await authedFetch("/api/upload", { method: "POST", body: form });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The photo could not be saved. Try again.");
  return result.photoKey;
}
