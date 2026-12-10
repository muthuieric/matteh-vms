"use client";

import { Loader2, Clock, LogIn, LogOut, X } from "lucide-react";

interface VisitorStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  viewingCompanyName: string;
  visitorStats: { total: number; inside: number; departed: number; pending: number };
  loadingVisitors: boolean;
}

export function VisitorStatsModal({
  isOpen,
  onClose,
  viewingCompanyName,
  visitorStats,
  loadingVisitors,
}: VisitorStatsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-[#0D2842]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-[12px] border border-[#DCE2EA] bg-[#FFFFFF] text-[#26384D] shadow-2xl relative overflow-hidden">
        <div className="bg-[#0D2842] text-white px-6 py-5 border-b-4 border-b-[#F68220] relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 text-[#C9D3DF] hover:text-white bg-white/10 hover:bg-white/20 rounded-lg p-1.5 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
          <p className="m-0 text-[10px] font-semibold tracking-[0.14em] text-[#F68220] uppercase">
            VISITOR SNAPSHOT
          </p>
          <h2 className="m-0 mt-1 text-xl font-bold text-white truncate pr-8">
            {viewingCompanyName}
          </h2>
          <p className="m-0 mt-1 text-xs text-[#C9D3DF]">
            Real-time visitor activity across this workspace.
          </p>
        </div>

        <div className="p-6 bg-[#F5F7FA]">
          {loadingVisitors ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Loader2 className="w-8 h-8 animate-spin text-[#0A6A90] mb-3" />
              <p className="m-0 text-sm text-[#4A5B70] font-medium">Aggregating data...</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="bg-[#FFFFFF] p-6 rounded-[12px] border border-[#DCE2EA] text-center">
                <p className="m-0 text-[11px] font-semibold text-[#4A5B70] uppercase tracking-[0.12em] mb-1">
                  Total Lifetime Visitors
                </p>
                <div className="text-5xl font-bold font-mono text-[#0A6A90] tracking-tight">
                  {visitorStats.total.toLocaleString()}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#F68220]">
                  <div className="w-8 h-8 bg-[#FFF4EB] text-[#B4500A] rounded-full flex items-center justify-center mb-2">
                    <Clock className="w-4 h-4 text-[#F68220]" />
                  </div>
                  <div className="text-xl font-bold font-mono text-[#0D2842]">
                    {visitorStats.pending}
                  </div>
                  <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                    Pending
                  </p>
                </div>

                <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#0A6A90]">
                  <div className="w-8 h-8 bg-[#E6F4F9] text-[#0A6A90] rounded-full flex items-center justify-center mb-2">
                    <LogIn className="w-4 h-4" />
                  </div>
                  <div className="text-xl font-bold font-mono text-[#0D2842]">
                    {visitorStats.inside}
                  </div>
                  <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                    Inside
                  </p>
                </div>

                <div className="bg-[#FFFFFF] p-4 rounded-[12px] border border-[#DCE2EA] text-center flex flex-col items-center border-b-4 border-b-[#0D2842]">
                  <div className="w-8 h-8 bg-[#E8EEF4] text-[#0D2842] rounded-full flex items-center justify-center mb-2">
                    <LogOut className="w-4 h-4" />
                  </div>
                  <div className="text-xl font-bold font-mono text-[#0D2842]">
                    {visitorStats.departed}
                  </div>
                  <p className="m-0 text-[10px] font-semibold text-[#4A5B70] uppercase mt-1 tracking-wider">
                    Departed
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
