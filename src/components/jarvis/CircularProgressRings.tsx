'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';

interface RingData {
  label: string;
  value: number;
  color: string;
  glowColor: string;
}

const rings: RingData[] = [
  { label: 'CPU', value: 87, color: '#00d4ff', glowColor: 'rgba(0,212,255,0.4)' },
  { label: 'MEMORY', value: 64, color: '#00f0ff', glowColor: 'rgba(0,240,255,0.4)' },
  { label: 'NETWORK', value: 92, color: '#00b4ff', glowColor: 'rgba(0,180,255,0.4)' },
  { label: 'SHIELD', value: 100, color: '#c9a84c', glowColor: 'rgba(201,168,76,0.4)' },
];

function ProgressRing({ data, index }: { data: RingData; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-100px' });
  const [animatedValue, setAnimatedValue] = useState(0);

  useEffect(() => {
    if (!isInView) return;
    let start = 0;
    const duration = 1500;
    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      start = eased * data.value;
      setAnimatedValue(Math.round(start));
      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    };

    requestAnimationFrame(animate);
  }, [isInView, data.value]);

  const r3 = (n: number) => Math.round(n * 1000) / 1000;
  const radius = 70;
  const circumference = r3(2 * Math.PI * radius);
  const strokeDashoffset = r3(circumference - (animatedValue / 100) * circumference);

  return (
    <motion.div
      ref={ref}
      className="flex flex-col items-center"
      initial={{ opacity: 0, y: 40 }}
      animate={isInView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay: index * 0.15 }}
    >
      <div className="relative">
        <svg width="180" height="180" viewBox="0 0 180 180">
          {/* Glow filter */}
          <defs>
            <filter id={`glow-${data.label}`}>
              <feGaussianBlur stdDeviation="3" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Background track */}
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.05)"
            strokeWidth="6"
          />

          {/* Progress arc */}
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke={data.color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            transform="rotate(-90 90 90)"
            filter={`url(#glow-${data.label})`}
            style={{ transition: 'stroke-dashoffset 0.1s ease-out' }}
          />

          {/* Tick marks */}
          {Array.from({ length: 24 }).map((_, i) => {
            const angle = (i * 360) / 24;
            const rad = (angle * Math.PI) / 180;
            const innerR = 58;
            const outerR = 62;
            return (
              <line
                key={i}
                x1={r3(90 + innerR * Math.cos(rad))}
                y1={r3(90 + innerR * Math.sin(rad))}
                x2={r3(90 + outerR * Math.cos(rad))}
                y2={r3(90 + outerR * Math.sin(rad))}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
            );
          })}
        </svg>

        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-bold tabular-nums" style={{ color: data.color }}>
            {animatedValue}%
          </span>
        </div>
      </div>

      <span className="mt-3 font-mono text-[11px] tracking-[0.25em] text-white/40">
        {data.label}
      </span>
    </motion.div>
  );
}

export default function CircularProgressRings() {
  return (
    <section className="relative px-6 py-24">
      <div className="mx-auto max-w-5xl">
        {/* Section header */}
        <div className="mb-16 text-center">
          <span className="hud-bracket font-mono text-xs text-cyan-400/60">
            DIAGNOSTICS
          </span>
          <h2 className="mt-3 text-2xl font-bold tracking-[0.15em] text-white/90 md:text-3xl">
            System Performance
          </h2>
          <div className="mt-4 mx-auto h-[1px] w-32 bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent" />
        </div>

        {/* Rings grid */}
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4 md:gap-12">
          {rings.map((ring, idx) => (
            <ProgressRing key={ring.label} data={ring} index={idx} />
          ))}
        </div>
      </div>
    </section>
  );
}
