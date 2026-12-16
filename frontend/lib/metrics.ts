import type { ModelSpec } from "./types";
import { formatWer } from "./format";

export function modelMetrics(model: ModelSpec): ModelSpec["metrics"] {
  return model && model.metrics && typeof model.metrics === "object" ? model.metrics : {};
}

export function declaresLanguage(model: ModelSpec, code: string | null | undefined): boolean {
  return Boolean(code && model && (model.languages || []).some((lang) => lang.code === code));
}

export function werValue(model: ModelSpec, lang: string | null | undefined): number | null {
  if (!lang || !declaresLanguage(model, lang)) return null;
  const metrics = modelMetrics(model);
  if (!metrics.wer || typeof metrics.wer !== "object" || !Object.keys(metrics.wer).length) return null;
  if (Array.isArray(metrics.wer_unmeasured) && metrics.wer_unmeasured.includes(lang)) return null;
  return Number.isFinite(metrics.wer[lang]) ? metrics.wer[lang] : null;
}

export function werLine(model: ModelSpec, lang: string | null | undefined): string {
  const value = werValue(model, lang);
  if (value == null) return "Accuracy not published for this language";
  const set = modelMetrics(model).wer_set;
  return `${formatWer(value)}% word error rate${typeof set === "string" && set ? ` (${set})` : ""}`;
}

export function speedOf(model: ModelSpec): string {
  const speed = modelMetrics(model).speed;
  return typeof speed === "string" && speed ? speed : "unknown";
}

export function speedNoteOf(model: ModelSpec): string {
  const note = modelMetrics(model).speed_note;
  return typeof note === "string" ? note : "";
}

export function speedLabel(model: ModelSpec): string {
  const map: Record<string, string> = {
    fast: "Fast",
    medium: "Medium",
    slow: "Slow",
    "very slow": "Very slow",
  };
  return map[speedOf(model)] ?? "Unknown";
}

export function speedScore(model: ModelSpec): number {
  const map: Record<string, number> = {
    fast: 0.88,
    medium: 0.62,
    slow: 0.38,
    "very slow": 0.18,
  };
  return map[speedOf(model)] ?? 0.45;
}

export function accuracyScore(model: ModelSpec, lang: string | null | undefined): number | null {
  if (!lang) return null;
  const wer = werValue(model, lang);
  if (wer == null) return null;
  return Math.max(0, Math.min(100, 100 - wer));
}

export function accuracyWord(score: number | null): string {
  if (score == null) return "Not measured";
  if (score >= 80) return "High";
  if (score >= 55) return "Good";
  if (score >= 30) return "Fair";
  return "Low";
}

export function plainModelNote(model: ModelSpec, lang: string | null | undefined, languageName: string): string {
  if (model.task === "translate") {
    return `Translates between all supported languages on this computer. ${speedLabel(model)} to run.`;
  }
  const acc = accuracyScore(model, lang);
  const speed = speedLabel(model).toLowerCase();
  if (acc == null) {
    return `${speed.charAt(0).toUpperCase() + speed.slice(1)} to run. Accuracy hasn’t been measured for ${languageName} yet.`;
  }
  return `${accuracyWord(acc)} accuracy for ${languageName} and ${speed} to run.`;
}

export function recommendedModel(models: ModelSpec[], lang: string | null | undefined): ModelSpec | null {
  if (!models || !models.length) return null;
  const open = models.filter((model) => !model.gated);
  const pool = open.length ? open : models;
  const measured = pool.filter((model) => accuracyScore(model, lang) != null);
  if (measured.length) {
    return measured
      .slice()
      .sort(
        (a, b) =>
          ((accuracyScore(b, lang) ?? 0) - (accuracyScore(a, lang) ?? 0)) ||
          (speedScore(b) - speedScore(a)) ||
          (a.size_mb - b.size_mb),
      )[0];
  }
  return pool.slice().sort((a, b) => a.size_mb - b.size_mb || speedScore(b) - speedScore(a))[0];
}

export function formatDevice(device: string): string {
  if (device === "gpu_recommended") return "Better with a graphics card";
  if (device === "cpu") return "Works on this computer";
  return "Device unknown";
}
