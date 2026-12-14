'use strict';
const KEYS = { lang: 'afriscribe.lang', asr: 'afriscribe.asrModel', translate: 'afriscribe.translateModel' };
const LABELS = { idle: 'Not installed', downloading: 'Downloading', ready: 'Ready', error: 'Download failed' };
const byId = (id) => document.getElementById(id);
const el = {
  banner: byId('banner'), bannerText: byId('banner-text'), bannerClose: byId('banner-close'), statusChip: byId('status-chip'),
  languageSelect: byId('language-select'), asrSelect: byId('asr-model-select'), asrEmpty: byId('asr-empty'), asrDetails: byId('asr-details'),
  translateSelect: byId('translate-model-select'), translateEmpty: byId('translate-empty'), translateDetails: byId('translate-details'),
  micBtn: byId('mic-btn'), micIcon: byId('mic-icon'), stopIcon: byId('stop-icon'), recTimer: byId('rec-timer'), recState: byId('rec-state'),
  levelMeter: byId('level-meter'), levelBar: byId('level-bar'), recError: byId('rec-error'), fileInput: byId('file-input'),
  clipInfo: byId('clip-info'), clipName: byId('clip-name'), clipMeta: byId('clip-meta'), clipAudio: byId('clip-audio'),
  denoiseToggle: byId('denoise-toggle'), compareToggle: byId('compare-toggle'), transcribeBtn: byId('transcribe-btn'), transcribeHint: byId('transcribe-hint'),
  resultsMeta: byId('results-meta'), results: byId('results'), translateNotice: byId('translate-notice'), translateText: byId('translate-text'),
  useTranscriptBtn: byId('use-transcript'), srcSelect: byId('src-select'), tgtSelect: byId('tgt-select'), translateBtn: byId('translate-btn'),
  translateOutput: byId('translate-output'), detailsTemplate: byId('model-details-template'), resultTemplate: byId('result-card-template'),
};
const state = {
  languages: [], allAsr: [], asrModels: [], translateModels: [], lang: null,
  asrModelId: loadSetting(KEYS.asr), translateModelId: loadSetting(KEYS.translate), status: new Map(), pending: new Set(),
  asrPanel: null, translatePanel: null,
  clip: null, stream: null, recorder: null, chunks: [], recording: false, startingRecording: false, recordStarted: 0, timerInterval: null,
  audioCtx: null, analyser: null, meterFrame: null, transcribing: false, translating: false, transcriptText: '', lastAutoFilled: '',
  pollTimer: null, asrEpoch: 0,
};

