'use client';

import { useEffect, useRef } from 'react';
import { Bug, Cpu, Eraser, GitBranch, Rocket, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Panel } from './HudPrimitives';
import { useJarvis, type Status } from './JarvisProvider';

/* ═══════════════════════════════════════════════════════════
   NEURAL NODE GRAPH
   The pipeline a query actually walks. Nodes illuminate to
   match the live status, so the graph is a state readout
   rather than decoration.
   ═══════════════════════════════════════════════════════════ */

type NodeId = 'intake' | 'asr' | 'parse' | 'ctx' | 'core' | 'plan' | 'synth' | 'tts' | 'out';

const NODES: { id: NodeId; x: number; y: number; label: string }[] = [
  { id: 'intake', x: 22, y: 26, label: 'IN' },
  { id: 'asr', x: 22, y: 74, label: 'ASR' },
  { id: 'parse', x: 62, y: 50, label: 'PRS' },
  { id: 'ctx', x: 100, y: 22, label: 'CTX' },
  { id: 'core', x: 104, y: 62, label: 'CORE' },
  { id: 'plan', x: 142, y: 34, label: 'PLN' },
  { id: 'synth', x: 152, y: 78, label: 'SYN' },
  { id: 'tts', x: 186, y: 104, label: 'TTS' },
  { id: 'out', x: 190, y: 52, label: 'OUT' },
];

const EDGES: [NodeId, NodeId][] = [
  ['intake', 'parse'],
  ['asr', 'parse'],
  ['parse', 'ctx'],
  ['parse', 'core'],
  ['ctx', 'core'],
  ['core', 'plan'],
  ['core', 'synth'],
  ['plan', 'out'],
  ['synth', 'out'],
  ['synth', 'tts'],
];

const ACTIVE_BY_STATUS: Record<Status, NodeId[]> = {
  idle: ['core'],
  listening: ['asr', 'intake', 'parse'],
  thinking: ['intake', 'parse', 'ctx', 'core', 'plan'],
  streaming: ['core', 'plan', 'synth', 'out'],
  speaking: ['synth', 'tts', 'out'],
};

