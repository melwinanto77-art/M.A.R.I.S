'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  AreaChart, Area, BarChart, Bar, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, Tooltip,
  ResponsiveContainer,
} from 'recharts';

const systemData = [
  { time: '00:00', cpu: 45, mem: 52, net: 30 },
  { time: '04:00', cpu: 38, mem: 48, net: 25 },
  { time: '08:00', cpu: 72, mem: 61, net: 55 },
  { time: '12:00', cpu: 85, mem: 68, net: 78 },
  { time: '16:00', cpu: 79, mem: 72, net: 82 },
  { time: '20:00', cpu: 65, mem: 58, net: 60 },
  { time: '24:00', cpu: 52, mem: 50, net: 40 },
];

const networkData = [
  { name: 'MON', inbound: 420, outbound: 340 },
  { name: 'TUE', inbound: 380, outbound: 310 },
  { name: 'WED', inbound: 510, outbound: 420 },
  { name: 'THU', inbound: 470, outbound: 390 },
  { name: 'FRI', inbound: 590, outbound: 480 },
  { name: 'SAT', inbound: 320, outbound: 260 },
  { name: 'SUN', inbound: 280, outbound: 220 },
];

const threatData = [
  { subject: 'Firewall', value: 95 },
  { subject: 'Encryption', value: 88 },
  { subject: 'Auth', value: 92 },
  { subject: 'Monitor', value: 78 },
  { subject: 'Response', value: 85 },
  { subject: 'Backup', value: 90 },
];

function GlassPanel({
  title,
  children,
  delay = 0,
}: {
  title: string;
  children: React.ReactNode;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });

  return (
    <motion.div
      ref={ref}
      className="glass-panel hud-corners p-5"
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay }}
    >
      <div className="mb-4 flex items-center gap-2">
        <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,212,255,0.6)]" />
        <span className="font-mono text-[10px] tracking-[0.25em] text-cyan-400/70">
          [ {title} ]
        </span>
      </div>
      {children}
    </motion.div>
  );
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; name: string; color: string }>; label?: string }) {
  if (!active || !payload) return null;
  return (
    <div className="rounded border border-cyan-500/20 bg-[#0a0a0f]/90 px-3 py-2 backdrop-blur-sm">
      <p className="mb-1 font-mono text-[10px] text-white/40">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="font-mono text-xs" style={{ color: p.color }}>
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  );
}

export default function DataVisualizationPanels() {
  return (
    <section className="relative px-6 py-24">
      <div className="mx-auto max-w-6xl">
        {/* Section header */}
        <div className="mb-16 text-center">
          <span className="hud-bracket font-mono text-xs text-cyan-400/60">
            ANALYTICS
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-[0.15em] text-white/90 md:text-3xl">
            Real-Time Intelligence
          </h2>
          <div className="mt-4 mx-auto h-[1px] w-32 bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent" />
        </div>

        {/* Panels grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {/* System Metrics */}
          <GlassPanel title="SYSTEM METRICS" delay={0}>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={systemData}>
                <defs>
                  <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00d4ff" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#00d4ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 9, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} domain={[0, 100]} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="cpu" stroke="#00d4ff" strokeWidth={2} fill="url(#cpuGrad)" name="CPU" />
              </AreaChart>
            </ResponsiveContainer>
          </GlassPanel>

          {/* Network Traffic */}
          <GlassPanel title="NETWORK TRAFFIC" delay={0.15}>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={networkData}>
                <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: 'rgba(255,255,255,0.3)' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="inbound" fill="#00d4ff" radius={[2, 2, 0, 0]} name="Inbound" opacity={0.8} />
                <Bar dataKey="outbound" fill="#00b4ff" radius={[2, 2, 0, 0]} name="Outbound" opacity={0.5} />
              </BarChart>
            </ResponsiveContainer>
          </GlassPanel>

          {/* Threat Analysis */}
          <GlassPanel title="THREAT ANALYSIS" delay={0.3}>
            <ResponsiveContainer width="100%" height={200}>
              <RadarChart data={threatData}>
                <PolarGrid stroke="rgba(255,255,255,0.08)" />
                <PolarAngleAxis dataKey="subject" tick={{ fontSize: 8, fill: 'rgba(255,255,255,0.4)' }} />
                <PolarRadiusAxis tick={false} axisLine={false} domain={[0, 100]} />
                <Radar dataKey="value" stroke="#00d4ff" fill="#00d4ff" fillOpacity={0.15} strokeWidth={2} />
              </RadarChart>
            </ResponsiveContainer>
          </GlassPanel>
        </div>
      </div>
    </section>
  );
}
