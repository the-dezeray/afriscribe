export type Task = "asr" | "translate";
export type DownloadState = "idle" | "downloading" | "ready" | "error";

export interface Language {
  code: string;
  label: string;
  model_count: number;
  installed: number;
  tasks: string[];
  country: string;
  country_code: string;
}

export interface ModelLanguage {
  code: string;
  label: string;
}

export interface ModelMetrics {
  params_m?: number;
  speed?: string;
  speed_note?: string;
  wer?: Record<string, number>;
  wer_set?: string;
  wer_unmeasured?: string[];
  [key: string]: unknown;
}

export interface ModelSpec {
  id: string;
  name: string;
  task: Task;
  engine: string;
  size_mb: number;
  license: string;
  installed: boolean;
  device: string;
  gated: boolean;
  notes: string;
  languages: ModelLanguage[];
  metrics: ModelMetrics;
  repo: string;
  source: string;
}

export interface DownloadStatus {
  state: DownloadState;
  downloaded_bytes: number;
  total_bytes: number;
  percent: number;
  error: string | null;
}

export interface TranscriptSide {
  text: string;
  duration_s: number;
  rtf: number | null;
  timings: Record<string, number | null>;
}

export interface TranscribeResponse {
  model_id: string;
  lang: string;
  device: string;
  denoised: boolean;
  raw: TranscriptSide | null;
  cleaned: TranscriptSide | null;
  translation?: unknown;
}

export interface TranslateResponse {
  translation: string;
  src: string;
  tgt: string;
  model_id: string;
  timings: { load: number; translate: number };
}

export interface HistoryEntry {
  id: string;
  at: number;
  type: "transcribe" | "translate";
  lang?: string;
  src?: string;
  tgt?: string;
  modelId: string;
  modelName: string;
  text: string;
  snippet: string;
  duration?: number | null;
}

export type ToastType = "success" | "info" | "warning" | "error";

export interface ToastItem {
  id: string;
  type: ToastType;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

export interface ToastOptions {
  title?: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface Prefs {
  denoise: boolean;
  compare: boolean;
}

export type PickerMode = "asr" | "translate";
