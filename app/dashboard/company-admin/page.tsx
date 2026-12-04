"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Download, Search, X, UserCircle, DoorOpen, ShieldCheck, Clock, ChevronDown, ChevronUp, LogIn, LogOut } from "lucide-react";
import { useToast } from "@/components/ui/toast";

const SortableHeader = ({ 
  children, 
  sortKey, 
  onSort, 
  sortConfig 
}: { 
  children: React.ReactNode; 
  sortKey: string;
  onSort: (key: string) => void;
  sortConfig: { key: string; direction: "asc" | "desc" } | null;
}) => {
  const getSortIcon = (key: string) => {
    if (!sortConfig || sortConfig.key !== key) return <ChevronDown className="w-4 h-4 text-zinc-400" />;
    return sortConfig.direction === "asc" ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />;
  };

  return (
    <TableHead className="whitespace-nowrap cursor-pointer select-none hover:bg-zinc-100 flex items-center gap-1" onClick={() => onSort(sortKey)}>
      {children} {getSortIcon(sortKey)}
    </TableHead>
  );
};

type Visitor = {
  id: string;
  name: string;
  phone: string;
  document_type: string;
  id_number: string;
  status: "pending" | "checked_in" | "checked_out";
  created_at: string;
  checked_out_at?: string;
  host_name?: string;
  host_confirmed?: boolean;
  purpose?: string;
  vehicle_reg?: string;
  photo_url?: string; 
  custom_data?: Record<string, string>; 
  gate_id?: string | null; 
};

type Gate = {
  id: string;
  name: string;
};

