"use client";

import { ChangePasswordPanel } from "@/components/ChangePasswordPanel";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/ui/list-tools";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";

export default function SuperAdminSettingsPage() {
  const { user, profile } = useCompanyProfile();

  return (
    <>
      <PageHeader
        sectionLabel="Platform"
        title="Account settings"
        description="Your details and your password."
      />

      <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
        <Panel title="Your account">
          <dl className="m-0 divide-y divide-[#DCE2EA] px-4 text-sm sm:px-6">
            {[
              ["Name", profile?.full_name],
              ["Email", profile?.email || user?.email],
              ["Role", "Platform administrator"],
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
        <ChangePasswordPanel />
      </div>
    </>
  );
}
