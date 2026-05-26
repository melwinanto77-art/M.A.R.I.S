'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';

const initialLogs = [
  { time: '08:00:01', msg: 'System boot sequence initiated', type: 'info' as const },
  { time: '08:00:03', msg: 'Neural core online — v4.2.1 loaded', type: 'success' as const },
  { time: '08:00:04', msg: 'Quantum entanglement link established', type: 'info' as const },
  { time: '08:00:06', msg: 'Shield matrix calibrated — 100% coverage', type: 'success' as const },
  { time: '08:00:07', msg: 'Memory allocation: 2.4TB / 4.0TB', type: 'info' as const },
  { time: '08:00:09', msg: 'Voice interface module active', type: 'success' as const },
  { time: '08:01:12', msg: 'External scan: 0 threats detected', type: 'success' as const },
  { time: '08:02:34', msg: 'Network throughput: 847 Gbps', type: 'info' as const },
  { time: '08:03:45', msg: 'Anomaly detected sector 7G — investigating', type: 'warn' as const },
  { time: '08:03:52', msg: 'Anomaly resolved: sensor calibration drift', type: 'success' as const },
  { time: '08:05:00', msg: 'Scheduled diagnostics passed', type: 'success' as const },
  { time: '08:06:22', msg: 'Encryption handshake: AES-512 verified', type: 'info' as const },
];

const additionalLogs = [
  { msg: 'Perimeter scan complete — all clear', type: 'success' as const },
  { msg: 'Core temperature: 0.003K — optimal', type: 'info' as const },
  { msg: 'Backup sync: 99.97% complete', type: 'info' as const },
  { msg: 'Adaptive firewall rule updated', type: 'info' as const },
  { msg: 'Predictive model retrained — accuracy 99.2%', type: 'success' as const },
  { msg: 'Micro-anomaly in cluster 4 — monitoring', type: 'warn' as const },
  { msg: 'Cluster 4 anomaly: false positive confirmed', type: 'success' as const },
  { msg: 'User authentication: biometric verified', type: 'info' as const },
  { msg: 'Data pipeline: 2.1M events/sec processed', type: 'info' as const },
  { msg: 'Holographic display refresh: 240Hz', type: 'info' as const },
];

export default function SystemLog() {
  const ref = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });
  const [logs, setLogs] = useState(initialLogs);
  const logIdxRef = useRef(0);

  useEffect(() => {
    if (!isInView) return;
    const interval = setInterval(() => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-US', { hour12: false });
      const entry = additionalLogs[logIdxRef.current % additionalLogs.length];
      logIdxRef.current++;
      setLogs(prev => {
        const next = [...prev, { time: timeStr, msg: entry.msg, type: entry.type }];
        if (next.length > 30) next.shift();
        return next;
      });
    }, 2500);
    return () => clearInterval(interval);
  }, [isInView]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const colorMap = {
    info: 'text-cyan-400/70',
    success: 'text-green-400/70',
    warn: 'text-amber-400/70',
  };

  return (
    <motion.div
      ref={ref}
      className="glass-panel hud-corners p-5"
      initial={{ opacity: 0, y: 30 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6 }}
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400 shadow-[0_0_6px_rgba(74,222,128,0.6)]" />
          <span className="font-mono text-[10px] tracking-[0.25em] text-cyan-400/70">
            [ SYSTEM LOG ]
          </span>
        </div>
        <span className="font-mono text-[9px] tracking-wider text-white/20">LIVE</span>
      </div>

      <div
        ref={scrollRef}
        className="custom-scrollbar max-h-64 overflow-y-auto rounded bg-black/30 p-3"
      >
        {logs.map((log, idx) => (
          <div key={idx} className="flex gap-3 font-mono text-[11px] leading-6">
            <span className="shrink-0 text-white/20">{log.time}</span>
            <span className={colorMap[log.type]}>{log.msg}</span>
          </div>
        ))}
        <span className="inline-block h-4 w-[6px] animate-[blink-caret_1s_step-end_infinite] bg-cyan-400/60" />
      </div>
    </motion.div>
  );
}
