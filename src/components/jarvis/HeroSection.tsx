'use client';

import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

export default function HeroSection() {
  const heroRef = useRef<HTMLDivElement>(null);
  const tiltElRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;
    let pending: { x: number; y: number } | null = null;

    const apply = () => {
      rafId = 0;
      if (!pending || !tiltElRef.current) return;
      tiltElRef.current.style.transform = `rotateX(${pending.x}deg) rotateY(${pending.y}deg)`;
    };

    const handleMouse = (e: MouseEvent) => {
      if (!heroRef.current) return;
      const rect = heroRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left - rect.width / 2) / rect.width;
      const y = (e.clientY - rect.top - rect.height / 2) / rect.height;
      pending = { x: y * -8, y: x * 8 };
      if (!rafId) rafId = requestAnimationFrame(apply);
    };
    window.addEventListener('mousemove', handleMouse, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouse);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  const floatingTags = [
    { label: 'Neural Core v4.2', top: '25%', left: '15%', delay: 0 },
    { label: 'Quantum Link Active', top: '20%', right: '12%', delay: 0.5 },
    { label: 'Shield Protocol: ONLINE', bottom: '30%', left: '10%', delay: 1 },
    { label: 'Mem Sync 99.7%', bottom: '25%', right: '15%', delay: 1.5 },
    { label: 'Core Temp: 0.003K', top: '45%', left: '5%', delay: 0.8 },
    { label: 'Threads: 2,048', top: '40%', right: '5%', delay: 1.2 },
  ];

  return (
    <section
      ref={heroRef}
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4"
    >
      {/* Volumetric light from top */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-20%,rgba(0,212,255,0.08)_0%,transparent_70%)]" />

      {/* Vertical scan line */}
      <div
        className="pointer-events-none absolute left-0 z-10 h-[2px] w-full bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent"
        style={{ animation: 'scan-vertical 6s linear infinite' }}
      />

      {/* Core Container with tilt */}
      <motion.div
        className="relative"
        style={{
          perspective: '1000px',
        }}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.5, ease: 'easeOut' }}
      >
        <div
          ref={tiltElRef}
          className="relative"
          style={{
            transition: 'transform 0.15s ease-out',
            willChange: 'transform',
          }}
        >
          {/* Outer rotating ring 1 */}
          <div className="absolute inset-[-40px] animate-[rotate-slow_20s_linear_infinite]">
            <svg viewBox="0 0 400 400" className="h-full w-full">
              <circle cx="200" cy="200" r="190" fill="none" stroke="rgba(0,212,255,0.15)" strokeWidth="1" strokeDasharray="8 12" />
            </svg>
          </div>

          {/* Outer rotating ring 2 */}
          <div className="absolute inset-[-70px] animate-[rotate-reverse_30s_linear_infinite]">
            <svg viewBox="0 0 400 400" className="h-full w-full">
              <circle cx="200" cy="200" r="190" fill="none" stroke="rgba(0,212,255,0.08)" strokeWidth="1" strokeDasharray="4 20" />
            </svg>
          </div>

          {/* Outer rotating ring 3 with markers */}
          <div className="absolute inset-[-100px] animate-[rotate-slow_40s_linear_infinite]">
            <svg viewBox="0 0 400 400" className="h-full w-full">
              <circle cx="200" cy="200" r="190" fill="none" stroke="rgba(201,168,76,0.1)" strokeWidth="0.5" strokeDasharray="2 30" />
              {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                <rect
                  key={angle}
                  x="198"
                  y="8"
                  width="4"
                  height="4"
                  fill="rgba(0,212,255,0.3)"
                  transform={`rotate(${angle} 200 200)`}
                />
              ))}
            </svg>
          </div>

          {/* Pulsing glow behind image */}
          <div
            className="absolute inset-[-20px] rounded-full"
            style={{ animation: 'pulse-glow 3s ease-in-out infinite' }}
          />

          {/* AI Core Image */}
          <div
            className="relative h-[300px] w-[300px] overflow-hidden rounded-full md:h-[400px] md:w-[400px]"
            style={{ animation: 'float 6s ease-in-out infinite' }}
          >
            <img
              src="/ai-core.png"
              alt="DOOM'S UNIVERSE Neural Core"
              className="h-full w-full object-cover"
              style={{ animation: 'flicker 8s ease-in-out infinite' }}
            />
            {/* Overlay glow */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-b from-cyan-500/10 via-transparent to-transparent" />
          </div>

          {/* Inner ring */}
          <div className="absolute inset-[-10px] animate-[rotate-reverse_12s_linear_infinite]">
            <svg viewBox="0 0 400 400" className="h-full w-full">
              <circle cx="200" cy="200" r="195" fill="none" stroke="rgba(0,212,255,0.25)" strokeWidth="1.5" strokeDasharray="20 10" />
            </svg>
          </div>
        </div>
      </motion.div>

      {/* Title */}
      <motion.div
        className="mt-12 text-center"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.5 }}
      >
        <h1 className="text-5xl font-bold tracking-[0.4em] text-cyan-400 glow-cyan-strong md:text-7xl lg:text-8xl">
          DOOM'S UNIVERSE
        </h1>
        <p className="mt-4 font-mono text-sm tracking-[0.3em] text-white/40 md:text-base">
          ADVANCED REACTIVE INTELLIGENCE SYSTEM
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <div className="h-[1px] w-16 bg-gradient-to-r from-transparent to-cyan-500/40" />
          <span className="font-mono text-[10px] tracking-widest text-cyan-500/60">V4.2.1</span>
          <div className="h-[1px] w-16 bg-gradient-to-l from-transparent to-cyan-500/40" />
        </div>
      </motion.div>

      {/* Floating data tags */}
      {floatingTags.map((tag, idx) => (
        <motion.div
          key={idx}
          className="absolute hidden font-mono text-[10px] tracking-wider text-cyan-400/50 lg:block"
          style={{
            top: tag.top,
            left: tag.left,
            right: tag.right,
            bottom: tag.bottom,
          }}
          initial={{ opacity: 0, x: idx % 2 === 0 ? -20 : 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: tag.delay + 1 }}
        >
          <span className="mr-1 text-cyan-500/30">&lt;</span>
          {tag.label}
          <span className="ml-1 text-cyan-500/30">/&gt;</span>
        </motion.div>
      ))}

      {/* Scroll indicator */}
      <motion.div
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
      >
        <div className="flex flex-col items-center gap-2">
          <span className="font-mono text-[9px] tracking-[0.3em] text-white/20">SCROLL</span>
          <div className="h-8 w-[1px] bg-gradient-to-b from-cyan-500/40 to-transparent" />
        </div>
      </motion.div>
    </section>
  );
}
