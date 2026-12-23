"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, Trash2 } from "lucide-react";
import { ChangePasswordPanel } from "@/components/ChangePasswordPanel";
import { CompanyLogo } from "@/components/CompanyLogo";
import { PageHeader } from "@/components/PageHeader";
import { ActionButton } from "@/components/ui/action-button";
import { ConfirmDialog } from "@/components/ui/dialogs";
import { Panel } from "@/components/ui/list-tools";
import { useAction } from "@/hooks/useAction";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { requestJson } from "@/lib/request-json";

export default function SettingsPage() {
  const { user, profile, company, companyId, refresh } = useCompanyProfile();
  const { busy, run } = useAction();
  const logoInput = useRef<HTMLInputElement>(null);
  const [removingLogo, setRemovingLogo] = useState(false);

  const logoUrl = company?.logo_url ?? null;

  /** Without a file the route removes the logo. */
  const saveLogo = (file: File | null) =>
    run(
      "logo",
      async () => {
        const form = new FormData();
        if (file) form.append("file", file);
        form.append("companyId", companyId ?? "");
        await requestJson("/api/companies/branding", "The logo was not saved.", {
          method: "POST",
          body: form,
        });
        await refresh();
      },
      {
        success: file ? "Logo saved" : "Logo removed",
        failure: file ? "Logo not saved" : "Logo not removed",
      }
    );

  return (
    <>
      <PageHeader
        sectionLabel="Settings"
        title="Account settings"
        description="Your details, your building's logo and your password."
      />

      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="space-y-4 sm:space-y-6">
          <Panel title="Your account">
            <dl className="m-0 divide-y divide-[#DCE2EA] px-4 text-sm sm:px-6">
              {[
                ["Name", profile?.full_name],
                ["Email", profile?.email || user?.email],
                ["Building", company?.name],
                ["Role", "Building administrator"],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3">
                  <dt className="text-[#4A5B70]">{label}</dt>
                  <dd className="m-0 min-w-0 break-words text-right font-semibold text-[#0D2842]">
                    {value || "—"}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title="Building logo" description="PNG, JPG, WebP or GIF. A square image fits best.">
            <div className="flex flex-wrap items-center gap-4 p-4 sm:px-6">
              <CompanyLogo src={logoUrl} name={company?.name ?? ""} size={64} />
              <input
                ref={logoInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void saveLogo(file);
                }}
              />
              <ActionButton
                tone="secondary"
                disabled={!companyId || busy !== null}
                busy={busy === "logo"}
                busyLabel="Saving..."
                onClick={() => logoInput.current?.click()}
              >
                <ImageIcon aria-hidden="true" /> {logoUrl ? "Replace logo" : "Choose logo"}
              </ActionButton>
              {logoUrl && (
                <ActionButton
                  tone="dangerOutline"
                  disabled={busy !== null}
                  onClick={() => setRemovingLogo(true)}
                >
                  <Trash2 aria-hidden="true" /> Remove
                </ActionButton>
              )}
            </div>
          </Panel>
        </div>

        <ChangePasswordPanel />
      </div>

      <ConfirmDialog
        isOpen={removingLogo}
        title="Remove the logo?"
        description="Your building's first letter is shown instead. You can add a logo again at any time."
        confirmLabel="Remove logo"
        busyLabel="Removing..."
        destructive
        onConfirm={() => saveLogo(null)}
        onClose={() => setRemovingLogo(false)}
      />
    </>
  );
}
