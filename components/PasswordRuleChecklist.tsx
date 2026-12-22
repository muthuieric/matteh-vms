"use client";

import { Check, Circle } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/policy";

export function PasswordRuleChecklist({ password }: { password: string }) {
  return (
    <ul className="mt-2 space-y-1 text-xs">
      {PASSWORD_RULES.map((rule) => {
        const passed = rule.test(password);
        return (
          <li
            key={rule.id}
            className={`flex items-center gap-1.5 ${
              passed ? "text-[#166534] font-medium" : "text-[#4A5B70]"
            }`}
          >
            {passed ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
            ) : (
              <Circle className="w-3 h-3 text-[#94A3B8] shrink-0" />
            )}
            <span>{rule.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