/* Helpers ----------------------------------------------------------------- */
function h(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function attrs(node, values) { for (const key in values) node.setAttribute(key, values[key]); return node; }
function makeOption(code, label) { const option = document.createElement('option'); option.value = code; option.textContent = label; return option; }
function loadSetting(key) { try { return localStorage.getItem(key); } catch { return null; } }
function saveSetting(key, value) { try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch {} }
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / 1048576;
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
const formatSizeMb = (mb) => (!Number.isFinite(mb) ? 'Size unknown' : mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`);
const formatMs = (s) => (Number.isFinite(s) ? `${Math.round(s * 1000)} ms` : '—');
const formatSeconds = (s) => (Number.isFinite(s) ? `${s.toFixed(1)} s` : '—');
const formatRtf = (v) => (Number.isFinite(v) ? v.toFixed(2) : '—');
const formatDevice = (d) => (d === 'gpu_recommended' ? 'GPU recommended' : d === 'cpu' ? 'CPU' : d || 'Unknown device');
const formatWer = (value) => `${(Math.round(value * 10) / 10).toFixed(1)}`;

function modelMetrics(model) {
  return model && model.metrics && typeof model.metrics === 'object' ? model.metrics : {};
}
function declaresLanguage(model, code) {
  return Boolean(code && model && (model.languages || []).some((lang) => lang.code === code));
}
function werValue(model, lang) {
  if (!declaresLanguage(model, lang)) return null;
  const metrics = modelMetrics(model);
  if (!metrics.wer || typeof metrics.wer !== 'object' || !Object.keys(metrics.wer).length) return null;
  if (Array.isArray(metrics.wer_unmeasured) && metrics.wer_unmeasured.includes(lang)) return null;
  return Number.isFinite(metrics.wer[lang]) ? metrics.wer[lang] : null;
}
function werLine(model, lang) {
  const value = werValue(model, lang);
  if (value == null) return 'WER not published';
  const set = modelMetrics(model).wer_set;
  return `${formatWer(value)} WER${typeof set === 'string' && set ? ` on ${set}` : ''}`;
}
function speedOf(model) {
  const speed = modelMetrics(model).speed;
  return typeof speed === 'string' && speed ? speed : 'unknown';
}
function speedNoteOf(model) {
  const note = modelMetrics(model).speed_note;
  return typeof note === 'string' ? note : '';
}
function modelOptionLabel(model, lang) {
  const parts = [model.name || model.id, formatSizeMb(model.size_mb)];
  const wer = werValue(model, lang);
  if (wer != null) parts.push(`WER ${formatWer(wer)}`);
  parts.push(`${speedOf(model)} speed`);
  return parts.join(' — ');
}
const clampPercent = (v) => Math.max(0, Math.min(100, Math.round(v)));
const recordingStamp = () => new Date().toISOString().replace(/[:.]/g, '-');
function formatClock(ms) { const total = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`; }
function extensionForMime(type) {
  const base = String(type || '').split(';')[0].toLowerCase();
  return base.includes('mp4') ? 'mp4' : base.includes('ogg') ? 'ogg' : base.includes('wav') ? 'wav' : 'webm';
}
function languageLabel(code) {
  if (!code) return '';
  const match = state.languages.find((lang) => lang.code === code);
  if (match) return match.label || code;
  for (const model of state.translateModels) for (const lang of model.languages || []) if (lang.code === code) return lang.label || code;
  return code === 'eng' ? 'English' : code;
}

/* Network and banner ------------------------------------------------------ */
async function request(path, options) {
  let response;
  try { response = await fetch(path, options); } catch { throw new Error('Backend not reachable — is the server running?'); }
  if (!response.ok) {
    let detail = '';
    try { const body = await response.json(); if (body && typeof body.detail === 'string') detail = body.detail; } catch {}
    const error = new Error(detail || `Request failed (${response.status}).`);
    error.status = response.status; throw error;
  }
  try { return await response.json(); } catch {
    const error = new Error('The server returned an invalid response.');
    error.status = response.status; throw error;
  }
}
function showBanner(message) { el.bannerText.textContent = message; el.banner.hidden = false; }
function hideBanner() { el.banner.hidden = true; }
function showError(error) {
  showBanner(error && error.status ? (error.message || `Request failed (${error.status}).`) : 'Backend not reachable — is the server running?');
}

/* Model status ------------------------------------------------------------ */
const idleStatus = () => ({ state: 'idle', downloaded_bytes: 0, total_bytes: 0, percent: 0, error: null });
function seedStatuses(models) {
  for (const model of models) if (!state.status.has(model.id)) state.status.set(model.id, model.installed ? { ...idleStatus(), state: 'ready', percent: 100 } : idleStatus());
}
function findModel(id) {
  return state.allAsr.find((m) => m.id === id) || state.asrModels.find((m) => m.id === id) || state.translateModels.find((m) => m.id === id) || null;
}
function statusOf(id) {
  const entry = state.status.get(id);
  if (entry) return entry;
  const model = findModel(id);
  return model && model.installed ? { ...idleStatus(), state: 'ready', percent: 100 } : idleStatus();
}
function syncInstalled(id, installed) {
  for (const list of [state.allAsr, state.asrModels, state.translateModels]) for (const model of list) if (model.id === id) model.installed = installed;
}
const hasActiveDownloads = () => [...state.status.values()].some((entry) => entry.state === 'downloading');
function updateStatusChip() {
  const pool = state.allAsr.length ? state.allAsr : state.asrModels, ready = pool.some((model) => statusOf(model.id).state === 'ready');
  el.statusChip.textContent = ready ? 'Offline-ready' : 'No models installed';
  el.statusChip.classList.toggle('is-ready', ready);
}
function selectedAsrModel() {
  return state.asrModels.find((model) => model.id === state.asrModelId) || null;
}
function selectedTranslateModel() {
  return state.translateModels.find((model) => model.id === state.translateModelId) || null;
}
function readyAsrModel() {
  const model = selectedAsrModel();
  return model && statusOf(model.id).state === 'ready' ? model : null;
}
/* Selection --------------------------------------------------------------- */
function chooseAsrModel() {
  if (!state.asrModels.length) return;
  const current = state.asrModels.find((model) => model.id === state.asrModelId);
  const chosen = current || state.asrModels.find((model) => statusOf(model.id).state === 'ready') || state.asrModels[0];
  state.asrModelId = chosen.id;
  saveSetting(KEYS.asr, chosen.id);
}
function chooseTranslateModel() {
  if (!state.translateModels.length) return;
  const current = state.translateModels.find((model) => model.id === state.translateModelId);
  const chosen = current || state.translateModels.find((model) => statusOf(model.id).state === 'ready') || state.translateModels[0];
  state.translateModelId = chosen.id;
  saveSetting(KEYS.translate, chosen.id);
}
function selectAsrModel(id) {
  if (!state.asrModels.some((model) => model.id === id)) return;
  state.asrModelId = id; saveSetting(KEYS.asr, id);
  el.asrSelect.value = id;
  renderAsrDetails();
  updateActionStates();
}
function selectTranslateModel(id) {
  if (!state.translateModels.some((model) => model.id === id)) return;
  state.translateModelId = id; saveSetting(KEYS.translate, id);
  el.translateSelect.value = id;
  renderTranslateDetails();
  updateTranslateState();
}
/* Details panel ----------------------------------------------------------- */
function buildPanel(host) {
  const node = el.detailsTemplate.content.firstElementChild.cloneNode(true);
  const q = (selector) => node.querySelector(selector);
  host.replaceChildren(node);
  return {
    name: q('.details-name'), repo: q('.details-repo'), device: q('.chip-device'), gated: q('.chip-gated'),
    stateChip: q('.chip-state'), size: q('.details-size'), license: q('.details-license'), speed: q('.details-speed'),
    speedNote: q('.details-speed-note'), wer: q('.details-wer'), notes: q('.details-notes'),
    wrap: q('.progress-wrap'), track: q('.progress-track'), bar: q('.progress-bar'), label: q('.progress-label'),
    download: q('.action-download'), busy: q('.action-busy'), useBtn: q('.action-use'),
    useLabel: q('.action-use-label'), remove: q('.action-delete'),
  };
}
function initPanels() {
  state.asrPanel = buildPanel(el.asrDetails);
  state.translatePanel = buildPanel(el.translateDetails);
  bindPanel(state.asrPanel, selectedAsrModel, selectAsrModel);
  bindPanel(state.translatePanel, selectedTranslateModel, selectTranslateModel);
}
function bindPanel(refs, getModel, select) {
  refs.download.addEventListener('click', () => { const model = getModel(); if (model) startDownload(model); });
  refs.useBtn.addEventListener('click', () => { const model = getModel(); if (model) select(model.id); });
  refs.remove.addEventListener('click', () => { const model = getModel(); if (model) deleteModel(model); });
}
function fillDetails(model, refs, lang) {
  refs.name.textContent = model.name || model.id;
  refs.repo.textContent = model.repo || 'Repository not specified';
  refs.device.textContent = formatDevice(model.device);
  refs.device.classList.toggle('is-gpu', model.device === 'gpu_recommended');
  refs.gated.hidden = !model.gated;
  refs.gated.title = 'Requires a Hugging Face access token and licence acceptance on huggingface.co.';
  refs.size.textContent = formatSizeMb(model.size_mb);
  refs.license.textContent = model.license ? `${model.license} licence` : 'licence unknown';
  const note = speedNoteOf(model);
  refs.speed.textContent = speedOf(model);
  refs.speedNote.textContent = note;
  refs.speedNote.hidden = !note;
  refs.wer.textContent = werLine(model, lang);
  refs.notes.hidden = !model.notes;
  refs.notes.textContent = model.notes || '';
  refreshDetails(model, refs);
}
function refreshDetails(model, refs) {
  if (!refs) return;
  const status = statusOf(model.id);
  refs.stateChip.textContent = LABELS[status.state] || LABELS.idle;
  refs.stateChip.dataset.state = status.state;
  updateProgressUI(model, refs);
  renderDetailsActions(model, refs);
}
function renderDetailsActions(model, refs) {
  const status = statusOf(model.id), busy = state.pending.has(model.id), ready = status.state === 'ready';
  refs.download.hidden = ready || status.state === 'downloading';
  refs.busy.hidden = status.state !== 'downloading';
  refs.useBtn.hidden = !ready;
  refs.remove.hidden = !ready;
  refs.download.textContent = status.state === 'error' ? 'Retry download' : 'Download';
  refs.download.disabled = busy;
  if (!ready) return;
  const selected = (model.task === 'translate' ? state.translateModelId : state.asrModelId) === model.id;
  refs.useBtn.setAttribute('aria-pressed', String(selected));
  refs.useBtn.setAttribute('aria-label', `${selected ? 'Currently using' : 'Use'} ${model.name}`);
  refs.useLabel.textContent = selected ? 'Using this model' : 'Use this model';
  refs.useBtn.disabled = busy;
  refs.remove.textContent = busy ? 'Deleting…' : 'Delete';
  refs.remove.disabled = busy;
  refs.remove.setAttribute('aria-label', `Delete ${model.name}`);
}
function updateProgressUI(model, refs) {
  if (!refs) return;
  const status = statusOf(model.id);
  const visible = status.state === 'downloading' || status.state === 'error';
  refs.wrap.hidden = !visible;
  if (!visible) { refs.bar.style.width = '0%'; refs.bar.classList.remove('is-error'); return; }
  if (status.state === 'error') {
    refs.track.removeAttribute('role'); refs.track.removeAttribute('aria-valuenow');
    refs.bar.classList.add('is-error'); refs.bar.style.width = '100%';
    refs.label.textContent = status.error ? `Download failed: ${status.error}` : 'Download failed.';
    return;
  }
  refs.bar.classList.remove('is-error');
  const percent = clampPercent(Number.isFinite(status.percent) ? status.percent : 0);
  attrs(refs.track, { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(percent), 'aria-label': `${model.name} download progress` });
  refs.bar.style.width = `${percent}%`;
  refs.label.textContent = status.total_bytes > 0
    ? `${formatBytes(status.downloaded_bytes)} of ${formatBytes(status.total_bytes)} · ${percent}%`
    : `Starting download… ${percent}%`;
}
function refreshPanelsFor(id) {
  if (id === state.asrModelId) renderAsrDetails();
  if (id === state.translateModelId) renderTranslateDetails();
}
function renderAsrDetails() {
  const model = selectedAsrModel();
  if (!model) { el.asrDetails.hidden = true; return; }
  el.asrDetails.hidden = false;
  fillDetails(model, state.asrPanel, state.lang);
}
function renderTranslateDetails() {
  const model = selectedTranslateModel();
  if (!model) { el.translateDetails.hidden = true; return; }
  el.translateDetails.hidden = false;
  fillDetails(model, state.translatePanel, null);
}
function showAsrEmpty(message, optionText = 'No models') {
  el.asrEmpty.hidden = false;
  el.asrEmpty.textContent = message;
  el.asrSelect.disabled = true;
  el.asrSelect.replaceChildren(h('option', null, optionText));
  el.asrDetails.hidden = true;
  updateActionStates();
}
function showTranslateEmpty(message) {
  el.translateEmpty.hidden = false;
  el.translateEmpty.textContent = message;
  el.translateSelect.disabled = true;
  el.translateSelect.replaceChildren(h('option', null, 'No models'));
  el.translateDetails.hidden = true;
  updateTranslateState();
}
function renderAsrSection() {
  if (!state.asrModels.length) { showAsrEmpty('No speech models for this language.'); return; }
  el.asrEmpty.hidden = true;
  el.asrSelect.disabled = false;
  el.asrSelect.replaceChildren(...state.asrModels.map((model) => makeOption(model.id, modelOptionLabel(model, state.lang))));
  const model = selectedAsrModel();
  if (model) el.asrSelect.value = model.id;
  renderAsrDetails();
  updateActionStates();
}
function renderTranslateSection() {
  if (!state.translateModels.length) { showTranslateEmpty('No translation models available in this build.'); return; }
  el.translateEmpty.hidden = true;
  el.translateSelect.disabled = false;
  el.translateSelect.replaceChildren(...state.translateModels.map((model) => makeOption(model.id, modelOptionLabel(model, null))));
  const model = selectedTranslateModel();
  if (model) el.translateSelect.value = model.id;
  renderTranslateDetails();
  updateTranslateState();
}

/* Downloads --------------------------------------------------------------- */
async function startDownload(model) {
  if (state.pending.has(model.id) || statusOf(model.id).state === 'downloading') return;
  state.pending.add(model.id); state.status.set(model.id, { ...idleStatus(), state: 'downloading' }); refreshPanelsFor(model.id);
  try {
    const data = await request(`/api/models/${encodeURIComponent(model.id)}/download`, { method: 'POST' });
    applyStatus(model.id, { state: (data && data.state) || 'downloading' });
  } catch (error) {
    state.status.set(model.id, idleStatus());
    showError(error);
  } finally {
    state.pending.delete(model.id); refreshPanelsFor(model.id); scheduleDownloadPoll();
  }
}
async function deleteModel(model) {
  if (state.pending.has(model.id)) return;
  if (!window.confirm(`Delete the local copy of “${model.name}”? You can download it again later.`)) return;
  state.pending.add(model.id); refreshPanelsFor(model.id);
  try {
    await request(`/api/models/${encodeURIComponent(model.id)}`, { method: 'DELETE' });
    state.status.set(model.id, idleStatus()); syncInstalled(model.id, false);
  } catch (error) { showError(error); }
  finally {
    state.pending.delete(model.id); refreshPanelsFor(model.id);
    updateStatusChip(); updateActionStates(); updateTranslateState();
  }
}
function applyStatus(id, patch) {
  const previous = statusOf(id);
  const next = {
    state: patch.state || previous.state,
    downloaded_bytes: Number.isFinite(patch.downloaded_bytes) ? patch.downloaded_bytes : previous.downloaded_bytes,
    total_bytes: Number.isFinite(patch.total_bytes) ? patch.total_bytes : previous.total_bytes,
    percent: Number.isFinite(patch.percent) ? patch.percent : previous.percent, error: patch.error || null,
  };
  const changed = previous.state !== next.state;
  state.status.set(id, next);
  if (next.state === 'ready') syncInstalled(id, true);
  refreshPanelsFor(id);
  if (changed) { updateStatusChip(); updateActionStates(); updateTranslateState(); }
}
function scheduleDownloadPoll() {
  if (state.pollTimer || document.hidden || !hasActiveDownloads()) return;
  state.pollTimer = window.setTimeout(pollDownloads, 1000);
}
async function pollDownloads() {
  state.pollTimer = null;
  if (document.hidden) return;
  const ids = [...state.status.entries()].filter(([, entry]) => entry.state === 'downloading').map(([id]) => id);
  if (!ids.length) return;
  await Promise.allSettled(ids.map(async (id) => {
    try { applyStatus(id, await request(`/api/models/${encodeURIComponent(id)}/status`)); } catch (error) { showError(error); }
  }));
  scheduleDownloadPoll();
}

/* Languages and model lists ----------------------------------------------- */
function applyLanguages(list) {
  state.languages = Array.isArray(list) ? list.filter((lang) => lang && lang.code) : [];
  const stored = loadSetting(KEYS.lang);
  const codes = state.languages.map((lang) => lang.code);
  state.lang = codes.includes(stored) ? stored : (codes[0] || null);
  if (!state.languages.length) {
    el.languageSelect.replaceChildren(h('option', null, 'No languages available'));
    el.languageSelect.disabled = true;
    return;
  }
  el.languageSelect.replaceChildren(...state.languages.map((lang) => makeOption(
    lang.code,
    `${lang.label || lang.code}${Number.isFinite(lang.model_count) ? ` (${lang.model_count})` : ''}`,
  )));
  el.languageSelect.disabled = false;
  if (state.lang) el.languageSelect.value = state.lang;
}
async function loadAsrModels() {
  if (!state.lang) { showAsrEmpty('Choose a language to see speech models.'); return; }
  const epoch = ++state.asrEpoch;
  state.asrModels = [];
  showAsrEmpty('Loading models…', 'Loading models…');
  try {
    const list = await request(`/api/models?lang=${encodeURIComponent(state.lang)}&task=asr`);
    if (epoch !== state.asrEpoch) return;
    state.asrModels = Array.isArray(list) ? list : [];
    seedStatuses(state.asrModels);
    chooseAsrModel();
    renderAsrSection();
    updateStatusChip();
    updateActionStates();
  } catch (error) {
    if (epoch !== state.asrEpoch) return;
    showError(error);
    state.asrModels = [];
    showAsrEmpty('Could not load speech models.');
    updateStatusChip();
    updateActionStates();
  }
}
function applyTranslateModels(list) {
  state.translateModels = Array.isArray(list) ? list : [];
  seedStatuses(state.translateModels);
  chooseTranslateModel();
  renderTranslateSection();
  populateTranslateLanguages();
  updateTranslateState();
}

/* Recorder ---------------------------------------------------------------- */
function preferredMimeType() {
  if (!window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
  return ['audio/webm;codecs=opus', 'audio/mp4'].find((type) => window.MediaRecorder.isTypeSupported(type)) || '';
}
function showRecError(message) { el.recError.textContent = message; el.recError.hidden = false; }
function updateRecordingUI() {
  const recording = state.recording;
  el.micBtn.classList.toggle('is-recording', recording);
  el.micBtn.setAttribute('aria-pressed', String(recording));
  el.micBtn.setAttribute('aria-label', recording ? 'Stop recording' : 'Start recording');
  el.micIcon.hidden = recording; el.stopIcon.hidden = !recording;
  if (!recording) el.recState.textContent = state.clip ? 'Clip ready. Press Transcribe.' : 'Ready when you are.';
}
function updateRecordTimer() {
  if (!state.recording) return;
  const elapsed = performance.now() - state.recordStarted;
  el.recTimer.textContent = formatClock(elapsed); el.recState.textContent = `Recording… ${formatClock(elapsed)} — tap the mic to stop.`;
}
function startLevelMeter(stream) {
  stopLevelMeter();
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  try {
    state.audioCtx = new AudioContextClass();
    state.analyser = state.audioCtx.createAnalyser(); state.analyser.fftSize = 1024;
    state.audioCtx.createMediaStreamSource(stream).connect(state.analyser);
  } catch { return; }
  const data = new Uint8Array(1024), reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let smoothed = 0;
  const paint = () => {
    if (!state.analyser) return;
    state.analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const value of data) { const sample = (value - 128) / 128; sum += sample * sample; }
    const target = Math.min(1, Math.sqrt(sum / data.length) * 6);
    smoothed = reduceMotion.matches ? target : smoothed + (target - smoothed) * 0.35;
    const percent = Math.round(smoothed * 100);
    el.levelBar.style.width = `${percent}%`; el.levelMeter.setAttribute('aria-valuenow', String(percent));
  };
  paint(); state.meterFrame = window.setInterval(paint, reduceMotion.matches ? 250 : 80);
}
function stopLevelMeter() {
  if (state.meterFrame) clearInterval(state.meterFrame);
  state.meterFrame = null; state.analyser = null;
  if (state.audioCtx) { const context = state.audioCtx; state.audioCtx = null; context.close().catch(() => {}); }
  el.levelBar.style.width = '0%'; el.levelMeter.setAttribute('aria-valuenow', '0');
}
function stopStream() {
  if (!state.stream) return;
  state.stream.getTracks().forEach((track) => track.stop()); state.stream = null;
}
function onRecorderStop() {
  const chunks = state.chunks, mime = state.recorder ? state.recorder.mimeType : '';
  state.recorder = null; state.chunks = []; state.recording = false;
  if (state.timerInterval) { clearInterval(state.timerInterval); state.timerInterval = null; }
  stopLevelMeter(); stopStream(); updateRecordingUI(); updateActionStates();
  const type = mime || (chunks[0] && chunks[0].type) || 'audio/webm', blob = new Blob(chunks, { type });
  if (!blob.size) { showRecError('No audio was captured. Allow microphone access, or upload a file instead.'); return; }
  setClip(new File([blob], `recording-${recordingStamp()}.${extensionForMime(type)}`, { type: type.split(';')[0] || 'audio/webm' }));
}
async function startRecording() {
  if (state.startingRecording || state.transcribing) return;
  state.startingRecording = true; updateActionStates(); el.recError.hidden = true;
  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || !window.MediaRecorder) {
      showRecError('Recording is not supported in this browser. Allow microphone access, or upload a file instead.'); return;
    }
    try { state.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch {
      showRecError('Could not access the microphone. Allow microphone access, or upload a file instead.'); return;
    }
    const mimeType = preferredMimeType();
    state.recorder = mimeType ? new window.MediaRecorder(state.stream, { mimeType }) : new window.MediaRecorder(state.stream);
    state.chunks = [];
    state.recorder.addEventListener('dataavailable', (event) => { if (event.data && event.data.size) state.chunks.push(event.data); });
    state.recorder.addEventListener('stop', onRecorderStop);
    state.recorder.addEventListener('error', () => {
      showRecError('Recording failed. Allow microphone access, or upload a file instead.');
      if (state.recorder && state.recorder.state !== 'inactive') { try { state.recorder.stop(); } catch {} }
    });
    state.recorder.start();
    state.recording = true; state.recordStarted = performance.now(); el.recTimer.textContent = '00:00';
    state.timerInterval = window.setInterval(updateRecordTimer, 250);
    updateRecordingUI(); startLevelMeter(state.stream);
  } catch {
    state.recorder = null; stopStream();
    showRecError('Could not start recording. Allow microphone access, or upload a file instead.');
  } finally { state.startingRecording = false; updateActionStates(); }
}
function stopRecording() {
  const recorder = state.recorder;
  if (!recorder || recorder.state === 'inactive') return;
  if (state.timerInterval) { clearInterval(state.timerInterval); state.timerInterval = null; }
  stopLevelMeter();
  try { recorder.stop(); } catch {}
}
function setClip(file) {
  if (!file || !file.size) { showRecError('That audio file is empty or could not be read.'); return; }
  if (state.clip && state.clip.url) URL.revokeObjectURL(state.clip.url);
  const clip = { file, url: URL.createObjectURL(file), duration: null };
  state.clip = clip;
  el.recError.hidden = true; el.clipInfo.hidden = false;
  el.clipName.textContent = file.name || 'Audio clip';
  el.clipMeta.textContent = `${formatBytes(file.size)} · duration loading…`;
  el.recState.textContent = 'Clip ready. Press Transcribe.';
  el.clipAudio.pause(); el.clipAudio.src = clip.url;
  const onMetadata = () => {
    el.clipAudio.removeEventListener('loadedmetadata', onMetadata);
    if (state.clip !== clip) return;
    const duration = el.clipAudio.duration, size = formatBytes(file.size);
    if (Number.isFinite(duration) && duration > 0) {
      clip.duration = duration; el.clipMeta.textContent = `${size} · ${formatSeconds(duration)}`; el.recTimer.textContent = formatClock(duration * 1000);
    } else el.clipMeta.textContent = `${size} · duration unavailable`;
    updateActionStates();
  };
  el.clipAudio.addEventListener('loadedmetadata', onMetadata);
  el.clipAudio.load(); updateActionStates();
}

