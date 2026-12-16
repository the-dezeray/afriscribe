"use client";

import { Download, Layers } from "lucide-react";
import { formatSizeMb } from "@/lib/format";
import { speedLabel } from "@/lib/metrics";
import type { DownloadStatus, ModelSpec, PickerMode } from "@/lib/types";
import { buttonClass, cn } from "@/lib/utils";
import { EmptyState } from "./empty-state";
import { MeterBars } from "./meter-bars";
import { ProgressBar } from "./progress-bar";
import { useApp } from "./providers";

export function StatusBadge({ status, mini = false }: { status: DownloadStatus; mini?: boolean }) {
  const map: Record<DownloadStatus["state"], { label: string; className: string }> = {
    ready: { label: "Ready", className: "bg-brand-100 text-brand-700" },
    downloading: { label: "Downloading", className: "bg-amber-50 text-amber-600 border border-amber-200" },
    error: { label: "Download failed", className: "bg-red-50 text-red-600" },
    idle: { label: "Needs download", className: "bg-slate-100 text-slate-500" },
  };
  const item = map[status.state] ?? map.idle;
  
  // Mini variant - just a dot for ready state
  if (mini && status.state === "ready") {
    return (
      <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" title="Ready" />
    );
  }
  
  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold", item.className)}>
      {item.label}
    </span>
  );
}

export function ModelSummary({
  model,
  mode,
  className,
  bare = false,
  compact = false,
  mini = false,
}: {
  model: ModelSpec | null;
  mode: PickerMode;
  className?: string;
  bare?: boolean;
  compact?: boolean;
  mini?: boolean;
}) {
  const { state, statusOf, languageLabel, openPicker, startDownloadAndUse } = useApp();

  if (!model) {
    return (
      <EmptyState
        icon={mode === "asr" ? <Layers className="h-5 w-5" /> : <Layers className="h-5 w-5" />}
        title={`No ${mode === "asr" ? "speech" : "translation"} model chosen yet`}
        text={
          mode === "asr"
            ? `Pick a model for ${languageLabel(state.lang) || "your language"} to start transcribing.`
            : "Pick a translation model to start translating text."
        }
        action={
          <button type="button" onClick={() => openPicker(mode)} className={buttonClass("primary", "sm")}>
            <Layers className="h-3.5 w-3.5" />
            Choose a model
          </button>
        }
        className={className}
      />
    );
  }

  const status = statusOf(model.id);
  const ready = status.state === "ready";
  const downloading = status.state === "downloading";
  const kicker = mode === "asr" ? `Speech model · ${languageLabel(state.lang)}` : "Translation model";

  // Mini variant for landing page - ultra compact
  if (mini) {
    return (
      <div
        className={cn(
          "rounded-[12px] border border-slate-100 bg-white px-2.5 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-2 mb-1.5">
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-bold uppercase tracking-[0.05em] text-slate-400">
              {kicker}
            </p>
            <p className="mt-0.5 text-[12px] font-extrabold leading-tight text-slate-800">
              {model.name || model.id}
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              {formatSizeMb(model.size_mb)} · {speedLabel(model)}
            </p>
          </div>
          <StatusBadge status={status} mini />
        </div>
        <MeterBars model={model} lang={mode === "asr" ? state.lang : null} compact mini />
        <ProgressBar status={status} className="mt-1.5" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        !bare &&
          (compact
            ? "rounded-[16px] border border-slate-100 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
            : "rounded-[20px] border border-slate-100 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"),
        className,
      )}
    >
      <div className={cn("flex items-start justify-between gap-2.5", compact ? "mb-2 gap-2" : "mb-2.5")}>
        <div className="min-w-0">
          <p
            className={cn(
              "font-bold uppercase tracking-[0.05em] text-slate-400",
              compact ? "text-[10px]" : "text-[11px]",
            )}
          >
            {kicker}
          </p>
          <p
            className={cn(
              "mt-0.5 font-extrabold leading-tight text-slate-800",
              compact ? "text-[13px]" : "text-[15px]",
            )}
          >
            {model.name || model.id}
          </p>
          <p className={cn("mt-0.5 text-slate-500", compact ? "text-[11px]" : "text-xs")}>
            {formatSizeMb(model.size_mb)} · {speedLabel(model)}
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      <MeterBars model={model} lang={mode === "asr" ? state.lang : null} compact={compact} />
      <ProgressBar status={status} className={compact ? "mt-2" : "mt-2.5"} />

      <div className={cn("flex flex-wrap items-center gap-2", compact ? "mt-2.5" : "mt-3.5")}>
        <button type="button" onClick={() => openPicker(mode)} className={buttonClass("quiet", "sm")}>
          <Layers className="h-3.5 w-3.5" />
          Change model
        </button>
        {!ready && !downloading && (
          <button
            type="button"
            onClick={() => startDownloadAndUse(model)}
            aria-label={status.state === "error" ? "Try downloading again" : `Download model (${formatSizeMb(model.size_mb)})`}
            title={status.state === "error" ? "Try downloading again" : "Download"}
            className={buttonClass("primary", "sm", "!w-9 !px-0")}
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
