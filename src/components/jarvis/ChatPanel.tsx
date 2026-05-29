'use client';

import { useEffect, useRef, useState } from 'react';
import { Send, Loader2 } from 'lucide-react';

type Msg = { role: 'user' | 'assistant'; content: string };

export default function ChatPanel() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      content: 'M.A.R.I.S online. Neural link established. State your query.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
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
                M.A.R.I.S CHANNEL
              </span>
            </div>
            <span className="font-mono text-[9px] tracking-wider text-white/30">
              {loading ? 'PROCESSING...' : 'IDLE'}
            </span>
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
                    {m.role === 'user' ? '> USER:' : '> M.A.R.I.S:'}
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
              placeholder="Transmit query..."
              className="flex-1 bg-transparent font-mono text-sm text-white/90 placeholder:text-white/20 focus:outline-none disabled:opacity-50"
            />
            <button
              onClick={send}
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
