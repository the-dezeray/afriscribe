"use client";

import { AlertTriangle, Download, Languages, Layers } from "lucide-react";
import { formatSizeMb } from "@/lib/format";
import type { PickerMode } from "@/lib/types";
import { buttonClass, cn } from "@/lib/utils";
import { Flag } from "./flag";
import { MeterBars } from "./meter-bars";
import { ProgressBar } from "./progress-bar";
import { useApp } from "./providers";

export function ModelBanner({ mode }: { mode: PickerMode }) {
  const {
    state,
    selectedAsrModel,
    selectedTranslateModel,
    statusOf,
    languageLabel,
    countryCode,
    openPicker,
    startDownloadAndUse,
  } = useApp();

  const model = mode === "asr" ? selectedAsrModel : selectedTranslateModel;
  const lang = mode === "asr" ? state.lang : null;

  if (!model) {
    return (
      <div className="mb-5 flex flex-wrap items-center gap-3.5 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-600">
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-slate-800">
            You haven’t chosen {mode === "asr" ? `a speech model for ${languageLabel(state.lang) || "your language"}` : "a translation model"} yet
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Pick one and we’ll download it if needed — then you can get started.
          </p>
        </div>
        <button type="button" onClick={() => openPicker(mode)} className={buttonClass("primary", "md")}>
          <Layers className="h-4 w-4" />
          Choose a model
        </button>
      </div>
    );
  }

  const status = statusOf(model.id);
  const ready = status.state === "ready";
  const downloading = status.state === "downloading";
  const sub =
    mode === "asr"
      ? `${languageLabel(state.lang)} · ${formatSizeMb(model.size_mb)} · ${ready ? "Ready to use" : downloading ? "Downloading…" : "Not downloaded yet"}`
      : `${formatSizeMb(model.size_mb)} · ${ready ? "Ready to use" : downloading ? "Downloading…" : "Not downloaded yet"}`;

  return (
    <div
      className={cn(
        "mb-5 flex flex-wrap items-center gap-3.5 rounded-[20px] border px-4 py-4",
        ready || downloading ? "border-slate-100 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]" : "border-amber-200 bg-amber-50",
      )}
    >
      {mode === "asr" ? (
        <Flag code={countryCode(state.lang)} size="sm" />
      ) : (
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600">
          <Languages className="h-4 w-4" />
        </span>
      )}

      <div className="min-w-0 flex-1 basis-[220px]">
        <p className="text-sm font-extrabold text-slate-800">{model.name || model.id}</p>
        <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
        <ProgressBar status={status} className="mt-2 max-w-[320px]" />
      </div>

      <div className="w-full max-w-[340px] flex-1 basis-[220px]">
        <MeterBars model={model} lang={lang} compact />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {ready && (
          <button type="button" onClick={() => openPicker(mode)} className={buttonClass("quiet", "sm")}>
            <Layers className="h-3.5 w-3.5" />
            Change model
          </button>
        )}
        {!ready && !downloading && (
          <>
            <button
              type="button"
              onClick={() => startDownloadAndUse(model)}
              aria-label={status.state === "error" ? "Try downloading again" : `Download model (${formatSizeMb(model.size_mb)})`}
              title={status.state === "error" ? "Try downloading again" : "Download"}
              className={buttonClass("primary", "sm", "!w-9 !px-0")}
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={() => openPicker(mode)} className={buttonClass("quiet", "sm")}>
              Choose another
            </button>
          </>
        )}
        {downloading && (
          <button type="button" onClick={() => openPicker(mode)} className={buttonClass("quiet", "sm")}>
            Change model
          </button>
        )}
      </div>
    </div>
  );
}
