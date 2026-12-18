'use client';

import { useEffect, useState } from 'react';

export default function HUDNavigation() {
  const [time, setTime] = useState('');
  const [date, setDate] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setTime(now.toLocaleTimeString('en-US', { hour12: false }));
      setDate(now.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }));
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  const navItems = ['SYSTEM', 'ANALYTICS', 'NETWORK', 'SECURITY'];

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 border-b border-cyan-500/20 bg-[#0a0a0f]/80 backdrop-blur-xl">
      {/* Scan line animation */}
      <div className="absolute bottom-0 left-0 h-[1px] w-full overflow-hidden">
        <div
          className="absolute h-full bg-gradient-to-r from-transparent via-cyan-400/60 to-transparent"
          style={{
            width: '30%',
            animation: 'scan-horizontal 4s linear infinite',
          }}
        />
      </div>

      <div className="mx-auto flex h-11 max-w-7xl items-center justify-between px-6">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-6 w-6 items-center justify-center">
            <div className="absolute inset-0 animate-[rotate-slow_8s_linear_infinite] rounded-full border border-cyan-500/40" />
            <div className="absolute inset-1 animate-[rotate-reverse_6s_linear_infinite] rounded-full border border-cyan-400/30" />
            <div className="h-1.5 w-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(0,212,255,0.8)]" />
          </div>
          <span className="text-sm font-bold tracking-[0.3em] text-cyan-400 glow-cyan">
            DOOM'S UNIVERSE
          </span>
        </div>

        {/* Nav Items */}
        <div className="hidden items-center gap-1 md:flex">
          {navItems.map((item, idx) => (
            <button
              key={item}
              onClick={() => setActiveIndex(idx)}
              className={`relative px-3 py-1 font-mono text-[10px] tracking-[0.2em] transition-all duration-300 ${
                activeIndex === idx
                  ? 'text-cyan-400 glow-cyan'
                  : 'text-white/40 hover:text-white/70'
              }`}
            >
              {activeIndex === idx && (
                <span className="absolute inset-0 rounded border border-cyan-500/30 bg-cyan-500/5" />
              )}
              <span className="relative">[ {item} ]</span>
            </button>
          ))}
        </div>

        {/* Time */}
        <div className="flex items-center gap-4 font-mono text-xs">
          <span className="text-white/30">{date}</span>
          <span className="text-cyan-400/80 glow-cyan">{time}</span>
          <div className="flex gap-1.5">
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" style={{ animationDelay: '0.3s' }} />
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" style={{ animationDelay: '0.6s' }} />
          </div>
        </div>
      </div>
    </nav>
  );
}
