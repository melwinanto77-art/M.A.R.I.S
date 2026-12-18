'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  PanelLeft,
  PanelRight,
  ShieldCheck,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import MissionHub from './MissionHub';
import { cn } from '@/lib/utils';
import { useJarvis } from './JarvisProvider';

const STATUS_STYLE: Record<string, { label: string; dot: string; text: string }> = {
  idle: { label: 'STANDBY', dot: 'bg-green-400', text: 'text-green-400' },
  thinking: { label: 'REASONING', dot: 'bg-kinetic', text: 'text-kinetic' },
  streaming: { label: 'STREAMING', dot: 'bg-arc', text: 'text-arc' },
  speaking: { label: 'VOCALISING', dot: 'bg-[#84ffc1]', text: 'text-[#84ffc1]' },
  listening: { label: 'LISTENING', dot: 'bg-red-400', text: 'text-red-400' },
};

export default function TopBar({
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
}: {
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}) {
  const { status, env, voiceOn, toggleVoice, turnCount } = useJarvis();
  const [clock, setClock] = useState<string | null>(null);

  // Rendered only after mount — a server-rendered clock would hydrate mismatched.
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-GB', { hour12: false }));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const s = STATUS_STYLE[status] ?? STATUS_STYLE.idle;
  const uplinkOk = Boolean(env?.hasKey) && env?.modelAvailable !== false;

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#041008]/70 px-3 backdrop-blur-xl sm:px-4">
      {/* Identity */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={onToggleLeft}
          aria-label={leftOpen ? 'Collapse left rail' : 'Expand left rail'}
          aria-pressed={leftOpen}
          className={cn(
            'hidden h-7 w-7 items-center justify-center rounded-md border transition lg:flex',
            leftOpen
              ? 'border-arc/30 bg-arc/10 text-arc'
              : 'border-white/10 text-white/35 hover:border-white/20 hover:text-white/70'
          )}
        >
          <PanelLeft className="h-3.5 w-3.5" />
        </button>

        <div className="flex min-w-0 items-center gap-2.5">
          <div className="relative h-6 w-6 shrink-0">
            <div className="absolute inset-0 rounded-full border border-arc/40" />
            <div
              className="absolute inset-[3px] rounded-full border border-kinetic/40"
              style={{ animation: 'rotate-slow 9s linear infinite' }}
            />
            <div className="absolute inset-[9px] rounded-full bg-arc shadow-[0_0_10px_rgba(81,255,121,0.9)]" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[12px] font-semibold tracking-[0.22em] text-white/90">
              DOOM&apos;S <span className="text-arc">UNIVERSE</span>
            </div>
            <div className="micro hidden text-white/25 sm:block">Neural Operations Console</div>
          </div>
        </div>
      </div>

      <MissionHub focus={!leftOpen && !rightOpen} toggleFocus={() => {
        const open = !leftOpen && !rightOpen;
        if (open !== leftOpen) onToggleLeft();
        if (open !== rightOpen) onToggleRight();
      }} />
      {/* Live status */}
      <div className="flex items-center gap-2 sm:gap-3">
        <div className="hidden sm:flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1">
          <span className={cn('dot-live h-1.5 w-1.5 animate-pulse rounded-full', s.dot)} />
          <span className={cn('micro', s.text)}>{s.label}</span>
        </div>

        <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 xl:flex">
          <Activity className="h-3 w-3 text-white/30" />
          <span className="numeric text-[10px] text-white/50">{turnCount} turns</span>
        </div>

        {env && (
          <div
            className={cn(
              'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 lg:flex',
              uplinkOk
                ? 'border-green-400/25 bg-green-400/[0.06]'
                : 'border-red-400/30 bg-red-400/[0.06]'
            )}
            title={
              !env.hasKey
                ? 'ZAI_API_KEY is not set'
                : env.modelAvailable === false
                  ? `${env.host} is not serving "${env.model}"`
                  : `Uplink ready — ${env.host}`
            }
          >
            {uplinkOk ? (
              <ShieldCheck className="h-3 w-3 text-green-400" />
            ) : (
              <ShieldAlert className="h-3 w-3 text-red-400" />
            )}
            <span className={cn('micro', uplinkOk ? 'text-green-400/80' : 'text-red-400/80')}>
              {!env.hasKey ? 'NO KEY' : env.modelAvailable === false ? 'NO MODEL' : env.model}
            </span>
          </div>
        )}

        <button
          onClick={toggleVoice}
          aria-pressed={voiceOn}
          title={voiceOn ? 'Voice output on' : 'Voice output muted'}
          className={cn(
            'flex h-7 items-center gap-1.5 rounded-md border px-2 transition',
            voiceOn
              ? 'border-arc/30 bg-arc/10 text-arc'
              : 'border-white/10 text-white/35 hover:border-white/20 hover:text-white/70'
          )}
        >
          {voiceOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>

        <span className="numeric hidden w-[68px] text-right text-[11px] tracking-wider text-white/45 sm:inline">
          {clock ?? '--:--:--'}
        </span>

        <button
          onClick={onToggleRight}
          aria-label={rightOpen ? 'Collapse right rail' : 'Expand right rail'}
          aria-pressed={rightOpen}
          className={cn(
            'hidden h-7 w-7 items-center justify-center rounded-md border transition lg:flex',
            rightOpen
              ? 'border-arc/30 bg-arc/10 text-arc'
              : 'border-white/10 text-white/35 hover:border-white/20 hover:text-white/70'
          )}
        >
          <PanelRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filament under the bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-arc/30 to-transparent" />
    </header>
  );
}
