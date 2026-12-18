'use client';

import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Mic, MicOff, Paperclip, Square, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SPECTRUM_BINS, useJarvis, type Mode } from './JarvisProvider';

const MODES: { id: Mode; hint: string }[] = [
  { id: 'TACTICAL', hint: 'Precision. Shortest correct answer. (temp 0.2)' },
  { id: 'STANDARD', hint: 'Balanced reasoning and explanation. (temp 0.7)' },
  { id: 'CREATIVE', hint: 'Divergent exploration and alternatives. (temp 1.0)' },
];

/* ── live spectrum bars ─────────────────────────────────── */

function Spectrum() {
  const { spectrumRef, status } = useJarvis();
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);

  // Written straight to the DOM each frame — routing 28 bars through React
  // state at 60fps would re-render the whole dock 60 times a second.
  useEffect(() => {
    let raf = 0;
    let running = true;
    const loop = () => {
      if (!running) return;
      const spec = spectrumRef.current;
      for (let i = 0; i < barsRef.current.length; i++) {
        const el = barsRef.current[i];
        if (!el) continue;
        const v = Math.max(0.06, Math.min(1, spec[i] ?? 0));
        el.style.transform = `scaleY(${v.toFixed(3)})`;
        el.style.opacity = String(0.3 + v * 0.7);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
    };
  }, [spectrumRef]);

  const hot = status === 'speaking' || status === 'listening';

  return (
    <div
      className="flex h-8 shrink-0 items-center gap-[2px]"
      aria-hidden
      title="Live audio spectrum"
    >
      {Array.from({ length: SPECTRUM_BINS }).map((_, i) => (
        <span
          key={i}
          ref={(el) => {
            barsRef.current[i] = el;
          }}
          className={cn(
            'h-6 w-[2px] origin-center rounded-full transition-colors duration-500',
            hot ? 'bg-kinetic' : 'bg-arc'
          )}
          style={{ transform: 'scaleY(0.08)' }}
        />
      ))}
    </div>
  );
}

/* ── dock ───────────────────────────────────────────────── */

export default function CommandDock() {
  const {
    input,
    setInput,
    send,
    abort,
    phase,
    mode,
    setMode,
    listening,
    micSupported,
    toggleListening,
    attachment,
    attachFile,
    clearAttachment,
  } = useJarvis();

  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const dragDepth = useRef(0);

  const busy = phase !== 'idle';

  // Grow with the query, up to five lines.
  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 116)}px`;
  }, [input]);

  // Window-wide drop target: dragging a file anywhere arms the intake.
  useEffect(() => {
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      dragDepth.current++;
      setDragging(true);
    };
    const onLeave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    };
    const onOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    const onDrop = (e: DragEvent) => {
      dragDepth.current = 0;
      setDragging(false);
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      e.preventDefault();
      attachFile(f);
    };

    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [attachFile]);

  // ⌘/Ctrl+K focuses the dock from anywhere in the console.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        taRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-void/70 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-arc/50 bg-arc/[0.06] px-14 py-10">
            <Upload className="h-7 w-7 text-arc" />
            <span className="micro-sm text-arc/90">Release to ingest payload</span>
            <span className="micro text-white/35">text formats · 128 KB max</span>
          </div>
        </div>
      )}

      <div className="relative z-30 shrink-0 px-3 pb-3 sm:px-4 sm:pb-4">
        <div
          className={cn(
            'glass hud-corners relative overflow-hidden transition-colors',
            dragging && 'border-arc/50'
          )}
        >
          {/* attachment chip */}
          {attachment && (
            <div className="flex items-center gap-2 border-b border-white/[0.06] px-3.5 py-1.5">
              <Paperclip className="h-3 w-3 shrink-0 text-arc/70" />
              <span className="numeric truncate text-[10.5px] text-white/70">
                {attachment.name}
              </span>
              <span className="numeric shrink-0 text-[9px] text-white/30">
                {(attachment.size / 1024).toFixed(1)} KB
              </span>
              <button
                onClick={clearAttachment}
                aria-label="Remove attachment"
                className="ml-auto rounded p-0.5 text-white/35 transition hover:bg-white/10 hover:text-white/80"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          <div className="flex items-end gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-3.5">
            <Spectrum />

            <div className="flex min-w-0 flex-1 items-end gap-2">
              <span className="numeric shrink-0 pb-[7px] text-[13px] text-arc/60">&gt;</span>
              <textarea
                ref={taRef}
                id="query-dock"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                disabled={busy}
                placeholder={
                  listening ? 'Listening…' : busy ? 'Transmitting…' : 'Ask AI or type /commands'
                }
                className="custom-scrollbar max-h-[116px] min-h-[34px] flex-1 resize-none bg-transparent py-[7px] text-[13.5px] leading-relaxed text-white/90 placeholder:text-white/25 focus:outline-none disabled:opacity-50"
              />
            </div>

            <div className="flex shrink-0 items-center gap-1.5 pb-[3px]">
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) attachFile(f);
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                title="Attach a text payload"
                aria-label="Attach file"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-white/10 text-white/35 transition hover:border-arc/30 hover:text-arc"
              >
                <Paperclip className="h-3.5 w-3.5" />
              </button>

              {micSupported && (
                <button
                  onClick={toggleListening}
                  disabled={busy}
                  title={listening ? 'Stop listening' : 'Speak your query'}
                  aria-pressed={listening}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-md border transition disabled:opacity-35',
                    listening
                      ? 'animate-pulse border-red-500/50 bg-red-500/10 text-red-300'
                      : 'border-white/10 text-white/35 hover:border-arc/30 hover:text-arc'
                  )}
                >
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                </button>
              )}

              {busy ? (
                <button
                  onClick={abort}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-red-500/35 bg-red-500/10 px-3 text-red-300 transition hover:bg-red-500/20"
                >
                  <Square className="h-3 w-3 fill-current" />
                  <span className="micro">halt</span>
                </button>
              ) : (
                <button
                  onClick={() => send()}
                  disabled={!input.trim() && !attachment}
                  className="flex h-8 items-center gap-1.5 rounded-md border border-arc/60 bg-arc px-3 text-void transition hover:bg-kinetic disabled:bg-arc/10 disabled:text-arc disabled:opacity-60"
                  style={{ boxShadow: input.trim() ? '0 0 18px -4px rgba(81,255,121,0.5)' : undefined }}
                >
                  <span className="micro">send</span>
                  <CornerDownLeft className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* mode switcher */}
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-3.5 py-1.5">
            <div className="flex items-center gap-1">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMode(m.id)}
                  title={m.hint}
                  aria-pressed={mode === m.id}
                  className={cn(
                    'micro rounded px-2 py-1 transition',
                    mode === m.id
                      ? 'bg-arc/12 text-arc'
                      : 'text-white/25 hover:bg-white/[0.05] hover:text-white/55'
                  )}
                >
                  {m.id}
                </button>
              ))}
            </div>
            <span className="micro hidden text-white/20 sm:block">
              enter to send · shift+enter newline · drop a file to attach
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
