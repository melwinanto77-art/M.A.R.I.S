'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import ParticleBackground from '@/components/jarvis/ParticleBackground';
import { JarvisProvider } from '@/components/jarvis/JarvisProvider';
import TopBar from '@/components/jarvis/TopBar';
import LeftRail from '@/components/jarvis/LeftRail';
import CenterStage from '@/components/jarvis/CenterStage';
import RightRail from '@/components/jarvis/RightRail';
import CommandDock from '@/components/jarvis/CommandDock';

/**
 * Bento-grid operations console.
 *
 * At lg and above this is a fixed, non-scrolling cockpit: the viewport is the
 * frame and every panel scrolls internally. Below lg the same panels stack into
 * a normal scrolling document with the command dock pinned to the bottom.
 */
export default function Home() {
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  return (
    <JarvisProvider>
      <div className="hud-shell hud-grid scan-lines relative flex min-h-[100dvh] flex-col text-white lg:h-[100dvh] lg:overflow-hidden">
        <ParticleBackground />

        <TopBar
          leftOpen={leftOpen}
          rightOpen={rightOpen}
          onToggleLeft={() => setLeftOpen((v) => !v)}
          onToggleRight={() => setRightOpen((v) => !v)}
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-3 p-3 lg:flex-row">
          <aside
            className={cn(
              'min-h-0 shrink-0 transition-[width,opacity] duration-300',
              leftOpen
                ? 'lg:w-[262px] lg:opacity-100'
                : 'lg:pointer-events-none lg:w-0 lg:overflow-hidden lg:opacity-0'
            )}
          >
            <LeftRail />
          </aside>

          <main className="glass relative min-h-[64vh] min-w-0 flex-1 overflow-hidden lg:min-h-0">
            <CenterStage />
          </main>

          <aside
            className={cn(
              'min-h-0 shrink-0 transition-[width,opacity] duration-300',
              rightOpen
                ? 'lg:w-[322px] lg:opacity-100'
                : 'lg:pointer-events-none lg:w-0 lg:overflow-hidden lg:opacity-0'
            )}
          >
            <RightRail />
          </aside>
        </div>

        <div className="sticky bottom-0 z-30 lg:static">
          <CommandDock />
        </div>
      </div>
    </JarvisProvider>
  );
}
