"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ApiError, deleteModelRequest, getLanguages, getModelStatusRequest, getModels, startDownloadRequest } from "@/lib/api";
import { formatSizeMb } from "@/lib/format";
import { declaresLanguage, recommendedModel } from "@/lib/metrics";
import { KEYS, loadHistory, loadPrefs, readStorage, saveHistory, savePrefs, writeStorage } from "@/lib/storage";
import type {
  ConfirmOptions,
  DownloadStatus,
  HistoryEntry,
  Language,
  ModelSpec,
  PickerMode,
  Prefs,
  ToastItem,
  ToastOptions,
  ToastType,
} from "@/lib/types";
import { ConfirmDialog } from "./confirm-dialog";
import { ModelPickerModal } from "./model-picker-modal";
import { OnboardingModal } from "./onboarding-modal";
import { ToastViewport } from "./toasts";

const IDLE_STATUS: DownloadStatus = {
  state: "idle",
  downloaded_bytes: 0,
  total_bytes: 0,
  percent: 0,
  error: null,
};

const READY_STATUS: DownloadStatus = {
  state: "ready",
  downloaded_bytes: 0,
  total_bytes: 0,
  percent: 100,
  error: null,
};

interface AppState {
  languages: Language[];
  allAsr: ModelSpec[];
  asrModels: ModelSpec[];
  translateModels: ModelSpec[];
  lang: string | null;
  asrModelId: string | null;
  translateModelId: string | null;
  status: Record<string, DownloadStatus>;
  pending: Record<string, boolean>;
  history: HistoryEntry[];
  prefs: Prefs;
  latestTranscript: string;
  ready: boolean;
  modelsLoading: boolean;
  banner: string | null;
  picker: { open: boolean; mode: PickerMode };
  confirm: { options: ConfirmOptions } | null;
  onboardingOpen: boolean;
  toasts: ToastItem[];
}

const INITIAL_STATE: AppState = {
  languages: [],
  allAsr: [],
  asrModels: [],
  translateModels: [],
  lang: null,
  asrModelId: null,
  translateModelId: null,
  status: {},
  pending: {},
  history: [],
  prefs: { denoise: false, compare: false },
  latestTranscript: "",
  ready: false,
  modelsLoading: false,
  banner: null,
  picker: { open: false, mode: "asr" },
  confirm: null,
  onboardingOpen: false,
  toasts: [],
};

function mapModelsInstalled(list: ModelSpec[], id: string, installed: boolean): ModelSpec[] {
  return list.map((model) => (model.id === id ? { ...model, installed } : model));
}

function withInstalled(state: AppState, id: string, installed: boolean): AppState {
  return {
    ...state,
    allAsr: mapModelsInstalled(state.allAsr, id, installed),
    asrModels: mapModelsInstalled(state.asrModels, id, installed),
    translateModels: mapModelsInstalled(state.translateModels, id, installed),
  };
}

function modelById(state: AppState, id: string | null): ModelSpec | null {
  if (!id) return null;
  return (
    state.asrModels.find((model) => model.id === id) ??
    state.allAsr.find((model) => model.id === id) ??
    state.translateModels.find((model) => model.id === id) ??
    null
  );
}

function statusOfState(state: AppState, id: string | null | undefined): DownloadStatus {
  if (!id) return IDLE_STATUS;
  const entry = state.status[id];
  if (entry) return entry;
  const model = modelById(state, id);
  return model?.installed ? READY_STATUS : IDLE_STATUS;
}

function seedStatuses(
  status: Record<string, DownloadStatus>,
  models: ModelSpec[],
): Record<string, DownloadStatus> {
  const next = { ...status };
  for (const model of models) {
    if (!(model.id in next)) {
      next[model.id] = model.installed ? { ...READY_STATUS } : { ...IDLE_STATUS };
    }
  }
  return next;
}

