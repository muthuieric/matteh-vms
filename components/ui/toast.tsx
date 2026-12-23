"use client";

import React, { useState, useCallback } from "react";
import { X, CheckCircle, AlertCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastType = "success" | "error" | "warning" | "info";

export interface Toast {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface ToastContextType {
  toasts: Toast[];
  toast: (options: Omit<Toast, "id">) => string;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextType | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((options: Omit<Toast, "id">) => {
    const id = Math.random().toString(36).substring(2, 9);
    const newToast: Toast = { ...options, id };
    setToasts((prev) => [...prev, newToast]);
    
    const duration = options.duration ?? (options.type === "error" ? 9000 : 5000);
    if (duration > 0) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

function ToastContainer({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: string) => void }) {
  const icons = {
    success: CheckCircle,
    error: AlertCircle,
    warning: AlertCircle,
    info: Info,
  };

  const colors = {
    success: "border-l-[#0A6A90]",
    error: "border-l-[#B4500A] bg-[#FFF4EB]",
    warning: "border-l-[#F68220] bg-[#FFF4EB]",
    info: "border-l-[#0D2842]",
  };

  const iconColors = {
    success: "text-[#0A6A90]",
    error: "text-[#B4500A]",
    warning: "text-[#B4500A]",
    info: "text-[#0D2842]",
  };

  return (
    <div
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      className="print:hidden fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm sm:max-w-md pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon = icons[toast.type];
        return (
          <div
            key={toast.id}
            role={toast.type === "error" ? "alert" : undefined}
            className={cn(
              "relative pointer-events-auto flex items-start gap-3 py-2 pl-4 pr-1 rounded-xl border border-[#C3CCD8] border-l-4 bg-white text-[#0D2842] shadow-lg",
              colors[toast.type]
            )}
          >
            <div className={cn("flex-shrink-0 mt-2.5", iconColors[toast.type])}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0 py-2.5">
              <p className="m-0 font-semibold text-sm">{toast.title}</p>
              {toast.description && (
                <p className="m-0 text-sm text-[#26384D] mt-0.5 break-words">{toast.description}</p>
              )}
              {toast.action && (
                <button
                  type="button"
                  onClick={toast.action.onClick}
                  className="mt-1 min-h-10 text-sm font-semibold text-[#0A6A90] underline hover:no-underline cursor-pointer"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-[#4A5B70] hover:bg-[#E8EEF4] hover:text-[#0D2842] cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

