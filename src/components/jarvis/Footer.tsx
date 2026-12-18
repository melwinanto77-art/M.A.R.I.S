'use client';

export default function Footer() {
  return (
    <footer className="relative border-t border-cyan-500/10 bg-[#0a0a0f]/80 px-6 py-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 md:flex-row">
        {/* Left */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-5 w-5 items-center justify-center">
            <div className="absolute inset-0 animate-[rotate-slow_8s_linear_infinite] rounded-full border border-cyan-500/30" />
            <div className="h-1 w-1 rounded-full bg-cyan-400 shadow-[0_0_4px_rgba(0,212,255,0.6)]" />
          </div>
          <span className="font-mono text-[10px] tracking-[0.3em] text-white/30">
            DOOM'S UNIVERSE SYSTEMS
          </span>
        </div>

        {/* Center status */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
            <span className="font-mono text-[9px] tracking-wider text-green-400/50">CORE</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" style={{ animationDelay: '0.2s' }} />
            <span className="font-mono text-[9px] tracking-wider text-green-400/50">NET</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" style={{ animationDelay: '0.4s' }} />
            <span className="font-mono text-[9px] tracking-wider text-green-400/50">SHIELD</span>
          </div>
          <div className="ml-4 font-mono text-[9px] tracking-wider text-white/20">
            ALL SYSTEMS OPERATIONAL
          </div>
        </div>

        {/* Right */}
        <span className="font-mono text-[9px] text-white/15">
          &copy; 2026 DOOM'S UNIVERSE v4.2.1
        </span>
      </div>
    </footer>
  );
}
