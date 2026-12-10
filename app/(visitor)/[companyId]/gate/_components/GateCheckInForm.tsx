"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Camera, Loader2, UserCircle, ScanLine } from "lucide-react";
import Image from "next/image";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { GateCheckInHeader } from "./GateCheckInHeader";

type CustomField = {
  id: string;
  label: string;
  active: boolean;
};

type Department = { id: string; name: string };
type Host = { id: string; name: string; phone: string; email: string; department_id: string };

type Rules = {
  requirePhoto: boolean;
  askPhone: boolean;
  askId: boolean;
  askHost: boolean;
  askPurpose: boolean;
  askVehicle: boolean;
};

type NewVisitor = {
  name: string;
  phone: string;
  id_number: string;
  doc_type: string;
  host_id: string;
  purpose: string;
  vehicle_reg: string;
};

interface GateCheckInFormProps {
  companyName: string;
  rules: Rules;
  customFields: CustomField[];
  departments: Department[];
  hosts: Host[];
  newVisitor: NewVisitor;
  setNewVisitor: (v: NewVisitor | ((prev: NewVisitor) => NewVisitor)) => void;
  customAnswers: Record<string, string>;
  setCustomAnswers: (v: Record<string, string> | ((prev: Record<string, string>) => Record<string, string>)) => void;
  isSubmitting: boolean;
  handleImageCapture: (file: File) => void;
  handleSubmit: (
    visitor: NewVisitor,
    agreedToTerms: boolean,
    selfieFile: File | null,
    hostSearchQuery: string,
    customAnswers: Record<string, string>
  ) => Promise<void>;
}

