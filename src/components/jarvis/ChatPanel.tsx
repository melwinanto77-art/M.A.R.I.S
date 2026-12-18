'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, Loader2, Volume2, VolumeX, Mic, MicOff } from 'lucide-react';

type Msg = { role: 'user' | 'assistant'; content: string };

// Strip markdown/code noise so spoken output stays clean.
function forSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>~]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function ChatPanel() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      content: "DOOM'S UNIVERSE online. Neural link established. State your query.",
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micSupported, setMicSupported] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<any>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  // Restore voice preference.
  useEffect(() => {
    setVoiceOn(localStorage.getItem('maris.voice') === '1');
    setMicSupported(
      'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
    );
  }, []);

  const stopListening = () => {
    recRef.current?.stop();
    recRef.current = null;
    setListening(false);
  };

  // Voice input via Web Speech API: transcribe into the input box,
  // auto-send when a final result lands.
  const startListening = () => {
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    stopSpeech();
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e: any) => {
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
        send(final.trim());
      } else {
        setInput(interim);
      }
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
    };
    rec.onerror = () => {
      recRef.current = null;
      setListening(false);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const toggleListening = () => (listening ? stopListening() : startListening());

  const stopSpeech = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  // Browser Web Speech fallback — picks the most "synthetic"/English voice available.
  const speakBrowser = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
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
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  };

  // Speak via GLM-TTS; fall back to browser speech if the account lacks TTS access.
  const speak = async (raw: string) => {
    const text = forSpeech(raw);
    if (!text) return;
    stopSpeech();
    setSpeaking(true);
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('audio')) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          setSpeaking(false);
          URL.revokeObjectURL(url);
        };
        audio.onerror = () => {
          setSpeaking(false);
          URL.revokeObjectURL(url);
          speakBrowser(text);
        };
        await audio.play();
        return;
      }
      // GLM TTS unavailable (e.g. code 1211) -> browser voice.
      speakBrowser(text);
    } catch {
      speakBrowser(text);
    }
  };

  const toggleVoice = () => {
    setVoiceOn((prev) => {
      const next = !prev;
      localStorage.setItem('maris.voice', next ? '1' : '0');
      if (!next) stopSpeech();
      return next;
    });
  };

  const send = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    setError(null);
    const next: Msg[] = [...messages, { role: 'user', content: text }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next }),
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        setError(data?.detail || data?.error || `HTTP ${res.status}`);
        setMessages((m) => {
          const copy = m.slice();
          copy[copy.length - 1] = { role: 'assistant', content: '[ TRANSMISSION FAILURE ]' };
          return copy;
        });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMessages((m) => {
          const copy = m.slice();
          copy[copy.length - 1] = { role: 'assistant', content: acc };
          return copy;
        });
      }
      if (voiceOn && acc.trim()) speak(acc);
    } catch (e: any) {
      setError(e?.message || 'network error');
      setMessages((m) => {
        const copy = m.slice();
        copy[copy.length - 1] = { role: 'assistant', content: '[ LINK SEVERED ]' };
        return copy;
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="relative px-6 py-16">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 text-center">
          <span className="hud-bracket font-mono text-xs text-cyan-400/60">DIALOGUE</span>
          <h2 className="mt-3 text-2xl font-bold tracking-[0.15em] text-white/90 md:text-3xl">
            Neural Interface
          </h2>
          <div className="mt-4 mx-auto h-[1px] w-32 bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent" />
        </div>

        <div className="relative rounded-md border border-cyan-500/20 bg-[#0a0a0f]/70 backdrop-blur-sm">
          <div className="flex items-center justify-between border-b border-cyan-500/10 px-4 py-2">
            <div className="flex items-center gap-2">
              <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,212,255,0.8)]" />
              <span className="font-mono text-[10px] tracking-[0.3em] text-cyan-400/70">
                DOOM'S UNIVERSE CHANNEL
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={toggleVoice}
                title={voiceOn ? 'Voice output ON — click to mute' : 'Voice output OFF — click to enable'}
                className={
                  'flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[9px] tracking-[0.2em] transition ' +
                  (voiceOn
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                    : 'border-white/15 text-white/40 hover:text-white/70')
                }
              >
                {voiceOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                {speaking ? 'SPEAKING' : voiceOn ? 'VOICE' : 'MUTED'}
              </button>
              <span className="font-mono text-[9px] tracking-wider text-white/30">
                {loading ? 'PROCESSING...' : 'IDLE'}
              </span>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="max-h-[420px] min-h-[320px] overflow-y-auto px-4 py-4 font-mono text-sm"
          >
            {messages.map((m, i) => {
              const isLast = i === messages.length - 1;
              const isStreaming = loading && isLast && m.role === 'assistant';
              return (
                <div key={i} className="mb-3 leading-relaxed">
                  <span
                    className={
                      m.role === 'user'
                        ? 'mr-2 text-amber-400/80'
                        : 'mr-2 text-cyan-400/80'
                    }
                  >
                    {m.role === 'user' ? '> USER:' : "> DOOM'S UNIVERSE:"}
                  </span>
                  <span className="whitespace-pre-wrap text-white/80">
                    {m.content}
                    {isStreaming && (
                      <span className="ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 animate-pulse bg-cyan-400/80 align-baseline shadow-[0_0_6px_rgba(0,212,255,0.8)]" />
                    )}
                  </span>
                </div>
              );
            })}
            {error && (
              <div className="mt-2 text-xs text-red-400/80">
                <span className="mr-2">[ ERR ]</span>
                {error}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-t border-cyan-500/10 px-3 py-2">
            <span className="font-mono text-xs text-cyan-400/60">&gt;</span>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              disabled={loading}
              placeholder={listening ? 'Listening...' : 'Transmit query...'}
              className="flex-1 bg-transparent font-mono text-sm text-white/90 placeholder:text-white/20 focus:outline-none disabled:opacity-50"
            />
            {micSupported && (
              <button
                onClick={toggleListening}
                disabled={loading}
                title={listening ? 'Stop listening' : 'Speak your query'}
                className={
                  'flex items-center gap-1.5 rounded border px-3 py-1 font-mono text-[10px] tracking-[0.2em] transition disabled:opacity-40 ' +
                  (listening
                    ? 'animate-pulse border-red-500/50 bg-red-500/10 text-red-300'
                    : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20')
                }
              >
                {listening ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                {listening ? 'REC' : 'MIC'}
              </button>
            )}
            <button
              onClick={() => send()}
              disabled={loading || !input.trim()}
              className="flex items-center gap-1.5 rounded border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 font-mono text-[10px] tracking-[0.2em] text-cyan-300 transition hover:bg-cyan-500/20 disabled:opacity-40"
            >
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
              SEND
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
