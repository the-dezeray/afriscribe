"use client";

import { useEffect, useRef } from "react";
import { Layers, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState } from "./empty-state";
import { Flag } from "./flag";
import { ModelChoiceCard } from "./model-choice-card";
import { useApp } from "./providers";

export function ModelPickerModal() {
  const { state, closePicker, setLanguage, languageLabel } = useApp();
  const open = state.picker.open;
  const mode = state.picker.mode;
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closePicker();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, closePicker]);

  if (!open) return null;

  const models = mode === "translate" ? state.translateModels : state.asrModels;
  const kicker = mode === "translate" ? "Translation model" : "Speech model";
  const title =
    mode === "translate"
      ? "Choose a translation model"
      : `Choose a speech model for ${languageLabel(state.lang) || "your language"}`;
  const subtitle =
    mode === "translate"
      ? "One model translates between all supported languages on this computer. You can switch any time."
      : "Bigger models are usually more accurate but slower. You can switch any time.";

  return (
    <div
      className="animate-overlay-in fixed inset-0 z-[150] flex items-center justify-center bg-brand-900/45 p-4 backdrop-blur-md sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) closePicker();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-picker-title"
        className="animate-modal-in flex h-[min(92dvh,840px)] w-full max-w-[920px] flex-col overflow-hidden rounded-[26px] bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.09em] text-brand-600">
              {kicker}
            </p>
            <h2 id="model-picker-title" className="text-xl font-extrabold tracking-tight text-slate-800 sm:text-[22px]">
              {title}
            </h2>
            <p className="mt-1.5 max-w-[62ch] text-sm text-slate-500">{subtitle}</p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close model picker"
            onClick={closePicker}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="soft-scroll min-h-0 flex-1 overflow-y-auto bg-[#fbfcfc] p-4 sm:p-6">
          {mode === "asr" && (
            <div className="mb-4">
              <p className="mb-2 text-xs font-extrabold text-slate-500">Language</p>
              <div className="flex flex-wrap gap-2">
                {state.languages
                  .filter((entry) => entry.tasks?.includes("asr"))
                  .map((entry) => {
                  const active = entry.code === state.lang;
                  return (
                    <button
                      key={entry.code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void setLanguage(entry.code, { silent: true })}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-xl border-[1.5px] px-2.5 py-1.5 text-xs font-bold transition",
                        active
                          ? "border-brand-600 bg-brand-50 text-brand-700"
                          : "border-slate-200 bg-white text-slate-700 hover:border-brand-200 hover:bg-brand-50",
                      )}
                    >
                      <Flag code={entry.country_code} size="xs" className="h-4 w-6" />
                      <span>{entry.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}


          {state.modelsLoading && mode === "asr" ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-sm text-slate-500">
              <span className="spinner !h-5 !w-5 text-brand-600" />
              Loading models for {languageLabel(state.lang) || "this language"}…
            </div>
          ) : models.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
              title={`No ${mode === "translate" ? "translation" : "speech"} models available`}
              text={
                mode === "translate"
                  ? "No translation models are listed in this build."
                  : `We couldn’t find speech models for ${languageLabel(state.lang) || "this language"}. Try another language above.`
              }
              className="bg-white"
            />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {models.map((model) => (
                <ModelChoiceCard key={model.id} model={model} mode={mode} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
