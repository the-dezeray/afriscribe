"use client";

import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { ToastItem } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useApp } from "./providers";

const ICONS = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
} as const;

const ICON_STYLES = {
  success: "bg-brand-100 text-brand-600",
  error: "bg-red-50 text-red-600",
  warning: "bg-amber-50 text-amber-600",
  info: "bg-blue-50 text-blue-600",
} as const;

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (leaving) return;
    if (paused) return;
    const duration = toast.duration ?? (toast.type === "error" ? 6500 : 4200);
    const timer = window.setTimeout(() => setLeaving(true), duration);
    return () => window.clearTimeout(timer);
  }, [paused, leaving, toast.duration, toast.type]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onDismiss, 200);
    return () => window.clearTimeout(timer);
  }, [leaving, onDismiss]);

  const Icon = ICONS[toast.type] ?? Info;

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(
        "pointer-events-auto flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 pr-2.5 shadow-[0_14px_36px_rgba(13,59,49,0.18),0_3px_8px_rgba(15,23,42,0.05)]",
        leaving ? "animate-toast-out" : "animate-toast-in",
      )}
    >
      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl", ICON_STYLES[toast.type])}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        {toast.title && <p className="text-[13px] font-extrabold text-slate-800">{toast.title}</p>}
        <p
          className={cn(
            "text-[13px] leading-snug",
            toast.title ? "mt-0.5 text-slate-500" : "font-bold text-slate-800",
          )}
        >
          {toast.message}
        </p>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              toast.onAction?.();
              setLeaving(true);
            }}
            className="mt-2 text-xs font-extrabold text-brand-600 hover:underline"
          >
            {toast.actionLabel}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => setLeaving(true)}
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-50 hover:text-slate-700"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const { state, removeToast } = useApp();
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-[260] flex w-[min(380px,calc(100vw-32px))] flex-col gap-2.5 max-sm:bottom-3 max-sm:left-3 max-sm:right-3 max-sm:w-auto">
      {state.toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={() => removeToast(toast.id)} />
      ))}
    </div>
  );
}