export function GateCheckInForm({
  companyName,
  rules,
  customFields,
  departments,
  hosts,
  newVisitor,
  setNewVisitor,
  customAnswers,
  setCustomAnswers,
  isSubmitting,
  handleImageCapture,
  handleSubmit,
}: GateCheckInFormProps) {
  const [hostSearchQuery, setHostSearchQuery] = useState("");
  const [isHostDropdownOpen, setIsHostDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const selfieInputRef = useRef<HTMLInputElement>(null);

  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [agreedToTerms, setAgreedToTerms] = useState(false);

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

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsHostDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsScanning(true);
    const file = e.target.files?.[0];
    if (!file) {
      setIsScanning(false);
      return;
    }
    handleImageCapture(file);
  };

  const handleSelfieChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelfieFile(file);
      setSelfiePreview(URL.createObjectURL(file));
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await handleSubmit(newVisitor, agreedToTerms, selfieFile, hostSearchQuery, customAnswers);
  };

  return (
    <div className="w-full max-w-md rounded-[16px] border border-white/15 bg-[#FFFFFF] text-[#26384D] relative z-10 overflow-hidden">
      <div className="h-2.5 w-full bg-[#F68220]" />

      <GateCheckInHeader companyName={companyName} />

      <div className="p-6">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          ref={fileInputRef}
          onChange={handleImageFileChange}
        />

        <Button
          variant="outline"
          type="button"
          className="w-full mb-6 border-dashed border-2 py-7 text-[#0A6A90] hover:text-[#0D2842] border-[#0A7BA7]/45 bg-[#E6F4F9] hover:bg-[#D7EEF7] font-semibold rounded-xl cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
          disabled={isScanning}
        >
          {isScanning ? (
            <>
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#0A6A90]" /> Analyzing ID Card...
            </>
          ) : (
            <>
              <ScanLine className="mr-2 h-5 w-5 text-[#F68220]" /> Auto-Fill using ID Card
            </>
          )}
        </Button>

        <div className="relative mb-6">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-[#DCE2EA]" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase font-semibold tracking-[0.12em]">
            <span className="bg-[#FFFFFF] px-3 text-[#4A5B70]">Or enter manually</span>
          </div>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <Label htmlFor="visitor-name" className="mb-1.5 block font-semibold text-[#0D2842]">
              Full Name <span className="text-[#B4500A]">*</span>
            </Label>
            <Input
              id="visitor-name"
              required
              value={newVisitor.name}
              onChange={(e) => setNewVisitor({ ...newVisitor, name: e.target.value })}
              placeholder="e.g. John Doe"
              className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              autoComplete="name"
            />
          </div>

          {rules.askPhone && (
            <div>
              <Label className="mb-1.5 block font-semibold text-[#0D2842]">
                Phone Number <span className="text-[#B4500A]">*</span>
              </Label>
              <PhoneInput
                inputProps={{ autoComplete: "tel" }}
                country="ke"
                value={newVisitor.phone}
                onChange={(phone) => setNewVisitor({ ...newVisitor, phone })}
                inputClass="!w-full !h-12 !text-[#0D2842] !bg-[#F8FAFC] !rounded-lg !border !border-[#C3CCD8] focus:!bg-white px-3"
                containerClass="w-full"
                buttonClass="!border-[#C3CCD8] !bg-[#F8FAFC] !rounded-l-lg hover:!bg-[#E8EEF4]"
              />
            </div>
          )}

          {rules.askId && (
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label htmlFor="doc-type" className="mb-1.5 block font-semibold text-[#0D2842]">
                  Document Type
                </Label>
                <select
                  id="doc-type"
                  className="flex h-12 w-full rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#0D2842] focus:outline-none focus:border-[#0A6A90] focus:bg-white"
                  value={newVisitor.doc_type}
                  onChange={(e) => setNewVisitor({ ...newVisitor, doc_type: e.target.value })}
                >
                  <option value="National ID">National ID</option>
                  <option value="Passport">Passport</option>
                  <option value="Driver's License">Driver&apos;s License</option>
                </select>
              </div>
              <div>
                <Label htmlFor="id-number" className="mb-1.5 block font-semibold text-[#0D2842]">
                  ID Number <span className="text-[#B4500A]">*</span>
                </Label>
                <Input
                  id="id-number"
                  required
                  value={newVisitor.id_number}
                  onChange={(e) => setNewVisitor({ ...newVisitor, id_number: e.target.value })}
                  placeholder="Enter ID Number"
                  className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
                  autoComplete="off"
                />
              </div>
            </div>
          )}

          {rules.askHost && (
            <div className="relative" ref={dropdownRef}>
              <Label htmlFor="host-search" className="mb-1.5 block font-semibold text-[#0D2842]">
                Who are you visiting? <span className="text-[#B4500A]">*</span>
              </Label>
              <Input
                id="host-search"
                type="text"
                placeholder="Type to search for a host..."
                value={hostSearchQuery}
                onChange={(e) => {
                  setHostSearchQuery(e.target.value);
                  setIsHostDropdownOpen(true);
                  setNewVisitor({ ...newVisitor, host_id: "" });
                }}
                onFocus={() => setIsHostDropdownOpen(true)}
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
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
                <div className="absolute z-20 w-full mt-1 bg-[#FFFFFF] border border-[#DCE2EA] rounded-xl max-h-60 overflow-y-auto">
                  {filteredDepartments.length === 0 ? (
                    <div className="p-4 text-sm text-[#4A5B70] text-center">
                      No matching hosts found.
                    </div>
                  ) : (
                    filteredDepartments.map((dept) => (
                      <div key={dept.id}>
                        <div className="px-3.5 py-2 text-[10px] font-semibold bg-[#F8FAFC] text-[#0A6A90] uppercase tracking-[0.12em] sticky top-0 border-b border-[#DCE2EA]">
                          {dept.name}
                        </div>
                        {dept.hosts.map((host: Host) => (
                          <div
                            key={host.id}
                            className="px-4 py-3 text-sm text-[#0D2842] hover:bg-[#E6F4F9] cursor-pointer border-b border-[#DCE2EA]/60 last:border-0 transition-colors"
                            onClick={() => {
                              setNewVisitor({ ...newVisitor, host_id: host.id });
                              setHostSearchQuery(host.name);
                              setIsHostDropdownOpen(false);
                            }}
                          >
                            <div className="font-semibold">{host.name}</div>
                          </div>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {rules.askPurpose && (
            <div>
              <Label htmlFor="visit-purpose" className="mb-1.5 block font-semibold text-[#0D2842]">
                Purpose of Visit
              </Label>
              <Input
                id="visit-purpose"
                value={newVisitor.purpose}
                onChange={(e) => setNewVisitor({ ...newVisitor, purpose: e.target.value })}
                placeholder="e.g. Meeting, Delivery, Interview"
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              />
            </div>
          )}

          {rules.askVehicle && (
            <div>
              <Label htmlFor="vehicle-reg" className="mb-1.5 block font-semibold text-[#0D2842]">
                Vehicle Registration
              </Label>
              <Input
                id="vehicle-reg"
                value={newVisitor.vehicle_reg}
                onChange={(e) => setNewVisitor({ ...newVisitor, vehicle_reg: e.target.value })}
                placeholder="e.g. KCA 123A (Leave blank if walk-in)"
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white uppercase"
              />
            </div>
          )}

          {customFields.map((field) => (
            <div key={field.id}>
              <Label
                htmlFor={`custom-${field.id}`}
                className="mb-1.5 block font-semibold text-[#0D2842]"
              >
                {field.label}
              </Label>
              <Input
                id={`custom-${field.id}`}
                value={customAnswers[field.id] || ""}
                onChange={(e) =>
                  setCustomAnswers({ ...customAnswers, [field.id]: e.target.value })
                }
                placeholder={`Enter ${field.label.toLowerCase()}`}
                className="h-12 rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] placeholder:text-[#4A5B70]/70 focus:bg-white"
              />
            </div>
          ))}

          {rules.requirePhoto && (
            <div className="space-y-3 pt-2 pb-1">
              <div>
                <Label className="flex justify-between items-center font-semibold text-[#0D2842]">
                  <span>Security Photo</span>
                  <span className="text-[10px] text-[#B4500A] bg-[#FFF4EB] border border-[#F68220]/35 px-2 py-0.5 rounded-full font-semibold uppercase tracking-[0.12em]">
                    Required
                  </span>
                </Label>
                <p className="m-0 text-[11px] text-[#4A5B70] mt-1 font-medium">
                  Accepted formats: JPG, PNG, WEBP, HEIC
                </p>
              </div>

              <div className="flex items-center gap-4 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#DCE2EA]">
                <div className="w-16 h-16 rounded-full bg-[#FFFFFF] border-2 border-dashed border-[#C3CCD8] flex items-center justify-center overflow-hidden shrink-0">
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
                    <UserCircle className="w-8 h-8 text-[#4A5B70]" />
                  )}
                </div>

                <div className="flex-1">
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    ref={selfieInputRef}
                    onChange={handleSelfieChange}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full text-sm h-11 rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border-[#C3CCD8] text-[#0D2842] font-semibold cursor-pointer"
                    onClick={() => selfieInputRef.current?.click()}
                  >
                    <Camera className="w-4 h-4 mr-2 text-[#0A6A90]" /> Take Selfie
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-3 pt-4 border-t border-[#DCE2EA]">
            <div className="text-xs text-[#4A5B70] h-24 overflow-y-auto p-3.5 bg-[#F8FAFC] border border-[#DCE2EA] rounded-lg leading-relaxed">
              <p className="m-0 font-bold mb-1 text-[#0D2842]">Terms and Conditions of Entry</p>
              <p className="m-0">
                By registering, you agree to comply with all building security policies and
                procedures. You consent to the collection, processing, and temporary storage of your
                personal data (including identification details and facial capture, if applicable)
                strictly for building security and safety audit purposes. Management reserves the
                right to deny entry, conduct searches, or escort individuals off the premises for
                non-compliance. Your data will be handled in accordance with local data protection
                laws.
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                id="terms"
                required
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.target.checked)}
                className="mt-0.5 shrink-0 h-4 w-4 rounded border-[#C3CCD8] accent-[#0A6A90] cursor-pointer"
              />
              <Label
                htmlFor="terms"
                className="text-xs sm:text-sm text-[#26384D] leading-snug cursor-pointer font-medium"
              >
                I agree to the Terms and Conditions and consent to the processing of my data.{" "}
                <span className="text-[#B4500A]">*</span>
              </Label>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full mt-6 h-12 text-base font-semibold rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white border-0 border-b-4 border-b-[#F68220] transition-colors cursor-pointer"
            disabled={isSubmitting || !agreedToTerms}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#F68220]" /> Processing...
              </>
            ) : (
              "Submit Registration"
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
