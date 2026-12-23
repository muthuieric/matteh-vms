"use client";

import { useRef, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, LogOut } from "lucide-react";
import { CodeField, VISIT_CODE_LENGTH } from "@/components/CodeField";
import { PublicPage } from "@/components/PublicPage";
import { PublicPageError, PublicPageLoading } from "@/components/PublicPageState";
import { ActionButton } from "@/components/ui/action-button";
import { Notice } from "@/components/ui/states";
import { useCompanyConfig } from "@/hooks/useCompanyConfig";
import { userMessage } from "@/lib/user-message";

type CheckoutVisitor = { name: string; checkedInAt: string | null };

export default function PublicCheckOutPage() {
  const { companyId } = useParams<{ companyId: string }>();
  const { client, config, error: loadError, loading, reload } = useCompanyConfig(companyId);

  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [visitor, setVisitor] = useState<CheckoutVisitor | null>(null);
  const [checkedOutName, setCheckedOutName] = useState<string | null>(null);

  const submitCode = async (action: "verify" | "checkout") => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await client.post<{ visitor: CheckoutVisitor }>(
        "/api/visitors/checkout",
        { code, action },
        "You were not checked out. Try again, or speak to the guard."
      );
      if (action === "verify") setVisitor(result.visitor);
      else setCheckedOutName(result.visitor.name);
    } catch (reason) {
      setError(userMessage(reason, "You were not checked out. Try again, or speak to the guard."));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const findVisit = (event: React.FormEvent) => {
    event.preventDefault();
    if (code.length !== VISIT_CODE_LENGTH) {
      setError(`Enter all ${VISIT_CODE_LENGTH} digits of your visit code.`);
      return;
    }
    void submitCode("verify");
  };

  if (!config) {
    if (!loadError) return <PublicPageLoading />;
    return (
      <PublicPageError
        message={loadError}
        advice="Try again, or ask the guard at the gate to check you out."
        onRetry={() => void reload()}
        retrying={loading}
      />
    );
  }

  if (checkedOutName) {
    return (
      <PublicPage
        icon={<CheckCircle2 aria-hidden="true" />}
        eyebrow="You are checked out"
        title={`Goodbye, ${checkedOutName.split(" ")[0]}`}
        description={`Your visit to ${config.rules.name} is closed. Travel safely.`}
      />
    );
  }

  if (visitor) {
    return (
      <PublicPage eyebrow={config.rules.name} title="Is this you?">
        <dl className="m-0 divide-y divide-[#DCE2EA] rounded-xl border border-[#DCE2EA] bg-[#F5F7FA] px-4 text-sm">
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-[#4A5B70]">Name</dt>
            <dd className="m-0 min-w-0 break-words text-right font-bold text-[#0D2842]">
              {visitor.name}
            </dd>
          </div>
          {visitor.checkedInAt && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-[#4A5B70]">Arrived at</dt>
              <dd className="m-0 font-bold text-[#0D2842]">
                {new Date(visitor.checkedInAt).toLocaleTimeString("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </dd>
            </div>
          )}
        </dl>
        {error && <Notice tone="error">{error}</Notice>}
        <ActionButton
          size="lg"
          className="w-full"
          onClick={() => void submitCode("checkout")}
          busy={busy}
          busyLabel="Checking out..."
        >
          Yes, check me out
        </ActionButton>
        <ActionButton
          tone="secondary"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => {
            setVisitor(null);
            setCode("");
            setError(null);
          }}
        >
          Not me, enter another code
        </ActionButton>
      </PublicPage>
    );
  }

  return (
    <PublicPage
      icon={<LogOut aria-hidden="true" />}
      eyebrow={config.rules.name}
      title="Check out"
    >
      <form onSubmit={findVisit} className="space-y-4" noValidate>
        <CodeField
          id="visit-code"
          label="Your 6-digit visit code"
          hint="It is in the SMS you received and on your visitor pass."
          value={code}
          error={error}
          onChange={(value) => {
            setCode(value);
            setError(null);
          }}
        />
        <ActionButton
          type="submit"
          size="lg"
          className="w-full"
          busy={busy}
          busyLabel="Finding your visit..."
        >
          Continue
        </ActionButton>
      </form>
    </PublicPage>
  );
}
