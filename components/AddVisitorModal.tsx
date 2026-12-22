"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Camera, Loader2, X, UserCircle, ScanLine } from "lucide-react";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { compressImage } from "@/lib/image-compression";
import { authedFetch } from "@/lib/client-api";
import { useToast } from "@/components/ui/toast";

type CustomField = {
  id: string;
  label: string;
  active: boolean;
};

export interface AddVisitorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated?: () => void | Promise<void>;
  companyId: string | null;
  requirePhoto: boolean;
  askPhone: boolean;
  askId: boolean;
  askHost?: boolean;
  askPurpose?: boolean;
  askVehicle?: boolean;
  guardGateId?: string | null;
}

export default function AddVisitorModal({
  isOpen,
  onClose,
  onCreated,
  companyId,
  requirePhoto,
  askPhone,
  askId,
  askHost = false,
  askPurpose = false,
  askVehicle = false,
  guardGateId = null,
}: AddVisitorModalProps) {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newVisitor, setNewVisitor] = useState({
    name: "",
    phone: "",
    id_number: "",
    doc_type: "National ID",
    host_id: "",
    purpose: "",
    vehicle_reg: "",
  });

  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [customAnswers, setCustomAnswers] = useState<Record<string, string>>({});

  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [hosts, setHosts] = useState<{ id: string; name: string; department_id: string }[]>([]);

  const [hostSearchQuery, setHostSearchQuery] = useState("");
  const [isHostDropdownOpen, setIsHostDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);

  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [agreedToTerms, setAgreedToTerms] = useState(false);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsHostDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const fetchCustomFields = async () => {
      if (!companyId || !isOpen) return;
      const { data } = await supabase
        .from("companies")
        .select("custom_fields")
        .eq("id", companyId)
        .single();

      if (data?.custom_fields) {
        const activeFields = (data.custom_fields as CustomField[]).filter((f) => f.active);
        setCustomFields(activeFields);
      }
    };

    const fetchDepartmentsAndHosts = async () => {
      if (!companyId || !isOpen) return;
      try {
        const deptsRes = await authedFetch(`/api/departments?company_id=${companyId}`);
        if (deptsRes.ok) {
          const deptsJson = await deptsRes.json();
          if (deptsJson.data) setDepartments(deptsJson.data);
        }

        const hostsRes = await authedFetch(`/api/hosts?company_id=${companyId}`);
        if (hostsRes.ok) {
          const hostsJson = await hostsRes.json();
          if (hostsJson.data) setHosts(hostsJson.data);
        }
      } catch (error) {
        toast({
          type: "error",
          title: "Unable to load visitor details",
          description: error instanceof Error ? error.message : "Please try again.",
        });
      }
    };

    fetchCustomFields();
    fetchDepartmentsAndHosts();
  }, [companyId, isOpen, toast]);

  const filteredDepartments = departments
    .map((dept) => {
      const deptHosts = hosts.filter(
        (h) =>
          h.department_id === dept.id &&
          h.name.toLowerCase().includes(hostSearchQuery.toLowerCase())
      );
      return { ...dept, hosts: deptHosts };
    })
    .filter((dept) => dept.hosts.length > 0);

  if (!isOpen) return null;

  const handleImageCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);

    try {
      const compressedFile = await compressImage(file);

      const formDataPayload = new FormData();
      formDataPayload.append("file", compressedFile);

      const response = await authedFetch("/api/ocr", {
        method: "POST",
        body: formDataPayload,
      });

      const result = await response.json();

      if (response.ok && result.success && result.data) {
        setNewVisitor((prev) => ({
          ...prev,
          name: result.data.name || prev.name,
          id_number: result.data.id_number || prev.id_number,
        }));
      } else {
        toast({
          type: "error",
          title: "Scan unreadable",
          description: "Could not read the ID clearly. Please type it manually.",
        });
      }
    } catch (error) {
      toast({
        type: "error",
        title: "Scan failed",
        description:
          error instanceof Error ? error.message : "Error scanning ID. Please try manually.",
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleAddVisitor = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!companyId) {
      toast({
        type: "error",
        title: "Missing assignment",
        description: "Could not identify your building assignment. Please refresh the page.",
      });
      return;
    }

    if (!agreedToTerms) {
      toast({
        type: "error",
        title: "Consent required",
        description: "You must agree to the Terms and Conditions to register.",
      });
      return;
    }

    if (requirePhoto && !selfieFile) {
      toast({
        type: "error",
        title: "Photo required",
        description: "A security photo is required by building management.",
      });
      return;
    }

    if (askHost && !newVisitor.host_id) {
      toast({
        type: "error",
        title: "Host required",
        description: "Please select a valid host from the dropdown list.",
      });
      return;
    }

    setIsSubmitting(true);
    let uploadedPhotoUrl: string | null = null;

    try {
      let finalPhone: string | null = null;
      if (askPhone && newVisitor.phone) {
        finalPhone = newVisitor.phone.startsWith("+")
          ? newVisitor.phone
          : `+${newVisitor.phone}`;
      }

      // Server-side red-flag check: the blacklist itself (names, ID numbers,
      // phones) is never sent to the browser.
      const redFlagsRes = await authedFetch("/api/red-flags/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          phone: askPhone ? finalPhone : undefined,
          idNumber: askId ? newVisitor.id_number || undefined : undefined,
          vehicleReg: newVisitor.vehicle_reg || undefined,
        }),
      });
      if (redFlagsRes.ok) {
        const check = await redFlagsRes.json();
        if (check.matched) {
          toast({
            type: "error",
            title: "Access denied",
            description: `Visitor restricted: ${check.flags?.[0]?.reason ?? "Restricted by management"}`,
          });
          setIsSubmitting(false);
          return;
        }
      }

      if (selfieFile) {
        const compressedFile = await compressImage(selfieFile);

        const formDataPayload = new FormData();
        formDataPayload.append("file", compressedFile);
        formDataPayload.append("companyId", companyId);

        const uploadRes = await authedFetch("/api/upload", {
          method: "POST",
          body: formDataPayload,
        });

        const uploadData = await uploadRes.json().catch(() => ({}));
        if (uploadRes.ok && uploadData.success && uploadData.url) {
          uploadedPhotoUrl = uploadData.url;
        } else {
          throw new Error(uploadData.error || "Failed to securely upload security photo.");
        }
      }

      const finalGateId =
        guardGateId && guardGateId !== "" && guardGateId !== "unassigned" ? guardGateId : null;

      const { error } = await supabase.from("visitors").insert([
        {
          company_id: companyId,
          name: newVisitor.name,
          phone: finalPhone,
          document_type: askId ? newVisitor.doc_type : null,
          id_number: askId ? newVisitor.id_number : null,
          host_id: askHost && newVisitor.host_id ? newVisitor.host_id : null,
          host_name: askHost && newVisitor.host_id ? hostSearchQuery : null,
          purpose: askPurpose ? newVisitor.purpose : null,
          vehicle_reg: askVehicle ? newVisitor.vehicle_reg : null,
          status: "pending",
          photo_url: uploadedPhotoUrl,
          custom_data: customAnswers,
          gate_id: finalGateId,
        },
      ]);

      if (error) throw error;

      setNewVisitor({
        name: "",
        phone: "",
        id_number: "",
        doc_type: "National ID",
        host_id: "",
        purpose: "",
        vehicle_reg: "",
      });
      setHostSearchQuery("");
      setCustomAnswers({});
      setSelfieFile(null);
      setSelfiePreview(null);
      setAgreedToTerms(false);

      await onCreated?.();
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to add visitor.";
      toast({
        type: "error",
        title: "Failed to add visitor",
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#0D2842]/70 z-[60] flex items-center justify-center p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative max-h-[90vh] overflow-y-auto">
        <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            MATTEH VMS GATE
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-white">Register Visitor</h2>
        </div>

        <div className="p-6">
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            ref={fileInputRef}
            onChange={handleImageCapture}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isScanning}
            className="w-full mb-5 rounded-xl border-2 border-dashed border-[#0A6A90]/40 bg-[#E8EEF4] hover:bg-[#E8EEF4]/80 py-5 px-4 text-[#0D2842] font-semibold text-sm flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60"
          >
            {isScanning ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0A6A90]" /> Analyzing ID Card...
              </>
            ) : (
              <>
                <ScanLine className="mr-2 h-5 w-5 text-[#0A6A90]" /> Auto-Fill using ID Card
              </>
            )}
          </button>

          <div className="relative mb-5">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-[#DCE2EA]" />
            </div>
            <div className="relative flex justify-center text-[11px] font-semibold uppercase tracking-[0.12em]">
              <span className="bg-[#FFFFFF] px-3 text-[#4A5B70]">Or enter manually</span>
            </div>
          </div>

          <form onSubmit={handleAddVisitor} className="space-y-4">
            <div>
              <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                Full Name <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                required
                value={newVisitor.name}
                onChange={(e) => setNewVisitor({ ...newVisitor, name: e.target.value })}
                placeholder="e.g. John Doe"
                className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            {askPhone && (
              <div>
                <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                  Phone Number <span className="text-[#B4500A]">*</span>
                </Label>
                <PhoneInput
                  country="ke"
                  value={newVisitor.phone}
                  onChange={(phone) => setNewVisitor({ ...newVisitor, phone })}
                  inputClass="!w-full !h-[44px] !text-[#0D2842] !bg-[#F8FAFC] !rounded-lg !border !border-[#C3CCD8] px-3"
                  containerClass="w-full"
                  buttonClass="!border-[#C3CCD8] !bg-[#F8FAFC] !rounded-l-lg hover:!bg-[#E8EEF4]"
                />
              </div>
            )}

            {askId && (
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    Document Type
                  </Label>
                  <select
                    className="flex h-[44px] w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0D2842] focus:outline-none focus:border-[#0A6A90] focus:bg-white"
                    value={newVisitor.doc_type}
                    onChange={(e) => setNewVisitor({ ...newVisitor, doc_type: e.target.value })}
                  >
                    <option value="National ID">National ID</option>
                    <option value="Passport">Passport</option>
                    <option value="Driver's License">Driver&apos;s License</option>
                  </select>
                </div>
                <div>
                  <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                    ID / Document No. <span className="text-[#B4500A]">*</span>
                  </Label>
                  <Input
                    required
                    value={newVisitor.id_number}
                    onChange={(e) => setNewVisitor({ ...newVisitor, id_number: e.target.value })}
                    placeholder="Enter ID number"
                    className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
              </div>
            )}

            {askHost && (
              <div className="relative" ref={dropdownRef}>
                <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                  Who are you visiting? <span className="text-[#B4500A]">*</span>
                </Label>
                <Input
                  type="text"
                  placeholder="Type to search for a host..."
                  value={hostSearchQuery}
                  onChange={(e) => {
                    setHostSearchQuery(e.target.value);
                    setIsHostDropdownOpen(true);
                    setNewVisitor({ ...newVisitor, host_id: "" });
                  }}
                  onFocus={() => setIsHostDropdownOpen(true)}
                  className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                  autoComplete="off"
                />

                <input
                  type="text"
                  className="hidden"
                  required
                  value={newVisitor.host_id}
                  onChange={() => {}}
                />

                {isHostDropdownOpen && (
                  <div className="absolute z-10 w-full mt-1 bg-[#FFFFFF] border border-[#DCE2EA] rounded-lg shadow-xl max-h-60 overflow-y-auto">
                    {filteredDepartments.length === 0 ? (
                      <div className="p-3 text-sm text-[#4A5B70] text-center">
                        No matching hosts found.
                      </div>
                    ) : (
                      filteredDepartments.map((dept) => (
                        <div key={dept.id}>
                          <div className="px-3 py-1.5 text-[11px] font-semibold bg-[#F8FAFC] text-[#0A6A90] uppercase tracking-[0.12em] sticky top-0 border-b border-[#DCE2EA]">
                            {dept.name}
                          </div>
                          {dept.hosts.map((host) => (
                            <div
                              key={host.id}
                              className="px-3 py-2 text-sm text-[#0D2842] hover:bg-[#E8EEF4] cursor-pointer border-b border-[#DCE2EA]/50 last:border-0 font-medium"
                              onClick={() => {
                                setNewVisitor({ ...newVisitor, host_id: host.id });
                                setHostSearchQuery(host.name);
                                setIsHostDropdownOpen(false);
                              }}
                            >
                              {host.name}
                            </div>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {askPurpose && (
              <div>
                <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                  Purpose of Visit
                </Label>
                <Input
                  value={newVisitor.purpose}
                  onChange={(e) => setNewVisitor({ ...newVisitor, purpose: e.target.value })}
                  placeholder="e.g. Meeting, Delivery, Interview"
                  className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
            )}

            {askVehicle && (
              <div>
                <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                  Vehicle Registration
                </Label>
                <Input
                  value={newVisitor.vehicle_reg}
                  onChange={(e) => setNewVisitor({ ...newVisitor, vehicle_reg: e.target.value })}
                  placeholder="e.g. KCA 123A (Leave blank if walk-in)"
                  className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white uppercase font-mono"
                />
              </div>
            )}

            {customFields.map((field) => (
              <div key={field.id}>
                <Label className="mb-1.5 block text-[14px] font-medium text-[#0D2842]">
                  {field.label}
                </Label>
                <Input
                  value={customAnswers[field.id] || ""}
                  onChange={(e) =>
                    setCustomAnswers({ ...customAnswers, [field.id]: e.target.value })
                  }
                  placeholder={`Enter ${field.label.toLowerCase()}`}
                  className="h-[44px] rounded-lg border-[#C3CCD8] text-[#0D2842] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
            ))}

            {requirePhoto && (
              <div className="space-y-2.5 pt-1">
                <Label className="flex justify-between items-center text-[14px] font-medium text-[#0D2842]">
                  <span>Security Photo</span>
                  <span className="text-[11px] text-[#B4500A] font-semibold uppercase tracking-[0.12em]">
                    Required
                  </span>
                </Label>

                <div className="flex items-center gap-4 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#DCE2EA]">
                  <div className="w-16 h-16 rounded-full bg-white border-2 border-dashed border-[#C3CCD8] flex items-center justify-center overflow-hidden shrink-0">
                    {selfiePreview ? (
                      <Image
                        src={selfiePreview}
                        alt="Selfie preview"
                        width={64}
                        height={64}
                        className="w-full h-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <UserCircle className="w-8 h-8 text-[#0A6A90]" />
                    )}
                  </div>

                  <div className="flex-1">
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      className="hidden"
                      ref={selfieInputRef}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setSelfieFile(file);
                          setSelfiePreview(URL.createObjectURL(file));
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => selfieInputRef.current?.click()}
                      className="w-full text-xs h-10 bg-white hover:bg-[#E8EEF4] rounded-lg border border-[#C3CCD8] text-[#0D2842] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 mr-2 text-[#0A6A90]" /> Take Photo
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-3 pt-4 border-t border-[#DCE2EA]">
              <div className="text-xs text-[#4A5B70] h-24 overflow-y-auto p-3.5 bg-[#F8FAFC] border border-[#DCE2EA] rounded-lg leading-relaxed">
                <p className="m-0 font-bold mb-1 text-[#0D2842]">
                  Terms and Conditions of Entry
                </p>
                <p className="m-0">
                  By registering, the visitor agrees to comply with all building security policies and
                  procedures. The visitor consents to the collection, processing, and temporary
                  storage of their personal data (including identification details and facial capture,
                  if applicable) strictly for building security and safety audit purposes. Management
                  reserves the right to deny entry, conduct searches, or escort individuals off the
                  premises for non-compliance. Data is handled in accordance with local data
                  protection laws.
                </p>
              </div>
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="terms"
                  required
                  checked={agreedToTerms}
                  onChange={(e) => setAgreedToTerms(e.target.checked)}
                  className="mt-0.5 shrink-0 h-4 w-4 rounded border-[#C3CCD8] text-[#0A6A90] focus:ring-[#0A6A90] cursor-pointer"
                />
                <Label
                  htmlFor="terms"
                  className="text-xs text-[#26384D] leading-snug cursor-pointer font-medium"
                >
                  The visitor has agreed to the Terms and Conditions and consents to data
                  processing. <span className="text-[#B4500A]">*</span>
                </Label>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !agreedToTerms}
              className="w-full mt-5 h-[50px] rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-[15px] font-semibold border-b-4 border-b-[#F68220] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:bg-[#E8EEF4] disabled:text-[#4A5B70] disabled:border-b-0 disabled:border disabled:border-[#DCE2EA] disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#F68220]" /> Checking Security...
                </>
              ) : (
                "Register Visitor"
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}