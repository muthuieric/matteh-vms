"use client";

import Image from "next/image";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Info, UserCircle } from "lucide-react";
import type { Visitor } from "../_hooks/useGuardDashboard";

interface VisitorTableProps {
  visitors: Visitor[];
  loading: boolean;
  searchTerm: string;
  statusFilter: "all" | "pending" | "checked_in";
  onViewInfo: (visitor: Visitor) => void;
  onSendOTP: (id: string, phone: string) => void;
  onConfirmOTP: (visitor: Visitor) => void | Promise<void>;
  onCheckOut: (id: string) => void;
  onEnlargePhoto: (url: string) => void;
  verifyingId: string | null;
  sendingOtpId: string | null;
  otpInput: string;
  setOtpInput: (value: string) => void;
  setVerifyingId: (value: string | null) => void;
}

export function VisitorTable({
  visitors,
  loading,
  searchTerm,
  statusFilter,
  onViewInfo,
  onSendOTP,
  onConfirmOTP,
  onCheckOut,
  onEnlargePhoto,
  verifyingId,
  sendingOtpId,
  otpInput,
  setOtpInput,
  setVerifyingId,
}: VisitorTableProps) {
  if (loading) {
    return (
      <p className="text-[#4A5B70] py-6 text-sm">Loading visitor records...</p>
    );
  }

  const filteredVisitors = visitors.filter((v) => {
    const query = searchTerm.toLowerCase();

    let matchesSearch =
      v.name?.toLowerCase().includes(query) ||
      v.phone?.includes(searchTerm) ||
      v.id_number?.includes(searchTerm) ||
      v.host_name?.toLowerCase().includes(query) ||
      v.vehicle_reg?.toLowerCase().includes(query);

    if (!matchesSearch && v.custom_data) {
      matchesSearch = Object.values(v.custom_data).some(
        (val) => val && typeof val === "string" && val.toLowerCase().includes(query)
      );
    }

    const matchesStatus = statusFilter === "all" || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  if (filteredVisitors.length === 0) {
    return (
      <div className="text-center py-10">
        <UserCircle className="w-12 h-12 text-[#C3CCD8] mx-auto mb-2.5" />
        <p className="text-[#4A5B70] text-sm">No active visitors match your search.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="border-[#DCE2EA]">
            <TableHead className="text-[#0D2842] font-semibold">Arrived</TableHead>
            <TableHead className="text-[#0D2842] font-semibold">Visitor Details</TableHead>
            <TableHead className="text-[#0D2842] font-semibold">Phone &amp; ID</TableHead>
            <TableHead className="text-[#0D2842] font-semibold">Status</TableHead>
            <TableHead className="text-right text-[#0D2842] font-semibold">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredVisitors.map((visitor) => {
            const hasCustomData =
              visitor.custom_data &&
              Object.values(visitor.custom_data).some(
                (val) =>
                  typeof val === "string"
                    ? val.trim() !== ""
                    : val != null && String(val).trim() !== ""
              );
            const hasExtraInfo = Boolean(
              visitor.host_name || visitor.purpose || visitor.vehicle_reg || hasCustomData
            );

            return (
              <VisitorRow
                key={visitor.id}
                visitor={visitor}
                hasExtraInfo={hasExtraInfo}
                onViewInfo={onViewInfo}
                onSendOTP={onSendOTP}
                onConfirmOTP={onConfirmOTP}
                onCheckOut={onCheckOut}
                onEnlargePhoto={onEnlargePhoto}
                verifyingId={verifyingId}
                sendingOtpId={sendingOtpId}
                otpInput={otpInput}
                setOtpInput={setOtpInput}
                setVerifyingId={setVerifyingId}
              />
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function VisitorRow({
  visitor,
  hasExtraInfo,
  onViewInfo,
  onSendOTP,
  onConfirmOTP,
  onCheckOut,
  onEnlargePhoto,
  verifyingId,
  sendingOtpId,
  otpInput,
  setOtpInput,
  setVerifyingId,
}: {
  visitor: Visitor;
  hasExtraInfo: boolean;
  onViewInfo: (visitor: Visitor) => void;
  onSendOTP: (id: string, phone: string) => void;
  onConfirmOTP: (visitor: Visitor) => void | Promise<void>;
  onCheckOut: (id: string) => void;
  onEnlargePhoto: (url: string) => void;
  verifyingId: string | null;
  sendingOtpId: string | null;
  otpInput: string;
  setOtpInput: (value: string) => void;
  setVerifyingId: (value: string | null) => void;
}) {
  return (
    <TableRow className="border-[#DCE2EA] hover:bg-[#F5F7FA] align-middle">
      <TableCell className="font-medium text-[#4A5B70] whitespace-nowrap align-middle">
        {new Date(visitor.created_at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}
      </TableCell>

      <TableCell className="align-middle">
        <div className="flex items-center gap-3">
          {visitor.photo_url ? (
            <Image
              src={visitor.photo_url}
              alt={`${visitor.name}'s photo`}
              width={40}
              height={40}
              className="w-10 h-10 rounded-full object-cover border border-[#C3CCD8] cursor-pointer hover:opacity-80 transition-opacity bg-[#FFFFFF] shrink-0"
              onClick={() => onEnlargePhoto(visitor.photo_url!)}
              unoptimized
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#E8EEF4] flex items-center justify-center border border-[#DCE2EA] text-[#0A6A90] shrink-0">
              <UserCircle className="w-6 h-6" />
            </div>
          )}

          <div className="flex items-center gap-2">
            <span className="font-semibold text-[#0D2842] whitespace-nowrap">
              {visitor.name}
            </span>

            {hasExtraInfo && (
              <button
                type="button"
                onClick={() => onViewInfo(visitor)}
                className="text-[#0A6A90] bg-[#E8EEF4] hover:bg-[#DCE2EA] p-1.5 rounded-full transition-colors shrink-0 border border-[#DCE2EA] cursor-pointer"
                title="View Visit Info"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </TableCell>

      <TableCell className="align-middle">
        <div className="text-sm font-medium text-[#0D2842] whitespace-nowrap">
          {visitor.phone || "—"}
        </div>
        <div className="text-xs text-[#4A5B70] whitespace-nowrap">
          {visitor.id_number || "No ID"}
        </div>
      </TableCell>

      <TableCell className="align-middle">
        {visitor.status === "pending" ? (
          <span className="inline-flex items-center rounded-md bg-[#FFF4EB] px-2.5 py-1 text-xs font-semibold text-[#B4500A] whitespace-nowrap border border-[#F68220]/30">
            Pending
          </span>
        ) : (
          <span className="inline-flex items-center rounded-md bg-[#E8EEF4] px-2.5 py-1 text-xs font-semibold text-[#0A6A90] whitespace-nowrap border border-[#0A6A90]/20">
            Checked In
          </span>
        )}
      </TableCell>

      <TableCell className="text-right align-middle whitespace-nowrap">
        {visitor.status === "pending" ? (
          verifyingId === visitor.id ? (
            <div className="inline-flex items-center justify-end gap-1.5 h-8">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="OTP"
                aria-label="OTP code"
                className="h-8 w-20 rounded-lg border border-[#C3CCD8] px-2.5 text-center text-xs font-medium tabular-nums text-[#0D2842] bg-[#FFFFFF] focus:border-[#0A6A90] focus:outline-none"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                autoFocus
              />
              <button
                type="button"
                onClick={() => void onConfirmOTP(visitor)}
                className="inline-flex items-center justify-center h-8 px-3 rounded-lg bg-[#0D2842] text-white text-xs font-semibold border-b-2 border-b-[#F68220] hover:bg-[#0A7BA7] whitespace-nowrap cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => {
                  setVerifyingId(null);
                  setOtpInput("");
                }}
                className="inline-flex items-center justify-center h-8 px-2.5 rounded-lg border border-[#C3CCD8] bg-[#FFFFFF] text-xs font-medium text-[#4A5B70] hover:text-[#0D2842] hover:bg-[#F5F7FA] whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onSendOTP(visitor.id, visitor.phone)}
              disabled={sendingOtpId === visitor.id}
              className="inline-flex items-center justify-center h-8 px-3 text-xs whitespace-nowrap bg-[#FFFFFF] hover:bg-[#F5F7FA] text-[#0D2842] font-semibold border border-[#0D2842] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {sendingOtpId === visitor.id ? "Sending..." : "Verify & Send OTP"}
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={() => onCheckOut(visitor.id)}
            className="inline-flex items-center justify-center h-8 px-3 text-xs whitespace-nowrap bg-[#F5F7FA] hover:bg-[#E8EEF4] text-[#0D2842] font-semibold border border-[#C3CCD8] rounded-lg cursor-pointer"
          >
            Check Out
          </button>
        )}
      </TableCell>
    </TableRow>
  );
}