function pickAsrId(
  state: AppState,
  models: ModelSpec[],
  lang: string | null,
  preferred: string | null,
): string | null {
  if (!models.length) return null;
  if (preferred && models.some((model) => model.id === preferred)) return preferred;
  const ready = models.find((model) => statusOfState(state, model.id).state === "ready");
  const chosen = ready ?? recommendedModel(models, lang) ?? models[0];
  return chosen.id;
}

function pickTranslateId(
  state: AppState,
  models: ModelSpec[],
  preferred: string | null,
): string | null {
  if (!models.length) return null;
  if (preferred && models.some((model) => model.id === preferred)) return preferred;
  const ready = models.find((model) => statusOfState(state, model.id).state === "ready");
  return (ready ?? models[0]).id;
}

export interface AppContextValue {
  state: AppState;
  latestTranscript: string;
  statusOf: (id: string | null | undefined) => DownloadStatus;
  findModel: (id: string | null) => ModelSpec | null;
  languageEntry: (code: string | null) => Language | null;
  languageLabel: (code: string | null | undefined) => string;
  countryName: (code: string | null | undefined) => string;
  countryCode: (code: string | null | undefined) => string;
  selectedAsrModel: ModelSpec | null;
  selectedTranslateModel: ModelSpec | null;
  readyAsrModel: ModelSpec | null;
  counts: {
    models: ModelSpec[];
    installed: ModelSpec[];
    readyAsr: number;
    storageMb: number;
    activeDownloads: number;
  };
  setLanguage: (code: string, opts?: { silent?: boolean; skipIfSame?: boolean }) => Promise<void>;
  selectAsrModel: (id: string, opts?: { silent?: boolean; closePicker?: boolean }) => boolean;
  selectTranslateModel: (id: string, opts?: { silent?: boolean; closePicker?: boolean }) => boolean;
  openPicker: (mode: PickerMode) => void;
  closePicker: () => void;
  startDownload: (model: ModelSpec) => Promise<void>;
  startDownloadAndUse: (model: ModelSpec) => void;
  deleteModel: (model: ModelSpec) => Promise<void>;
  setLatestTranscript: (text: string) => void;
  setPrefs: (prefs: Prefs) => void;
  addHistory: (entry: Omit<HistoryEntry, "id" | "at">) => void;
  clearHistory: () => Promise<void>;
  copyHistoryItem: (id: string) => Promise<void>;
  toast: (message: string, type?: ToastType, opts?: ToastOptions) => string;
  reportError: (error: unknown) => void;
  removeToast: (id: string) => void;
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (result: boolean) => void;
  dismissBanner: () => void;
  openOnboarding: () => void;
  closeOnboarding: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(INITIAL_STATE);
  const stateRef = useRef<AppState>(INITIAL_STATE);
  const autoUseRef = useRef<Set<string>>(new Set());
  const confirmResolverRef = useRef<((result: boolean) => void) | null>(null);

