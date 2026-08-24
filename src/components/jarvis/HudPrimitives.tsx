'use client';

import { cn } from '@/lib/utils';

/* ═══════════════════════════════════════════════════════════
   Shared building blocks so every panel in the console reads
   as one instrument, not a pile of unrelated cards.
   ═══════════════════════════════════════════════════════════ */

export function Panel({
  label,
  accent = 'arc',
  live,
  right,
  className,
  bodyClassName,
  children,
}: {
  label: string;
  accent?: 'arc' | 'kinetic' | 'hyper' | 'neutral';
  live?: boolean;
  right?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  const accentText = {
    arc: 'text-arc/70',
    kinetic: 'text-kinetic/70',
    hyper: 'text-[#a06bff]/70',
    neutral: 'text-white/40',
  }[accent];

  return (
    <section
      className={cn(
        'glass glass-interactive hud-corners flex min-h-0 flex-col overflow-hidden',
        className
      )}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {live && (
            <span
              className="dot-live h-1 w-1 shrink-0 animate-pulse rounded-full text-emerald-400"
              style={{ background: 'currentColor' }}
            />
          )}
          <span className={cn('micro truncate', accentText)}>{label}</span>
        </div>
        {right}
      </header>
      <div className={cn('min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  );
}

/* ── metric readout ─────────────────────────────────────── */

export function Stat({
  label,
  value,
  unit,
  tone = 'arc',
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  tone?: 'arc' | 'kinetic' | 'ok' | 'neutral';
  className?: string;
}) {
  const toneClass = {
    arc: 'text-arc',
    kinetic: 'text-kinetic',
    ok: 'text-emerald-400',
    neutral: 'text-white/85',
  }[tone];

  return (
    <div className={cn('min-w-0', className)}>
      <div className="micro mb-1.5 text-white/30">{label}</div>
      <div className="flex items-baseline gap-1">
        <span className={cn('numeric truncate text-[17px] font-medium leading-none', toneClass)}>
          {value}
        </span>
        {unit && <span className="numeric shrink-0 text-[9px] text-white/30">{unit}</span>}
      </div>
    </div>
  );
}

/* ── horizontal load meter ──────────────────────────────── */

export function Meter({
  label,
  pct,
  tone = 'arc',
  caption,
}: {
  label: string;
  pct: number;
  tone?: 'arc' | 'kinetic' | 'hyper' | 'ok';
  caption?: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  const bar = {
    arc: 'from-arc/25 to-arc',
    kinetic: 'from-kinetic/25 to-kinetic',
    hyper: 'from-[#7928CA]/25 to-[#a06bff]',
    ok: 'from-emerald-500/25 to-emerald-400',
  }[tone];
  const glow = {
    arc: '0 0 10px rgba(0,240,255,0.55)',
    kinetic: '0 0 10px rgba(255,159,28,0.5)',
    hyper: '0 0 10px rgba(160,107,255,0.5)',
    ok: '0 0 10px rgba(52,211,153,0.5)',
  }[tone];

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="micro text-white/35">{label}</span>
        <span className="numeric text-[10px] text-white/60">
          {caption ?? `${clamped.toFixed(0)}%`}
        </span>
      </div>
      <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ease-out', bar)}
          style={{ width: `${clamped}%`, boxShadow: glow }}
        />
      </div>
    </div>
  );
}

/* ── sparkline ──────────────────────────────────────────── */

export function Sparkline({
  data,
  stroke = '#00F0FF',
  fill = 'rgba(0,240,255,0.14)',
  height = 42,
  className,
}: {
  data: number[];
  stroke?: string;
  fill?: string;
  height?: number;
  className?: string;
}) {
  const W = 100;
  const H = height;

  if (data.length < 2) {
    return (
      <div
        className={cn('flex items-center justify-center', className)}
        style={{ height: H }}
      >
        <span className="micro text-white/20">awaiting signal</span>
      </div>
    );
  }

  const max = Math.max(...data);
  const min = Math.min(...data);
  const span = max - min || 1;
  const step = W / (data.length - 1);

  const pts = data.map((v, i) => {
    const x = i * step;
    // 4px of headroom top and bottom so the stroke never clips.
    const y = H - 4 - ((v - min) / span) * (H - 8);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  const line = `M ${pts.join(' L ')}`;
  const area = `${line} L ${W},${H} L 0,${H} Z`;
  const last = data[data.length - 1];
  const lastY = H - 4 - ((last - min) / span) * (H - 8);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={cn('w-full', className)}
      style={{ height: H }}
      aria-hidden
    >
      <path d={area} fill={fill} />
      <path
        d={line}
        fill="none"
        stroke={stroke}
        strokeWidth={1.2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={W} cy={lastY} r={1.8} fill={stroke}>
        <animate attributeName="opacity" values="1;0.25;1" dur="1.6s" repeatCount="indefinite" />
      </circle>
    </svg>
  );
}

/* ── key/value row ──────────────────────────────────────── */

export function KV({
  k,
  v,
  tone = 'neutral',
}: {
  k: string;
  v: React.ReactNode;
  tone?: 'neutral' | 'ok' | 'warn' | 'err';
}) {
  const toneClass = {
    neutral: 'text-white/70',
    ok: 'text-emerald-400',
    warn: 'text-kinetic',
    err: 'text-red-400',
  }[tone];

  return (
    <div className="flex items-baseline justify-between gap-3 py-[5px]">
      <span className="micro shrink-0 text-white/30">{k}</span>
      <span className={cn('numeric truncate text-[10px]', toneClass)} title={String(v)}>
        {v}
      </span>
    </div>
  );
}
