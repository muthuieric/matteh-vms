"use client";

import React, { useEffect, useState } from "react";
import {
  Lock,
  Loader2,
  CreditCard,
  Building2,
  CalendarDays,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { PageHeader } from "@/components/PageHeader";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";

type Company = {
  id: string;
  name: string;
  logo_url: string | null;
  subscription_status: "trial" | "paid" | "basic" | "unpaid";
  amount_paid: number;
  is_locked: boolean;
  subscription_ends_at: string | null;
};

export default function SuperadminBillingPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalRevenue: 0,
    totalPaid: 0,
    totalNotPaid: 0,
    totalCompanies: 0,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    const fetchInitial = async () => {
      const { data, error } = await supabase
        .from("companies")
        .select(
          "id, name, logo_url, subscription_status, amount_paid, is_locked, created_at, subscription_ends_at"
        )
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Error fetching companies:", error);
        setLoading(false);
        return;
      }

      const formattedCompanies = (data || []).map((c: Company) => ({
        ...c,
        subscription_status: (c.subscription_status?.toLowerCase() ||
          "trial") as Company["subscription_status"],
        amount_paid: c.amount_paid || 0,
        is_locked: c.is_locked || false,
      }));

      const totalRevenue = formattedCompanies.reduce(
        (sum, c) => sum + Number(c.amount_paid || 0),
        0
      );
      const paidCompanies = formattedCompanies.filter(
        (c) => c.subscription_status === "paid" || c.subscription_status === "basic"
      ).length;
      const notPaidCompanies = formattedCompanies.filter(
        (c) => c.subscription_status !== "paid" && c.subscription_status !== "basic"
      ).length;

      setStats({
        totalRevenue,
        totalPaid: paidCompanies,
        totalNotPaid: notPaidCompanies,
        totalCompanies: formattedCompanies.length,
      });

      setCompanies(formattedCompanies);
      setLoading(false);
    };

    void fetchInitial();

    const channel = supabase
      .channel("companies_billing_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "companies",
        },
        () => {
          void fetchInitial();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const getPlanLabel = (status: string) => {
    switch (status) {
      case "basic":
        return "Basic Plan";
      case "paid":
        return "Paid Plan";
      case "trial":
        return "Free Trial";
      default:
        return "Unpaid";
    }
  };

  const getPlanBadgeClasses = (status: string) => {
    switch (status) {
      case "basic":
        return "bg-[#E8EEF4] text-[#0D2842] border-[#C3CCD8]";
      case "paid":
        return "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30";
      case "trial":
        return "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35";
      default:
        return "bg-[#FFF4EB] text-[#B4500A] border-[#B4500A]/30";
    }
  };

  const filteredCompanies = companies.filter((company) => {
    const isExpired = company.subscription_ends_at
      ? new Date(company.subscription_ends_at) < new Date()
      : true;

    const matchesSearch = company.name.toLowerCase().includes(searchTerm.toLowerCase());

    let matchesStatus = true;
    if (statusFilter !== "all") {
      if (statusFilter === "expired") {
        matchesStatus = isExpired;
      } else if (statusFilter === "paid") {
        matchesStatus = company.subscription_status === "paid" && !isExpired;
      } else if (statusFilter === "trial") {
        matchesStatus = company.subscription_status === "trial" && !isExpired;
      } else if (statusFilter === "basic") {
        matchesStatus = company.subscription_status === "basic" && !isExpired;
      }
    }

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#26384D] pb-12">
      <PageHeader
        sectionLabel="PLATFORM CONTROL"
        title="Billing & Revenue"
        description="Manage tenant subscriptions, monitor expiry dates, and track platform-wide revenue."
      />

      <div className="mx-auto max-w-6xl px-4 md:px-6 lg:px-10 mt-6 md:mt-8 space-y-6 md:space-y-8">
        {/* Billing Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A6A90] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#0A6A90] uppercase tracking-[0.12em]">
                  Total Revenue
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  KES {stats.totalRevenue.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-[#E6F4F9] text-[#0A6A90] rounded-xl border border-[#0A7BA7]/25">
                <CreditCard className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0D2842] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#0D2842] uppercase tracking-[0.12em]">
                  Accounts Paid
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.totalPaid}
                </div>
              </div>
              <div className="p-3 bg-[#E8EEF4] text-[#0D2842] rounded-xl border border-[#C3CCD8]">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#F68220] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#B4500A] uppercase tracking-[0.12em]">
                  Accounts Not Paid
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.totalNotPaid}
                </div>
              </div>
              <div className="p-3 bg-[#FFF4EB] text-[#B4500A] rounded-xl border border-[#F68220]/30">
                <AlertTriangle className="w-5 h-5 text-[#F68220]" />
              </div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#DCE2EA] border-t-4 border-t-[#0A7BA7] bg-[#FFFFFF] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em]">
                  Total Companies
                </p>
                <div className="text-2xl font-bold text-[#0D2842] mt-1.5 font-mono">
                  {stats.totalCompanies}
                </div>
              </div>
              <div className="p-3 bg-[#F8FAFC] text-[#0D2842] rounded-xl border border-[#DCE2EA]">
                <Building2 className="w-5 h-5" />
              </div>
            </div>
          </div>
        </div>

        {/* Main Billing Card */}
        <div className="rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] overflow-hidden">
          <div className="p-6 border-b border-[#DCE2EA] space-y-5">
            <div>
              <p className="m-0 text-[11px] font-semibold tracking-[0.12em] text-[#0A6A90] uppercase">
                TENANT LEDGER
              </p>
              <h2 className="m-0 mt-1 text-lg font-bold text-[#0D2842]">
                Company Subscriptions
              </h2>
              <p className="m-0 mt-1 text-sm text-[#4A5B70]">
                Live payment and access statuses synchronized with your database.
              </p>
            </div>

            {/* Search & Status Filter */}
            <div className="flex flex-col sm:flex-row gap-3.5">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <Input
                  placeholder="Search company name..."
                  className="pl-10 h-[44px] rounded-lg border-[#C3CCD8] bg-[#F8FAFC] text-[#0D2842] focus:bg-white w-full"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="relative w-full sm:w-auto">
                <Filter className="absolute left-3.5 top-3.5 h-4 w-4 text-[#4A5B70]" />
                <select
                  className="w-full sm:w-52 h-[44px] pl-10 pr-8 rounded-lg border border-[#C3CCD8] bg-[#F8FAFC] text-sm focus:outline-none focus:border-[#0A6A90] focus:bg-white appearance-none font-medium text-[#0D2842]"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">All Statuses</option>
                  <option value="basic">Basic Plan</option>
                  <option value="paid">Active (Paid)</option>
                  <option value="trial">Active (Trial)</option>
                  <option value="expired">Expired / Unpaid</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            {loading ? (
              <div className="flex flex-col items-center justify-center py-14 text-[#4A5B70] px-4">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#0A6A90]" />
                <p className="m-0 text-sm font-medium">Loading billing profiles...</p>
              </div>
            ) : companies.length === 0 ? (
              <div className="text-center py-16 text-[#4A5B70] px-4">
                <div className="bg-[#F8FAFC] border border-[#DCE2EA] w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Building2 className="w-8 h-8 text-[#0A6A90]" />
                </div>
                <p className="m-0 font-bold text-[#0D2842] text-lg">No companies found</p>
                <p className="m-0 text-sm mt-1 max-w-sm mx-auto">
                  There are no registered companies on the platform yet.
                </p>
              </div>
            ) : filteredCompanies.length === 0 ? (
              <div className="text-center py-14 text-[#4A5B70] px-4">
                <p className="m-0 font-bold text-[#0D2842]">No matching companies</p>
                <p className="m-0 text-sm mt-1">
                  Try adjusting your search or filters to find what you&apos;re looking for.
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table View */}
                <div className="hidden md:block">
                  <Table>
                    <TableHeader className="bg-[#F8FAFC] border-b border-[#DCE2EA]">
                      <TableRow>
                        <TableHead className="pl-6 py-3.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Company Name
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Plan
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Valid Until
                        </TableHead>
                        <TableHead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Account Status
                        </TableHead>
                        <TableHead className="pr-6 text-right text-[11px] font-semibold uppercase tracking-[0.12em] text-[#4A5B70] whitespace-nowrap">
                          Balance (KES)
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-[#DCE2EA]">
                      {filteredCompanies.map((company) => {
                        const isExpired = company.subscription_ends_at
                          ? new Date(company.subscription_ends_at) < new Date()
                          : true;

                        return (
                          <TableRow
                            key={company.id}
                            className="hover:bg-[#F8FAFC] transition-colors"
                          >
                            <TableCell className="pl-6 py-4 font-semibold text-[#0D2842] whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                {company.logo_url ? (
                                  <img
                                    src={company.logo_url}
                                    alt={`${company.name} logo`}
                                    className="w-6 h-6 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0"
                                  />
                                ) : (
                                  <div className="w-6 h-6 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0">
                                    {company.name?.[0] || "M"}
                                  </div>
                                )}
                                <span className="truncate max-w-[250px]">{company.name}</span>
                                {(company.is_locked || isExpired) && (
                                  <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0" />
                                )}
                              </div>
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${getPlanBadgeClasses(
                                  company.subscription_status
                                )}`}
                              >
                                {getPlanLabel(company.subscription_status)}
                              </span>
                            </TableCell>

                            <TableCell className="whitespace-nowrap text-sm">
                              {company.subscription_ends_at ? (
                                <span
                                  className={
                                    isExpired
                                      ? "text-[#B4500A] font-semibold"
                                      : "text-[#26384D] font-medium"
                                  }
                                >
                                  {new Date(company.subscription_ends_at).toLocaleDateString(
                                    "en-GB",
                                    {
                                      day: "numeric",
                                      month: "short",
                                      year: "numeric",
                                    }
                                  )}
                                </span>
                              ) : (
                                <span className="text-[#4A5B70] italic text-xs">
                                  Unpaid / No Trial
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border capitalize ${
                                  isExpired
                                    ? "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
                                    : company.subscription_status === "paid"
                                    ? "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30"
                                    : "bg-[#E8EEF4] text-[#0D2842] border-[#C3CCD8]"
                                }`}
                              >
                                {isExpired ? "Expired" : company.subscription_status}
                              </span>
                            </TableCell>

                            <TableCell className="pr-6 text-right text-sm font-bold font-mono text-[#0A6A90] whitespace-nowrap">
                              {company.amount_paid.toLocaleString()}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile Stacked Cards */}
                <div className="md:hidden divide-y divide-[#DCE2EA]">
                  {filteredCompanies.map((company) => {
                    const isExpired = company.subscription_ends_at
                      ? new Date(company.subscription_ends_at) < new Date()
                      : true;

                    return (
                      <div
                        key={company.id}
                        className="p-4 space-y-3 hover:bg-[#F8FAFC] transition-colors"
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="font-semibold text-[#0D2842] flex items-start gap-2 leading-tight">
                            {company.logo_url ? (
                              <img
                                src={company.logo_url}
                                alt={`${company.name} logo`}
                                className="w-5 h-5 rounded-lg object-cover border border-[#DCE2EA] bg-white shrink-0 mt-0.5"
                              />
                            ) : (
                              <div className="w-5 h-5 bg-[#0D2842] rounded-lg flex items-center justify-center text-[#F68220] font-bold text-xs shrink-0 mt-0.5">
                                {company.name?.[0] || "M"}
                              </div>
                            )}
                            <span className="line-clamp-2">{company.name}</span>
                            {(company.is_locked || isExpired) && (
                              <Lock className="inline h-3.5 w-3.5 text-[#B4500A] shrink-0 mt-0.5" />
                            )}
                          </div>
                          <div className="font-bold font-mono text-[#0A6A90] text-right whitespace-nowrap">
                            {company.amount_paid.toLocaleString()}{" "}
                            <span className="text-xs font-medium text-[#4A5B70]">KES</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-between items-center gap-2 text-xs pt-1">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${getPlanBadgeClasses(
                              company.subscription_status
                            )}`}
                          >
                            {getPlanLabel(company.subscription_status)}
                          </span>

                          <div className="flex items-center text-[#4A5B70] gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#0A6A90]" />
                            {company.subscription_ends_at ? (
                              <span
                                className={
                                  isExpired
                                    ? "text-[#B4500A] font-semibold"
                                    : "text-[#26384D] font-medium"
                                }
                              >
                                {new Date(company.subscription_ends_at).toLocaleDateString(
                                  "en-GB",
                                  {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric",
                                  }
                                )}
                              </span>
                            ) : (
                              <span className="text-[#4A5B70] italic">Unpaid / No Trial</span>
                            )}
                          </div>

                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${
                              isExpired
                                ? "bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/35"
                                : company.subscription_status === "paid"
                                ? "bg-[#E6F4F9] text-[#0A6A90] border-[#0A7BA7]/30"
                                : "bg-[#E8EEF4] text-[#0D2842] border-[#C3CCD8]"
                            }`}
                          >
                            {isExpired ? "Expired" : company.subscription_status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}