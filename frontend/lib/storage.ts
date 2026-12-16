import type { HistoryEntry, Prefs } from "./types";

export const KEYS = {
  lang: "native-whisper.lang",
  asr: "native-whisper.asrModel",
  translate: "native-whisper.translateModel",
  history: "native-whisper.history",
  denoiseDefault: "native-whisper.denoiseDefault",
  compareDefault: "native-whisper.compareDefault",
  onboarding: "native-whisper.onboardingCompleted",
} as const;

export function readStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in private mode; in-memory state still works.
  }
}

export function loadHistory(): HistoryEntry[] {
  const raw = readStorage(KEYS.history);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as HistoryEntry[]).filter((item) => item && typeof item === "object")
      : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: HistoryEntry[]): void {
  try {
    writeStorage(KEYS.history, JSON.stringify(history.slice(0, 30)));
  } catch {
    // Ignore quota errors.
  }
}

export function loadPrefs(): Prefs {
  return {
    denoise: readStorage(KEYS.denoiseDefault) === "true",
    compare: readStorage(KEYS.compareDefault) === "true",
  };
}

export function savePrefs(prefs: Prefs): void {
  writeStorage(KEYS.denoiseDefault, prefs.denoise ? "true" : "false");
  writeStorage(KEYS.compareDefault, prefs.compare ? "true" : "false");
}
