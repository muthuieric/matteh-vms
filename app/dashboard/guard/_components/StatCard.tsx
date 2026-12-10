"use client";

import { UserPlus, Clock, CheckCircle2 } from "lucide-react";

interface StatCardProps {
  label: string;
  value: number;
  icon: React.ElementType;
  iconBg: string;
  labelColor: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  iconBg,
  labelColor,
}: StatCardProps) {
  return (
    <div className="bg-[#FFFFFF] border border-[#DCE2EA] rounded-[12px] p-6 flex items-center justify-between">
      <div>
        <p className={`text-[12px] font-semibold tracking-[0.12em] uppercase ${labelColor}`}>
          {label}
        </p>
        <h3 className="text-3xl font-bold text-[#0D2842] mt-1.5">{value}</h3>
      </div>
      <div className={`p-3 rounded-lg border ${iconBg}`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  );
}

export function TotalTodayCard({ value }: { value: number }) {
  return (
    <StatCard
      label="Total Today"
      value={value}
      icon={UserPlus}
      iconBg="bg-[#E8EEF4] text-[#0A6A90] border-[#DCE2EA]"
      labelColor="text-[#0A6A90]"
    />
  );
}

export function PendingCard({ value }: { value: number }) {
  return (
    <StatCard
      label="Pending"
      value={value}
      icon={Clock}
      iconBg="bg-[#FFF4EB] text-[#B4500A] border-[#F68220]/30"
      labelColor="text-[#B4500A]"
    />
  );
}

export function CheckedInCard({ value }: { value: number }) {
  return (
    <StatCard
      label="Checked In"
      value={value}
      icon={CheckCircle2}
      iconBg="bg-[#E8EEF4] text-[#0D2842] border-[#DCE2EA]"
      labelColor="text-[#0A6A90]"
    />
  );
}
