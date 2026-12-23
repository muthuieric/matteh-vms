"use client";

import { useEffect, useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { VisitorClient } from "@/lib/visitor-client";
import type { PublicCompanyConfig } from "@/lib/visitors/types";

export type NewVisitor = {
  name: string;
  phone: string;
  id_number: string;
  doc_type: string;
  host_id: string;
  purpose: string;
  vehicle_reg: string;
};

export type GatePass = { token: string; code: string };

interface UseGateCheckInProps {
  companyId: string;
  urlGateId: string | null;
}

export function useGateCheckIn({ companyId, urlGateId }: UseGateCheckInProps) {
  const { toast } = useToast();
  const client = useMemo(() => new VisitorClient(companyId), [companyId]);

  const [config, setConfig] = useState<PublicCompanyConfig | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [pass, setPass] = useState<GatePass | null>(null);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newVisitor, setNewVisitor] = useState<NewVisitor>({
    name: "",
    phone: "",
    id_number: "",
    doc_type: "National ID",
    host_id: "",
    purpose: "",
    vehicle_reg: "",
  });

  useEffect(() => {
    let active = true;
    client
      .loadConfig()
      .then((loaded) => active && setConfig(loaded))
      .catch(() => active && setAccessDenied(true));
    return () => {
      active = false;
    };
  }, [client]);

  const handleImageCapture = async (file: File) => {
    try {
      const result = await client.postImage<{ data: { name: string; id_number: string } }>(
        "/api/ocr",
        file,
        "Could not read the ID clearly. Please type it manually."
      );
      setNewVisitor((prev) => ({
        ...prev,
        name: result.data.name || prev.name,
        id_number: result.data.id_number || prev.id_number,
      }));
    } catch (err) {
      toast({
        type: "error",
        title: "Scan failed",
        description: err instanceof Error ? err.message : "Please type your details manually.",
      });
    }
  };

  const handleSubmit = async (
    visitor: NewVisitor,
    agreedToTerms: boolean,
    selfieFile: File | null
  ) => {
    if (!config) return;
    if (!agreedToTerms) {
      setError("You must agree to the Terms and Conditions to proceed.");
      return;
    }
    if (config.rules.requirePhoto && !selfieFile) {
      setError("A security photo is required by building management.");
      return;
    }
    if (config.rules.askHost && !visitor.host_id) {
      setError("Please select a host from the list.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const photo = selfieFile
        ? await client.postImage<{ photoKey: string }>(
            "/api/upload",
            selfieFile,
            "The photo could not be saved. Please try again."
          )
        : null;

      // The server applies the building rules and the restriction list, and
      // refuses the visit if either cannot be checked.
      const result = await client.post<{ visitor: { pass: GatePass } }>(
        "/api/visitors/register",
        {
          name: visitor.name,
          phone: visitor.phone ? `+${visitor.phone.replace(/^\+/, "")}` : "",
          documentType: visitor.doc_type,
          idNumber: visitor.id_number,
          hostId: visitor.host_id || null,
          purpose: visitor.purpose,
          vehicleReg: visitor.vehicle_reg,
          photoKey: photo?.photoKey ?? null,
          customData: customAnswers,
          gateId: urlGateId || null,
        },
        "Registration failed. Please speak to the guard."
      );
      setPass(result.visitor.pass);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Registration failed. Please speak to the guard."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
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
  };
}
