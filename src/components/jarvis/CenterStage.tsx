'use client';

import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, ScanLine, Zap, Expand, Shrink, Timer, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import MessageStream from './MessageStream';
import NeuralCore from './NeuralCore';
import { useJarvis } from './JarvisProvider';

const STATUS_COPY: Record<string, { word: string; sub: string; tone: string }> = {
  idle: { word: 'STANDBY', sub: 'awaiting directive', tone: 'text-white/80' },
  thinking: { word: 'REASONING', sub: 'composing response', tone: 'text-kinetic' },
  streaming: { word: 'STREAMING', sub: 'tokens inbound', tone: 'text-arc' },
  speaking: { word: 'VOCALISING', sub: 'audio synthesis active', tone: 'text-[#84ffc1]' },
  listening: { word: 'LISTENING', sub: 'audio intake open', tone: 'text-red-400' },
};

export default function CenterStage() {
  const { status, mode, env, pulseRef, pushLog, send, phase } = useJarvis();
  const [expanded, setExpanded] = useState(false);
  const [boost, setBoost] = useState(false);
  const [full, setFull] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [minutes, setMinutes] = useState(5);
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(300);
  const [notice, setNotice] = useState('');
  const copy = STATUS_COPY[status] ?? STATUS_COPY.idle;

  useEffect(() => {
    const sync = () => setFull(Boolean(document.fullscreenElement));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    if (!deadline) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        setDeadline(0);
        pulseRef.current++;
        pushLog('Countdown complete', 'ok');
      }
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [deadline, pushLog, pulseRef]);

  useEffect(() => {
    if (!scanning) return;
    const id = setTimeout(() => setScanning(false), 1600);
    return () => clearTimeout(id);
  }, [scanning]);

  async function fullscreen() {
    setNotice('');
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setNotice('Fullscreen unavailable. Try F11.');
    }
  }

  const clock = [Math.floor(remaining / 60), remaining % 60].map(v => String(v).padStart(2,'0')).join(':');
  return (
    <div className="reactor-stage relative flex h-full min-h-0 flex-col overflow-hidden rounded-[14px]">
      <NeuralCore boost={boost || scanning} />
      {!expanded && <>
        <div className="reactor-title">
          <div className="micro">{notice || (boost ? 'Reactor  /  Overdrive' : 'Reactor  /  Online')}</div>
          <div className={cn('glow-arc', copy.tone)}>{scanning ? 'SCANNING' : copy.word}</div>
        </div>
        {scanning && <div className="reactor-scan" />}
        <div className="reactor-data">
          <span>MODE<b>{mode}</b></span>
          <span>LINK<b>{env?.ok ? 'ONLINE' : env ? 'CHECK' : '...'}</b></span>
        </div>
        <div className="reactor-controls">
          <button title="Run system diagnostic" disabled={phase !== 'idle' || scanning} onClick={() => {
            pulseRef.current++;
            setScanning(true);
            send('/status');
          }}><ScanLine size={14}/>Scan</button>
          <button aria-pressed={boost} title="Toggle reactor animation intensity" onClick={() => {
            setBoost(!boost);
            pulseRef.current++;
            pushLog(boost ? 'Reactor visuals normal' : 'Reactor visuals boosted', 'info');
          }}><Zap size={14}/>Boost</button>
          <button aria-pressed={full} title="Toggle fullscreen" onClick={fullscreen}>
            {full ? <Shrink size={14}/> : <Expand size={14}/>}{full ? 'Exit' : 'Full'}
          </button>
        </div>
      </>}
      <div className="reactor-timer" role="group" aria-label="Mission timer">
        <select aria-label="Countdown duration" disabled={!!deadline} value={minutes} onChange={e => {
          const value = Number(e.target.value);
          setMinutes(value);
          setRemaining(value * 60);
        }}>
          {[1,5,10,15,25,60].map(v => <option key={v} value={v}>{v} min</option>)}
        </select>
        <button title={deadline ? 'Pause countdown' : 'Start countdown'} onClick={() => {
          if (deadline) setDeadline(0);
          else {
            const seconds = remaining || minutes * 60;
            setRemaining(seconds);
            setDeadline(Date.now() + seconds * 1000);
          }
        }}><Timer size={14}/>{clock} {deadline ? 'Pause' : remaining === 0 ? 'Done' : remaining === minutes * 60 ? 'Start' : 'Resume'}</button>
        <button aria-label="Reset countdown" title="Reset countdown" onClick={() => {setDeadline(0); setRemaining(minutes * 60);}}><RotateCcw size={13}/></button>
      </div>
      {/* Transcript dock — glass over the glow */}
      <div
        className={cn(
          'glass hud-corners relative z-10 mx-2 mb-2 flex min-h-0 flex-col overflow-hidden transition-[height] duration-500 ease-out',
          expanded ? 'flex-1' : 'h-[35%] shrink-0'
        )}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="dot-live h-1 w-1 animate-pulse rounded-full bg-arc text-arc" />
            <span className="micro text-arc/70">Dialogue Channel</span>
          </div>
          <button
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse transcript' : 'Expand transcript'}
            aria-pressed={expanded}
            className="rounded p-1 text-white/30 transition hover:bg-white/[0.06] hover:text-arc"
          >
            {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          </button>
        </header>

        <div className="min-h-0 flex-1">
          <MessageStream />
        </div>
      </div>
    </div>
  );
}
