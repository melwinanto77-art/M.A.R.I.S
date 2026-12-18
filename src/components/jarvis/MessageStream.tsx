'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle, Paperclip } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useJarvis, type Msg } from './JarvisProvider';

/** Split a reply into prose and fenced code so blocks can be styled, not escaped. */
function segments(text: string) {
  const out: { type: 'text' | 'code'; lang?: string; body: string }[] = [];
  const re = /```(\w+)?\n?([\s\S]*?)(?:```|$)/g;
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ type: 'text', body: text.slice(last, m.index) });
    out.push({ type: 'code', lang: m[1], body: m[2] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ type: 'text', body: text.slice(last) });
  return out.length ? out : [{ type: 'text' as const, body: text }];
}

function Bubble({ m, streaming }: { m: Msg; streaming: boolean }) {
  const isUser = m.role === 'user';

  return (
    <div className="anim-rise mb-3.5 last:mb-0">
      <div className="mb-1 flex items-center gap-2">
        <span
          className={cn(
            'micro',
            isUser ? 'text-kinetic/75' : 'text-arc/75'
          )}
        >
          {isUser ? '▸ Operator' : "▸ DOOM'S UNIVERSE"}
        </span>
        {m.file && (
          <span className="flex items-center gap-1 rounded border border-white/10 bg-white/[0.04] px-1.5 py-px">
            <Paperclip className="h-2.5 w-2.5 text-white/40" />
            <span className="numeric text-[9px] text-white/45">{m.file.name}</span>
          </span>
        )}
      </div>

      <div
        className={cn(
          'border-l-2 pl-3 text-[13px] leading-relaxed',
          isUser ? 'border-kinetic/25 text-white/70' : 'border-arc/25 text-white/85'
        )}
      >
        {segments(m.content).map((seg, i) =>
          seg.type === 'code' ? (
            <pre
              key={i}
              className="custom-scrollbar my-2 overflow-x-auto rounded-md border border-white/[0.08] bg-black/50 p-2.5"
            >
              {seg.lang && (
                <div className="micro mb-1.5 text-arc/40">{seg.lang}</div>
              )}
              <code className="numeric whitespace-pre text-[11.5px] leading-relaxed text-arc/85">
                {seg.body}
              </code>
            </pre>
          ) : (
            <span key={i} className="whitespace-pre-wrap">
              {seg.body}
            </span>
          )
        )}
        {m.link && <a href={m.link} target="_blank" rel="noopener noreferrer" className="block mt-1 text-arc underline">
          Open {new URL(m.link).hostname} ?
        </a>}
        {streaming && (
          <span className="ml-0.5 inline-block h-3.5 w-[7px] translate-y-[2px] animate-[blink-caret_1s_step-end_infinite] bg-arc/90 align-baseline shadow-[0_0_8px_rgba(81,255,121,0.9)]" />
        )}
      </div>
    </div>
  );
}

export default function MessageStream() {
  const { messages, phase, error } = useJarvis();
  const scrollRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);

  // Follow the stream, but stop fighting the user if they scroll up to re-read.
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };

  useEffect(() => {
    if (!pinnedRef.current) return;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, phase]);

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="custom-scrollbar h-full overflow-y-auto px-4 py-3.5"
    >
      {messages.map((m, i) => (
        <Bubble
          key={i}
          m={m}
          streaming={i === messages.length - 1 && m.role === 'assistant' && phase !== 'idle'}
        />
      ))}

      {phase === 'thinking' && (
        <div className="flex items-center gap-2 pl-3">
          <span className="micro text-kinetic/70">reasoning</span>
          <span className="flex gap-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-1 w-1 animate-pulse rounded-full bg-kinetic/80"
                style={{ animationDelay: `${i * 160}ms` }}
              />
            ))}
          </span>
        </div>
      )}

      {error && (
        <div className="mt-2 flex items-start gap-2 rounded-md border border-red-500/25 bg-red-500/[0.07] px-2.5 py-2">
          <AlertTriangle className="mt-px h-3 w-3 shrink-0 text-red-400" />
          <span className="numeric text-[10.5px] leading-relaxed text-red-300/90">{error}</span>
        </div>
      )}
    </div>
  );
}
