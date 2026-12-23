"use client";

import { compressIdPhoto, compressImage } from "@/lib/image-compression";
import type { ScannedId } from "@/lib/visitors/id-card-text";
import type { PublicCompanyConfig } from "@/lib/visitors/types";

async function readError(response: Response, fallback: string): Promise<string> {
  const result = (await response.json().catch(() => null)) as { error?: string } | null;
  return result?.error || fallback;
}

/** Calls the visitor routes from a public page. */
export class VisitorClient {
  private token: string | null = null;

  constructor(readonly companyId: string) {}

  async loadConfig(): Promise<PublicCompanyConfig> {
    const response = await fetch(
      `/api/public/company-config?companyId=${encodeURIComponent(this.companyId)}`,
      { cache: "no-store" }
    );
    if (!response.ok) {
      throw new Error(await readError(response, "This building's page could not be loaded."));
    }
    const config = (await response.json()) as PublicCompanyConfig;
    this.token = config.token;
    return config;
  }

  private async send<T>(path: string, init: RequestInit, fallback: string): Promise<T> {
    // A gate tablet stays open all day, so an expired token is renewed once.
    for (let attempt = 0; ; attempt++) {
      if (!this.token) await this.loadConfig();
      const headers = new Headers(init.headers);
      headers.set("X-Visitor-Token", this.token!);
      const response = await fetch(path, { ...init, headers });
      if (response.ok) return (await response.json()) as T;
      if (response.status !== 401 || attempt > 0) {
        throw new Error(await readError(response, fallback));
      }
      this.token = null;
    }
  }

  post<T>(path: string, body: Record<string, unknown>, fallback: string): Promise<T> {
    return this.send<T>(
      path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, companyId: this.companyId }),
      },
      fallback
    );
  }

  /** Reads the name and number from an ID card photo. */
  async readId(file: File): Promise<ScannedId> {
    const result = await this.postImage<{ data: ScannedId }>(
      "/api/ocr",
      await compressIdPhoto(file),
      "The card could not be read. Type the details below."
    );
    return result.data;
  }

  /** Stores the visitor's photo and returns its key. */
  async uploadPhoto(photo: File): Promise<string> {
    const stored = await this.postImage<{ photoKey: string }>(
      "/api/upload",
      await compressImage(photo),
      "The photo could not be saved. Try again."
    );
    return stored.photoKey;
  }

  private async postImage<T>(path: string, file: File, fallback: string): Promise<T> {
    const form = new FormData();
    form.append("file", file);
    form.append("companyId", this.companyId);
    return this.send<T>(path, { method: "POST", body: form }, fallback);
  }
}
