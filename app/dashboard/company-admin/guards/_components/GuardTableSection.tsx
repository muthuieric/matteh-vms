"use client";

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableRow, TableHeader } from "@/components/ui/table";
import { Loader2, UserX, Pencil, KeyRound, Trash2, Mail, Phone } from "lucide-react";

export type GuardProfile = {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  gate_id: string | null;
};

interface GuardTableSectionProps {
  guards: GuardProfile[];
  loading: boolean;
  onEditGuard: (guard: GuardProfile) => void;
  onPasswordGuard: (guard: GuardProfile) => void;
  onDeleteGuard: (id: string, name: string) => void;
  getGateName: (gateId: string | null) => string;
}

export function GuardTableSection({
  guards,
  loading,
  onEditGuard,
  onPasswordGuard,
  onDeleteGuard,
  getGateName,
}: GuardTableSectionProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-[#4A5B70]">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#0A6A90]" />
        <p className="m-0 font-medium text-sm">Loading security profiles...</p>
      </div>
    );
  }

  if (guards.length === 0) {
    return (
      <div className="text-center py-16 bg-[#F8FAFC] sm:rounded-xl sm:border border-dashed border-[#C3CCD8] m-0 sm:m-2 px-4">
        <div className="bg-[#E8EEF4] w-14 h-14 rounded-xl flex items-center justify-center mx-auto mb-3 border border-[#DCE2EA]">
          <UserX className="w-7 h-7 text-[#0A6A90]" />
        </div>
        <p className="m-0 text-[#0D2842] font-bold text-lg">No guards registered</p>
        <p className="m-0 text-sm text-[#4A5B70] mt-1 max-w-sm mx-auto">
          Click &ldquo;Add New Guard&rdquo; to create sign-in credentials for your security team.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-none sm:rounded-[12px] border-y sm:border border-[#DCE2EA] overflow-x-auto bg-[#FFFFFF]">
      <Table className="min-w-[680px]">
        <TableHeader className="bg-[#F8FAFC]">
          <TableRow className="border-[#DCE2EA]">
            <TableHead className="whitespace-nowrap px-4 sm:px-6 font-semibold text-[#0D2842]">
              Guard Details
            </TableHead>
            <TableHead className="whitespace-nowrap px-4 sm:px-6 font-semibold text-[#0D2842]">
              Contact
            </TableHead>
            <TableHead className="whitespace-nowrap px-4 sm:px-6 font-semibold text-[#0D2842]">
              Assigned Gate
            </TableHead>
            <TableHead className="whitespace-nowrap px-4 sm:px-6 text-right font-semibold text-[#0D2842]">
              Actions
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {guards.map((guard) => {
            const isAssigned = Boolean(guard.gate_id);
            return (
              <TableRow
                key={guard.id}
                className="border-[#DCE2EA] hover:bg-[#F5F7FA] transition-colors"
              >
                <TableCell className="px-4 sm:px-6 py-3.5">
                  <div className="font-bold whitespace-nowrap text-[#0D2842]">
                    {guard.full_name}
                  </div>
                </TableCell>

                <TableCell className="px-4 sm:px-6 py-3.5 text-xs text-[#4A5B70] space-y-1">
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <Mail className="w-3.5 h-3.5 text-[#0A6A90] shrink-0" />
                    <span>{guard.email || "—"}</span>
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <Phone className="w-3.5 h-3.5 text-[#0A6A90] shrink-0" />
                    <span>{guard.phone || "—"}</span>
                  </div>
                </TableCell>

                <TableCell className="whitespace-nowrap px-4 sm:px-6 py-3.5">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${
                      isAssigned
                        ? "bg-[#E8EEF4] text-[#0A6A90] border-[#0A6A90]/25"
                        : "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/30"
                    }`}
                  >
                    {getGateName(guard.gate_id)}
                  </span>
                </TableCell>

                <TableCell className="px-4 sm:px-6 py-3.5 text-right">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEditGuard(guard)}
                      className="h-8 px-2.5 rounded-lg text-[#0A6A90] border-[#DCE2EA] bg-[#FFFFFF] hover:bg-[#E8EEF4]"
                      title="Edit Guard"
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onPasswordGuard(guard)}
                      className="h-8 px-2.5 rounded-lg text-[#B4500A] border-[#F68220]/30 bg-[#FFF4EB]/60 hover:bg-[#FFF4EB]"
                      title="Change Password"
                    >
                      <KeyRound className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onDeleteGuard(guard.id, guard.full_name)}
                      className="h-8 px-2.5 rounded-lg text-[#B4500A] border-[#DCE2EA] bg-[#FFFFFF] hover:bg-[#FFF4EB]"
                      title="Permanently Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}