/* Transcription ----------------------------------------------------------- */
function beginBusy(buttonElement, workingLabel) {
  const started = performance.now(), label = buttonElement.querySelector('.btn-label');
  const spinner = buttonElement.querySelector('.spinner'), idleLabel = label ? label.textContent : '';
  buttonElement.disabled = true; buttonElement.setAttribute('aria-busy', 'true');
  if (spinner) spinner.hidden = false;
  const tick = () => { if (label) label.textContent = `${workingLabel}… ${Math.floor((performance.now() - started) / 1000)}s`; };
  tick();
  const timer = window.setInterval(tick, 250);
  return () => {
    clearInterval(timer); if (spinner) spinner.hidden = true;
    buttonElement.removeAttribute('aria-busy'); if (label) label.textContent = idleLabel;
  };
}
function updateActionStates() {
  const model = readyAsrModel();
  const blocked = state.transcribing || state.recording || state.startingRecording;
  el.transcribeBtn.disabled = !model || !state.clip || blocked;
  el.micBtn.disabled = state.transcribing || state.startingRecording;
  el.fileInput.disabled = state.transcribing || state.recording || state.startingRecording;
  el.denoiseToggle.disabled = state.transcribing;
  el.compareToggle.disabled = state.transcribing || !el.denoiseToggle.checked;
  const hint = state.transcribing ? 'Working…' : !model ? 'Choose a ready speech model above.' : !state.clip ? 'Record or upload a clip to transcribe.' : state.recording ? 'Stop recording to transcribe.' : 'Ready to transcribe.';
  el.transcribeHint.textContent = hint;
}
async function transcribe() {
  const model = readyAsrModel(), clip = state.clip;
  if (!model || !clip || state.transcribing) return;
  const denoise = el.denoiseToggle.checked, compare = denoise && el.compareToggle.checked;
  const form = new FormData();
  form.append('audio', clip.file, clip.file.name); form.append('model_id', model.id); form.append('lang', state.lang || '');
  form.append('denoise', String(denoise)); form.append('compare', String(compare));
  state.transcribing = true;
  const endBusy = beginBusy(el.transcribeBtn, 'Transcribing');
  updateActionStates();
  try { renderResults(await request('/api/transcribe', { method: 'POST', body: form }), compare); }
  catch (error) { showError(error); }
  finally { state.transcribing = false; endBusy(); updateActionStates(); }
}
function timingRow(label, value) {
  const row = h('tr', label === 'Total' ? 'row-total' : null);
  row.append(attrs(h('th', null, label), { scope: 'row' }), h('td', null, value));
  return row;
}
function copyText(node, text) {
  node.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); } catch { showBanner('Could not copy to the clipboard. Select the text and copy it manually.'); return; }
    node.textContent = 'Copied'; window.setTimeout(() => { node.textContent = 'Copy'; }, 1400);
  });
}
function makeResultCard(title, text, badge) {
  const card = el.resultTemplate.content.firstElementChild.cloneNode(true);
  card.querySelector('h3').textContent = title;
  const badgeNode = card.querySelector('.badge-total');
  if (badge) { badgeNode.textContent = badge; badgeNode.hidden = false; }
  card.querySelector('.transcript-text').textContent = text || 'No speech detected.';
  const copy = card.querySelector('.copy-btn');
  if (text) copyText(copy, text); else copy.disabled = true;
  return card;
}
function makeTranscriptCard(title, data) {
  const text = (data && data.text) || '', total = data && data.timings && Number.isFinite(data.timings.total) ? `${Math.round(data.timings.total * 1000)} ms total` : '';
  const card = makeResultCard(title, text, total);
  if (!data) return card;
  const table = card.querySelector('.timings'), body = table.querySelector('tbody'), t = data.timings || {};
  body.append(timingRow('Decode', formatMs(t.decode)), timingRow('Denoise', formatMs(t.denoise)), timingRow('ASR', formatMs(t.asr)), timingRow('Total', formatMs(t.total)), timingRow('RTF', formatRtf(data.rtf)), timingRow('Audio duration', formatSeconds(data.duration_s)));
  table.hidden = false;
  return card;
}
function renderResults(data, compareRequested) {
  const raw = data && data.raw ? data.raw : null, cleaned = data && data.cleaned ? data.cleaned : null;
  const primary = compareRequested && cleaned ? cleaned : (raw || cleaned);
  const meta = [
    data && data.model_id, data && data.device ? formatDevice(data.device) : '',
    data && data.lang ? languageLabel(data.lang) : '', data && data.denoised ? 'denoised' : '',
  ].filter(Boolean);
  el.resultsMeta.textContent = meta.join(' · ');
  const fragment = document.createDocumentFragment();
  if (compareRequested && raw && cleaned) {
    const grid = h('div', 'compare-grid');
    grid.append(makeTranscriptCard('Raw', raw), makeTranscriptCard('Denoised', cleaned));
    fragment.append(grid);
  } else if (raw || cleaned) {
    if (compareRequested && raw && !cleaned) fragment.append(h('p', 'compare-note', 'The server did not return a denoised result; showing the raw transcript.'));
    const title = compareRequested && raw ? 'Raw' : (cleaned && !raw ? 'Denoised' : 'Transcript');
    fragment.append(makeTranscriptCard(title, raw || cleaned));
  } else fragment.append(h('p', 'empty', 'The server returned no transcript.'));
  el.results.replaceChildren(fragment);
  setLatestTranscript(primary && primary.text ? primary.text : '');
}