export default function AdminDashboard() {
  const { toast } = useToast();
  const [visitors, setVisitors] = useState<Visitor[]>([]);
  const [gates, setGates] = useState<Gate[]>([]);
  const [lifetimeVisitors, setLifetimeVisitors] = useState(0);
  const [loading, setLoading] = useState(true);
  
  // Hard block state
  const [isLocked, setIsLocked] = useState<boolean>(false);

  const [customFieldLabels, setCustomFieldLabels] = useState<Record<string, string>>({});
   
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [gateFilter, setGateFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [infoModalVisitor, setInfoModalVisitor] = useState<Visitor | null>(null);
  const [enlargedPhoto, setEnlargedPhoto] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);

    const fetchInitialData = useCallback(async () => {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) {
        setLoading(false);
        return;
      }

      // Parallel: profile + company
      const [profileRes, companyRes] = await Promise.all([
        supabase.from("profiles").select("company_id").eq("id", authData.user.id).single(),
        supabase.from("companies").select("is_locked, custom_fields").eq("id", authData.user.id).single(),
      ]);

      const profile = profileRes.data;
      const company = companyRes.data;

      if (!profile?.company_id) {
        setLoading(false);
        return;
      }

      // Only lock if the Superadmin explicitly locked the account in the database
      const accountLocked = company?.is_locked === true;
      setIsLocked(accountLocked);

      // --- IMPENETRABLE SECURITY BLOCK ---
      if (accountLocked) {
        setLoading(false);
        return;
      }

      if (company?.custom_fields) {
        const labelMap: Record<string, string> = {};
        company.custom_fields.forEach((f: { id: string; label: string }) => {
          labelMap[f.id] = f.label;
        });
        setCustomFieldLabels(labelMap);
      }

      // Parallel: gates + visitors + lifetime count
      const [gatesRes, visitorRes, lifetimeRes] = await Promise.all([
        fetch(`/api/gates?company_id=${profile.company_id}`),
        supabase.from("visitors").select("*").order("created_at", { ascending: false }).limit(2000),
        supabase.from("visitors").select("*", { count: "exact", head: true }),
      ]);

      if (gatesRes.ok) {
        const gatesJson = await gatesRes.json();
        if (gatesJson.data) setGates(gatesJson.data);
      }

      if (visitorRes.error) {
        console.error("Error fetching visitors:", visitorRes.error);
        toast({
          type: "error",
          title: "Failed to load visitors",
          description: visitorRes.error.message,
        });
      } else {
        setVisitors(visitorRes.data || []);
      }

      if (!lifetimeRes.error && lifetimeRes.count !== null) {
        setLifetimeVisitors(lifetimeRes.count);
      }

      setLoading(false);
    }, [toast]);

  useEffect(() => {
    Promise.resolve().then(fetchInitialData);

    const channel = supabase
      .channel("admin-dashboard")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "visitors" },
        (payload) => {
          if (!isLocked) {
            if (payload.eventType === "INSERT") {
              setVisitors((prev) => [payload.new as Visitor, ...prev]);
              setLifetimeVisitors((prev) => prev + 1); 
              toast({
                type: "info",
                title: "New visitor registered",
                description: `${(payload.new as Visitor).name} has been added`,
                duration: 4000,
              });
            } else if (payload.eventType === "UPDATE") {
              setVisitors((prev) =>
                prev.map((v) => (v.id === payload.new.id ? (payload.new as Visitor) : v))
              );
              // Update modal if the updated visitor is currently being viewed
              setInfoModalVisitor((prev) => 
                prev?.id === payload.new.id ? (payload.new as Visitor) : prev
              );
            } else if (payload.eventType === "DELETE") {
              setVisitors((prev) => prev.filter((v) => v.id !== payload.old.id));
              setLifetimeVisitors((prev) => Math.max(0, prev - 1)); 
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isLocked, toast, fetchInitialData]);

  // --- HARD RENDER BLOCK ---
  if (isLocked) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-red-900 bg-zinc-900 text-zinc-100 shadow-2xl text-center p-8">
          <ShieldCheck className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <CardTitle className="text-2xl font-bold text-white mb-2">Account Restricted</CardTitle>
          <CardDescription className="text-zinc-400 text-base">
            This account has been locked by the administrator. Please contact support for assistance.
          </CardDescription>
        </Card>
      </div>
    );
  }

  const handleSort = (key: string) => {
    let direction: "asc" | "desc" = "asc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    }
    setSortConfig({ key, direction });
  };

  const gateLookup = useMemo(() => {
    const map: Record<string, string> = {};
    gates.forEach(g => { map[g.id] = g.name; });
    return map;
  }, [gates]);

  const getGateName = (gateId?: string | null) => {
    if (!gateId) return "Unassigned";
    return gateLookup[gateId] || "Unknown Gate";
  };

  const filteredVisitors = useMemo(() => {
    const query = searchQuery.toLowerCase();
    
    return visitors.filter((v: Visitor) => {
      let matchesSearch = 
        v.name.toLowerCase().includes(query) ||
        v.phone?.includes(query) ||
        (v.id_number && v.id_number.toLowerCase().includes(query)) ||
        (v.host_name && v.host_name.toLowerCase().includes(query)) ||
        (v.vehicle_reg && v.vehicle_reg.toLowerCase().includes(query));

      if (!matchesSearch && v.custom_data) {
        matchesSearch = Object.values(v.custom_data).some(val => 
          val && val.toLowerCase().includes(query)
        );
      }

      const matchesStatus = statusFilter === "all" || v.status === statusFilter;
      const matchesGate = gateFilter === "all" || v.gate_id === gateFilter;

      let matchesDate = true;
      if (startDate) {
        const start = new Date(startDate).getTime();
        const txDate = new Date(v.created_at).getTime();
        if (txDate < start) matchesDate = false;
      }
      if (endDate && matchesDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        const txDate = new Date(v.created_at).getTime();
        if (txDate > end.getTime()) matchesDate = false;
      }

      return matchesSearch && matchesStatus && matchesGate && matchesDate;
    }).sort((a: Visitor, b: Visitor) => {
      if (!sortConfig) return 0;
      const { key, direction } = sortConfig;
      let aVal: any = a[key as keyof Visitor];
      let bVal: any = b[key as keyof Visitor];
      
      if (key === "created_at" || key === "checked_out_at") {
        aVal = new Date(aVal).getTime();
        bVal = new Date(bVal).getTime();
      }
      
      if (aVal < bVal) return direction === "asc" ? -1 : 1;
      if (aVal > bVal) return direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [visitors, searchQuery, statusFilter, gateFilter, startDate, endDate, sortConfig]);

  const downloadCSV = useCallback(() => {
    if (filteredVisitors.length === 0) {
      toast({
        type: "warning",
        title: "No data to download",
        description: "There are no visitors matching your current filters.",
      });
      return;
    }

    const customFieldIds = Object.keys(customFieldLabels);
    const customHeaders = customFieldIds.map(id => customFieldLabels[id]);
    
    const headers = [
      "Date", "Visitor Name", "Phone Number", "Document Type", "ID Number", 
      "Host Name", "Purpose", "Vehicle Reg", "Status", "Entry Gate", "Time In", "Time Out",
      ...customHeaders
    ];
    
    const csvRows = filteredVisitors.map((v) => {
      const date = new Date(v.created_at).toLocaleDateString();
      const timeIn = new Date(v.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const timeOut = v.checked_out_at ? new Date(v.checked_out_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "--";
      const gateName = getGateName(v.gate_id);
      
      const standardData = [
        `"${date}"`,
        `"${v.name}"`,
        `"${v.phone || 'N/A'}"`,
        `"${v.document_type || 'N/A'}"`,
        `"${v.id_number || 'N/A'}"`,
        `"${v.host_name || 'N/A'}"`,
        `"${v.purpose || 'N/A'}"`,
        `"${v.vehicle_reg || 'N/A'}"`,
        `"${v.status.replace(/_/g, " ").toUpperCase()}"`,
        `"${gateName}"`,
        `"${timeIn}"`,
        `"${timeOut}"`
      ];

      const customData = customFieldIds.map(id => `"${v.custom_data?.[id] || 'N/A'}"`);
      return [...standardData, ...customData].join(",");
    });

    const csvContent = [headers.join(","), ...csvRows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const todayStr = new Date().toISOString().split('T')[0];
    
    const fileName = searchQuery
      ? `Filtered_Report_${todayStr}.csv` 
      : `Building_Visitor_Log_${todayStr}.csv`;
      
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({
      type: "success",
      title: "Report downloaded",
      description: `${fileName} has been downloaded`,
    });
  }, [filteredVisitors, customFieldLabels, searchQuery, toast]);

  const totalToday = visitors.filter(v => {
    const today = new Date().toISOString().split('T')[0];
    return v.created_at.startsWith(today);
  }).length;
  
  const currentlyInside = visitors.filter(v => v.status === "checked_in").length;

  return (
    <div className="min-h-screen bg-zinc-50 p-4 md:p-6">
      <div className="max-w-7xl mx-auto space-y-6 md:space-y-8">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end border-b border-zinc-200 pb-4 gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-zinc-900">Building Overview</h1>
            <p className="text-zinc-500 mt-1 text-sm md:text-base">Global analytics and visitor history.</p>
          </div>
          <div className="flex gap-3 w-full sm:w-auto">
            <Button variant="default" onClick={downloadCSV} className="shadow-sm bg-zinc-900 hover:bg-zinc-800 text-white w-full sm:w-auto">
              <Download className="w-4 h-4 mr-2" />
              Download {searchQuery ? "Filtered" : "CSV"} Report
            </Button>
          </div>
        </div>
        
        {/* Analytics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          <Card className="shadow-sm border">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs md:text-sm font-medium text-zinc-500 uppercase tracking-wider">Total Visitors Today</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl md:text-4xl font-bold text-zinc-900">{totalToday}</div>
            </CardContent>
          </Card>

          <Card className="shadow-sm border">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs md:text-sm font-medium text-zinc-500 uppercase tracking-wider">Currently Inside</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl md:text-4xl font-bold text-green-600">{currentlyInside}</div>
            </CardContent>
          </Card>

          <Card className="shadow-sm border">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs md:text-sm font-medium text-zinc-500 uppercase tracking-wider">Active Gate Alerts</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl md:text-4xl font-bold text-amber-600">
                {visitors.filter(v => v.status === "pending").length}
              </div>
            </CardContent>
          </Card>

          <Card className="shadow-sm border">
            <CardHeader className="pb-2">
              <CardTitle className="text-xs md:text-sm font-medium text-zinc-500 uppercase tracking-wider">Lifetime Visitors</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl md:text-4xl font-bold text-zinc-900">
                {lifetimeVisitors.toLocaleString()}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Master Log Table */}
        <Card className="shadow-sm">
          <CardHeader className="space-y-6 pb-6">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div>
                <CardTitle>Master Visitor Log</CardTitle>
                <CardDescription>Comprehensive record of all building access.</CardDescription>
              </div>
            </div>

            {/* RESPONSIVE FILTERS SECTION */}
            <div className="bg-zinc-50/50 p-4 rounded-xl border border-zinc-100">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-zinc-700 shrink-0">
                  <Search className="w-4 h-4 text-zinc-500" /> Filter Records
                </div>

                <div className="flex flex-col sm:flex-row gap-3 w-full items-end sm:items-center min-w-0">
                  <div className="flex items-center gap-2 w-full min-w-0">
                    <label className="text-xs font-medium text-zinc-500 shrink-0">Search</label>
                    <Input
                      placeholder="Name, host, or vehicle..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="bg-white h-9 w-full text-sm border border-zinc-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 w-full min-w-0">
                    <label className="text-xs font-medium text-zinc-500 shrink-0">Gate</label>
                    <select
                      value={gateFilter}
                      onChange={(e) => setGateFilter(e.target.value)}
                      className="bg-white h-9 w-full text-sm border border-zinc-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="all">All Gates</option>
                      {gates.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-2 w-full min-w-0">
                    <label className="text-xs font-medium text-zinc-500 shrink-0">Status</label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="bg-white h-9 w-full text-sm border border-zinc-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    >
                      <option value="all">All Status</option>
                      <option value="pending">Pending</option>
                      <option value="checked_in">Checked In</option>
                      <option value="checked_out">Checked Out</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2 w-full min-w-0">
                    <label className="text-xs font-medium text-zinc-500 shrink-0">From</label>
                    <Input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="bg-white h-9 w-full text-sm border border-zinc-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2 w-full min-w-0">
                    <label className="text-xs font-medium text-zinc-500 shrink-0">To</label>
                    <Input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="bg-white h-9 w-full text-sm border border-zinc-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </CardHeader>
          
          <CardContent className="p-0 sm:p-6 sm:pt-0">
            {loading ? (
              <p className="text-zinc-500 py-6 text-center">Loading reports...</p>
            ) : filteredVisitors.length === 0 ? (
                <div className="text-center py-12">
                  <UserCircle className="w-12 h-12 text-zinc-300 mx-auto mb-3" />
                  <p className="text-zinc-500">
                    {searchQuery ? "No matching visitors found for this search." : "No records found."}
                  </p>
                </div>
            ) : (
              <div className="overflow-x-auto">
                <Table className="w-full">
                  <TableHeader className="bg-zinc-50">
                    <TableRow>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600">
                        <SortableHeader sortKey="created_at" onSort={handleSort} sortConfig={sortConfig}>Date</SortableHeader>
                      </TableHead>
                      <TableHead className="font-medium text-zinc-600">
                        <SortableHeader sortKey="name" onSort={handleSort} sortConfig={sortConfig}>Visitor Details</SortableHeader>
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600">
                        <SortableHeader sortKey="gate_id" onSort={handleSort} sortConfig={sortConfig}>Entry Gate</SortableHeader>
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600">
                        <SortableHeader sortKey="status" onSort={handleSort} sortConfig={sortConfig}>Status</SortableHeader>
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600">
                        <SortableHeader sortKey="created_at" onSort={handleSort} sortConfig={sortConfig}>Time In</SortableHeader>
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600">
                        <SortableHeader sortKey="checked_out_at" onSort={handleSort} sortConfig={sortConfig}>Time Out</SortableHeader>
                      </TableHead>
                      <TableHead className="whitespace-nowrap font-medium text-zinc-600 text-right">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredVisitors.map((visitor) => {
                      const avatar = visitor.photo_url ? (
                        <img
                          src={visitor.photo_url}
                          alt={`${visitor.name}'s photo`}
                          width={40}
                          height={40}
                          className="w-10 h-10 rounded-full object-cover border-2 border-zinc-200 cursor-pointer hover:opacity-80 transition-opacity bg-white shrink-0"
                          onClick={() => setEnlargedPhoto(visitor.photo_url!)}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-zinc-100 flex items-center justify-center border-2 border-zinc-200 text-zinc-400 shrink-0">
                          <UserCircle className="w-6 h-6" />
                        </div>
                      );

                      return (
                        <TableRow key={visitor.id} className="hover:bg-zinc-50/80 transition-colors border-b border-zinc-100/50 last:border-0">
                          <TableCell className="font-medium text-zinc-600 whitespace-nowrap py-4">
                            {new Date(visitor.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="py-4">
                            <div className="flex items-center gap-3">
                              {avatar}
                              <div className="min-w-0">
                                <p className="font-semibold text-zinc-900 whitespace-nowrap overflow-hidden text-overflow-ellipsis">{visitor.name}</p>
                                <p className="text-xs text-zinc-500 whitespace-nowrap overflow-hidden text-overflow-ellipsis">{visitor.phone || "—"}</p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap py-4">
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600 ring-1 ring-inset ring-zinc-500/10">
                              <DoorOpen className="h-3 w-3" />
                              {getGateName(visitor.gate_id)}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap py-4">
                            {visitor.status === "pending" && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 uppercase">
                                <Clock className="h-3 w-3" /> Waiting Review
                              </span>
                            )}
                            {visitor.status === "checked_in" && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-1 text-xs font-bold text-green-700 uppercase">
                                <LogIn className="h-3 w-3" /> Inside
                              </span>
                            )}
                            {visitor.status === "checked_out" && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-bold text-zinc-700 uppercase">
                                <LogOut className="h-3 w-3" /> Departed
                              </span>
                            )}
                            {!["pending", "checked_in", "checked_out"].includes(visitor.status) && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-bold text-zinc-700 uppercase">
                                {visitor.status.replace(/_/g, " ").toUpperCase()}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap py-4">
                            {new Date(visitor.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </TableCell>
                          <TableCell className="text-sm text-zinc-500 whitespace-nowrap py-4">
                            {visitor.checked_out_at
                              ? new Date(visitor.checked_out_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                              : "--"}
                          </TableCell>
                          <TableCell className="whitespace-nowrap py-4 text-right">
                            <Button variant="outline" size="sm" onClick={() => setInfoModalVisitor(visitor)}>
                              <UserCircle className="w-3.5 h-3.5 mr-1.5" /> Details
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

      </div>

      {/* --- EXTRA VISIT INFO MODAL --- */}
      {infoModalVisitor && (
        <div className="fixed inset-0 bg-black/50 z-[70] flex items-center justify-center p-4 backdrop-blur-sm">
          <Card className="w-full max-w-sm shadow-2xl relative border-0 overflow-hidden bg-white max-h-[80vh] overflow-y-auto">
            <button onClick={() => setInfoModalVisitor(null)} className="absolute top-4 right-4 text-zinc-400 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200 rounded-full p-1.5 transition-colors">
              <X size={18} />
            </button>
            <CardHeader className="pt-8 pb-4 border-b border-zinc-100/50">
              <CardTitle className="text-xl font-bold">Visit Details</CardTitle>
              <CardDescription>Extra information provided by {infoModalVisitor.name}.</CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5 bg-zinc-50/50">
              
              {/* Standard Fields */}
              {infoModalVisitor.document_type && (
                <div>
                  <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">ID / Document</p>
                  <p className="font-medium text-zinc-900 text-lg leading-snug">{infoModalVisitor.document_type} - {infoModalVisitor.id_number || "N/A"}</p>
                </div>
              )}
              {infoModalVisitor.host_name && (
                <div>
                  <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Host Name</p>
                  <p className="font-medium text-zinc-900 text-lg leading-snug">{infoModalVisitor.host_name}</p>
                </div>
              )}

              {/* HOST STATUS INDICATOR (NEW) */}
              {infoModalVisitor.host_name && (
                <div>
                  <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Host Status</p>
                  {infoModalVisitor.host_confirmed ? (
                    <div className="flex items-center text-green-600 font-semibold text-base mt-1">
                      <ShieldCheck className="w-5 h-5 mr-1.5" /> 
                      Host confirmed arrival
                    </div>
                  ) : (
                    <div className="flex items-center text-amber-600 font-medium text-base mt-1">
                      <Clock className="w-5 h-5 mr-1.5" /> 
                      Pending host confirmation
                    </div>
                  )}
                </div>
              )}

              {infoModalVisitor.purpose && (
                <div>
                  <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Purpose of Visit</p>
                  <p className="font-medium text-zinc-900 text-lg leading-snug">{infoModalVisitor.purpose}</p>
                </div>
              )}
              {infoModalVisitor.vehicle_reg && (
                <div>
                  <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">Vehicle Registration</p>
                  <p className="font-mono font-medium text-zinc-900 text-lg leading-snug">{infoModalVisitor.vehicle_reg}</p>
                </div>
              )} 
              {/* DYNAMIC CUSTOM FIELDS */}
              {infoModalVisitor.custom_data && Object.entries(infoModalVisitor.custom_data).map(([fieldId, value]) => {
                if (!value.trim()) return null; // Don't show empty fields
                const label = customFieldLabels[fieldId] || "Custom Field";
                return (
                  <div key={fieldId}>
                    <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest mb-1">{label}</p>
                    <p className="font-medium text-zinc-900 text-lg leading-snug">{value}</p>
                  </div>
                );
              })}
              
            </CardContent>
          </Card>
        </div>
      )}

      {/* --- ENLARGED PHOTO LIGHTBOX MODAL --- */}
      {enlargedPhoto && (
        <div 
          className="fixed inset-0 bg-black/90 z-[80] flex flex-col items-center justify-center p-4 cursor-pointer backdrop-blur-sm" 
          onClick={() => setEnlargedPhoto(null)}
        >
          <div className="relative max-w-2xl w-full flex flex-col items-center">
            <button 
              className="absolute -top-12 right-0 text-white/70 hover:text-white transition-colors p-2"
              onClick={(e) => { e.stopPropagation(); setEnlargedPhoto(null); }}
            >
              <X size={32} />
            </button>
            <Image 
              src={enlargedPhoto} 
              alt="Enlarged security photo" 
              width={1000}
              height={1000}
              className="w-full h-auto rounded-lg shadow-[0_0_50px_rgba(0,0,0,0.5)] border-4 border-zinc-800 object-contain max-h-[85vh]" 
              onClick={(e) => e.stopPropagation()} 
              unoptimized
            />
          </div>
        </div>
      )}

    </div>
  );
}