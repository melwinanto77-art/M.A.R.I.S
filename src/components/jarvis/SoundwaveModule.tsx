'use client';

import { useRef, useEffect, useState } from 'react';
import { motion, useInView } from 'framer-motion';

export default function SoundwaveModule() {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });
  const [bars, setBars] = useState<number[]>(Array.from({ length: 48 }, () => 4));

  useEffect(() => {
    if (!isInView) return;
    const interval = setInterval(() => {
      setBars(prev =>
        prev.map(() => Math.random() * 80 + 8)
      );
    }, 120);
    return () => clearInterval(interval);
  }, [isInView]);

  return (
    <motion.div
      ref={ref}
      className="glass-panel hud-corners p-5"
      initial={{ opacity: 0, x: -30 }}
      animate={isInView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.6 }}
    >
      {/* Header */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,212,255,0.6)]" />
          <span className="font-mono text-[10px] tracking-[0.25em] text-cyan-400/70">
            [ VOICE INTERFACE ]
          </span>
        </div>
        <span className="font-mono text-[9px] tracking-wider text-green-400/60">ACTIVE</span>
      </div>

      {/* Waveform */}
      <div className="flex h-28 items-end justify-center gap-[2px]">
        {bars.map((height, idx) => (
          <div
            key={idx}
            className="w-[3px] rounded-t transition-all duration-100"
            style={{
              height: `${height}%`,
              background: `linear-gradient(to top, rgba(0,212,255,0.1), rgba(0,212,255,${0.3 + (height / 100) * 0.7}))`,
              boxShadow: height > 50 ? '0 0 4px rgba(0,212,255,0.3)' : 'none',
            }}
          />
        ))}
      </div>

      {/* Reflection */}
      <div className="mt-[1px] flex h-8 items-start justify-center gap-[2px] overflow-hidden opacity-20">
        {bars.map((height, idx) => (
          <div
            key={idx}
            className="w-[3px] rounded-t"
            style={{
              height: `${height * 0.3}%`,
              background: 'linear-gradient(to bottom, rgba(0,212,255,0.2), transparent)',
            }}
          />
        ))}
      </div>

      {/* Frequency labels */}
      <div className="mt-3 flex justify-between font-mono text-[8px] text-white/20">
        <span>20Hz</span>
        <span>500Hz</span>
        <span>2kHz</span>
        <span>8kHz</span>
        <span>20kHz</span>
      </div>
    </motion.div>
  );
}
