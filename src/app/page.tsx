'use client';

import ParticleBackground from '@/components/jarvis/ParticleBackground';
import HUDNavigation from '@/components/jarvis/HUDNavigation';
import HeroSection from '@/components/jarvis/HeroSection';
import CircularProgressRings from '@/components/jarvis/CircularProgressRings';
import DataVisualizationPanels from '@/components/jarvis/DataVisualizationPanels';
import SoundwaveModule from '@/components/jarvis/SoundwaveModule';
import GeometricCharts from '@/components/jarvis/GeometricCharts';
import SystemLog from '@/components/jarvis/SystemLog';
import ChatPanel from '@/components/jarvis/ChatPanel';
import Footer from '@/components/jarvis/Footer';

export default function Home() {
  return (
    <main className="carbon-fiber-bg scan-lines relative min-h-screen text-white">
      <ParticleBackground />
      <HUDNavigation />

      <div className="relative z-10 flex min-h-screen flex-col pt-11">
        <HeroSection />

        <CircularProgressRings />

        <DataVisualizationPanels />

        <section className="relative px-6 py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mb-16 text-center">
              <span className="hud-bracket font-mono text-xs text-cyan-400/60">
                INTERFACE
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-[0.15em] text-white/90 md:text-3xl">
                Active Modules
              </h2>
              <div className="mt-4 mx-auto h-[1px] w-32 bg-gradient-to-r from-transparent via-cyan-500/30 to-transparent" />
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <SoundwaveModule />
              <GeometricCharts />
            </div>
          </div>
        </section>

        <ChatPanel />

        <section className="relative px-6 py-16">
          <div className="mx-auto max-w-6xl">
            <SystemLog />
          </div>
        </section>

        <div className="mt-auto">
          <Footer />
        </div>

        {/* Bottom volumetric glow */}
        <div className="pointer-events-none fixed bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-[#0a0a0f] to-transparent z-20" />
      </div>
    </main>
  );
}
