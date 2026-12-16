import { clampPercent, formatBytes } from "@/lib/format";
import type { DownloadStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProgressBar({
  status,
  large = false,
  className,
}: {
  status: DownloadStatus;
  large?: boolean;
  className?: string;
}) {
  if (status.state !== "downloading" && status.state !== "error") return null;
  const percent = clampPercent(Number.isFinite(status.percent) ? status.percent : 0);
  const isError = status.state === "error";
  const label = isError
    ? status.error
      ? `Download failed: ${status.error}`
      : "Download failed."
    : status.total_bytes > 0
      ? `${formatBytes(status.downloaded_bytes)} of ${formatBytes(status.total_bytes)} · ${percent}%`
      : `Starting download… ${percent}%`;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        className={cn(
          "overflow-hidden rounded-full bg-slate-200",
          large ? "h-2.5" : "h-2",
        )}
      >
        <span
          className={cn(
            "block h-full rounded-full transition-[width] duration-300",
            isError ? "bg-red-600" : "bg-brand-600",
          )}
          style={{ width: isError ? "100%" : `${percent}%` }}
        />
      </div>
      <p className="text-[11px] text-slate-500 tabular-nums">{label}</p>
    </div>
  );
}
