"use client";

import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { PublicPageError, PublicPageLoading } from "@/components/PublicPageState";
import { VisitCode } from "@/components/VisitCode";
import { VisitorForm, type VisitorDetails } from "@/components/VisitorForm";
import { useCompanyConfig } from "@/hooks/useCompanyConfig";

type GatePass = { token: string; code: string };

function GateCheckIn() {
  const { companyId } = useParams<{ companyId: string }>();
  const gateId = useSearchParams().get("gateId");
  const { client, config, error, loading, reload } = useCompanyConfig(companyId);
  const [pass, setPass] = useState<GatePass | null>(null);

  if (pass) {
    return (
      <PublicPage
        icon={<CheckCircle2 aria-hidden="true" />}
        eyebrow="Waiting for the guard"
        title="You are registered"
        description="Show this QR code to the guard to be let in. Keep the visit code: you need it to check out."
      >
        <VisitCode pass={pass} />
      </PublicPage>
    );
  }

  if (!config) {
    if (!error) return <PublicPageLoading />;
    return (
      <PublicPageError
        message={error}
        advice="Try again, or ask the guard at the gate to register you."
        onRetry={() => void reload()}
        retrying={loading}
      />
    );
  }

  const readId = async (file: File) => {
    const result = await client.postImage<{ data: { name?: string; id_number?: string } }>(
      "/api/ocr",
      file,
      "The card could not be read. Type the details below."
    );
    return result.data;
  };

  const register = async (details: VisitorDetails, photo: File | null) => {
    const stored = photo
      ? await client.postImage<{ photoKey: string }>(
          "/api/upload",
          photo,
          "The photo could not be saved. Try again."
        )
      : null;

    // The server applies the building rules and the restriction list, and
    // refuses the visit if either cannot be checked.
    const result = await client.post<{ visitor: { pass: GatePass } }>(
      "/api/visitors/register",
      { ...details, photoKey: stored?.photoKey ?? null, gateId: gateId || null },
      "You were not registered. Try again, or speak to the guard."
    );
    setPass(result.visitor.pass);
  };

  return (
    <PublicPage
      eyebrow="Welcome to"
      title={config.rules.name}
      description="Fill in this form to register your visit."
    >
      <VisitorForm
        rules={config.rules}
        departments={config.departments}
        hosts={config.hosts}
        filledBy="visitor"
        onReadId={readId}
        onSubmit={register}
        submitLabel="Register my visit"
      />
    </PublicPage>
  );
}

export default function PublicGateCheckInPage() {
  return (
    <Suspense fallback={<PublicPageLoading />}>
      <GateCheckIn />
    </Suspense>
  );
}
