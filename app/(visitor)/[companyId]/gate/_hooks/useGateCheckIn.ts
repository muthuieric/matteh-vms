"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { compressImage } from "@/lib/image-compression";
import { useToast } from "@/components/ui/toast";

type CustomField = {
  id: string;
  label: string;
  active: boolean;
};

type Department = { id: string; name: string };
type Host = { id: string; name: string; phone: string; email: string; department_id: string };

type NewVisitor = {
  name: string;
  phone: string;
  id_number: string;
  doc_type: string;
  host_id: string;
  purpose: string;
  vehicle_reg: string;
};

type Rules = {
  requirePhoto: boolean;
  askPhone: boolean;
  askId: boolean;
  askHost: boolean;
  askPurpose: boolean;
  askVehicle: boolean;
};

interface UseGateCheckInProps {
  companyId: string;
  urlGateId: string | null;
}

export function useGateCheckIn({ companyId, urlGateId }: UseGateCheckInProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [companyName, setCompanyName] = useState("");
  const [accessDenied, setAccessDenied] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [rules, setRules] = useState<Rules>({
    requirePhoto: false,
    askPhone: true,
    askId: true,
    askHost: false,
    askPurpose: false,
    askVehicle: false,
  });

  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newVisitor, setNewVisitor] = useState<NewVisitor>({
    name: "",
    phone: "",
    id_number: "",
    doc_type: "National ID",
    host_id: "",
    purpose: "",
    vehicle_reg: "",
  });

  const [departments, setDepartments] = useState<Department[]>([]);
  const [hosts, setHosts] = useState<Host[]>([]);

  useEffect(() => {
    const fetchCompanyData = async () => {
      if (!companyId) return;

      const { data: company, error } = await supabase
        .from("companies")
        .select(
          "name, is_locked, subscription_ends_at, require_photo, ask_phone, ask_id, ask_host, ask_purpose, ask_vehicle, custom_fields"
        )
        .eq("id", companyId)
        .single();

      if (error || !company) {
        setAccessDenied(true);
        setLoading(false);
        return;
      }

      if (company.is_locked) {
        setAccessDenied(true);
        setLoading(false);
        return;
      }

      setCompanyName(company.name);
      setRules({
        requirePhoto: company.require_photo || false,
        askPhone: company.ask_phone !== false,
        askId: company.ask_id !== false,
        askHost: company.ask_host || false,
        askPurpose: company.ask_purpose || false,
        askVehicle: company.ask_vehicle || false,
      });

      if (company.custom_fields) {
        const activeFields = (company.custom_fields as CustomField[]).filter((f) => f.active);
        setCustomFields(activeFields);
      }

      try {
        const deptsRes = await fetch(`/api/departments?company_id=${companyId}`);
        if (deptsRes.ok) {
          const deptsJson = await deptsRes.json();
          if (deptsJson.data) setDepartments(deptsJson.data);
        }

        const hostsRes = await fetch(`/api/hosts?company_id=${companyId}`);
        if (hostsRes.ok) {
          const hostsJson = await hostsRes.json();
          if (hostsJson.data) setHosts(hostsJson.data);
        }
      } catch (err) {
        toast({
          type: "error",
          title: "Unable to load visitor details",
          description: err instanceof Error ? err.message : "Please refresh and try again.",
        });
      }

      setLoading(false);
    };

    fetchCompanyData();
  }, [companyId, toast]);

  const handleImageCapture = async (file: File) => {
    try {
      const compressedFile = await compressImage(file);
      const reader = new FileReader();
      reader.readAsDataURL(compressedFile);

      reader.onloadend = async () => {
        const base64data = reader.result;
        const response = await fetch("/api/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64data }),
        });

        const result = await response.json();

        if (result.success && result.data) {
          setNewVisitor((prev) => ({
            ...prev,
            name: result.data.FullName || prev.name,
            id_number: result.data.IDNumber || prev.id_number,
          }));
        } else {
          alert("Could not read the ID clearly. Please type it manually.");
        }
      };
    } catch {
      alert("Error scanning ID. Please try manually.");
    }
  };

  const checkRedFlags = async (
    finalPhone: string | null,
    idNumber: string,
    visitorName: string,
    askId: boolean,
    askPhone: boolean
  ): Promise<{ isBanned: boolean; flag: Record<string, unknown> | null }> => {
    const redFlagsRes = await fetch(`/api/red-flags?company_id=${companyId}`);
    if (!redFlagsRes.ok) return { isBanned: false, flag: null };

    const redFlagsJson = await redFlagsRes.json();
    const blacklisted = redFlagsJson.data || [];

    if (blacklisted.length === 0) return { isBanned: false, flag: null };

    const flag = blacklisted.find((f: Record<string, unknown>) => {
      const flagIdNumber = String(f.id_number ?? "");
      const flagPhone = String(f.phone ?? "");
      const flagName = String(f.name ?? "");

      const matchId =
        askId &&
        flagIdNumber &&
        idNumber &&
        flagIdNumber.trim() === idNumber.trim();
      const matchPhone =
        askPhone &&
        flagPhone &&
        finalPhone &&
        flagPhone.trim() === finalPhone.trim();
      const matchName =
        flagName &&
        visitorName &&
        flagName.trim().toLowerCase() === visitorName.trim().toLowerCase();

      if (matchId || matchPhone) return true;

      if (matchName) {
        const hasDifferentId =
          askId &&
          idNumber &&
          flagIdNumber &&
          idNumber.trim() !== flagIdNumber.trim();
        const hasDifferentPhone =
          askPhone &&
          finalPhone &&
          flagPhone &&
          finalPhone.trim() !== flagPhone.trim();

        if (hasDifferentId || hasDifferentPhone) return false;
        return true;
      }
      return false;
    });

    return { isBanned: !!flag, flag: flag || null };
  };

  const uploadPhoto = async (selfieFile: File | null): Promise<string | null> => {
    if (!selfieFile) return null;

    const compressedFile = await compressImage(selfieFile);

    const formDataPayload = new FormData();
    formDataPayload.append("file", compressedFile);
    formDataPayload.append("companyId", companyId);

    const uploadRes = await fetch("/api/upload", {
      method: "POST",
      body: formDataPayload,
    });

    const uploadData = await uploadRes.json();
    if (uploadData.success) {
      return uploadData.url;
    }

    throw new Error(
      uploadData.error ||
        uploadData.message ||
        "Backend rejected the photo for an unknown reason."
    );
  };

  const handleSubmit = async (
    visitor: NewVisitor,
    agreedToTerms: boolean,
    selfieFile: File | null,
    hostSearchQuery: string,
    customAnswers: Record<string, string>
  ) => {
    if (!agreedToTerms) {
      alert("You must agree to the Terms and Conditions to proceed.");
      return;
    }

    if (rules.requirePhoto && !selfieFile) {
      alert("A security photo is required by building management.");
      return;
    }

    if (rules.askHost && !visitor.host_id) {
      alert("Please select a valid host from the dropdown list.");
      return;
    }

    setIsSubmitting(true);
    let uploadedPhotoUrl = null;

    try {
      let finalPhone = null;
      if (rules.askPhone && visitor.phone) {
        finalPhone = visitor.phone.startsWith("+")
          ? visitor.phone
          : `+${visitor.phone}`;
      }

      const isBanned = await checkRedFlags(
        finalPhone,
        visitor.id_number,
        visitor.name,
        rules.askId,
        rules.askPhone
      );

      if (isBanned.isBanned) {
        alert(
          `ACCESS DENIED: You are restricted from entering the premises.\n\nReason: ${isBanned.flag?.reason}`
        );
        setIsSubmitting(false);
        return;
      }

      if (selfieFile) {
        uploadedPhotoUrl = await uploadPhoto(selfieFile);
      }

      const { error } = await supabase.from("visitors").insert([
        {
          company_id: companyId,
          name: visitor.name,
          phone: finalPhone,
          document_type: rules.askId ? visitor.doc_type : null,
          id_number: rules.askId ? visitor.id_number : null,
          host_id: rules.askHost && visitor.host_id ? visitor.host_id : null,
          host_name: rules.askHost && visitor.host_id ? hostSearchQuery : null,
          purpose: rules.askPurpose ? visitor.purpose : null,
          vehicle_reg: rules.askVehicle ? visitor.vehicle_reg : null,
          status: "pending",
          photo_url: uploadedPhotoUrl,
          custom_data: customAnswers,
          gate_id: urlGateId || null,
        },
      ]);

      if (error) throw error;

      if (rules.askHost && visitor.host_id) {
        const selectedHost = hosts.find((h) => h.id === visitor.host_id);

        if (selectedHost && selectedHost.email) {
          try {
            await fetch("/api/notify-host", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                hostEmail: selectedHost.email,
                hostName: selectedHost.name,
                visitorName: visitor.name,
                visitorPhone: finalPhone || "Not provided",
                companyName: companyName,
                purpose: visitor.purpose || "Not stated",
                visitorPhoto: uploadedPhotoUrl,
                companyId: companyId,
              }),
            });
          } catch (notifyError) {
            toast({
              type: "error",
              title: "Host notification failed",
              description:
                notifyError instanceof Error
                  ? notifyError.message
                  : "The visitor was checked in, but the host could not be notified.",
            });
          }
        }
      }

      setSubmitted(true);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Failed to submit registration.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    loading,
    companyName,
    accessDenied,
    submitted,
    rules,
    customFields,
    customAnswers,
    setCustomAnswers,
    isSubmitting,
    newVisitor,
    setNewVisitor,
    departments,
    hosts,
    handleImageCapture,
    handleSubmit,
  };
}
