"use client";

import { Suspense, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Clock } from "lucide-react";
import { PublicPage } from "@/components/PublicPage";
import { PublicPageError, PublicPageLoading } from "@/components/PublicPageState";
import { VisitorForm, type VisitorDetails } from "@/components/VisitorForm";
import { useCompanyConfig } from "@/hooks/useCompanyConfig";
import { isValidKenyanPhone, normalizeKenyanPhone } from "@/lib/validation";

type Registered = { name: string; getsCode: boolean };

function GateCheckIn() {
  const { companyId } = useParams<{ companyId: string }>();
  const gateId = useSearchParams().get("gateId");
  const { client, config, error, loading, reload } = useCompanyConfig(companyId);
  const [registered, setRegistered] = useState<Registered | null>(null);

  if (registered) {
    return (
      <PublicPage
        icon={<Clock aria-hidden="true" />}
        eyebrow="You are registered"
        title="Waiting for the guard"
        description={
          registered.getsCode
            ? "The guard will text a code to your phone. Tell them the code to be let in, and keep it: you need it to check out."
            : "The guard will confirm your details and let you in. Tell them when you leave."
        }
      >
        <p className="m-0 text-center text-base text-[#26384D]">
          Give the guard your name:{" "}
          <strong className="break-words text-[#0D2842]">{registered.name}</strong>
        </p>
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

  const register = async (details: VisitorDetails, photo: File | null) => {
    const photoKey = photo ? await client.uploadPhoto(photo) : null;

    // The server applies the building rules and the restriction list, and
    // refuses the visit if either cannot be checked.
    await client.post(
      "/api/visitors/register",
      { ...details, photoKey, gateId: gateId || null },
      "You were not registered. Try again, or speak to the guard."
    );
    setRegistered({
      name: details.name.trim(),
      getsCode:
        config.rules.askPhone && isValidKenyanPhone(normalizeKenyanPhone(details.phone)),
    });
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
        onReadId={(file) => client.readId(file)}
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
