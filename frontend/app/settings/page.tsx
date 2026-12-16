"use client";

import {
  ChevronDown,
  Globe,
  HardDrive,
  Languages,
  Mic,
  RefreshCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Flag } from "@/components/flag";
import { PageHeader } from "@/components/page-header";
import { useApp } from "@/components/providers";
import { formatSizeMb } from "@/lib/format";
import { buttonClass } from "@/lib/utils";

function SettingsCardHead({
  icon,
  title,
  subtitle,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="text-base font-extrabold text-slate-800">{title}</h2>
        <p className="mt-0.5 text-[13px] leading-snug text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const {
    state,
    languageEntry,
    setLanguage,
    counts,
    deleteModel,
    openOnboarding,
    clearHistory,
  } = useApp();

  const entry = languageEntry(state.lang);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Settings"
        subtitle="A few simple choices for how Native Whisper behaves."
      />

      <div className="flex max-w-[720px] flex-col gap-4">
        <section className="flex flex-col gap-4 rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <SettingsCardHead
            icon={<Globe className="h-4 w-4" />}
            title="Country & language"
            subtitle="Used for speech recognition and suggested translations."
          />
          <div className="rounded-[18px] border border-[#e1ede5] bg-[linear-gradient(135deg,#f2f7ef,#ffffff_70%)] p-2">
            <div className="relative">
              <Flag
                code={entry?.country_code}
                size="sm"
                className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2"
              />
              <select
                aria-label="Country and language"
                value={state.lang ?? ""}
                disabled={state.languages.length === 0}
                onChange={(event) => void setLanguage(event.target.value)}
                className="h-10 w-full cursor-pointer appearance-none rounded-xl border border-[#dfece4] bg-white pl-11 pr-9 text-sm font-extrabold text-slate-800 outline-none transition focus:border-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {!entry && (
                  <option value="">
                    {state.languages.length === 0 ? "Loading languages…" : "Choose a country"}
                  </option>
                )}
                {state.languages
                  .filter((item) => item.tasks?.includes("asr"))
                  .map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.country ? `${item.country} · ${item.label}` : item.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <SettingsCardHead
            icon={<HardDrive className="h-4 w-4" />}
            title="Storage & models"
            subtitle="Models downloaded on this computer."
          />
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-slate-500">
              {counts.installed.length > 0
                ? `${counts.installed.length} model${counts.installed.length === 1 ? "" : "s"} installed · ${formatSizeMb(counts.storageMb)} used`
                : "No models downloaded yet."}
            </p>
            {counts.installed.length > 0 && (
              <div className="flex flex-col">
                {counts.installed.map((model, index) => (
                  <div
                    key={model.id}
                    className={
                      index > 0
                        ? "flex items-center gap-2.5 border-t border-slate-100 py-2.5"
                        : "flex items-center gap-2.5 pb-2.5"
                    }
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-100 text-brand-600">
                      {model.task === "translate" ? (
                        <Languages className="h-3.5 w-3.5" />
                      ) : (
                        <Mic className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-800">{model.name || model.id}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {[model.task === "translate" ? "Translation" : "Speech", formatSizeMb(model.size_mb)].join(" · ")}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${model.name || model.id}`}
                      title="Remove model"
                      disabled={Boolean(state.pending[model.id])}
                      onClick={() => void deleteModel(model)}
                      className={buttonClass("danger", "sm", "!h-8 !w-8 !px-0")}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-4 rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <SettingsCardHead
            icon={<RefreshCw className="h-4 w-4" />}
            title="Setup & activity"
            subtitle="Replay the welcome guide or clear your local history."
          />
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={openOnboarding} className={buttonClass("quiet", "md")}>
              <Sparkles className="h-4 w-4" />
              Replay setup guide
            </button>
            <button
              type="button"
              onClick={() => void clearHistory()}
              disabled={state.history.length === 0}
              className={buttonClass("quiet", "md")}
            >
              <Trash2 className="h-4 w-4" />
              Clear activity history
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