function NodeGraph() {
  const { status } = useJarvis();
  const active = new Set(ACTIVE_BY_STATUS[status] ?? ['core']);

  return (
    <svg viewBox="0 0 212 128" className="h-[132px] w-full" aria-label="Neural pipeline graph">
      <defs>
        <radialGradient id="node-hot">
          <stop offset="0%" stopColor="#51ff79" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#51ff79" stopOpacity="0" />
        </radialGradient>
      </defs>

      {EDGES.map(([a, b]) => {
        const na = NODES.find((n) => n.id === a)!;
        const nb = NODES.find((n) => n.id === b)!;
        const hot = active.has(a) && active.has(b);
        return (
          <line
            key={`${a}-${b}`}
            x1={na.x}
            y1={na.y}
            x2={nb.x}
            y2={nb.y}
            stroke={hot ? '#51ff79' : 'rgba(255,255,255,0.12)'}
            strokeWidth={hot ? 1.1 : 0.7}
            strokeDasharray={hot ? '3 5' : undefined}
            style={hot ? { animation: 'edge-flow 0.7s linear infinite' } : undefined}
            opacity={hot ? 0.85 : 1}
          />
        );
      })}

      {NODES.map((n) => {
        const hot = active.has(n.id);
        const isCore = n.id === 'core';
        const r = isCore ? 9 : 6.5;
        return (
          <g key={n.id}>
            {hot && <circle cx={n.x} cy={n.y} r={r * 2.6} fill="url(#node-hot)" opacity={0.5} />}
            <circle
              cx={n.x}
              cy={n.y}
              r={r}
              fill={hot ? 'rgba(81,255,121,0.16)' : 'rgba(255,255,255,0.03)'}
              stroke={hot ? '#51ff79' : 'rgba(255,255,255,0.16)'}
              strokeWidth={hot ? 1.2 : 0.8}
            />
            <text
              x={n.x}
              y={n.y + 2.4}
              textAnchor="middle"
              fontSize={isCore ? 6 : 5.2}
              fill={hot ? '#51ff79' : 'rgba(255,255,255,0.35)'}
              style={{ fontFamily: 'var(--font-jbmono), monospace', letterSpacing: '0.05em' }}
            >
              {n.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ═══════════════════════════════════════════════════════════
   QUICK COMMANDS
   ═══════════════════════════════════════════════════════════ */

const COMMANDS = [
  { icon: Cpu, label: 'System diagnostic', prompt: '/status' },
  { icon: Bug, label: 'Debug a stack trace', prompt: 'I have a stack trace to debug. Ask me for it, then walk through root-cause analysis step by step.' },
  { icon: GitBranch, label: 'Architect a feature', prompt: 'Help me architect a new feature. Ask the three highest-leverage questions first, then propose a design.' },
  { icon: Rocket, label: 'Optimise this stack', prompt: 'Given a Next.js 16 + Prisma + SQLite stack, what are the highest-impact performance optimisations, ranked by effort-to-payoff?' },
  { icon: Sparkles, label: 'Creative brief', prompt: 'Generate three distinct creative directions for a futuristic product launch, each with a one-line hook.' },
];

function QuickCommands() {
  const { send, phase } = useJarvis();
  const busy = phase !== 'idle';

  return (
    <div className="p-2">
      {COMMANDS.map(({ icon: Icon, label, prompt }) => (
        <button
          key={label}
          onClick={() => send(prompt)}
          disabled={busy}
          className={cn(
            'group flex w-full items-center gap-2.5 rounded-md px-2 py-[7px] text-left transition',
            'hover:bg-arc/[0.07] disabled:cursor-not-allowed disabled:opacity-35'
          )}
        >
          <Icon className="h-3.5 w-3.5 shrink-0 text-white/30 transition group-hover:text-arc" />
          <span className="truncate text-[11.5px] text-white/60 transition group-hover:text-white/90">
            {label}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MEMORY LOG
   ═══════════════════════════════════════════════════════════ */

const LOG_TONE = {
  info: 'text-arc/60',
  ok: 'text-green-400/70',
  warn: 'text-kinetic/75',
  err: 'text-red-400/80',
};

function MemoryLog() {
  const { logs } = useJarvis();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  return (
    <div ref={ref} className="custom-scrollbar h-full overflow-y-auto px-3 py-2">
      {logs.map((l) => (
        <div key={l.id} className="flex gap-2 py-[3px] leading-snug">
          <span className="numeric shrink-0 text-[9px] text-white/20">{l.time}</span>
          <span className={cn('text-[10.5px]', LOG_TONE[l.kind])}>{l.msg}</span>
        </div>
      ))}
      <span className="inline-block h-3 w-[5px] animate-[blink-caret_1.1s_step-end_infinite] bg-arc/50" />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════ */

export default function LeftRail() {
  const { reset, messages } = useJarvis();
  function exportChat() {
    const transcript = messages.map(m => [
      m.role === 'user' ? 'You' : 'Assistant',
      m.file ? '[File: ' + m.file.name + ']' : '',
      m.content
    ].filter(Boolean).join('\n')).join('\n\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([transcript], {type:'text/plain;charset=utf-8'}));
    link.download = 'maris-chat.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <Panel label="Neural Pipeline" bodyClassName="px-1 pt-1">
        <NodeGraph />
      </Panel>

      <Panel
        label="Quick Commands"
        right={
          <button
            onClick={reset}
            title="Purge context buffer"
            className="flex items-center gap-1 rounded border border-white/10 px-1.5 py-0.5 text-white/35 transition hover:border-kinetic/40 hover:text-kinetic"
          >
            <Eraser className="h-2.5 w-2.5" />
            <span className="micro">purge</span>
          </button>
        }
      >
        <QuickCommands />
        <button onClick={exportChat} className="micro mx-3 mb-3 text-arc hover:underline">Export chat</button>
      </Panel>

      <Panel label="Agent Memory" live className="min-h-[140px] flex-1">
        <MemoryLog />
      </Panel>
    </div>
  );
}
