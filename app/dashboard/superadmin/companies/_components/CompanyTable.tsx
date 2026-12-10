"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Lock,
  Unlock,
  Ban,
  UserPlus,
  Eye,
  Trash2,
  CheckCircle,
  MapPin,
  Mail,
  Phone,
  User,
  DoorOpen,
  CalendarDays,
  Building2,
} from "lucide-react";

type Company = {
  id: string;
  name: string;
  logo_url?: string | null;
  address?: string;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  created_at: string;
  subscription_status: string;
  plan_tier?: string;
  is_locked: boolean;
  hard_locked: boolean;
  current_balance?: number;
  amount_paid?: number;
  subscription_ends_at?: string | null;
  isExpired: boolean;
  account_status?: string;
};

interface CompanyTableProps {
  companies: Company[];
  loading: boolean;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  onApprove: (id: string) => void;
  onAddAdmin: (id: string) => void;
  onViewVisitors: (id: string, name: string) => void;
  onToggleLock: (id: string, currentLockStatus: boolean) => void;
  onToggleHardLock: (id: string, currentHardLock: boolean) => void;
  onDelete: (id: string, name: string) => void;
  getAccountStatusColor: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
  getAccountStatusLabel: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
}

export function CompanyTable({
  companies,
  loading,
  searchTerm,
  onSearchChange,
  onApprove,
  onAddAdmin,
  onViewVisitors,
  onToggleLock,
  onToggleHardLock,
  onDelete,
  getAccountStatusColor,
  getAccountStatusLabel,
}: CompanyTableProps) {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-14 text-[#4A5B70] px-4">
        <DoorOpen className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
        <p className="m-0 text-sm font-medium">Loading companies...</p>
      </div>
    );
  }

  if (companies.length === 0) {
    return (
      <div className="text-center py-16 text-[#4A5B70] px-4">
        <div className="bg-[#F8FAFC] border border-[#DCE2EA] w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
          <Building2 className="w-8 h-8 text-[#0A6A90]" />
        </div>
        <p className="m-0 font-bold text-[#0D2842] text-lg">No companies found</p>
        <p className="m-0 text-sm mt-1 max-w-sm mx-auto">
          Click &ldquo;New Company&rdquo; to onboard your first client.
        </p>
      </div>
    );
  }

  const filteredCompanies = companies.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.contact_email && c.contact_email.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if (filteredCompanies.length === 0) {
    return (
      <div className="text-center py-14 text-[#4A5B70] px-4">
        <p className="m-0 font-bold text-[#0D2842]">No matching companies</p>
        <p className="m-0 text-sm mt-1">Try adjusting your search query.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="relative w-full md:max-w-sm">
        <SearchIcon className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
        <input
          placeholder="Search by company or email..."
          className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto mt-6">
        <Table>
          <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
            <TableRow>
              <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                Company Info
              </TableHead>
              <TableHead className="py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                Contact Details
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                Status
              </TableHead>
              <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                Date Added
              </TableHead>
              <TableHead className="pr-6 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="divide-y divide-[#DCE2EA]">
            {filteredCompanies.map((company) => (
              <CompanyRow
                key={company.id}
                company={company}
                onApprove={onApprove}
                onAddAdmin={onAddAdmin}
                onViewVisitors={onViewVisitors}
                onToggleLock={onToggleLock}
                onToggleHardLock={onToggleHardLock}
                onDelete={onDelete}
                getAccountStatusColor={getAccountStatusColor}
                getAccountStatusLabel={getAccountStatusLabel}
              />
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Stacked Cards */}
      <div className="md:hidden divide-y divide-[#DCE2EA] mt-6">
        {filteredCompanies.map((company) => (
          <CompanyMobileCard
            key={company.id}
            company={company}
            onApprove={onApprove}
            onAddAdmin={onAddAdmin}
            onViewVisitors={onViewVisitors}
            onToggleLock={onToggleLock}
            onToggleHardLock={onToggleHardLock}
            onDelete={onDelete}
            getAccountStatusColor={getAccountStatusColor}
            getAccountStatusLabel={getAccountStatusLabel}
          />
        ))}
      </div>
    </div>
  );
}

function SearchIcon({ className }: { className: string }) {
  return <span className={className} />;
}

function CompanyRow({
  company,
  onApprove,
  onAddAdmin,
  onViewVisitors,
  onToggleLock,
  onToggleHardLock,
  onDelete,
  getAccountStatusColor,
  getAccountStatusLabel,
}: {
  company: Company;
  onApprove: (id: string) => void;
  onAddAdmin: (id: string) => void;
  onViewVisitors: (id: string, name: string) => void;
  onToggleLock: (id: string, currentLockStatus: boolean) => void;
  onToggleHardLock: (id: string, currentHardLock: boolean) => void;
  onDelete: (id: string, name: string) => void;
  getAccountStatusColor: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
  getAccountStatusLabel: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
}) {
  return (
    <TableRow key={company.id} className="hover:bg-[#F8FAFC] transition-colors align-top">
      <TableCell className="pl-6 py-4 whitespace-nowrap">
        <div className="flex items-center gap-3">
          {company.logo_url ? (
            <img
              src={company.logo_url}
              alt={`${company.name} logo`}
              className="w-9 h-9 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0"
            />
          ) : (
            <div className="w-9 h-9 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0">
              {company.name?.[0] || "M"}
            </div>
          )}
          <div>
            <div className="font-bold text-[#0D2842] flex items-center gap-2">
              <span className="truncate max-w-[200px]">{company.name}</span>
              {company.is_locked && (
                <span title="Account Locked">
                  <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0" />
                </span>
              )}
            </div>
            <div className="text-xs text-[#4A5B70] truncate max-w-[200px] flex items-center gap-1 mt-0.5">
              <MapPin className="w-3 h-3 text-[#0A6A90]" />{" "}
              {company.address || "No address provided"}
            </div>
          </div>
        </div>
      </TableCell>

      <TableCell className="py-4 whitespace-nowrap">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#0D2842] flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-[#0A6A90]" />
            {company.contact_name || "N/A"}
          </div>
          <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-[#0A6A90]" />
            {company.contact_email || "N/A"}
          </div>
          <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-[#0A6A90]" />
            {company.contact_phone || "N/A"}
          </div>
        </div>
      </TableCell>

      <TableCell className="py-4 whitespace-nowrap">
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold border ${getAccountStatusColor(
            company.subscription_status,
            company.isExpired,
            company.hard_locked,
            company.is_locked
          )}`}
        >
          {getAccountStatusLabel(
            company.subscription_status,
            company.isExpired,
            company.hard_locked,
            company.is_locked
          )}
        </span>
      </TableCell>

      <TableCell className="py-4 text-sm text-[#26384D] whitespace-nowrap">
        {new Date(company.created_at).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      </TableCell>

      <TableCell className="pr-6 py-4 text-right whitespace-nowrap">
        <div className="flex flex-wrap justify-end items-center gap-2 max-w-[440px] ml-auto">
          {company.subscription_status === "pending_approval" ? (
            <button
              type="button"
              onClick={() => onApprove(company.id)}
              className="inline-flex h-8 items-center rounded-lg bg-[#0A6A90] hover:bg-[#0A7BA7] px-3 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <CheckCircle className="h-3.5 w-3.5 mr-1 text-[#F68220]" /> Approve &amp; Start Trial
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onAddAdmin(company.id)}
                className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] px-2.5 text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> Add Admin
              </button>
              <button
                type="button"
                onClick={() => onViewVisitors(company.id, company.name)}
                className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] px-2.5 text-xs font-semibold text-[#0D2842] transition-colors cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> View Data
              </button>
              <button
                type="button"
                onClick={() => onToggleLock(company.id, company.is_locked)}
                className={
                  company.is_locked
                    ? "inline-flex h-8 items-center rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] px-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                    : "inline-flex h-8 items-center rounded-lg bg-[#FFF4EB] hover:bg-[#F68220]/15 border border-[#F68220]/35 px-2.5 text-xs font-semibold text-[#B4500A] transition-colors cursor-pointer"
                }
              >
                {company.is_locked ? (
                  <>
                    <Unlock className="h-3.5 w-3.5 mr-1 text-[#F68220]" /> Unlock
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5 mr-1" /> Lock
                  </>
                )}
              </button>
              {company.is_locked && !company.hard_locked && (
                <button
                  type="button"
                  onClick={() => onToggleHardLock(company.id, company.hard_locked)}
                  className="inline-flex h-8 items-center rounded-lg bg-[#B4500A] hover:bg-[#994206] px-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5 mr-1" /> Hard Lock
                </button>
              )}
              {company.hard_locked && (
                <button
                  type="button"
                  onClick={() => onToggleHardLock(company.id, company.hard_locked)}
                  className="inline-flex h-8 items-center rounded-lg bg-[#FFF4EB] hover:bg-[#E8EEF4] border border-[#B4500A]/35 px-2.5 text-xs font-semibold text-[#B4500A] transition-colors cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5 mr-1" /> Remove Hard Lock
                </button>
              )}
              <button
                type="button"
                onClick={() => onDelete(company.id, company.name)}
                className="inline-flex h-8 items-center rounded-lg bg-[#FFFFFF] hover:bg-[#FFF4EB] border border-[#DCE2EA] hover:border-[#B4500A]/40 px-2.5 text-xs font-semibold text-[#4A5B70] hover:text-[#B4500A] transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
              </button>
            </>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function CompanyMobileCard({
  company,
  onApprove,
  onAddAdmin,
  onViewVisitors,
  onToggleLock,
  onToggleHardLock,
  onDelete,
  getAccountStatusColor,
  getAccountStatusLabel,
}: {
  company: Company;
  onApprove: (id: string) => void;
  onAddAdmin: (id: string) => void;
  onViewVisitors: (id: string, name: string) => void;
  onToggleLock: (id: string, currentLockStatus: boolean) => void;
  onToggleHardLock: (id: string, currentHardLock: boolean) => void;
  onDelete: (id: string, name: string) => void;
  getAccountStatusColor: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
  getAccountStatusLabel: (
    status: string,
    isExpired: boolean,
    hardLocked: boolean,
    isLocked: boolean
  ) => string;
}) {
  return (
    <div key={company.id} className="p-4 space-y-4 hover:bg-[#F8FAFC] transition-colors">
      <div className="flex justify-between items-start gap-2">
        <div className="font-semibold text-[#0D2842] flex items-start gap-2.5 leading-tight">
          {company.logo_url ? (
            <img
              src={company.logo_url}
              alt={`${company.name} logo`}
              className="w-6 h-6 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0 mt-0.5"
            />
          ) : (
            <div className="w-6 h-6 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0 mt-0.5">
              {company.name?.[0] || "M"}
            </div>
          )}
          <div>
            <span className="line-clamp-2 font-bold">{company.name}</span>
            <span className="text-[11px] font-normal text-[#4A5B70] block mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#0A6A90]" />{" "}
              {company.address || "No address"}
            </span>
          </div>
          {company.is_locked && (
            <span title="Account Locked">
              <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0 mt-0.5" />
            </span>
          )}
        </div>
        <div>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${getAccountStatusColor(
              company.subscription_status,
              company.isExpired,
              company.hard_locked,
              company.is_locked
            )}`}
          >
            {getAccountStatusLabel(
              company.subscription_status,
              company.isExpired,
              company.hard_locked,
              company.is_locked
            )}
          </span>
        </div>
      </div>

      <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#DCE2EA] space-y-1.5">
        <div className="text-xs font-semibold text-[#0D2842] flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-[#0A6A90]" />
          {company.contact_name || "N/A"}
        </div>
        <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
          <Mail className="w-3.5 h-3.5 text-[#0A6A90]" />
          {company.contact_email || "N/A"}
        </div>
        <div className="text-xs text-[#4A5B70] flex items-center gap-1.5">
          <Phone className="w-3.5 h-3.5 text-[#0A6A90]" />
          {company.contact_phone || "N/A"}
        </div>
      </div>

      <div className="flex items-center text-xs text-[#4A5B70] gap-1.5">
        <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#0A6A90]" />
        Applied:{" "}
        {new Date(company.created_at).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })}
      </div>

      <div className="flex flex-wrap gap-2 pt-3 border-t border-[#DCE2EA]">
        {company.subscription_status === "pending_approval" ? (
          <button
            type="button"
            onClick={() => onApprove(company.id)}
            className="w-full h-9 rounded-lg bg-[#0A6A90] hover:bg-[#0A7BA7] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <CheckCircle className="h-4 w-4 mr-1.5 text-[#F68220]" /> Approve &amp; Start Trial
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onAddAdmin(company.id)}
              className="flex-1 min-w-[120px] h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] text-[#0D2842] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> Add Admin
            </button>
            <button
              type="button"
              onClick={() => onViewVisitors(company.id, company.name)}
              className="flex-1 min-w-[120px] h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#E8EEF4] border border-[#C3CCD8] text-[#0D2842] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 mr-1 text-[#0A6A90]" /> View Data
            </button>
            <button
              type="button"
              onClick={() => onToggleLock(company.id, company.is_locked)}
              className={
                company.is_locked
                  ? "w-full h-9 rounded-lg bg-[#0D2842] hover:bg-[#0A7BA7] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                  : "w-full h-9 rounded-lg bg-[#FFF4EB] hover:bg-[#F68220]/15 border border-[#F68220]/35 text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
              }
            >
              {company.is_locked ? (
                <>
                  <Unlock className="h-3.5 w-3.5 mr-1.5 text-[#F68220]" /> Unlock Account
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5 mr-1.5" /> Lock Account
                </>
              )}
            </button>
            {company.is_locked && !company.hard_locked && (
              <button
                type="button"
                onClick={() => onToggleHardLock(company.id, company.hard_locked)}
                className="w-full h-9 rounded-lg bg-[#B4500A] hover:bg-[#994206] text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5 mr-1.5" /> Hard Lock
              </button>
            )}
            {company.hard_locked && (
              <button
                type="button"
                onClick={() => onToggleHardLock(company.id, company.hard_locked)}
                className="w-full h-9 rounded-lg bg-[#FFF4EB] hover:bg-[#E8EEF4] border border-[#B4500A]/35 text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5 mr-1.5" /> Remove Hard Lock
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(company.id, company.name)}
              className="w-full h-9 rounded-lg bg-[#FFFFFF] hover:bg-[#FFF4EB] border border-[#DCE2EA] text-[#4A5B70] hover:text-[#B4500A] text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete Company
            </button>
          </>
        )}
      </div>
    </div>
  );
}