  const setAppState = useCallback((updater: (prev: AppState) => AppState) => {
    const next = updater(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  const toast = useCallback(
    (message: string, type: ToastType = "success", opts: ToastOptions = {}) => {
      const id = `t_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
      const item: ToastItem = {
        id,
        type,
        title: opts.title,
        message,
        actionLabel: opts.action?.label,
        onAction: opts.action?.onClick,
        duration: opts.duration,
      };
      setAppState((prev) => ({
        ...prev,
        toasts: [...prev.toasts.slice(-3), item],
      }));
      return id;
    },
    [setAppState],
  );

  const removeToast = useCallback(
    (id: string) => {
      setAppState((prev) => ({ ...prev, toasts: prev.toasts.filter((item) => item.id !== id) }));
    },
    [setAppState],
  );

  const handleError = useCallback(
    (error: unknown) => {
      const message =
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Something went wrong.";
      toast(message, "error", { title: "Something went wrong" });
      if (!(error instanceof ApiError) || error.status === 0) {
        setAppState((prev) => ({ ...prev, banner: message }));
      }
    },
    [setAppState, toast],
  );

  const confirmDialog = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        confirmResolverRef.current = resolve;
        setAppState((prev) => ({ ...prev, confirm: { options } }));
      }),
    [setAppState],
  );

  const resolveConfirm = useCallback(
    (result: boolean) => {
      const resolver = confirmResolverRef.current;
      confirmResolverRef.current = null;
      setAppState((prev) => ({ ...prev, confirm: null }));
      resolver?.(result);
    },
    [setAppState],
  );

  const applyStatus = useCallback(
    (id: string, patch: Partial<DownloadStatus>) => {
      const s = stateRef.current;
      const previous = statusOfState(s, id);
      const next: DownloadStatus = {
        state: patch.state ?? previous.state,
        downloaded_bytes: Number.isFinite(patch.downloaded_bytes)
          ? (patch.downloaded_bytes as number)
          : previous.downloaded_bytes,
        total_bytes: Number.isFinite(patch.total_bytes)
          ? (patch.total_bytes as number)
          : previous.total_bytes,
        percent: Number.isFinite(patch.percent) ? (patch.percent as number) : previous.percent,
        error: patch.error ?? null,
      };
      const changed = previous.state !== next.state;
      const model = modelById(s, id);
      const name = model?.name ?? id;

      let updated: AppState = { ...s, status: { ...s.status, [id]: next } };
      if (next.state === "ready") updated = withInstalled(updated, id, true);

      let followUp:
        | { type: "success"; message: string; title: string }
        | { type: "error"; message: string; title: string }
        | null = null;

      if (changed) {
        if (next.state === "error") {
          autoUseRef.current.delete(id);
          followUp = {
            type: "error",
            message: next.error || "The model could not be downloaded.",
            title: "Download failed",
          };
        } else if (next.state === "ready" && previous.state === "downloading") {
          if (autoUseRef.current.has(id) && model) {
            autoUseRef.current.delete(id);
            if (model.task === "translate" && updated.translateModels.some((item) => item.id === id)) {
              updated = {
                ...updated,
                translateModelId: id,
                picker:
                  updated.picker.open && updated.picker.mode === "translate"
                    ? { ...updated.picker, open: false }
                    : updated.picker,
              };
              writeStorage(KEYS.translate, id);
              followUp = {
                type: "success",
                message: `${name} is downloaded and ready to use.`,
                title: "Model ready",
              };
            } else if (model.task === "asr" && updated.asrModels.some((item) => item.id === id)) {
              updated = {
                ...updated,
                asrModelId: id,
                picker:
                  updated.picker.open && updated.picker.mode === "asr"
                    ? { ...updated.picker, open: false }
                    : updated.picker,
              };
              writeStorage(KEYS.asr, id);
              followUp = {
                type: "success",
                message: `${name} is downloaded and ready to use.`,
                title: "Model ready",
              };
            } else if (model.task === "asr" && declaresLanguage(model, updated.lang)) {
              updated = { ...updated, asrModelId: id };
              writeStorage(KEYS.asr, id);
              followUp = {
                type: "success",
                message: `${name} is downloaded. Choose ${updated.lang} again to use it.`,
                title: "Model ready",
              };
            } else {
              const firstLang = model.languages[0]?.code ?? null;
              const langEntry = updated.languages.find((lang) => lang.code === firstLang);
              followUp = {
                type: "success",
                message: `${name} finished downloading. Switch to ${langEntry?.label ?? firstLang ?? "its language"} to use it.`,
                title: "Download complete",
              };
            }
          } else {
            followUp = {
              type: "success",
              message: `${name} finished downloading and is ready to use.`,
              title: "Download complete",
            };
          }
        }
      }

      setAppState(() => updated);
      if (followUp) toast(followUp.message, followUp.type, { title: followUp.title });
    },
    [setAppState, toast],
  );

  const startDownload = useCallback(
    async (model: ModelSpec) => {
      const s = stateRef.current;
      if (s.pending[model.id] || statusOfState(s, model.id).state === "downloading") return;
      setAppState((prev) => ({
        ...prev,
        pending: { ...prev.pending, [model.id]: true },
        status: { ...prev.status, [model.id]: { ...IDLE_STATUS, state: "downloading" } },
      }));
      toast(
        `Downloading ${model.name || model.id} (${formatSizeMb(model.size_mb)}). You can keep using the app while it downloads.`,
        "info",
        { title: "Download started" },
      );
      try {
        const data = await startDownloadRequest(model.id);
        applyStatus(model.id, {
          state: data.state ?? "downloading",
          downloaded_bytes: data.downloaded_bytes,
          total_bytes: data.total_bytes,
          percent: data.percent,
        });
      } catch (error) {
        autoUseRef.current.delete(model.id);
        const message = error instanceof Error ? error.message : "Download refused";
        const previous = statusOfState(stateRef.current, model.id);
        setAppState((prev) => ({
          ...prev,
          status: {
            ...prev.status,
            [model.id]: { ...previous, state: "error", error: message },
          },
        }));
        handleError(error);
      } finally {
        setAppState((prev) => ({ ...prev, pending: { ...prev.pending, [model.id]: false } }));
      }
    },
    [applyStatus, handleError, setAppState, toast],
  );

  const startDownloadAndUse = useCallback(
    (model: ModelSpec) => {
      autoUseRef.current.add(model.id);
      void startDownload(model);
    },
    [startDownload],
  );

  const selectAsrModel = useCallback(
    (id: string, opts: { silent?: boolean; closePicker?: boolean } = {}) => {
      const s = stateRef.current;
      if (!s.asrModels.some((model) => model.id === id)) return false;
      writeStorage(KEYS.asr, id);
      setAppState((prev) => ({
        ...prev,
        asrModelId: id,
        picker: opts.closePicker ? { ...prev.picker, open: false } : prev.picker,
      }));
      if (!opts.silent) {
        const model = modelById(s, id);
        toast(`${model?.name ?? id} is now your speech model.`, "success", {
          title: "Speech model changed",
        });
      }
      return true;
    },
    [setAppState, toast],
  );

  const selectTranslateModel = useCallback(
    (id: string, opts: { silent?: boolean; closePicker?: boolean } = {}) => {
      const s = stateRef.current;
      if (!s.translateModels.some((model) => model.id === id)) return false;
      writeStorage(KEYS.translate, id);
      setAppState((prev) => ({
        ...prev,
        translateModelId: id,
        picker: opts.closePicker ? { ...prev.picker, open: false } : prev.picker,
      }));
      if (!opts.silent) {
        const model = modelById(s, id);
        toast(`${model?.name ?? id} is now your translation model.`, "success", {
          title: "Translation model changed",
        });
      }
      return true;
    },
    [setAppState, toast],
  );

  const setLanguage = useCallback(
    async (code: string, opts: { silent?: boolean; skipIfSame?: boolean } = {}) => {
      const s = stateRef.current;
      if (!s.languages.some((lang) => lang.code === code)) return;
      if (s.lang === code && opts.skipIfSame !== false) return;
      writeStorage(KEYS.lang, code);
      setAppState((prev) => ({
        ...prev,
        lang: code,
        asrModels: [],
        modelsLoading: true,
      }));
      try {
        const models = await getModels({ lang: code, task: "asr" });
        const current = stateRef.current;
        const nextStatus = seedStatuses(current.status, models);
        const seeded: AppState = { ...current, asrModels: models, status: nextStatus, modelsLoading: false };
        const asrId = pickAsrId(seeded, models, code, current.asrModelId);
        if (asrId) writeStorage(KEYS.asr, asrId);
        setAppState((prev) => ({
          ...prev,
          asrModels: models,
          status: nextStatus,
          modelsLoading: false,
          asrModelId: asrId,
        }));
      } catch (error) {
        setAppState((prev) => ({ ...prev, asrModels: [], modelsLoading: false }));
        handleError(error);
      }
      if (!opts.silent) {
        const entry = stateRef.current.languages.find((lang) => lang.code === code);
        const label = entry?.label ?? code;
        const country = entry?.country;
        toast(`Language changed to ${label}${country ? ` (${country})` : ""}.`, "info", {
          title: "Country changed",
        });
      }
    },
    [handleError, setAppState, toast],
  );

  const openPicker = useCallback(
    (mode: PickerMode) => {
      setAppState((prev) => ({ ...prev, picker: { open: true, mode } }));
    },
    [setAppState],
  );

  const closePicker = useCallback(() => {
    setAppState((prev) => ({ ...prev, picker: { ...prev.picker, open: false } }));
  }, [setAppState]);

  const deleteModel = useCallback(
    async (model: ModelSpec) => {
      if (stateRef.current.pending[model.id]) return;
      const ok = await confirmDialog({
        title: `Remove ${model.name || model.id}?`,
        message: "It will be deleted from this computer. You can download it again later.",
        confirmLabel: "Remove",
        cancelLabel: "Keep it",
        danger: true,
      });
      if (!ok) return;
      setAppState((prev) => ({ ...prev, pending: { ...prev.pending, [model.id]: true } }));
      try {
        await deleteModelRequest(model.id);
        autoUseRef.current.delete(model.id);
        setAppState((prev) => {
          const cleared = withInstalled(prev, model.id, false);
          return {
            ...cleared,
            status: { ...cleared.status, [model.id]: { ...IDLE_STATUS } },
            pending: { ...cleared.pending, [model.id]: false },
          };
        });
        toast(`${model.name || model.id} was removed from this computer.`, "success", {
          title: "Model removed",
        });
      } catch (error) {
        setAppState((prev) => ({ ...prev, pending: { ...prev.pending, [model.id]: false } }));
        handleError(error);
      }
    },
    [confirmDialog, handleError, setAppState, toast],
  );

  const setLatestTranscript = useCallback(
    (text: string) => {
      setAppState((prev) => ({ ...prev, latestTranscript: text }));
    },
    [setAppState],
  );

  const setPrefs = useCallback(
    (prefs: Prefs) => {
      savePrefs(prefs);
      setAppState((prev) => ({ ...prev, prefs }));
    },
    [setAppState],
  );

  const addHistory = useCallback(
    (entry: Omit<HistoryEntry, "id" | "at">) => {
      const item: HistoryEntry = {
        id: `h_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`,
        at: Date.now(),
        ...entry,
      };
      setAppState((prev) => {
        const history = [item, ...prev.history].slice(0, 30);
        saveHistory(history);
        return { ...prev, history };
      });
    },
    [setAppState],
  );

  const clearHistory = useCallback(async () => {
    if (!stateRef.current.history.length) return;
    const ok = await confirmDialog({
      title: "Clear activity history?",
      message:
        "This removes your saved transcript and translation snippets from this computer. Downloaded models stay as they are.",
      confirmLabel: "Clear history",
      cancelLabel: "Cancel",
      danger: true,
    });
    if (!ok) return;
    setAppState((prev) => {
      saveHistory([]);
      return { ...prev, history: [] };
    });
    toast("Activity history cleared.", "info");
  }, [confirmDialog, setAppState, toast]);

  const copyHistoryItem = useCallback(
    async (id: string) => {
      const item = stateRef.current.history.find((entry) => entry.id === id);
      if (!item) return;
      try {
        await navigator.clipboard.writeText(item.text || "");
        toast("Copied to clipboard.", "success");
      } catch {
        toast("Could not copy automatically. Open the relevant page to copy the text.", "error");
      }
    },
    [toast],
  );

  const dismissBanner = useCallback(() => {
    setAppState((prev) => ({ ...prev, banner: null }));
  }, [setAppState]);

  const openOnboarding = useCallback(() => {
    setAppState((prev) => ({ ...prev, onboardingOpen: true }));
  }, [setAppState]);

  const closeOnboarding = useCallback(() => {
    writeStorage(KEYS.onboarding, "true");
    setAppState((prev) => ({ ...prev, onboardingOpen: false }));
  }, [setAppState]);

  // Initial data load (runs only on the client after hydration).
  useEffect(() => {
    let cancelled = false;
    const storedLang = readStorage(KEYS.lang);
    const storedAsr = readStorage(KEYS.asr);
    const storedTranslate = readStorage(KEYS.translate);
    const storedHistory = loadHistory();
    const storedPrefs = loadPrefs();
    const onboardingDone = readStorage(KEYS.onboarding) === "true";

    setAppState((prev) => ({
      ...prev,
      history: storedHistory,
      prefs: storedPrefs,
      lang: storedLang,
      asrModelId: storedAsr,
      translateModelId: storedTranslate,
      banner: null,
    }));

    (async () => {
      const [langResult, asrResult, translateResult] = await Promise.allSettled([
        getLanguages(),
        getModels({ task: "asr" }),
        getModels({ task: "translate" }),
      ]);
      if (cancelled) return;

      const languages = langResult.status === "fulfilled" ? langResult.value.filter((l) => l && l.code) : [];
      const allAsr = asrResult.status === "fulfilled" ? asrResult.value : [];
      const translateModels = translateResult.status === "fulfilled" ? translateResult.value : [];
      if (langResult.status === "rejected") handleError(langResult.reason);
      if (asrResult.status === "rejected") handleError(asrResult.reason);
      if (translateResult.status === "rejected") handleError(translateResult.reason);

      let status = seedStatuses({}, allAsr);
      status = seedStatuses(status, translateModels);
      const asrLanguages = languages.filter((entry) => entry.tasks?.includes("asr"));
      const lang =
        storedLang && asrLanguages.some((entry) => entry.code === storedLang)
          ? storedLang
          : (asrLanguages[0]?.code ?? languages[0]?.code ?? null);

      let asrId: string | null = storedAsr;
      let translateId: string | null = storedTranslate;
      setAppState((prev) => {
        let next: AppState = {
          ...prev,
          languages,
          allAsr,
          translateModels,
          lang,
          status,
          history: storedHistory,
          prefs: storedPrefs,
          modelsLoading: Boolean(lang),
        };
        translateId = pickTranslateId(next, translateModels, storedTranslate);
        next = { ...next, translateModelId: translateId, ready: !lang };
        asrId = storedAsr;
        return next;
      });

      if (lang) {
        try {
          const models = await getModels({ lang, task: "asr" });
          if (cancelled) return;
          const current = stateRef.current;
          const nextStatus = seedStatuses(current.status, models);
          const seeded: AppState = { ...current, asrModels: models, status: nextStatus, modelsLoading: false };
          const chosenAsr = pickAsrId(seeded, models, lang, current.asrModelId);
          if (chosenAsr) writeStorage(KEYS.asr, chosenAsr);
          setAppState((prev) => ({
            ...prev,
            asrModels: models,
            status: nextStatus,
            asrModelId: chosenAsr,
            modelsLoading: false,
            ready: true,
            onboardingOpen: !onboardingDone,
          }));
        } catch (error) {
          if (cancelled) return;
          setAppState((prev) => ({
            ...prev,
            asrModels: [],
            modelsLoading: false,
            ready: true,
            onboardingOpen: !onboardingDone,
          }));
          handleError(error);
        }
      } else {
        setAppState((prev) => ({
          ...prev,
          ready: true,
          onboardingOpen: !onboardingDone,
        }));
      }
      void asrId;
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll active model downloads.
  const activeDownloadIds = useMemo(
    () =>
      Object.entries(state.status)
        .filter(([, entry]) => entry.state === "downloading")
        .map(([id]) => id)
        .sort(),
    [state.status],
  );
  const activeDownloadKey = activeDownloadIds.join(",");
  useEffect(() => {
    if (!activeDownloadIds.length) return;
    let cancelled = false;
    const poll = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const ids = Object.entries(stateRef.current.status)
        .filter(([, entry]) => entry.state === "downloading")
        .map(([id]) => id);
      await Promise.allSettled(
        ids.map(async (id) => {
          try {
            const status = await getModelStatusRequest(id);
            if (!cancelled) applyStatus(id, status);
          } catch (error) {
            if (!cancelled) handleError(error);
          }
        }),
      );
    };
    const timer = window.setInterval(poll, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDownloadKey, applyStatus, handleError]);

  // Lock page scroll while any dialog is open.
  const anyDialogOpen = state.picker.open || Boolean(state.confirm) || state.onboardingOpen;
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.body.style.overflow = anyDialogOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [anyDialogOpen]);

  const statusOf = useCallback((id: string | null | undefined) => statusOfState(stateRef.current, id), []);
  const findModel = useCallback((id: string | null) => modelById(stateRef.current, id), []);
  const languageEntry = useCallback(
    (code: string | null) => stateRef.current.languages.find((lang) => lang.code === code) ?? null,
    [],
  );
  const languageLabel = useCallback((code: string | null | undefined) => {
    if (!code) return "";
    const entry = stateRef.current.languages.find((lang) => lang.code === code);
    if (entry) return entry.label || code;
    for (const model of stateRef.current.translateModels) {
      for (const lang of model.languages || []) {
        if (lang.code === code) return lang.label || code;
      }
    }
    return code === "eng" ? "English" : code;
  }, []);
  const countryName = useCallback((code: string | null | undefined) => {
    if (!code) return "";
    return stateRef.current.languages.find((lang) => lang.code === code)?.country || "";
  }, []);
  const countryCode = useCallback((code: string | null | undefined) => {
    if (!code) return "";
    return stateRef.current.languages.find((lang) => lang.code === code)?.country_code || "";
  }, []);

  const selectedAsrModel = useMemo(
    () => state.asrModels.find((model) => model.id === state.asrModelId) ?? null,
    [state.asrModels, state.asrModelId],
  );
  const selectedTranslateModel = useMemo(
    () => state.translateModels.find((model) => model.id === state.translateModelId) ?? null,
    [state.translateModels, state.translateModelId],
  );
  const readyAsrModel =
    selectedAsrModel && statusOfState(state, selectedAsrModel.id).state === "ready"
      ? selectedAsrModel
      : null;

  const counts = useMemo(() => {
    const map = new Map<string, ModelSpec>();
    for (const model of [...state.allAsr, ...state.translateModels]) {
      if (!map.has(model.id)) map.set(model.id, model);
    }
    const models = [...map.values()];
    const installed = models.filter((model) => statusOfState(state, model.id).state === "ready");
    const readyAsr = state.asrModels.filter(
      (model) => statusOfState(state, model.id).state === "ready",
    ).length;
    const storageMb = installed.reduce(
      (sum, model) => sum + (Number.isFinite(model.size_mb) ? model.size_mb : 0),
      0,
    );
    const activeDownloads = Object.values(state.status).filter((entry) => entry.state === "downloading").length;
    return { models, installed, readyAsr, storageMb, activeDownloads };
  }, [state]);

  const contextValue: AppContextValue = {
    state,
    latestTranscript: state.latestTranscript,
    statusOf,
    findModel,
    languageEntry,
    languageLabel,
    countryName,
    countryCode,
    selectedAsrModel,
    selectedTranslateModel,
    readyAsrModel,
    counts,
    setLanguage,
    selectAsrModel,
    selectTranslateModel,
    openPicker,
    closePicker,
    startDownload,
    startDownloadAndUse,
    deleteModel,
    setLatestTranscript,
    setPrefs,
    addHistory,
    clearHistory,
    copyHistoryItem,
    toast,
    reportError: handleError,
    removeToast,
    confirmDialog,
    resolveConfirm,
    dismissBanner,
    openOnboarding,
    closeOnboarding,
  };

  return (
    <AppContext.Provider value={contextValue}>
      {children}
      <OnboardingModal />
      <ModelPickerModal />
      <ConfirmDialog />
      <ToastViewport />
    </AppContext.Provider>
  );
}
