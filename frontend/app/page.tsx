"use client";

import Link from "next/link";
import { CheckCircle2, Clock, Mic, RefreshCw } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { HistoryList } from "@/components/history-list";
import { ProgressBar } from "@/components/progress-bar";
import { useApp } from "@/components/providers";
import { formatSizeMb } from "@/lib/format";
import { buttonClass } from "@/lib/utils";

function SectionHead({
  title,
  right,
}: {
  title: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-[15px] font-extrabold text-slate-800">{title}</h2>
      {right}
    </div>
  );
}

export default function DashboardPage() {
  const { state, findModel, startDownloadAndUse, clearHistory } = useApp();

  const activeEntries = Object.entries(state.status)
    .filter(([, status]) => status.state === "downloading" || status.state === "error")
    .map(([id, status]) => ({ model: findModel(id), status }))
    .filter((item) => item.model);

  return (
    <div className="animate-fade-up">
      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-7">
        <section>
          <SectionHead title="Happening now" />
          {activeEntries.length === 0 ? (
            <div className="flex items-center gap-3 rounded-[20px] border border-slate-100 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600">
                <CheckCircle2 className="h-4 w-4" />
              </span>
              <p className="text-[13px] text-slate-500">
                <span className="font-bold text-slate-700">All quiet for now.</span> Model downloads and progress will show up here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {activeEntries.map(({ model, status }) => {
                if (!model) return null;
                return (
                  <div
                    key={model.id}
                    className="rounded-[20px] border border-slate-100 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-800">{model.name || model.id}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatSizeMb(model.size_mb)} · {status.state === "downloading" ? "Downloading" : "Download failed"}
                        </p>
                      </div>
                      {status.state === "downloading" ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-600">
                          {Math.round(status.percent || 0)}%
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startDownloadAndUse(model)}
                          className={buttonClass("quiet", "sm")}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Try again
                        </button>
                      )}
                    </div>
                    <ProgressBar status={status} large className="mt-2.5" />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <SectionHead
            title="Recent activity"
            right={
              state.history.length > 0 ? (
                <button
                  type="button"
                  onClick={() => void clearHistory()}
                  className="text-xs font-bold text-brand-600 hover:underline"
                >
                  Clear
                </button>
              ) : undefined
            }
          />
          <div className="rounded-[22px] border border-slate-100 bg-white p-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
            {state.history.length === 0 ? (
              <EmptyState
                icon={<Clock className="h-5 w-5" />}
                title="Nothing here yet"
                text="Your transcripts and translations will appear here after you use the app."
                action={
                  <Link href="/transcribe" className={buttonClass("primary", "sm")}>
                    <Mic className="h-3.5 w-3.5" />
                    Record your first clip
                  </Link>
                }
                compact
              />
            ) : (
              <HistoryList items={state.history.slice(0, 6)} />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
