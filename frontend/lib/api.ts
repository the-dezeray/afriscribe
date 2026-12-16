import type {
  DownloadStatus,
  Language,
  ModelSpec,
  TranscribeResponse,
  TranslateResponse,
} from "./types";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError("Backend not reachable — is the server running?", 0);
  }
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      if (body && typeof body.detail === "string") detail = body.detail;
    } catch {
      // Ignore malformed error bodies.
    }
    throw new ApiError(detail || `Request failed (${response.status}).`, response.status);
  }
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError("The server returned an invalid response.", response.status);
  }
}

export async function getLanguages(): Promise<Language[]> {
  const languages = await request<Language[]>("/api/languages");
  // Keep English paired with the US flag even if an older backend is still running.
  return languages.map((lang) =>
    lang.code === "eng"
      ? { ...lang, label: "English", country: "United States", country_code: "us" }
      : lang,
  );
}

export function getModels(params: { lang?: string; task?: "asr" | "translate" } = {}): Promise<ModelSpec[]> {
  const query = new URLSearchParams();
  if (params.lang) query.set("lang", params.lang);
  if (params.task) query.set("task", params.task);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request<ModelSpec[]>(`/api/models${suffix}`);
}

export function startDownloadRequest(modelId: string): Promise<Partial<DownloadStatus>> {
  return request<Partial<DownloadStatus>>(`/api/models/${encodeURIComponent(modelId)}/download`, {
    method: "POST",
  });
}

export function getModelStatusRequest(modelId: string): Promise<DownloadStatus> {
  return request<DownloadStatus>(`/api/models/${encodeURIComponent(modelId)}/status`);
}

export function deleteModelRequest(modelId: string): Promise<{ id: string; deleted: boolean }> {
  return request<{ id: string; deleted: boolean }>(`/api/models/${encodeURIComponent(modelId)}`, {
    method: "DELETE",
  });
}

export function transcribeRequest(form: FormData): Promise<TranscribeResponse> {
  return request<TranscribeResponse>("/api/transcribe", { method: "POST", body: form });
}

export function translateRequest(payload: {
  text: string;
  src: string;
  tgt: string;
  model_id: string;
}): Promise<TranslateResponse> {
  return request<TranslateResponse>("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}
