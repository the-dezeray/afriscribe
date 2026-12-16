"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  Globe,
  Layers,
  Sparkles,
  X,
} from "lucide-react";
import { recommendedModel } from "@/lib/metrics";
import { buttonClass, cn } from "@/lib/utils";
import { CountryCard } from "./country-card";
import { EmptyState } from "./empty-state";
import { Flag } from "./flag";
import { BrandMark } from "./logo-mark";
import { ModelChoiceCard } from "./model-choice-card";
import { useApp } from "./providers";

const STEPS = [
  { n: 1, label: "Welcome" },
  { n: 2, label: "Country" },
  { n: 3, label: "Model" },
  { n: 4, label: "Ready" },
];

export function OnboardingModal() {
  const {
    state,
    statusOf,
    selectedAsrModel,
    setLanguage,
    openPicker,
    closeOnboarding,
    languageEntry,
    toast,
  } = useApp();
  const router = useRouter();
  const open = state.onboardingOpen;
  const [step, setStep] = useState(1);
  const [selectedLang, setSelectedLang] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setBusy(false);
    setSelectedLang(
      (current) =>
        current ??
        state.lang ??
        state.languages.find((item) => item.tasks?.includes("asr"))?.code ??
        state.languages[0]?.code ??
        null,
    );
    window.setTimeout(() => closeRef.current?.focus(), 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (open && !selectedLang) {
      setSelectedLang(
        state.lang ??
          state.languages.find((item) => item.tasks?.includes("asr"))?.code ??
          state.languages[0]?.code ??
          null,
      );
    }
  }, [open, selectedLang, state.lang, state.languages]);

  const handleSkip = useCallback(() => {
    closeOnboarding();
    toast("You can run the setup guide again anytime from Settings.", "info", {
      title: "Setup skipped",
    });
  }, [closeOnboarding, toast]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (state.picker.open || state.confirm) return;
      event.preventDefault();
      event.stopPropagation();
      handleSkip();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, state.picker.open, state.confirm, handleSkip]);

  if (!open) return null;

  const asrLanguages = state.languages.filter((item) => item.tasks?.includes("asr"));
  const lang = state.lang ?? selectedLang;
  const entry = languageEntry(lang);
  const model = selectedAsrModel ?? recommendedModel(state.asrModels, lang);
  const modelStatus = model ? statusOf(model.id) : null;

  const handleNext = async () => {
    if (busy) return;
    if (step === 2) {
      setBusy(true);
      if (selectedLang) await setLanguage(selectedLang, { silent: true });
      setBusy(false);
      setStep(3);
      return;
    }
    if (step === 4) {
      closeOnboarding();
      router.push("/");
      toast("Record or upload your first clip whenever you’re ready.", "success", {
        title: "You’re all set!",
      });
      return;
    }
    if (step < 4) setStep(step + 1);
  };

  const handlePrev = () => {
    if (step > 1) setStep(step - 1);
  };

  const modelStatusText = (() => {
    if (!model || !modelStatus) return "Not chosen yet";
    if (modelStatus.state === "ready") return "Ready to use offline";
    if (modelStatus.state === "downloading") return "Downloading in the background";
    if (modelStatus.state === "error") return "Download failed — try again from the model picker";
    return "Not downloaded yet — download it from the model picker when ready";
  })();

  return (
    <div className="animate-overlay-in fixed inset-0 z-[130] flex items-center justify-center bg-brand-900/50 p-3 backdrop-blur-md sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
        className="animate-modal-in relative flex h-[min(92dvh,720px)] w-full max-w-[760px] flex-col overflow-hidden rounded-[26px] bg-[#f8f2e6] text-slate-800 shadow-2xl"
      >
        <button
          ref={closeRef}
          type="button"
          aria-label="Close setup"
          onClick={handleSkip}
          className="absolute right-4 top-4 z-10 grid h-9 w-9 place-items-center rounded-xl text-slate-500 transition hover:bg-[#ebe1cd] hover:text-slate-800 sm:right-6 sm:top-6"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex shrink-0 flex-col gap-3 px-5 pb-3 pt-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:pt-7">
          <div className="flex items-center gap-2.5 pr-10 text-[17px] font-extrabold tracking-tight text-brand-900 sm:pr-0">
            <BrandMark className="h-8 w-8" />
            <span>Native Whisper</span>
          </div>

          <ol className="flex flex-wrap items-center gap-1.5" aria-label="Setup steps">
            {STEPS.map((item) => {
              const active = item.n === step;
              const done = item.n < step;
              return (
                <li
                  key={item.n}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-extrabold transition sm:text-xs",
                    active
                      ? "bg-brand-600 text-white"
                      : done
                        ? "bg-brand-100 text-brand-700"
                        : "bg-[#eee4d1] text-slate-500",
                  )}
                >
                  <span
                    className={cn(
                      "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full text-[10px]",
                      active
                        ? "bg-white/20 text-white"
                        : done
                          ? "bg-white text-brand-700"
                          : "bg-white/70 text-slate-500",
                    )}
                  >
                    {done ? <Check className="h-3 w-3" strokeWidth={3} /> : item.n}
                  </span>
                  {item.label}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3 sm:px-8 sm:pb-6">
          {step === 1 && (
            <div key={step} className="animate-fade-up">
              <span className="mb-4 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-brand-100 text-brand-600">
                <Sparkles className="h-6 w-6" />
              </span>
              <h2 id="onboarding-title" className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-800">
                Let’s get you set up
              </h2>
              <p className="mt-2.5 max-w-[52ch] text-[15px] leading-relaxed text-slate-500">
                Native Whisper records or takes an audio file and turns it into text — then helps you translate it. It takes about a minute to get ready.
              </p>
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { icon: "mic", title: "Record or upload", text: "Speak into your microphone or pick an audio file." },
                  { icon: "file", title: "Get a transcript", text: "Clear text appears in seconds, ready to copy." },
                  { icon: "translate", title: "Translate", text: "Turn the transcript into another language." },
                ].map((feature) => (
                  <div key={feature.title} className="rounded-2xl border border-[#e9e0ce] bg-white/70 p-4">
                    <span
                      className={cn(
                        "mb-2.5 grid h-9 w-9 place-items-center rounded-xl",
                        feature.icon === "file"
                          ? "bg-amber-50 text-amber-600"
                          : "bg-brand-100 text-brand-600",
                      )}
                    >
                      {feature.icon === "mic" ? (
                        <Sparkles className="h-4 w-4" />
                      ) : feature.icon === "file" ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Globe className="h-4 w-4" />
                      )}
                    </span>
                    <p className="text-[13px] font-extrabold text-slate-800">{feature.title}</p>
                    <p className="mt-1 text-xs leading-snug text-slate-500">{feature.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div key={step} className="animate-fade-up">
              <span className="mb-4 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-brand-100 text-brand-600">
                <Globe className="h-6 w-6" />
              </span>
              <h2 id="onboarding-title" className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-800">
                Where are you from?
              </h2>
              <p className="mt-2.5 text-[15px] text-slate-500">
                Choose your country so we can pick the right language for you.
              </p>
              {state.languages.length === 0 ? (
                <EmptyState
                  icon={<Globe className="h-5 w-5" />}
                  title="No languages available yet"
                  text="Make sure the backend has loaded the model registry."
                  className="mt-6"
                />
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {asrLanguages.map((item) => (
                    <CountryCard
                      key={item.code}
                      entry={item}
                      selected={item.code === selectedLang}
                      onClick={() => setSelectedLang(item.code)}
                      large
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div key={step} className="animate-fade-up">
              <span className="mb-4 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-brand-100 text-brand-600">
                <Layers className="h-6 w-6" />
              </span>
              <h2 id="onboarding-title" className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-800">
                Choose a speech model
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-500">
                Models run on this computer. Pick one and we’ll download it once — after that, no internet is needed.
              </p>
              <div className="mt-5">
                {state.modelsLoading ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[#e3d8c2] bg-white/70 px-4 py-8 text-sm text-slate-500">
                    <span className="spinner !h-5 !w-5 text-brand-600" />
                    Loading models for {languageEntry(lang)?.label ?? "this language"}…
                  </div>
                ) : model ? (
                  <ModelChoiceCard model={model} mode="asr" />
                ) : (
                  <EmptyState
                    icon={<Layers className="h-5 w-5" />}
                    title={`No speech models found${entry ? ` for ${entry.label}` : ""}`}
                    text="Try another country on the previous step, or choose a different model."
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => openPicker("asr")}
                className={buttonClass("quiet", "md", "mt-3.5")}
              >
                <Layers className="h-4 w-4" />
                Choose a different model
              </button>
            </div>
          )}

          {step === 4 && (
            <div key={step} className="animate-fade-up">
              <span className="mb-4 grid h-[52px] w-[52px] place-items-center rounded-2xl bg-brand-600 text-white">
                <Check className="h-6 w-6" />
              </span>
              <h2 id="onboarding-title" className="text-[26px] font-extrabold leading-tight tracking-tight text-slate-800">
                You’re all set!
              </h2>
              <p className="mt-2.5 text-[15px] leading-relaxed text-slate-500">
                Here’s what’s ready. You can change any of this later from Settings or the model picker.
              </p>
              <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#e3d8c2] bg-white/70 p-4">
                <div className="flex items-center gap-3">
                  <Flag code={entry?.country_code} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-slate-800">
                      {entry ? entry.country || entry.label : "No country selected"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {entry ? (entry.country ? entry.label : entry.code) : "Choose a country in step 2"}
                    </p>
                  </div>
                  <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[10px] font-extrabold text-brand-700">
                    Language
                  </span>
                </div>
                <div className="h-px bg-[#e7dfcc]" />
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-slate-800">
                      {model ? model.name || model.id : "No model selected yet"}
                    </p>
                    <p className="text-xs text-slate-500">{modelStatusText}</p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-extrabold",
                      modelStatus?.state === "ready"
                        ? "bg-brand-100 text-brand-700"
                        : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {modelStatus?.state === "ready" ? "Ready" : "Model"}
                  </span>
                </div>
              </div>
              <ul className="mt-5 space-y-1">
                {[
                  "Record or upload audio on the Transcribe page",
                  "Turn any transcript into another language on Translate",
                  "Everything stays private on this computer",
                ].map((line) => (
                  <li key={line} className="flex items-center gap-2.5 py-1.5 text-sm text-slate-700">
                    <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-brand-600" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#e7dfcc] bg-[#f8f2e6] px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={handlePrev}
            disabled={step === 1}
            className={buttonClass("ghost", "md")}
          >
            Back
          </button>
          <div className="ml-auto flex items-center gap-1.5">
            {step < 4 && (
              <button
                type="button"
                onClick={handleSkip}
                className={buttonClass("ghost", "md")}
              >
                Skip for now
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleNext()}
              disabled={busy}
              className={buttonClass("primary", "md")}
            >
              {busy ? <span className="spinner" /> : null}
              {step === 4 ? "Get started" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
