"use client";

import { useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, UserCircle } from "lucide-react";
import { CodeField, VISIT_CODE_LENGTH } from "@/components/CodeField";
import { PublicPage } from "@/components/PublicPage";
import { ActionButton } from "@/components/ui/action-button";
import { Notice } from "@/components/ui/states";
import { userMessage } from "@/lib/user-message";
import { VisitorClient } from "@/lib/visitor-client";

type ConfirmVisitor = { name: string; purpose: string | null; confirmed: boolean };

export default function HostConfirmPage() {
  const { companyId } = useParams<{ companyId: string }>();
  const client = useMemo(() => new VisitorClient(companyId), [companyId]);

  const [code, setCode] = useState("");
  const [visitor, setVisitor] = useState<ConfirmVisitor | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const submitCode = async (action: "verify" | "confirm") => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await client.post<{ visitor: ConfirmVisitor }>(
        "/api/host-confirm",
        { code, action },
        "The visit was not confirmed. Try again."
      );
      setVisitor(result.visitor);
    } catch (reason) {
      setError(userMessage(reason, "The visit was not confirmed. Try again."));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const findVisitor = (event: React.FormEvent) => {
    event.preventDefault();
    if (code.length !== VISIT_CODE_LENGTH) {
      setError(`Enter all ${VISIT_CODE_LENGTH} digits of the visit code.`);
      return;
    }
    void submitCode("verify");
  };

  const startOver = () => {
    setVisitor(null);
    setCode("");
    setError(null);
  };

  if (visitor?.confirmed) {
    return (
      <PublicPage
        icon={<CheckCircle2 aria-hidden="true" />}
        eyebrow="Thank you"
        title="Visit confirmed"
        description={`It is recorded that ${visitor.name} reached you.`}
      >
        <ActionButton tone="secondary" size="lg" className="w-full" onClick={startOver}>
          Confirm another visitor
        </ActionButton>
      </PublicPage>
    );
  }

  if (visitor) {
    return (
      <PublicPage
        icon={<UserCircle aria-hidden="true" />}
        eyebrow="Is this your visitor?"
        title={visitor.name}
        description={`Purpose: ${visitor.purpose || "not given"}`}
      >
        {error && <Notice tone="error">{error}</Notice>}
        <ActionButton
          size="lg"
          className="w-full"
          onClick={() => void submitCode("confirm")}
          busy={busy}
          busyLabel="Confirming..."
        >
          Yes, this visitor reached me
        </ActionButton>
        <ActionButton
          tone="secondary"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={startOver}
        >
          No, enter another code
        </ActionButton>
      </PublicPage>
    );
  }

  return (
    <PublicPage
      eyebrow="For hosts"
      title="Confirm your visitor"
      description="Ask your visitor for the code they used at the gate."
    >
      <form onSubmit={findVisitor} className="space-y-4" noValidate>
        <CodeField
          id="host-visit-code"
          label="6-digit visit code"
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
          busyLabel="Finding the visitor..."
        >
          Find visitor
        </ActionButton>
      </form>
    </PublicPage>
  );
}
