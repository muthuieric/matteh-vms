"use client";

interface GateCheckInHeaderProps {
  companyName: string;
}

export function GateCheckInHeader({ companyName }: GateCheckInHeaderProps) {
  return (
    <div className="text-center px-6 pt-7 pb-5 border-b border-[#DCE2EA] bg-[#F8FAFC]">
      <p className="m-0 uppercase tracking-[0.14em] font-semibold text-[11px] text-[#0A6A90]">
        Welcome To
      </p>
      <h1 className="m-0 mt-1 text-2xl font-bold text-[#0D2842] tracking-tight">
        {companyName}
      </h1>
      <p className="m-0 text-sm text-[#4A5B70] mt-1.5">
        Please fill out this form to register your visit.
      </p>
    </div>
  );
}
