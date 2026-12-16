"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ChevronDown, FileText, Languages } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Flag } from "@/components/flag";
import { ModelBanner } from "@/components/model-banner";
import { PageHeader } from "@/components/page-header";
import { useApp } from "@/components/providers";
import { ResultCard } from "@/components/result-card";
import { translateRequest } from "@/lib/api";
import { formatMs } from "@/lib/format";
import type { TranslateResponse } from "@/lib/types";
import { buttonClass } from "@/lib/utils";

interface SelectOption {
  code: string;
  label: string;
  country: string;
  countryCode: string;
}

export default function TranslatePage() {
  const {
    state,
    selectedTranslateModel,
    statusOf,
    languageLabel,
    languageEntry,
    addHistory,
    latestTranscript,
    reportError,
  } = useApp();

  const [text, setText] = useState("");
  const [src, setSrc] = useState("");
  const [tgt, setTgt] = useState("eng");
  const [translating, setTranslating] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{
    text: string;
    data: TranslateResponse;
    src: string;
    tgt: string;
    modelName: string;
  } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastAutoFilledRef = useRef("");

  const options: SelectOption[] = useMemo(() => {
    const map = new Map<string, SelectOption>();
    for (const model of state.translateModels) {
      for (const lang of model.languages || []) {
        if (!lang?.code || map.has(lang.code)) continue;
        const entry = state.languages.find((item) => item.code === lang.code);
        map.set(lang.code, {
          code: lang.code,
          label: entry?.label || lang.label || lang.code,
          country: entry?.country || "",
          countryCode: entry?.country_code || "",
        });
      }
    }
    if (!map.has("eng")) {
      const entry = state.languages.find((item) => item.code === "eng");
      map.set("eng", {
        code: "eng",
        label: "English",
        country: entry?.country || "",
        countryCode: entry?.country_code || "",
      });
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [state.translateModels, state.languages]);

  useEffect(() => {
    if (!options.length) return;
    const codes = options.map((option) => option.code);
    setSrc((prev) => {
      if (state.lang && codes.includes(state.lang)) return state.lang;
      if (prev && codes.includes(prev)) return prev;
      return codes.includes("eng") ? "eng" : codes[0];
    });
  }, [options, state.lang]);

  useEffect(() => {
    if (!options.length) return;
    const codes = options.map((option) => option.code);
    setTgt((prev) => {
      const activeSrc = src && codes.includes(src) ? src : null;
      if (prev && codes.includes(prev) && prev !== activeSrc) return prev;
      if (codes.includes("eng") && activeSrc !== "eng") return "eng";
      return codes.find((code) => code !== activeSrc) || prev || codes[0];
    });
  }, [options, src]);

  useEffect(() => {
    if (!latestTranscript) return;
    setText((prev) => {
      if (!prev || prev === lastAutoFilledRef.current) {
        lastAutoFilledRef.current = latestTranscript;
        return latestTranscript;
      }
      return prev;
    });
  }, [latestTranscript]);

  useEffect(() => {
    if (!translating) {
      setElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [translating]);

  const model = selectedTranslateModel;
  const status = statusOf(model?.id);
  const ready = Boolean(model && status.state === "ready");
  const locked = !ready;

  const srcOption = options.find((option) => option.code === src);
  const tgtOption = options.find((option) => option.code === tgt);
  const srcFlag = srcOption?.countryCode || languageEntry(src)?.country_code;
  const tgtFlag = tgtOption?.countryCode || languageEntry(tgt)?.country_code;

  const canTranslate = ready && !translating && text.trim().length > 0 && Boolean(src) && Boolean(tgt);

  const swap = () => {
    if (locked || translating) return;
    const previousSrc = src;
    setSrc(tgt);
    setTgt(previousSrc);
  };

  const useTranscript = () => {
    if (!latestTranscript || locked) return;
    lastAutoFilledRef.current = latestTranscript;
    setText(latestTranscript);
    textareaRef.current?.focus();
  };

  const runTranslate = async () => {
    if (!model || !ready || translating || !text.trim()) return;
    setTranslating(true);
    try {
      const data = await translateRequest({
        text: text.trim(),
        src,
        tgt,
        model_id: model.id,
      });
      setResult({
        text: data.translation || "",
        data,
        src,
        tgt,
        modelName: model.name || model.id,
      });
      addHistory({
        type: "translate",
        src,
        tgt,
        modelId: model.id,
        modelName: model.name || model.id,
        text: data.translation || "",
        snippet: (data.translation || "").slice(0, 140),
      });
    } catch (error) {
      reportError(error);
    } finally {
      setTranslating(false);
    }
  };

  const selectClass =
    "h-12 w-full cursor-pointer appearance-none rounded-2xl border-[1.5px] border-slate-200 bg-white pl-12 pr-9 text-sm font-semibold text-slate-700 outline-none transition focus:border-brand-600 focus:ring-[3px] focus:ring-brand-600/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-55";

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Translate text"
        subtitle="Turn a transcript into another language, or paste your own text. Nothing leaves this computer."
      />

      <ModelBanner mode="translate" />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <section className="rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-extrabold text-slate-800">Write or paste text</h2>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="translate-text" className="text-xs font-extrabold text-slate-500">
                Text to translate
              </label>
              <button
                type="button"
                onClick={useTranscript}
                disabled={!latestTranscript || locked || translating}
                className={buttonClass("quiet", "sm")}
              >
                <FileText className="h-3.5 w-3.5" />
                Use last transcript
              </button>
            </div>
            <textarea
              id="translate-text"
              ref={textareaRef}
              rows={6}
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={locked}
              placeholder="Type or paste text here…"
              className="min-h-[150px] w-full resize-y rounded-2xl border-[1.5px] border-slate-200 bg-white p-3.5 text-[15px] leading-relaxed text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-[3px] focus:ring-brand-600/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:opacity-55"
            />

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-0 flex-1 basis-[150px]">
                <span className="mb-1.5 block text-xs font-extrabold text-slate-500">From</span>
                <div className="relative">
                  <Flag
                    code={srcFlag}
                    size="xs"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <select
                    aria-label="From language"
                    value={src}
                    disabled={locked || translating}
                    onChange={(event) => setSrc(event.target.value)}
                    className={selectClass}
                  >
                    {options.map((option) => (
                      <option key={option.code} value={option.code}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <button
                type="button"
                aria-label="Swap languages"
                title="Swap languages"
                onClick={swap}
                disabled={locked || translating}
                className="mb-[2px] grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 transition hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              <div className="min-w-0 flex-1 basis-[150px]">
                <span className="mb-1.5 block text-xs font-extrabold text-slate-500">To</span>
                <div className="relative">
                  <Flag
                    code={tgtFlag}
                    size="xs"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                  />
                  <select
                    aria-label="To language"
                    value={tgt}
                    disabled={locked || translating}
                    onChange={(event) => setTgt(event.target.value)}
                    className={selectClass}
                  >
                    {options.map((option) => (
                      <option key={option.code} value={option.code} disabled={option.code === src}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void runTranslate()}
              disabled={!canTranslate}
              aria-busy={translating}
              className={buttonClass("primary", "lg", "mt-1 w-full")}
            >
              {translating && <span className="spinner" />}
              {translating ? `Translating… ${elapsed}s` : "Translate"}
            </button>
          </div>
        </section>

        <section className="rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
          <div aria-live="polite">
            {result ? (
              <ResultCard
                title="Translation"
                text={result.text || "No translation returned."}
                badge={`${languageLabel(result.src)} → ${languageLabel(result.tgt)}`}
                meta={[
                  result.data.model_id || result.modelName,
                  Number.isFinite(result.data.timings?.translate)
                    ? `took ${formatMs(result.data.timings.translate)}`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ) : (
              <EmptyState
                icon={<Languages className="h-5 w-5" />}
                title="Nothing translated yet"
                text="Choose languages and press Translate."
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
