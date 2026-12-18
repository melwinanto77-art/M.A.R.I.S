'use client';

import { useEffect, useState } from 'react';
import { KV, Meter, Panel, Sparkline, Stat } from './HudPrimitives';
import { useJarvis } from './JarvisProvider';

/** The chat route forwards a 20-message window; context pressure is measured against that. */
const CONTEXT_WINDOW = 20;

function useSessionUptime() {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function useTelemetry() {
  const [stats, setStats] = useState<{cpu:number | null; ram:number; memory:string} | null>(null);
  useEffect(() => {
    let active = true;
    let id: ReturnType<typeof setTimeout>;
    async function poll() {
      if (!document.hidden) {
        try {
          const res = await fetch('/api/telemetry', { cache:'no-store', signal:AbortSignal.timeout(5000) });
          if (!res.ok) throw Error();
          const data = await res.json();
          if (active) setStats(data);
        } catch { if (active) setStats(null); }
      }
      if (active) id = setTimeout(poll, 3000);
    }
    poll();
    return () => { active = false; clearTimeout(id); };
  }, []);
  return stats;
}

export default function RightRail() {
  const { metrics, tpsSeries, latencyHistory, messages, env, mode, turnCount } = useJarvis();
  const uptime = useSessionUptime();
  const stats = useTelemetry();

  const contextChars = messages.reduce((n, m) => n + m.content.length, 0);
  const contextPct = Math.min(100, (messages.length / CONTEXT_WINDOW) * 100);

  const lastLatency = latencyHistory[latencyHistory.length - 1] ?? null;
  const avgLatency = latencyHistory.length
    ? Math.round(latencyHistory.reduce((a, b) => a + b, 0) / latencyHistory.length)
    : null;

  // Uplink quality read off real round-trip times: <800ms is nominal, >4s is degraded.
  const uplinkPct =
    lastLatency === null ? 0 : Math.max(4, Math.min(100, 100 - ((lastLatency - 800) / 3200) * 100));

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto custom-scrollbar pr-px">
      <Panel
        label="Inference Telemetry"
        live
        right={<span className="micro text-white/25">{mode}</span>}
      >
        <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 px-3.5 py-3">
          <Stat label="First token" value={metrics.ttft ?? '—'} unit={metrics.ttft ? 'ms' : ''} />
          <Stat label="Throughput" value={metrics.tps ?? '—'} unit={metrics.tps ? 'tok/s' : ''} tone="kinetic" />
          <Stat label="Round trip" value={metrics.latency ?? '—'} unit={metrics.latency ? 'ms' : ''} />
          <Stat label="Payload" value={metrics.chars || '—'} unit={metrics.chars ? 'chars' : ''} tone="neutral" />
        </div>
        <div className="px-2 pb-2">
          <div className="micro mb-1 px-1.5 text-white/25">token velocity · live</div>
          <Sparkline data={tpsSeries} height={46} />
        </div>
      </Panel>

      <Panel
        label="Round-Trip History"
        right={
          <span className="numeric text-[9px] text-white/30">
            {avgLatency !== null ? `avg ${avgLatency}ms` : 'no samples'}
          </span>
        }
      >
        <div className="px-2 py-2">
          <Sparkline
            data={latencyHistory}
            height={44}
            stroke="#c3ff47"
            fill="rgba(195,255,71,0.12)"
          />
          <div className="mt-1 flex justify-between px-1.5">
            <span className="micro text-white/25">{latencyHistory.length} turns</span>
            <span className="micro text-white/25">
              {lastLatency !== null ? `last ${lastLatency}ms` : '—'}
            </span>
          </div>
        </div>
      </Panel>

      <Panel label="System Health">
        <div className="space-y-3 px-3.5 py-3">
          <Meter label="CPU usage" pct={stats?.cpu ?? 0} caption={stats?.cpu == null ? '?' : stats.cpu + '%'} />
          <Meter label="RAM usage" pct={stats?.ram ?? 0} caption={stats?.memory ?? '?'} tone="kinetic" />
          <Meter
            label="Context window"
            pct={contextPct}
            tone={contextPct > 80 ? 'kinetic' : 'hyper'}
            caption={`${messages.length}/${CONTEXT_WINDOW} msg`}
          />
          <Meter
            label="Uplink quality"
            pct={uplinkPct}
            tone={uplinkPct < 40 ? 'kinetic' : 'ok'}
            caption={lastLatency === null ? 'untested' : `${uplinkPct.toFixed(0)}%`}
          />
        </div>
      </Panel>

      <Panel label="Environment" accent="hyper">
        <div className="divide-y divide-white/[0.05] px-3.5 py-1">
          <KV k="Uplink" v={env ? (env.hasKey ? 'authorised' : 'no api key') : 'probing…'} tone={env ? (env.hasKey ? 'ok' : 'err') : 'neutral'} />
          <KV
            k="Model"
            v={env ? `${env.model}${env.modelAvailable === false ? ' · absent' : ''}` : '—'}
            tone={
              env?.modelAvailable === false ? 'err' : env?.modelAvailable ? 'ok' : 'neutral'
            }
          />
          <KV k="Host" v={env?.host ?? '—'} />
          <KV k="Voice" v={env ? `${env.ttsModel} · ${env.ttsVoice}` : '—'} />
          <KV k="Runtime" v={env?.runtime ?? '—'} />
          <KV k="Build" v={env?.env ?? '—'} tone={env?.env === 'production' ? 'ok' : 'warn'} />
          <KV k="Session" v={uptime} />
          <KV k="Context chars" v={contextChars.toLocaleString()} />
          <KV k="Turns" v={turnCount} />
        </div>
      </Panel>
    </div>
  );
}
