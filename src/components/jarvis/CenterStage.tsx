'use client';

import { useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import MessageStream from './MessageStream';
import NeuralCore from './NeuralCore';
import { useJarvis } from './JarvisProvider';

const STATUS_COPY: Record<string, { word: string; sub: string; tone: string }> = {
  idle: { word: 'STANDBY', sub: 'awaiting directive', tone: 'text-white/80' },
  thinking: { word: 'REASONING', sub: 'composing response', tone: 'text-kinetic' },
  streaming: { word: 'STREAMING', sub: 'tokens inbound', tone: 'text-arc' },
  speaking: { word: 'VOCALISING', sub: 'audio synthesis active', tone: 'text-[#a06bff]' },
  listening: { word: 'LISTENING', sub: 'audio intake open', tone: 'text-red-400' },
};

export default function CenterStage() {
  const { status, metrics, mode, env } = useJarvis();
  const [expanded, setExpanded] = useState(false);
  const copy = STATUS_COPY[status] ?? STATUS_COPY.idle;

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-[14px]">
      {/* Holographic core fills the stage and stays visible behind the transcript. */}
      <NeuralCore />

      {/* Readouts floating over the core */}
      <div className="pointer-events-none relative z-10 flex shrink-0 flex-col items-center pt-6">
        <div className={cn('text-[26px] font-light leading-none tracking-[0.42em] glow-arc sm:text-[32px]', copy.tone)}>
          {copy.word}
        </div>
        <div className="micro mt-3 text-white/30">{copy.sub}</div>

        <div className="mt-5 flex items-center gap-5">
          <div className="text-center">
            <div className="micro text-white/25">mode</div>
            <div className="numeric mt-1 text-[11px] text-arc/80">{mode}</div>
          </div>
          <div className="h-6 w-px bg-white/10" />
          <div className="text-center">
            <div className="micro text-white/25">model</div>
            <div className="numeric mt-1 text-[11px] text-white/60">{env?.model ?? '—'}</div>
          </div>
          <div className="h-6 w-px bg-white/10" />
          <div className="text-center">
            <div className="micro text-white/25">ttft</div>
            <div className="numeric mt-1 text-[11px] text-kinetic/80">
              {metrics.ttft ? `${metrics.ttft}ms` : '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1" />

      {/* Transcript dock — glass over the glow */}
      <div
        className={cn(
          'glass hud-corners relative z-10 mx-2 mb-2 flex min-h-0 flex-col overflow-hidden transition-[height] duration-500 ease-out',
          expanded ? 'h-[calc(100%-1rem)]' : 'h-[38%]'
        )}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="dot-live h-1 w-1 animate-pulse rounded-full bg-arc text-arc" />
            <span className="micro text-arc/70">Dialogue Channel</span>
          </div>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse transcript' : 'Expand transcript'}
            aria-pressed={expanded}
            className="rounded p-1 text-white/30 transition hover:bg-white/[0.06] hover:text-arc"
          >
            {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          </button>
        </header>

        <div className="min-h-0 flex-1">
          <MessageStream />
        </div>
      </div>
    </div>
  );
}