/* Translation ------------------------------------------------------------- */
function populateTranslateLanguages() {
  const labels = new Map();
  for (const model of state.translateModels) for (const lang of model.languages || []) {
    if (lang && lang.code && !labels.has(lang.code)) labels.set(lang.code, lang.label || lang.code);
  }
  if (!labels.has('eng')) labels.set('eng', 'English');
  const options = [...labels.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  fillSelect(el.srcSelect, options, state.lang); fillSelect(el.tgtSelect, options, 'eng');
  if (el.srcSelect.value && el.srcSelect.value === el.tgtSelect.value) {
    const alternative = options.find(([code]) => code !== el.srcSelect.value);
    if (alternative) el.tgtSelect.value = alternative[0];
  }
}
function fillSelect(select, options, preferred) {
  const previous = select.value;
  select.replaceChildren(...options.map(([code, label]) => makeOption(code, label)));
  const values = options.map(([code]) => code);
  const wanted = [preferred, previous].find((code) => code && values.includes(code));
  select.value = wanted || values[0] || '';
}
function updateTranslateState() {
  const model = selectedTranslateModel();
  const active = model && statusOf(model.id).state === 'ready' ? model : null;
  const anyReady = state.translateModels.some((item) => statusOf(item.id).state === 'ready');
  const notice = active ? '' : (anyReady ? 'Select a downloaded translation model above to enable this.' : 'Download a translation model above to enable this.');
  el.translateNotice.textContent = notice; el.translateNotice.hidden = !notice;
  const locked = !active;
  el.translateText.disabled = locked; el.srcSelect.disabled = locked; el.tgtSelect.disabled = locked;
  el.useTranscriptBtn.disabled = locked || !state.transcriptText || state.translating;
  el.translateBtn.disabled = locked || state.translating || !el.translateText.value.trim();
}
function setLatestTranscript(text) {
  state.transcriptText = text || '';
  if (state.transcriptText && (!el.translateText.value || el.translateText.value === state.lastAutoFilled)) {
    el.translateText.value = state.transcriptText; state.lastAutoFilled = state.transcriptText;
  }
  updateTranslateState();
}
function useTranscript() {
  if (!state.transcriptText) return;
  el.translateText.value = state.transcriptText; state.lastAutoFilled = state.transcriptText;
  updateTranslateState(); el.translateText.focus();
}
async function translate() {
  const text = el.translateText.value.trim();
  const model = selectedTranslateModel();
  if (!model || statusOf(model.id).state !== 'ready' || !text || state.translating) return;
  const src = el.srcSelect.value, tgt = el.tgtSelect.value;
  state.translating = true;
  const endBusy = beginBusy(el.translateBtn, 'Translating');
  updateTranslateState();
  try {
    const body = JSON.stringify({ text, src, tgt, model_id: model.id });
    renderTranslation(await request('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }), src, tgt, model.id);
  } catch (error) { showError(error); }
  finally { state.translating = false; endBusy(); updateTranslateState(); }
}
function renderTranslation(data, src, tgt, modelId) {
  const text = (data && data.translation) || '', card = makeResultCard('Translation', text, `${languageLabel(src)} → ${languageLabel(tgt)}`);
  if (!text) card.querySelector('.transcript-text').textContent = 'No translation returned.';
  const meta = [data && data.model_id ? data.model_id : modelId, data && data.timings && Number.isFinite(data.timings.translate) ? `translate ${formatMs(data.timings.translate)}` : ''].filter(Boolean).join(' · ');
  if (meta) { const node = card.querySelector('.result-meta'); node.textContent = meta; node.hidden = false; }
  el.translateOutput.replaceChildren(card);
}

/* Events and startup ------------------------------------------------------ */
function cleanup() {
  if (state.pollTimer) { clearTimeout(state.pollTimer); state.pollTimer = null; }
  if (state.timerInterval) { clearInterval(state.timerInterval); state.timerInterval = null; }
  stopLevelMeter(); stopStream();
  if (state.clip && state.clip.url) { URL.revokeObjectURL(state.clip.url); state.clip.url = ''; }
}
function bindEvents() {
  el.bannerClose.addEventListener('click', hideBanner);
  el.languageSelect.addEventListener('change', () => {
    const code = el.languageSelect.value;
    if (!code || code === state.lang) return;
    state.lang = code; saveSetting(KEYS.lang, code);
    loadAsrModels(); updateActionStates();
  });
  el.asrSelect.addEventListener('change', () => { if (el.asrSelect.value) selectAsrModel(el.asrSelect.value); });
  el.translateSelect.addEventListener('change', () => { if (el.translateSelect.value) selectTranslateModel(el.translateSelect.value); });
  el.micBtn.addEventListener('click', () => { if (state.recording) stopRecording(); else startRecording(); });
  el.fileInput.addEventListener('change', () => {
    const file = el.fileInput.files && el.fileInput.files[0];
    if (file) setClip(file);
    el.fileInput.value = '';
  });
  el.denoiseToggle.addEventListener('change', () => {
    if (!el.denoiseToggle.checked) el.compareToggle.checked = false;
    updateActionStates();
  });
  el.transcribeBtn.addEventListener('click', transcribe);
  el.useTranscriptBtn.addEventListener('click', useTranscript);
  el.translateText.addEventListener('input', updateTranslateState);
  el.translateBtn.addEventListener('click', translate);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && hasActiveDownloads()) scheduleDownloadPoll(); });
  window.addEventListener('pagehide', (event) => { if (!event.persisted) cleanup(); });
}
async function init() {
  initPanels();
  bindEvents(); updateStatusChip(); updateActionStates(); updateRecordingUI();
  const [langResult, asrResult, translateResult] = await Promise.allSettled([
    request('/api/languages'), request('/api/models?task=asr'), request('/api/models?task=translate'),
  ]);
  if (langResult.status === 'fulfilled') applyLanguages(langResult.value);
  else {
    showError(langResult.reason); el.languageSelect.replaceChildren(h('option', null, 'No languages available')); el.languageSelect.disabled = true;
  }
  if (asrResult.status === 'fulfilled') { state.allAsr = Array.isArray(asrResult.value) ? asrResult.value : []; seedStatuses(state.allAsr); }
  else showError(asrResult.reason);
  if (translateResult.status === 'fulfilled') applyTranslateModels(translateResult.value);
  else {
    showError(translateResult.reason);
    showTranslateEmpty('Could not load translation models.');
    populateTranslateLanguages(); updateTranslateState();
  }
  if (state.lang) await loadAsrModels();
  else showAsrEmpty('No languages available from the backend.');
  updateStatusChip(); updateActionStates(); updateTranslateState();
}
init();
