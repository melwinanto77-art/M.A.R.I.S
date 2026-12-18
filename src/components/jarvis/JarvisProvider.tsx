'use client';

import { execute, parseAction } from './DesktopActions';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

/* ═══════════════════════════════════════════════════════════
   TYPES
   ═══════════════════════════════════════════════════════════ */

export type Mode = 'TACTICAL' | 'STANDARD' | 'CREATIVE';

export type Msg = {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
  /** Attached file contents, sent upstream but never rendered inline. */
  fileText?: string;
  link?: string;
  localAction?: boolean;
  file?: { name: string; size: number };
};

export type LogKind = 'info' | 'ok' | 'warn' | 'err';
export type LogEntry = { id: number; time: string; msg: string; kind: LogKind };

export type Phase = 'idle' | 'thinking' | 'streaming';
export type Status = 'idle' | 'thinking' | 'streaming' | 'speaking' | 'listening';

export type Metrics = {
  /** Time to first token, ms. */
  ttft: number | null;
  /** Estimated tokens/sec for the most recent completion. */
  tps: number | null;
  /** Wall-clock round trip, ms. */
  latency: number | null;
  chars: number;
};

export type EnvStatus = {
  ok: boolean;
  hasKey: boolean;
  host: string;
  model: string;
  /** true = servable, false = upstream reachable but model absent, null = unknown. */
  modelAvailable: boolean | null;
  models: string[];
  ttsModel: string;
  ttsVoice: string;
  runtime: string;
  env: string;
  uptimeMs: number;
  serverTime: string;
};

export type Attachment = { name: string; size: number; text: string };

/** Number of bars the command dock renders, and bins we synthesise. */
export const SPECTRUM_BINS = 28;

const MAX_LOGS = 60;
const MAX_HISTORY = 28;
const MAX_FILE_BYTES = 128 * 1024;

/* ═══════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════ */

/** Strip markdown/code noise so spoken output stays clean. */
function forSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** GLM bills tokens, but the stream is plain text — ~4 chars/token is the usual approximation. */
const approxTokens = (chars: number) => chars / 4;

/** Below this, a fragment is too short to be worth a separate utterance. */
const MIN_SPEAK_CHARS = 18;

/**
 * Pull the portion of a partial stream that is safe to speak now, returning
 * `[speakable, remainder]`.
 *
 * Two things must not happen mid-stream: cutting a sentence in half, and
 * reading a code fence that hasn't closed yet (whose content we intend to
 * skip entirely). So we only ever cut on a sentence terminator, and an
 * unterminated fence holds everything from its opening backticks onward.
 */
