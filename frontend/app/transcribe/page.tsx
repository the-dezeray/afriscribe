"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, FileText, Mic, Square, Upload, X } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ModelBanner } from "@/components/model-banner";
import { PageHeader } from "@/components/page-header";
import { useApp } from "@/components/providers";
import { ResultCard } from "@/components/result-card";
import { transcribeRequest } from "@/lib/api";
import {
  formatBytes,
  formatClock,
  formatSeconds,
} from "@/lib/format";
import { formatDevice } from "@/lib/metrics";
import type { TranscribeResponse } from "@/lib/types";
import { buttonClass, cn } from "@/lib/utils";

interface Clip {
  file: File;
  url: string;
  duration: number | null;
}

function extensionForMime(type: string): string {
  const base = type.split(";")[0].toLowerCase();
  return base.includes("mp4") ? "mp4" : base.includes("ogg") ? "ogg" : base.includes("wav") ? "wav" : "webm";
}

export default function TranscribePage() {
  const {
    state,
    readyAsrModel,
    languageLabel,
    addHistory,
    setLatestTranscript,
    reportError,
    toast,
  } = useApp();

  const [clip, setClip] = useState<Clip | null>(null);
  const [clipError, setClipError] = useState<string | null>(null);
  const clipRef = useRef<Clip | null>(null);

  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcribeElapsed, setTranscribeElapsed] = useState(0);
  const [result, setResult] = useState<TranscribeResponse | null>(null);
  const [autoRun, setAutoRun] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartedRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const meterTimerRef = useRef<number | null>(null);

  const updateClip = (updater: (current: Clip) => Clip) => {
    setClip((prev) => {
      const next = prev ? updater(prev) : prev;
      clipRef.current = next;
      return next;
    });
  };

  const setClipFromFile = (file: File | null | undefined) => {
    if (!file || !file.size) {
      setClipError("That audio file is empty or could not be read.");
      return;
    }
    if (clipRef.current?.url) URL.revokeObjectURL(clipRef.current.url);
    const next: Clip = { file, url: URL.createObjectURL(file), duration: null };
    clipRef.current = next;
    setClip(next);
    setClipError(null);
  };

  const removeClip = () => {
    if (recording) return;
    if (clipRef.current?.url) URL.revokeObjectURL(clipRef.current.url);
    clipRef.current = null;
    setClip(null);
    setClipError(null);
  };

  const stopLevelMeter = () => {
    if (meterTimerRef.current) window.clearInterval(meterTimerRef.current);
    meterTimerRef.current = null;
    analyserRef.current = null;
    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      void ctx.close().catch(() => undefined);
    }
    setLevel(0);
  };

  const stopStream = () => {
    if (!streamRef.current) return;
    streamRef.current.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const startLevelMeter = (stream: MediaStream) => {
    stopLevelMeter();
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    try {
      const ctx = new AudioContextClass();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    } catch {
      return;
    }
    const data = new Uint8Array(1024);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let smoothed = 0;
    const paint = () => {
      const analyser = analyserRef.current;
      if (!analyser) return;
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (const value of data) {
        const sample = (value - 128) / 128;
        sum += sample * sample;
      }
      const target = Math.min(1, Math.sqrt(sum / data.length) * 6);
      smoothed = reduceMotion ? target : smoothed + (target - smoothed) * 0.35;
      setLevel(Math.round(smoothed * 100));
    };
    paint();
    meterTimerRef.current = window.setInterval(paint, reduceMotion ? 250 : 80);
  };

  const finishRecording = () => {
    const chunks = chunksRef.current;
    const mime = recorderRef.current?.mimeType || "";
    recorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    stopLevelMeter();
    stopStream();
    const type = mime || chunks[0]?.type || "audio/webm";
    const blob = new Blob(chunks, { type });
    if (!blob.size) {
      setClipError("No audio was captured. Allow microphone access, or upload a file instead.");
      return;
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    setClipFromFile(
      new File([blob], `recording-${stamp}.${extensionForMime(type)}`, {
        type: type.split(";")[0] || "audio/webm",
      }),
    );
    setAutoRun(true);
  };

  const startRecording = async () => {
    if (starting || transcribing || recording) return;
    setStarting(true);
    setClipError(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === "undefined") {
        setClipError("Recording is not supported in this browser. Allow microphone access, or upload a file instead.");
        return;
      }
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setClipError("Could not access the microphone. Allow microphone access, or upload a file instead.");
        return;
      }
      streamRef.current = stream;
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4"].find((type) =>
        window.MediaRecorder.isTypeSupported(type),
      );
      const recorder = mimeType
        ? new window.MediaRecorder(stream, { mimeType })
        : new window.MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size) chunksRef.current.push(event.data);
      });
      recorder.addEventListener("stop", finishRecording);
      recorder.addEventListener("error", () => {
        setClipError("Recording failed. Allow microphone access, or upload a file instead.");
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            // Ignore stop errors.
          }
        }
      });
      recorder.start();
      setRecording(true);
      recordStartedRef.current = performance.now();
      setElapsed(0);
      recordTimerRef.current = window.setInterval(() => {
        setElapsed(performance.now() - recordStartedRef.current);
      }, 250);
      startLevelMeter(stream);
    } catch {
      recorderRef.current = null;
      stopStream();
      setClipError("Could not start recording. Allow microphone access, or upload a file instead.");
    } finally {
      setStarting(false);
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    stopLevelMeter();
    try {
      recorder.stop();
    } catch {
      // Ignore stop errors.
    }
  };

  const runTranscribe = async () => {
    if (!readyAsrModel || !clipRef.current || transcribing || recording) return;
    const activeModel = readyAsrModel;
    const activeClip = clipRef.current;
    const form = new FormData();
    form.append("audio", activeClip.file, activeClip.file.name);
    form.append("model_id", activeModel.id);
    form.append("lang", state.lang || "");
    form.append("denoise", "false");
    form.append("compare", "false");
    setTranscribing(true);
    try {
      const data = await transcribeRequest(form);
      setResult(data);
      const primary = data.raw || data.cleaned;
      const text = primary?.text ?? "";
      if (clipRef.current && primary && Number.isFinite(primary.duration_s)) {
        updateClip((current) => ({ ...current, duration: primary.duration_s }));
      }
      addHistory({
        type: "transcribe",
        lang: state.lang ?? undefined,
        modelId: activeModel.id,
        modelName: activeModel.name || activeModel.id,
        text,
        snippet: text.slice(0, 140),
        duration: primary && Number.isFinite(primary.duration_s) ? primary.duration_s : null,
      });
      setLatestTranscript(text);
      if (text) {
        toast("Your transcript is ready.", "success", { title: "Transcript ready" });
      } else {
        toast("No speech was detected in this clip.", "info", { title: "No speech detected" });
      }
    } catch (error) {
      reportError(error);
    } finally {
      setTranscribing(false);
    }
  };

  useEffect(() => {
    if (!autoRun) return;
    if (recording || starting || transcribing) return;
    if (!clip) return;
    setAutoRun(false);
    if (readyAsrModel) {
      void runTranscribe();
    } else {
      toast("Download a speech model first, then press Transcribe.", "info", { title: "Audio ready" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, recording, starting, transcribing, clip]);

  useEffect(() => {
    if (!transcribing) {
      setTranscribeElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setTranscribeElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [transcribing]);

  // Ctrl + Space: record & transcribe, or transcribe the loaded clip.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.metaKey || event.altKey) return;
      const isSpace =
        event.code === "Space" || event.key === " " || event.key === "Spacebar";
      if (!isSpace) return;
      if (state.picker.open || state.onboardingOpen || state.confirm) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (starting || transcribing) return;
      if (recording) {
        toast("Stopping recording and transcribing your clip…", "info", { title: "Ctrl + Space" });
        stopRecording();
      } else if (clipRef.current) {
        toast("Transcribing your clip…", "info", { title: "Ctrl + Space" });
        void runTranscribe();
      } else {
        toast("Recording started. Press Ctrl + Space again to stop and transcribe.", "info", {
          title: "Ctrl + Space",
        });
        void startRecording();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  // Cleanup on unmount.
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore.
        }
      }
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (meterTimerRef.current) window.clearInterval(meterTimerRef.current);
      if (audioCtxRef.current) void audioCtxRef.current.close().catch(() => undefined);
      if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
      if (clipRef.current?.url) URL.revokeObjectURL(clipRef.current.url);
    };
  }, []);

  const canTranscribe = Boolean(readyAsrModel && clip && !transcribing && !recording && !starting);

  let stateText = "Ready when you are.";
  if (recording) stateText = `Recording… ${formatClock(elapsed)} — tap the mic to stop.`;
  else if (starting) stateText = "Starting microphone…";
  else if (clip) stateText = "Clip ready. Press Transcribe.";

  const displayedMs = recording
    ? elapsed
    : clip?.duration != null
      ? clip.duration * 1000
      : 0;

  let resultsContent: React.ReactNode;
  if (!result) {
    resultsContent = (
      <EmptyState
        icon={<FileText className="h-5 w-5" />}
        title="No transcript yet"
        text="Record or upload audio — transcription starts automatically."
      />
    );
  } else {
    const primary = result.raw || result.cleaned;
    const meta = [
      result.model_id,
      formatDevice(result.device),
      languageLabel(result.lang),
      result.denoised ? "noise reduced" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    resultsContent = primary ? (
      <ResultCard
        title="Transcript"
        text={primary.text || "No speech detected."}
        meta={meta}
      />
    ) : (
      <EmptyState
        icon={<AlertCircle className="h-5 w-5" />}
        title="No transcript returned"
        text="The server finished but didn’t return any text."
      />
    );
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Transcribe audio"
        subtitle="Record with your microphone or upload a file. Every word stays on this computer."
      />

      <ModelBanner mode="asr" />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-extrabold text-slate-800">Record or upload</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 min-[560px]:grid-cols-2">
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-[18px] border border-[#e4efe7] bg-brand-50 px-3.5 py-5 text-center">
                <button
                  type="button"
                  aria-label={recording ? "Stop recording" : "Start recording"}
                  aria-pressed={recording}
                  disabled={transcribing || starting}
                  onClick={() => void (recording ? stopRecording() : startRecording())}
                  className={cn(
                    "relative grid h-24 w-24 place-items-center rounded-full text-white shadow-[0_12px_24px_rgba(0,106,85,0.28)] transition duration-200 hover:-translate-y-0.5 hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-50",
                    recording
                      ? "recording-ring bg-red-600 shadow-[0_12px_26px_rgba(185,28,28,0.3)]"
                      : "bg-gradient-to-br from-brand-600 to-brand-700",
                  )}
                >
                  {recording ? <Square className="h-7 w-7 fill-current" /> : <Mic className="h-8 w-8" />}
                </button>
                <p className="mt-1 text-2xl font-extrabold leading-none tabular-nums text-slate-800">
                  {formatClock(displayedMs)}
                </p>
                <p className="text-xs text-slate-500">{stateText}</p>
                <div className="mt-1 h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-[#dce8e2]">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-accent transition-[width] duration-75"
                    style={{ width: `${recording ? level : 0}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Press{" "}
                  <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-600">
                    Ctrl
                  </kbd>{" "}
                  +{" "}
                  <kbd className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-bold text-slate-600">
                    Space
                  </kbd>{" "}
                  to {recording ? "stop & transcribe" : "record & transcribe"}
                </p>
              </div>

              <div
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  const file = event.dataTransfer.files?.[0];
                  if (file) {
                    setClipFromFile(file);
                    setAutoRun(true);
                  }
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed px-4 py-6 text-center transition",
                  dragging
                    ? "border-brand-600 bg-brand-50"
                    : "border-[#cbdad3] bg-slate-50/70 hover:border-brand-600 hover:bg-brand-50",
                )}
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-100 text-brand-600">
                  <Upload className="h-5 w-5" />
                </span>
                <p className="text-sm font-extrabold text-slate-800">Have an audio file?</p>
                <p className="text-xs text-slate-500">
                  WAV, MP3, OGG, WebM, M4A and more. Nothing is sent anywhere.
                </p>
                <label htmlFor="file-input" className={buttonClass("quiet", "md", "mt-1 cursor-pointer")}>
                  Upload audio file
                </label>
                <input
                  id="file-input"
                  type="file"
                  accept="audio/*"
                  disabled={transcribing || recording || starting}
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) {
                      setClipFromFile(file);
                      setAutoRun(true);
                    }
                    event.target.value = "";
                  }}
                />
              </div>
            </div>

            {clip && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 basis-[140px]">
                  <p className="break-words text-sm font-bold text-slate-800">{clip.file.name || "Audio clip"}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatBytes(clip.file.size)} · {clip.duration != null ? formatSeconds(clip.duration) : "duration loading…"}
                  </p>
                </div>
                <audio
                  controls
                  preload="metadata"
                  src={clip.url}
                  aria-label="Selected audio preview"
                  className="h-10 w-full max-w-full flex-1 basis-[200px]"
                  onLoadedMetadata={(event) => {
                    const duration = event.currentTarget.duration;
                    if (Number.isFinite(duration) && duration > 0) {
                      updateClip((current) => ({ ...current, duration }));
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label="Remove selected clip"
                  title="Remove clip"
                  onClick={removeClip}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:bg-slate-50 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {clipError && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">
                {clipError}
              </p>
            )}

            <button
              type="button"
              onClick={() => void runTranscribe()}
              disabled={!canTranscribe}
              aria-busy={transcribing}
              className={buttonClass("primary", "lg", "mt-4 w-full")}
            >
              {transcribing && <span className="spinner" />}
              {transcribing ? `Transcribing… ${transcribeElapsed}s` : "Transcribe"}
            </button>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="rounded-[22px] border border-slate-100 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-extrabold text-slate-800">Transcript</h2>
            </div>
            <div aria-live="polite">{resultsContent}</div>
          </section>
        </div>
      </div>
    </div>
  );
}
