"use client";

import { Check, Download } from "lucide-react";
import { formatSizeMb } from "@/lib/format";
import {
  formatDevice,
  modelMetrics,
  recommendedModel,
  speedNoteOf,
  werLine,
} from "@/lib/metrics";
import type { ModelSpec, PickerMode } from "@/lib/types";
import { buttonClass, cn } from "@/lib/utils";
import { MeterBars } from "./meter-bars";
import { ProgressBar } from "./progress-bar";
import { useApp } from "./providers";

export function ModelChoiceCard({ model, mode }: { model: ModelSpec; mode: PickerMode }) {
  const {
    state,
    statusOf,
    selectAsrModel,
    selectTranslateModel,
    startDownloadAndUse,
  } = useApp();

  const lang = mode === "asr" ? state.lang : null;
  const status = statusOf(model.id);
  const currentId = mode === "asr" ? state.asrModelId : state.translateModelId;
  const isCurrent = currentId === model.id;
  const ready = status.state === "ready";
  const downloading = status.state === "downloading";
  const isRecommended = mode === "asr" && recommendedModel(state.asrModels, lang)?.id === model.id;

  const badges: Array<{ label: string; className: string }> = [];
  if (isRecommended) badges.push({ label: "Recommended", className: "bg-brand-100 text-brand-700" });
  if (isCurrent) badges.push({ label: "Current", className: "bg-slate-100 text-slate-500" });
  if (model.device === "gpu_recommended") badges.push({ label: "GPU", className: "bg-slate-100 text-slate-500" });
  if (ready && !isCurrent) badges.push({ label: "Installed", className: "bg-brand-100 text-brand-700" });

  const metrics = modelMetrics(model);
  const params = Number.isFinite(metrics.params_m) ? `${metrics.params_m}M parameters` : "Not listed";
  const speedNote = speedNoteOf(model) || "Relative speed class from the model registry";
  const rawAccuracy =
    mode === "asr" ? werLine(model, lang) : "No published benchmark for translation quality";

  let action: React.ReactNode;
  const actionSize = "!h-8 px-2.5 text-[11px]";
  const iconActionSize = "!h-8 !w-8 !px-0";
  if (downloading) {
    action = (
      <button
        type="button"
        disabled
        aria-label="Downloading"
        title="Downloading"
        className={buttonClass("primary", "sm", iconActionSize)}
      >
        <span className="spinner" />
      </button>
    );
  } else if (ready) {
    action = isCurrent ? (
      <button type="button" disabled className={buttonClass("quiet", "sm", actionSize)}>
        <Check className="h-3.5 w-3.5" />
        In use
      </button>
    ) : (
      <button
        type="button"
        onClick={() => {
          if (mode === "asr") selectAsrModel(model.id, { closePicker: state.picker.open });
          else selectTranslateModel(model.id, { closePicker: state.picker.open });
        }}
        className={buttonClass("primary", "sm", actionSize)}
      >
        Use this model
      </button>
    );
  } else {
    const label = status.state === "error" ? "Try downloading again" : `Download model (${formatSizeMb(model.size_mb)})`;
    action = (
      <button
        type="button"
        onClick={() => startDownloadAndUse(model)}
        aria-label={label}
        title={label}
        className={buttonClass("primary", "sm", iconActionSize)}
      >
        <Download className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <article
      className={cn(
        "flex flex-col gap-2 rounded-2xl border-2 bg-white p-3 transition",
        isCurrent
          ? "border-brand-600 bg-[#f8fbf6] shadow-[0_0_0_2px_rgba(0,106,85,0.08)]"
          : "border-slate-100 hover:border-brand-200 hover:shadow-[0_3px_10px_rgba(15,23,42,0.04)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="text-[13px] font-extrabold leading-tight text-slate-800">{model.name || model.id}</h3>
        {badges.map((badge) => (
          <span
            key={badge.label}
            className={cn(
              "inline-flex items-center whitespace-nowrap rounded-full px-1.5 py-px text-[9px] font-extrabold",
              badge.className,
            )}
          >
            {badge.label}
          </span>
        ))}
      </div>

      <MeterBars model={model} lang={lang} compact />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-500">{formatSizeMb(model.size_mb)}</span>
        {action}
      </div>

      <ProgressBar status={status} />

      <details className="border-t border-slate-100 pt-1.5">
        <summary className="cursor-pointer select-none text-[11px] font-bold text-slate-400 transition hover:text-brand-700">
          Technical details
        </summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5">
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Repository</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{model.repo || "Not specified"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Licence</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{model.license || "Unknown"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Size</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{formatSizeMb(model.size_mb)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Parameters</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{params}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Device</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{formatDevice(model.device)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Speed note</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{speedNote}</dd>
          </div>
          <div className="col-span-2 min-w-0">
            <dt className="text-[9px] font-extrabold uppercase tracking-wide text-slate-400">Accuracy</dt>
            <dd className="mt-0.5 break-words text-[11px] text-slate-700">{rawAccuracy}</dd>
          </div>
          {model.notes && (
            <div className="col-span-2 text-[11px] leading-snug text-slate-500">
              <strong className="text-slate-600">Notes:</strong> {model.notes}
            </div>
          )}
        </dl>
      </details>
    </article>
  );
}
