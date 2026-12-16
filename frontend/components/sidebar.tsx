"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Languages,
  Mic,
  Settings,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Flag } from "./flag";
import { BrandMark } from "./logo-mark";
import { useApp } from "./providers";

const NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/transcribe", label: "Transcribe", icon: Mic },
  { href: "/translate", label: "Translate", icon: Languages },
  { href: "/settings", label: "Settings", icon: Settings },
];

function normalize(pathname: string | null): string {
  return (pathname || "/").replace(/\/+$/, "") || "/";
}

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { state, languageEntry } = useApp();
  const current = normalize(pathname);
  const entry = languageEntry(state.lang);

  return (
    <>
      <button
        type="button"
        aria-label="Close menu"
        tabIndex={-1}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 border-0 bg-brand-900/40 backdrop-blur-[2px] transition-opacity lg:hidden",
          mobileOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col justify-between gap-6 overflow-y-auto bg-white p-5 pb-6 pt-7 shadow-2xl transition-transform duration-200 lg:static lg:z-auto lg:w-64 lg:shrink-0 lg:translate-x-0 lg:border-r lg:border-slate-100 lg:shadow-none",
          mobileOpen ? "translate-x-0" : "-translate-x-[102%]",
        )}
      >
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2 px-1">
            <Link
              href="/"
              aria-label="Native Whisper dashboard"
              className="inline-flex items-center gap-2.5 rounded-lg"
              onClick={onClose}
            >
              <BrandMark />
              <span className="text-[21px] font-extrabold tracking-tight text-brand-900">
                Native Whisper
              </span>
            </Link>
            <button
              type="button"
              aria-label="Close menu"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav aria-label="Main navigation" className="mt-7 flex flex-col gap-1.5">
            {NAV.map((item) => {
              const active = current === normalize(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition",
                    active
                      ? "bg-brand-600 text-white shadow-[0_6px_16px_rgba(0,106,85,0.2)]"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="border-t border-slate-100 px-1 pt-3">
          <Link
            href="/settings"
            onClick={onClose}
            aria-label="Change language in settings"
            title="Change language"
            className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2 transition hover:border-brand-200 hover:bg-brand-50"
          >
            <Flag code={entry?.country_code} size="sm" />
            <span className="truncate text-xs font-bold text-slate-800">
              {entry
                ? entry.label
                : state.languages.length > 0
                  ? "Choose language"
                  : "Loading…"}
            </span>
          </Link>
        </div>
      </aside>
    </>
  );
}
