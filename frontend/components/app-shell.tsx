"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "./providers";
import { Sidebar } from "./sidebar";

function MobileStatusPill() {
  const { state, counts } = useApp();
  const ready = counts.installed.length > 0;
  const active = counts.activeDownloads > 0;
  const loading = state.languages.length === 0 && !state.ready;
  const label = loading ? "Loading" : active ? "Downloading" : ready ? "Offline-ready" : "Setup";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold",
        active || loading
          ? "border-[#cfe4d7] bg-brand-50 text-brand-700"
          : ready
            ? "border-[#cfe4d7] bg-brand-50 text-brand-700"
            : "border-amber-200 bg-amber-50 text-amber-600",
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          active || loading
            ? "animate-pulse-soft bg-brand-600"
            : ready
              ? "bg-green-500"
              : "bg-amber-500",
        )}
      />
      {label}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { state, dismissBanner } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  return (
    <>
      {state.banner && (
        <div
          role="status"
          className="sticky top-0 z-[90] border-b border-red-200 bg-red-50 text-red-700"
        >
          <div className="mx-auto flex min-h-[54px] w-full max-w-[1600px] items-center gap-3 px-4 text-[13px] font-semibold sm:px-6">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-red-700 text-xs font-extrabold text-white">
              !
            </span>
            <p className="flex-1">{state.banner}</p>
            <button
              type="button"
              onClick={dismissBanner}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" />
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen justify-center bg-surface p-0 font-sans text-slate-800 lg:p-6 xl:p-8">
        <div className="relative flex min-h-screen w-full max-w-[1600px] overflow-hidden bg-white shadow-xl lg:min-h-[calc(100vh-3rem)] lg:rounded-[28px] xl:min-h-[calc(100vh-4rem)]">
          <Sidebar mobileOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex items-center justify-between gap-2.5 border-b border-slate-100 px-4 py-3.5 lg:hidden">
              <button
                type="button"
                aria-label="Open menu"
                onClick={() => setSidebarOpen(true)}
                className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="text-lg font-extrabold tracking-tight text-brand-900">Native Whisper</span>
              <MobileStatusPill />
            </header>

            <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
              <div className="mx-auto w-full max-w-[1240px]">{children}</div>
            </main>
          </div>
        </div>
      </div>
    </>
  );
}
