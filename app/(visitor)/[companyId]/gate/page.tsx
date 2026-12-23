"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useGateCheckIn } from "./_hooks/useGateCheckIn";
import { GateLoadingState } from "./_components/GateLoadingState";
import { GateAccessDenied } from "./_components/GateAccessDenied";
import { GateSubmitted } from "./_components/GateSubmitted";
import { GateCheckInForm } from "./_components/GateCheckInForm";

function CheckInFormContent() {
  const params = useParams();
  const searchParams = useSearchParams();

  const companyId = params.companyId as string;
  const urlGateId = searchParams.get("gateId");

  const {
    config,
    accessDenied,
    pass,
    error,
    customAnswers,
    setCustomAnswers,
    isSubmitting,
    newVisitor,
    setNewVisitor,
    handleImageCapture,
    handleSubmit,
  } = useGateCheckIn({ companyId, urlGateId });

  if (accessDenied) {
    return <GateAccessDenied />;
  }

  if (!config) {
    return <GateLoadingState />;
  }

  if (pass) {
    return <GateSubmitted pass={pass} />;
  }

  return (
    <GateCheckInForm
      rules={config.rules}
      departments={config.departments}
      hosts={config.hosts}
      error={error}
      newVisitor={newVisitor}
      setNewVisitor={setNewVisitor}
      customAnswers={customAnswers}
      setCustomAnswers={setCustomAnswers}
      isSubmitting={isSubmitting}
      handleImageCapture={handleImageCapture}
      handleSubmit={handleSubmit}
    />
  );
}

export default function PublicGateCheckInWrapper() {
  return (
    <div className="min-h-screen bg-[#0D2842] p-4 py-8 flex items-center justify-center relative overflow-hidden">
      <div
        className="pointer-events-none absolute right-0 bottom-0 w-0 h-0 border-solid border-transparent border-[#0A7BA7]/25"
        style={{ borderWidth: "0 0 240px 240px" }}
        aria-hidden="true"
      />

      <Suspense
        fallback={
          <div className="flex flex-col items-center z-10">
            <Loader2 className="w-10 h-10 animate-spin text-[#F68220] mb-4" />
          </div>
        }
      >
        <CheckInFormContent />
      </Suspense>
    </div>
  );
}