export function splitSpeakable(buf: string, isFinal: boolean): [string, string] {
  if (!buf.trim()) return ['', buf];

  const fences = (buf.match(/```/g) || []).length;
  if (fences % 2 === 1 && !isFinal) {
    const open = buf.lastIndexOf('```');
    const head = buf.slice(0, open);
    // Prose before an opening fence is complete by definition — speak it,
    // and hold the fence until its closer arrives.
    if (head.trim().length >= MIN_SPEAK_CHARS) return [head, buf.slice(open)];
    return ['', buf];
  }

  if (isFinal) return [buf, ''];

  let cut = -1;
  const re = /[.!?…]["')\]]?(?=\s|$)|\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(buf))) cut = m.index + m[0].length;

  if (cut < 0) return ['', buf];
  const head = buf.slice(0, cut);
  if (head.trim().length < MIN_SPEAK_CHARS) return ['', buf];
  return [head, buf.slice(cut)];
}

function clockNow(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

/* ═══════════════════════════════════════════════════════════
   CONTEXT
   ═══════════════════════════════════════════════════════════ */

type JarvisValue = {
  messages: Msg[];
  input: string;
  setInput: (v: string) => void;
  phase: Phase;
  status: Status;
  error: string | null;

  mode: Mode;
  setMode: (m: Mode) => void;

  voiceOn: boolean;
  toggleVoice: () => void;
  speaking: boolean;
  stopSpeech: () => void;

  listening: boolean;
  micSupported: boolean;
  toggleListening: () => void;

  attachment: Attachment | null;
  attachFile: (f: File) => Promise<void>;
  clearAttachment: () => void;

  send: (override?: string) => void;
  abort: () => void;
  reset: () => void;

  logs: LogEntry[];
  pushLog: (msg: string, kind?: LogKind) => void;

  metrics: Metrics;
  tpsSeries: number[];
  latencyHistory: number[];
  turnCount: number;

  env: EnvStatus | null;

  /** Live 0..1 audio energy — read from rAF, never triggers a render. */
  levelRef: React.MutableRefObject<number>;
  /** Live spectrum, SPECTRUM_BINS values in 0..1. */
  spectrumRef: React.MutableRefObject<Float32Array>;
  /** Monotonic counter bumped when the core should emit a shockwave. */
  pulseRef: React.MutableRefObject<number>;
};

const JarvisCtx = createContext<JarvisValue | null>(null);

export function useJarvis(): JarvisValue {
  const ctx = useContext(JarvisCtx);
  if (!ctx) throw new Error('useJarvis must be used inside <JarvisProvider>');
  return ctx;
}

/* ═══════════════════════════════════════════════════════════
   PROVIDER
   ═══════════════════════════════════════════════════════════ */

export function JarvisProvider({ children }: { children: React.ReactNode }) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      content: "DOOM'S UNIVERSE online. Neural link established. State your query.",
      ts: 0,
    },
  ]);
  const [input, setInput] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>('STANDARD');

  const [voiceOn, setVoiceOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);

  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    ttft: null,
    tps: null,
    latency: null,
    chars: 0,
  });
  const [tpsSeries, setTpsSeries] = useState<number[]>([]);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([]);
  const [turnCount, setTurnCount] = useState(0);
  const [env, setEnv] = useState<EnvStatus | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<any>(null);
  const abortRef = useRef<AbortController | null>(null);
  const logIdRef = useRef(0);

  // Speech pipeline: sentences are queued as they stream in and spoken by a
  // single serial worker, so audio starts on the first complete sentence
  // instead of waiting for the whole completion.
  const speechQueueRef = useRef<string[]>([]);
  const speechWorkingRef = useRef(false);
  /** Bumped on stop/new query to invalidate in-flight speech from a past turn. */
  const speechGenRef = useRef(0);
  const mediaSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  /** Log the "remote TTS unavailable" fallback once, not once per sentence. */
  const ttsWarnedRef = useRef(false);

  const levelRef = useRef(0);
  const spectrumRef = useRef<Float32Array>(new Float32Array(SPECTRUM_BINS));
  const pulseRef = useRef(0);

  // Web Audio graph for real TTS spectrum analysis.
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqBytesRef = useRef<Uint8Array | null>(null);

  // Mirrors of reactive state the rAF loop reads without re-subscribing.
  const phaseRef = useRef<Phase>('idle');
  const speakingRef = useRef(false);
  const listeningRef = useRef(false);
  const voiceOnRef = useRef(false);
  phaseRef.current = phase;
  speakingRef.current = speaking;
  listeningRef.current = listening;
  // Read inside the streaming loop so toggling voice mid-response takes effect
  // rather than being pinned to the closure's stale value.
  voiceOnRef.current = voiceOn;

  const status: Status = listening
    ? 'listening'
    : phase === 'streaming'
      ? 'streaming'
      : phase === 'thinking'
        ? 'thinking'
        : speaking
          ? 'speaking'
          : 'idle';

  /* ── logging ─────────────────────────────────────────── */

  const pushLog = useCallback((msg: string, kind: LogKind = 'info') => {
    setLogs((prev) => {
      const next = [...prev, { id: logIdRef.current++, time: clockNow(), msg, kind }];
      return next.length > MAX_LOGS ? next.slice(next.length - MAX_LOGS) : next;
    });
  }, []);

  /* ── boot: preferences, capabilities, environment ────── */

  useEffect(() => {
    setVoiceOn(localStorage.getItem('maris.voice') === '1');

    const savedMode = localStorage.getItem('maris.mode') as Mode | null;
    if (savedMode === 'TACTICAL' || savedMode === 'STANDARD' || savedMode === 'CREATIVE') {
      setModeState(savedMode);
    }

    setMicSupported('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

    pushLog('Boot sequence complete — neural core online', 'ok');
    pushLog('Holographic render pipeline engaged', 'info');

    fetch('/api/status')
      .then((r) => r.json())
      .then((data: EnvStatus) => {
        setEnv(data);
        if (!data.hasKey) {
          pushLog('ZAI_API_KEY absent — inference uplink offline', 'err');
        } else if (data.modelAvailable === false) {
          // Caught at boot rather than at first send, where it surfaced as a 502.
          pushLog(`Model "${data.model}" not served by ${data.host}`, 'err');
          pushLog(
            data.models.length
              ? `Available upstream: ${data.models.slice(0, 4).join(', ')}`
              : 'Upstream is serving no models — pull one first',
            'warn'
          );
        } else {
          pushLog(`Uplink verified — ${data.model} @ ${data.host}`, 'ok');
        }
      })
      .catch(() => pushLog('Environment probe failed', 'warn'));
  }, [pushLog]);

  /* ── audio energy engine ─────────────────────────────── */

  // One rAF loop owns level + spectrum for every visualiser on the page.
  // Real FFT data when the TTS graph is live; a physically-plausible
  // synthesis otherwise, so the HUD still breathes with system state.
  useEffect(() => {
    let raf = 0;
    let running = true;
    const seeds = Array.from({ length: SPECTRUM_BINS }, (_, i) => 0.6 + (i % 7) * 0.23);

    const tick = () => {
      if (!running) return;
      const t = performance.now();
      const spec = spectrumRef.current;
      const analyser = analyserRef.current;
      const bytes = freqBytesRef.current;

      if (analyser && bytes && speakingRef.current) {
        analyser.getByteFrequencyData(bytes as any);
        const usable = Math.floor(bytes.length * 0.62);
        const per = Math.max(1, Math.floor(usable / SPECTRUM_BINS));
        let sum = 0;
        for (let i = 0; i < SPECTRUM_BINS; i++) {
          let acc = 0;
          for (let j = 0; j < per; j++) acc += bytes[i * per + j] ?? 0;
          const v = acc / per / 255;
          spec[i] = spec[i] * 0.55 + v * 0.45;
          sum += spec[i];
        }
        levelRef.current = Math.min(1, (sum / SPECTRUM_BINS) * 1.9);
      } else {
        const p = phaseRef.current;
        let base = 0.05;
        let churn = 0.0016;
        if (listeningRef.current) {
          base = 0.3;
          churn = 0.0052;
        } else if (p === 'thinking') {
          base = 0.32;
          churn = 0.0068;
        } else if (p === 'streaming') {
          base = 0.42;
          churn = 0.0045;
        } else if (speakingRef.current) {
          base = 0.48;
          churn = 0.0058;
        }

        let sum = 0;
        for (let i = 0; i < SPECTRUM_BINS; i++) {
          // Low bins carry more energy, as real voice spectra do.
          const tilt = 1 - (i / SPECTRUM_BINS) * 0.65;
          const osc =
            0.5 +
            0.32 * Math.sin(t * churn * seeds[i] + i * 0.55) +
            0.18 * Math.sin(t * churn * 2.3 + i * 1.7);
          const target = Math.max(0, base * tilt * osc * 2);
          spec[i] = spec[i] * 0.82 + target * 0.18;
          sum += spec[i];
        }
        levelRef.current = Math.min(1, (sum / SPECTRUM_BINS) * 1.5);
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
    };
  }, []);

  /* ── speech output ───────────────────────────────────── */

  const teardownGraph = useCallback(() => {
    try {
      mediaSrcRef.current?.disconnect();
    } catch {
      /* already torn down */
    }
    mediaSrcRef.current = null;
    analyserRef.current = null;
    freqBytesRef.current = null;
  }, []);

  const stopSpeech = useCallback(() => {
    // Invalidate anything the worker is mid-way through before tearing down,
    // otherwise a resolving fetch from the old turn restarts playback.
    speechGenRef.current++;
    speechQueueRef.current = [];
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    teardownGraph();
    setSpeaking(false);
  }, [teardownGraph]);

  /**
   * Browser Web Speech fallback — picks the most synthetic-sounding English
   * voice. Resolves when the utterance finishes so the queue stays serial.
   */
  const speakBrowser = useCallback((text: string) => {
    return new Promise<void>((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        resolve();
        return;
      }
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const pick =
        voices.find((v) => /google uk english male|daniel|microsoft.*(david|guy)/i.test(v.name)) ||
        voices.find((v) => v.lang?.startsWith('en') && /male/i.test(v.name)) ||
        voices.find((v) => v.lang?.startsWith('en')) ||
        voices[0];
      if (pick) u.voice = pick;
      u.rate = 1.02;
      u.pitch = 0.85;

      // Chrome intermittently drops `end` on long utterances. Speech runs at
      // roughly 60ms/char, so this ceiling is far past any honest finish time
      // and exists purely so a lost event can't stall the queue forever.
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, text.length * 150 + 5000);

      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    });
  }, []);

  /**
   * Route TTS audio through an AnalyserNode so the core reacts to the real
   * waveform. Only wired once the context is confirmed running — a suspended
   * context would swallow the audio entirely.
   */
  const attachAnalyser = useCallback(async (audio: HTMLAudioElement) => {
    try {
      const Ctor: typeof AudioContext =
        (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctor) return;
      const ac = audioCtxRef.current ?? new Ctor();
      audioCtxRef.current = ac;
      if (ac.state === 'suspended') await ac.resume();
      if (ac.state !== 'running') return;

      const src = ac.createMediaElementSource(audio);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      src.connect(analyser);
      analyser.connect(ac.destination);
      mediaSrcRef.current = src;
      analyserRef.current = analyser;
      freqBytesRef.current = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      /* Analyser is a nicety — never let it block playback. */
    }
  }, []);

  /**
   * Speak one queued fragment, resolving only once playback has finished so
   * the worker stays serial and sentences never overlap.
   */
  const speakOne = useCallback(
    async (text: string, gen: number) => {
      try {
        if (env?.ttsModel === 'browser') return await speakBrowser(text);
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        if (gen !== speechGenRef.current) return;

        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('audio')) {
          const blob = await res.blob();
          if (gen !== speechGenRef.current) return;
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audio.crossOrigin = 'anonymous';
          audioRef.current = audio;
          await attachAnalyser(audio);
          await new Promise<void>((resolve) => {
            audio.onended = () => resolve();
            // stopSpeech() pauses rather than ends the element, and `pause`
            // never raises `ended` — without this the worker would await a
            // promise that can no longer settle, deadlocking all later speech.
            audio.onpause = () => resolve();
            audio.onerror = () => void speakBrowser(text).then(resolve);
            audio.play().catch(() => void speakBrowser(text).then(resolve));
          });
          teardownGraph();
          URL.revokeObjectURL(url);
          return;
        }

        // Upstream returns 200 + JSON when TTS is unavailable (e.g. GLM code
        // 1211, or an Ollama backend with no /audio/speech at all).
        const info = await res.json().catch(() => ({}) as any);
        if (gen !== speechGenRef.current) return;
        if (!ttsWarnedRef.current) {
          ttsWarnedRef.current = true;
          pushLog(
            `Remote TTS unavailable${info?.code ? ` (${info.code})` : ''} — local voice engaged`,
            'warn'
          );
        }
        await speakBrowser(text);
      } catch {
        if (gen !== speechGenRef.current) return;
        await speakBrowser(text);
      }
    },
    [attachAnalyser, pushLog, speakBrowser, teardownGraph, env?.ttsModel]
  );

  /** Serial worker: drains the queue so speech tracks the stream continuously. */
  const drainSpeech = useCallback(async () => {
    if (speechWorkingRef.current) return;
    speechWorkingRef.current = true;
    const gen = speechGenRef.current;
    setSpeaking(true);
    try {
      while (speechQueueRef.current.length && gen === speechGenRef.current) {
        const next = speechQueueRef.current.shift()!;
        await speakOne(next, gen);
      }
    } finally {
      speechWorkingRef.current = false;
      if (gen === speechGenRef.current) setSpeaking(false);
    }
  }, [speakOne]);

  const enqueueSpeech = useCallback(
    (raw: string) => {
      const text = forSpeech(raw);
      if (!text) return;
      speechQueueRef.current.push(text);
      void drainSpeech();
    },
    [drainSpeech]
  );

  const toggleVoice = useCallback(() => {
    setVoiceOn((prev) => {
      const next = !prev;
      localStorage.setItem('maris.voice', next ? '1' : '0');
      if (!next) stopSpeech();
      pushLog(next ? 'Voice output enabled' : 'Voice output muted', 'info');
      return next;
    });
  }, [pushLog, stopSpeech]);

  const setMode = useCallback(
    (m: Mode) => {
      setModeState(m);
      localStorage.setItem('maris.mode', m);
      pushLog(`Inference mode → ${m}`, 'info');
    },
    [pushLog]
  );

  /* ── transmission ────────────────────────────────────── */

  const sendRef = useRef<(t?: string) => void>(() => {});

  const send = useCallback(
    async (override?: string) => {
      const text = (override ?? input).trim() || (attachment ? 'Summarize the attached file and highlight key points.' : '');
      if (!text || abortRef.current || phase !== 'idle') return;

      setError(null);
      const action = !attachment && !text.startsWith('/chat ') ? parseAction(text) : null;
      if (action) {
        stopSpeech();
        setInput('');
        const controller = new AbortController();
        abortRef.current = controller;
        setPhase('thinking');
        const ts = Date.now();
        setMessages(prev=>[...prev,{role:'user',content:text,ts,localAction:true}]);
        try {
          const result = await execute(action,controller.signal);
          if (abortRef.current !== controller) return;
          setMessages(prev=>[...prev,{role:'assistant',...result,ts:Date.now(),localAction:true}]);
          pushLog('Command handled: '+action.kind, 'info');
          pulseRef.current++;
        } catch (e) {
          if (abortRef.current !== controller) return;
          const content = controller.signal.aborted ? 'Stopped waiting for the action.' : e instanceof Error ? e.message : 'Action unavailable.';
          setMessages(prev=>[...prev,{role:'assistant',content,ts:Date.now(),localAction:true}]);
          pushLog(content,'warn');
        } finally {
          if (abortRef.current === controller) {
            abortRef.current=null;
            setPhase('idle');
          }
        }
        return;
      }
      if (text === '/status') {
        setPhase('thinking');
        const controller = new AbortController();
        abortRef.current = controller;
        try {
          const response = await fetch('/api/status', {cache:'no-store', signal:controller.signal});
          if (!response.ok) throw new Error('Status request failed');
          const info = await response.json();
          if (abortRef.current !== controller) return;
          setEnv(info);
          const report = [
            'Server: ' + info.runtime + ' | uptime ' + Math.floor(info.uptimeMs / 1000) + 's',
            'Model: ' + info.model + ' on ' + info.host,
            'Model listing: ' + (info.modelAvailable === true ? 'available (generation speed untested)' : info.modelAvailable === false ? 'missing' : 'unconfirmed'),
            'Voice output: ' + ('speechSynthesis' in window ? 'browser supported' : 'browser unavailable'),
            'Microphone input: ' + (micSupported ? 'supported, permission required' : 'unavailable'),
            'Text attachments: up to 128 KB'
          ].join('\n');
          setMessages(prev => [...prev, {role:'user',content:'System diagnostic',ts:Date.now()}, {role:'assistant',content:report,ts:Date.now()}]);
          if (!override) setInput('');
          pushLog('System diagnostic complete','ok');
        } catch {
          if (!controller.signal.aborted) setError('Cannot reach the local server.');
        } finally {
          if (abortRef.current === controller) {
            abortRef.current = null;
            setPhase('idle');
          }
        }
        return;
      }
      stopSpeech();
      const file = attachment;
      const outgoing: Msg = {
        role: 'user',
        content: text.replace(/^\/chat /,''),
        ts: Date.now(),
        ...(file
          ? {
              fileText: file.text,
              file: { name: file.name, size: file.size },
            }
          : {}),
      };

      const next = [...messages, outgoing];
      setMessages([...next, { role: 'assistant', content: '', ts: Date.now() }]);
      setInput('');
      setAttachment(null);
      setPhase('thinking');
      pulseRef.current++;
      pushLog(`Query transmitted — ${text.length} chars [${mode}]`, 'info');

      const controller = new AbortController();
      abortRef.current = controller;

      const timeout = setTimeout(() => controller.abort(new Error('Model timed out. Please retry once it finishes loading.')), 240000);
      const t0 = performance.now();
      let firstAt: number | null = null;
      let acc = '';
      let lastSample = 0;
      /** How far into `acc` we have already handed text to the speech queue. */
      let spokenIdx = 0;

      // Attached file rides along as context on its own message, never rendered.
      const payload = next.filter(m => !m.localAction).map((m) =>
        m.fileText
          ? {
              role: m.role,
              content: `${m.content}\n\n--- attached file: ${m.file?.name} ---\n${m.fileText}`,
            }
          : { role: m.role, content: m.content }
      );

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: payload, mode }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}) as any);
          const detail = data?.detail || data?.error || `HTTP ${res.status}`;
          setError(detail);
          pushLog(`Uplink rejected — ${detail}`, 'err');
          setMessages((m) => {
            const copy = m.slice();
            copy[copy.length - 1] = {
              role: 'assistant',
              content: '[ TRANSMISSION FAILURE ]',
              ts: Date.now(),
            };
            return copy;
          });
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (firstAt === null) {
            clearTimeout(timeout);
            firstAt = performance.now();
            setPhase('streaming');
            setMetrics((m) => ({ ...m, ttft: Math.round(firstAt! - t0) }));
            pushLog(`First token @ ${Math.round(firstAt - t0)}ms`, 'ok');
          }
          acc += decoder.decode(value, { stream: true });
          setMessages((m) => {
            const copy = m.slice();
            copy[copy.length - 1] = { role: 'assistant', content: acc, ts: Date.now() };
            return copy;
          });

          // Speak each sentence the moment it completes, so voice runs
          // alongside the text instead of after it.
          if (voiceOnRef.current) {
            const [say, rest] = splitSpeakable(acc.slice(spokenIdx), false);
            if (say) {
              enqueueSpeech(say);
              spokenIdx = acc.length - rest.length;
            }
          }

          // Sample throughput on a fixed cadence — the reader fires far too
          // often to drive a chart directly.
          const now = performance.now();
          if (now - lastSample > 160) {
            lastSample = now;
            const secs = (now - (firstAt ?? now)) / 1000;
            const rate = secs > 0.05 ? approxTokens(acc.length) / secs : 0;
            setTpsSeries((s) => {
              const n = [...s, rate];
              return n.length > 64 ? n.slice(n.length - 64) : n;
            });
          }
        }

        const done = performance.now();
        const secs = (done - (firstAt ?? t0)) / 1000;
        const tps = secs > 0 ? approxTokens(acc.length) / secs : 0;
        setMetrics({
          ttft: firstAt ? Math.round(firstAt - t0) : null,
          tps: Number(tps.toFixed(1)),
          latency: Math.round(done - t0),
          chars: acc.length,
        });
        setLatencyHistory((h) => {
          const n = [...h, Math.round(done - t0)];
          return n.length > MAX_HISTORY ? n.slice(n.length - MAX_HISTORY) : n;
        });
        setTurnCount((c) => c + 1);
        pulseRef.current++;
        pushLog(
          `Response complete — ${acc.length} chars, ${tps.toFixed(1)} tok/s`,
          'ok'
        );

        // Flush whatever trailed the last sentence terminator.
        if (voiceOnRef.current) {
          const [tail] = splitSpeakable(acc.slice(spokenIdx), true);
          if (tail.trim()) enqueueSpeech(tail);
        }
      } catch (e: any) {
        if (abortRef.current !== controller) return;
        if (e?.name === 'AbortError') {
          pushLog('Transmission aborted by operator', 'warn');
          setMessages((m) => {
            const copy = m.slice();
            const last = copy[copy.length - 1];
            copy[copy.length - 1] = {
              role: 'assistant',
              content: (last?.content || '') + '\n\n[ HALTED ]',
              ts: Date.now(),
            };
            return copy;
          });
        } else {
          const detail = e?.message || 'network error';
          setError(detail);
          pushLog(`Link severed — ${detail}`, 'err');
          setMessages((m) => {
            const copy = m.slice();
            copy[copy.length - 1] = {
              role: 'assistant',
              content: '[ LINK SEVERED ]',
              ts: Date.now(),
            };
            return copy;
          });
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setPhase('idle');
        }
        clearTimeout(timeout);
      }
    },
    [attachment, enqueueSpeech, input, messages, micSupported, mode, phase, pushLog, stopSpeech]
  );

  sendRef.current = send;

  const abort = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    recRef.current?.abort();
    recRef.current = null;
    setListening(false);
    setPhase('idle');
    setInput('');
    setLatencyHistory([]);
    setTurnCount(0);
    setLogs([]);
    stopSpeech();
    setMessages([
      {
        role: 'assistant',
        content: 'Session purged. Neural link re-established. State your query.',
        ts: Date.now(),
      },
    ]);
    setError(null);
    setAttachment(null);
    setTpsSeries([]);
    setMetrics({ ttft: null, tps: null, latency: null, chars: 0 });
    pushLog('Context buffer purged', 'warn');
  }, [pushLog, stopSpeech]);

  /* ── speech input ────────────────────────────────────── */

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    recRef.current = null;
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    stopSpeech();
    const rec = new SR();
    rec.lang = 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
      if (recRef.current !== rec) return;
      let interim = '';
      let final = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      if (final.trim()) {
        setInput('');
        setListening(false);
        recRef.current = null;
        pushLog(`Voice captured — "${final.trim().slice(0, 48)}"`, 'ok');
        sendRef.current(final.trim());
      } else {
        setInput(interim);
      }
    };
    rec.onend = () => {
      if (recRef.current !== rec) return;
      recRef.current = null;
      setListening(false);
    };
    rec.onerror = (event: any) => {
      if (recRef.current !== rec) return;
      setError(event.error === 'not-allowed'
        ? 'Allow microphone access in your browser site settings, then try again.'
        : 'Voice input failed (' + event.error + '). Try again or type your message.');
      recRef.current = null;
      setListening(false);
      pushLog('Voice capture error', 'warn');
    };
    recRef.current = rec;
    setListening(true);
    pushLog('Audio intake open — listening', 'info');
    setError(null);
    try { rec.start(); } catch {
      recRef.current = null;
      setListening(false);
      setError('Could not start voice input. Check your microphone and retry.');
    }
  }, [pushLog, stopSpeech]);

  const toggleListening = useCallback(() => {
    if (listening) stopListening();
    else startListening();
  }, [listening, startListening, stopListening]);

  /* ── attachments ─────────────────────────────────────── */

  const attachFile = useCallback(
    async (f: File) => {
      if (f.size > MAX_FILE_BYTES) {
        pushLog(`${f.name} exceeds 128KB intake limit`, 'err');
        setError(`${f.name} is too large (max 128KB).`);
        return;
      }
      try {
        const text = await f.text();
        if (!text.trim() || text.includes('\0') || text.includes('\uFFFD')) {
          setError('Choose a nonempty UTF-8 text or source file up to 128 KB.');
          return;
        }
        setAttachment({ name: f.name, size: f.size, text });
        setError(null);
        pushLog(`Payload staged — ${f.name} (${(f.size / 1024).toFixed(1)}KB)`, 'ok');
      } catch {
        setError('Unable to read this file. Try another text file.');
        pushLog(`Unable to read ${f.name}`, 'err');
      }
    },
    [pushLog]
  );

  const clearAttachment = useCallback(() => setAttachment(null), []);

  /* ── cleanup ─────────────────────────────────────────── */

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      try {
        recRef.current?.stop();
      } catch {
        /* noop */
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      audioCtxRef.current?.close().catch(() => {});
    };
  }, []);

  const value = useMemo<JarvisValue>(
    () => ({
      messages,
      input,
      setInput,
      phase,
      status,
      error,
      mode,
      setMode,
      voiceOn,
      toggleVoice,
      speaking,
      stopSpeech,
      listening,
      micSupported,
      toggleListening,
      attachment,
      attachFile,
      clearAttachment,
      send,
      abort,
      reset,
      logs,
      pushLog,
      metrics,
      tpsSeries,
      latencyHistory,
      turnCount,
      env,
      levelRef,
      spectrumRef,
      pulseRef,
    }),
    [
      abort,
      attachFile,
      attachment,
      clearAttachment,
      env,
      error,
      input,
      latencyHistory,
      listening,
      logs,
      messages,
      metrics,
      micSupported,
      mode,
      phase,
      pushLog,
      reset,
      send,
      setMode,
      speaking,
      status,
      stopSpeech,
      toggleListening,
      toggleVoice,
      tpsSeries,
      turnCount,
      voiceOn,
    ]
  );

  return <JarvisCtx.Provider value={value}>{children}</JarvisCtx.Provider>;
}
