'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';

export default function GeometricCharts() {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-50px' });

  return (
    <motion.div
      ref={ref}
      className="glass-panel hud-corners p-5"
      initial={{ opacity: 0, x: 30 }}
      animate={isInView ? { opacity: 1, x: 0 } : {}}
      transition={{ duration: 0.6 }}
    >
      {/* Header */}
      <div className="mb-4 flex items-center gap-2">
        <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,212,255,0.6)]" />
        <span className="font-mono text-[10px] tracking-[0.25em] text-cyan-400/70">
          [ TARGETING ANALYSIS ]
        </span>
      </div>

      {/* Hexagonal Geometric Pattern */}
      <div className="flex items-center justify-center">
        <svg width="320" height="220" viewBox="0 0 320 220" className="overflow-visible">
          <defs>
            <filter id="hexGlow">
              <feGaussianBlur stdDeviation="2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Background hex grid */}
          {Array.from({ length: 7 }).map((_, row) =>
            Array.from({ length: 9 }).map((_, col) => {
              const x = col * 38 + (row % 2) * 19 + 15;
              const y = row * 33 + 15;
              if (x > 310 || y > 210) return null;
              return (
                <polygon
                  key={`${row}-${col}`}
                  points={hexPoints(x, y, 16)}
                  fill="none"
                  stroke="rgba(0,212,255,0.04)"
                  strokeWidth="0.5"
                />
              );
            })
          )}

          {/* Central hexagon */}
          <polygon
            points={hexPoints(160, 110, 50)}
            fill="none"
            stroke="rgba(0,212,255,0.3)"
            strokeWidth="1.5"
            filter="url(#hexGlow)"
          />

          {/* Rotating inner hexagon 1 */}
          <g style={{ transformOrigin: '160px 110px', animation: 'rotate-slow 10s linear infinite' }}>
            <polygon
              points={hexPoints(160, 110, 35)}
              fill="none"
              stroke="rgba(0,212,255,0.2)"
              strokeWidth="1"
              strokeDasharray="6 4"
            />
          </g>

          {/* Rotating inner hexagon 2 (reverse) */}
          <g style={{ transformOrigin: '160px 110px', animation: 'rotate-reverse 15s linear infinite' }}>
            <polygon
              points={hexPoints(160, 110, 20)}
              fill="rgba(0,212,255,0.03)"
              stroke="rgba(0,240,255,0.25)"
              strokeWidth="1"
            />
          </g>

          {/* Center dot */}
          <circle cx="160" cy="110" r="3" fill="#00d4ff" filter="url(#hexGlow)" />

          {/* Data points connected to center */}
          {[
            { x: 70, y: 55 }, { x: 250, y: 45 }, { x: 280, y: 130 },
            { x: 230, y: 185 }, { x: 55, y: 170 }, { x: 40, y: 110 },
          ].map((point, idx) => (
            <g key={idx}>
              <line x1="160" y1="110" x2={point.x} y2={point.y} stroke="rgba(0,212,255,0.1)" strokeWidth="0.5" strokeDasharray="3 3" />
              <circle cx={point.x} cy={point.y} r="3" fill="rgba(0,212,255,0.3)" filter="url(#hexGlow)" />
              <circle cx={point.x} cy={point.y} r="6" fill="none" stroke="rgba(0,212,255,0.15)" strokeWidth="0.5">
                <animate attributeName="r" from="6" to="12" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.3" to="0" dur="2s" repeatCount="indefinite" />
              </circle>
            </g>
          ))}

          {/* Rotating ring with markers */}
          <g style={{ transformOrigin: '160px 110px', animation: 'rotate-slow 25s linear infinite' }}>
            <circle cx="160" cy="110" r="75" fill="none" stroke="rgba(201,168,76,0.1)" strokeWidth="0.5" />
            {[0, 60, 120, 180, 240, 300].map((angle) => {
              const rad = (angle * Math.PI) / 180;
              const x = Math.round((160 + 75 * Math.cos(rad)) * 1000) / 1000;
              const y = Math.round((110 + 75 * Math.sin(rad)) * 1000) / 1000;
              return (
                <rect
                  key={angle}
                  x={x - 2}
                  y={y - 2}
                  width="4"
                  height="4"
                  fill="rgba(201,168,76,0.4)"
                  transform={`rotate(${angle} ${x} ${y})`}
                />
              );
            })}
          </g>

          {/* Data labels */}
          <text x="72" y="48" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-01</text>
          <text x="248" y="38" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-02</text>
          <text x="272" y="125" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-03</text>
          <text x="225" y="195" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-04</text>
          <text x="30" y="178" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-05</text>
          <text x="15" y="108" fill="rgba(255,255,255,0.2)" fontSize="7" fontFamily="monospace">SIG-06</text>
        </svg>
      </div>

      {/* Status */}
      <div className="mt-2 flex justify-between font-mono text-[8px] text-white/20">
        <span>6 SIGNALS DETECTED</span>
        <span>LOCK: STABLE</span>
      </div>
    </motion.div>
  );
}

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 })
    .map((_, i) => {
      const angle = (Math.PI / 3) * i - Math.PI / 2;
      const x = Math.round((cx + r * Math.cos(angle)) * 1000) / 1000;
      const y = Math.round((cy + r * Math.sin(angle)) * 1000) / 1000;
      return `${x},${y}`;
    })
    .join(' ');
}
