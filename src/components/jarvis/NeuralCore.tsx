'use client';

import { useEffect, useRef } from 'react';
import { SPECTRUM_BINS, useJarvis } from './JarvisProvider';

/* ───────────────────────────────────────────────────────────
   A holographic neural core rendered with plain Canvas 2D:
   a Fibonacci-lattice particle sphere with neural edges, three
   tilted kinetic rings, and cyan→amber energy pulses that ride
   the live audio spectrum. Everything is depth-sorted by hand,
   which is why this needs no 3D library.
   ─────────────────────────────────────────────────────────── */

type P3 = { x: number; y: number; z: number };

const POINTS = 220;

/**
 * The transcript panel occupies the lower part of the stage, so the sphere is
 * centred in the *visible* band above it rather than on the canvas midpoint —
 * otherwise its bottom half renders behind the glass and the core reads as a
 * flare sitting on the panel edge.
 */
const CENTER_Y_RATIO = 0.315;
const RADIUS_RATIO = 0.22;
const RING_SPECS = [
  { count: 52, radius: 1.3, tiltX: 1.24, tiltZ: 0.32, speed: 0.00042, dir: 1 },
  { count: 46, radius: 1.52, tiltX: 0.62, tiltZ: -0.75, speed: 0.00029, dir: -1 },
  { count: 38, radius: 1.12, tiltX: 1.85, tiltZ: 0.94, speed: 0.00055, dir: 1 },
];

const ARC = [81, 255, 121] as const;
const KINETIC = [195, 255, 71] as const;

/** Fibonacci lattice — the only distribution that looks evenly dense at any angle. */
function lattice(n: number): P3[] {
  const pts: P3[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    pts.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r });
  }
  return pts;
}

function rotate(p: P3, ry: number, rx: number): P3 {
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x = p.x * cy - p.z * sy;
  const z0 = p.x * sy + p.z * cy;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  return { x, y: p.y * cx - z0 * sx, z: p.y * sx + z0 * cx };
}

function mix(m: number): string {
  const r = Math.round(ARC[0] + (KINETIC[0] - ARC[0]) * m);
  const g = Math.round(ARC[1] + (KINETIC[1] - ARC[1]) * m);
  const b = Math.round(ARC[2] + (KINETIC[2] - ARC[2]) * m);
  return `${r},${g},${b}`;
}

export default function NeuralCore({ boost = false }: { boost?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { levelRef, spectrumRef, pulseRef, status } = useJarvis();

  const boostRef = useRef(boost);
  boostRef.current = boost;
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const pts = lattice(POINTS);

    // Neural edges: precomputed once. Recomputing per frame would be O(n²)
    // every 16ms for a graph that never changes shape.
    const edges: [number, number][] = [];
    const EDGE_MAX = 0.34;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i].x - pts[j].x;
        const dy = pts[i].y - pts[j].y;
        const dz = pts[i].z - pts[j].z;
        if (dx * dx + dy * dy + dz * dz < EDGE_MAX * EDGE_MAX) edges.push([i, j]);
      }
    }

    const rings = RING_SPECS.map((spec) => ({
      spec,
      phases: Array.from({ length: spec.count }, (_, i) => (i / spec.count) * Math.PI * 2),
    }));

    let w = 0;
    let h = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wrap.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    // Pointer parallax — the core leans toward the cursor.
    const aim = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const rect = wrap.getBoundingClientRect();
      aim.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      aim.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    let ry = 0;
    let rx = 0;
    let tiltX = 0;
    let tiltY = 0;
    let energy = 0.12;
    let lastPulse = pulseRef.current;
    const shocks: { born: number }[] = [];

    let running = true;
    let raf = 0;
    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const FOV = 3.1;

    const frame = () => {
      if (!running) return;
      const t = performance.now();
      const cx = w / 2;
      const cy = h * CENTER_Y_RATIO;
      const R = Math.min(w * RADIUS_RATIO, h * 0.132);

      const st = statusRef.current;
      const level = levelRef.current;
      const baseEnergy =
        st === 'thinking' ? 0.55 : st === 'streaming' ? 0.45 : st === 'speaking' ? 0.4 : st === 'listening' ? 0.38 : 0.14;
      const target = Math.min(1, baseEnergy + level * 0.6 + (boostRef.current ? 0.68 : 0));
      energy += (target - energy) * 0.075;

      if (pulseRef.current !== lastPulse) {
        lastPulse = pulseRef.current;
        shocks.push({ born: t });
      }

      tiltX += (aim.y * 0.28 - tiltX) * 0.045;
      tiltY += (aim.x * 0.38 - tiltY) * 0.045;

      ry += 0.0016 + energy * 0.0042;
      rx = Math.sin(t * 0.00022) * 0.22 + tiltX;

      ctx.clearRect(0, 0, w, h);

      /* ── volumetric core glow ─────────────────────────── */
      const glowR = R * (1.9 + energy * 0.35);
      const glow = ctx.createRadialGradient(cx, cy, R * 0.05, cx, cy, glowR);
      glow.addColorStop(0, `rgba(81,255,121,${0.13 + energy * 0.16})`);
      glow.addColorStop(0.32, `rgba(21,200,76,${0.07 + energy * 0.09})`);
      glow.addColorStop(0.62, `rgba(18,152,80,${0.05 + energy * 0.07})`);
      glow.addColorStop(1, 'rgba(2,6,3,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
      ctx.fill();

      const spec = spectrumRef.current;
      const yaw = ry + tiltY;

      /* ── neural edges (behind the particles) ──────────── */
      ctx.lineWidth = 0.6;
      for (let e = 0; e < edges.length; e++) {
        const a = rotate(pts[edges[e][0]], yaw, rx);
        const b = rotate(pts[edges[e][1]], yaw, rx);
        const fa = FOV / (FOV + a.z);
        const fb = FOV / (FOV + b.z);
        const depth = (a.z + b.z) * 0.5;
        const alpha = (0.11 + energy * 0.15) * (1 - (depth + 1) * 0.32);
        if (alpha <= 0.004) continue;
        ctx.strokeStyle = `rgba(81,255,121,${alpha})`;
        ctx.beginPath();
        ctx.moveTo(cx + a.x * R * fa, cy + a.y * R * fa);
        ctx.lineTo(cx + b.x * R * fb, cy + b.y * R * fb);
        ctx.stroke();
      }

      /* ── kinetic ring paths ───────────────────────────── */
      for (const ring of rings) {
        const { radius, tiltX: rtx, tiltZ, speed, dir } = ring.spec;
        const spin = t * speed * dir;
        ctx.lineWidth = 0.75;
        let prev: { x: number; y: number; z: number } | null = null;
        for (let s = 0; s <= 64; s++) {
          const a = (s / 64) * Math.PI * 2 + spin;
          // Ring lives in its own plane, then inherits the global rotation.
          const local: P3 = {
            x: Math.cos(a) * radius,
            y: Math.sin(a) * radius * Math.sin(tiltZ),
            z: Math.sin(a) * radius * Math.cos(tiltZ),
          };
          const tilted = rotate(local, 0, rtx);
          const p = rotate(tilted, yaw, rx);
          const f = FOV / (FOV + p.z);
          const sx = cx + p.x * R * f;
          const sy = cy + p.y * R * f;
          if (prev) {
            const alpha = (0.17 + energy * 0.2) * (1 - (p.z + 1) * 0.3);
            ctx.strokeStyle = `rgba(${mix(energy * 0.35)},${Math.max(0, alpha)})`;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(sx, sy);
            ctx.stroke();
          }
          prev = { x: sx, y: sy, z: p.z };
        }
      }

      /* ── depth-sorted particles: sphere + ring bodies ─── */
      type Draw = { x: number; y: number; r: number; a: number; c: string; z: number };
      const draws: Draw[] = [];

      for (let i = 0; i < pts.length; i++) {
        const bin = spec[i % SPECTRUM_BINS] ?? 0;
        const swell = 1 + bin * 0.3 * (0.35 + energy);
        const base = pts[i];
        const p = rotate(
          { x: base.x * swell, y: base.y * swell, z: base.z * swell },
          yaw,
          rx
        );
        const f = FOV / (FOV + p.z);
        // Pulse travels along the vertical axis, cyan at rest, amber at peak.
        const wave = 0.5 + 0.5 * Math.sin(t * 0.0017 - base.y * 3.4);
        const m = Math.min(1, energy * wave * 1.15);
        draws.push({
          x: cx + p.x * R * f,
          y: cy + p.y * R * f,
          r: (1.15 + bin * 1.6) * f * (0.85 + energy * 0.5),
          a: (0.46 + energy * 0.5) * (f - 0.4),
          c: mix(m),
          z: p.z,
        });
      }

      for (const ring of rings) {
        const { radius, tiltX: rtx, tiltZ, speed, dir } = ring.spec;
        const spin = t * speed * dir;
        for (let k = 0; k < ring.phases.length; k++) {
          const a = ring.phases[k] + spin;
          const local: P3 = {
            x: Math.cos(a) * radius,
            y: Math.sin(a) * radius * Math.sin(tiltZ),
            z: Math.sin(a) * radius * Math.cos(tiltZ),
          };
          const p = rotate(rotate(local, 0, rtx), yaw, rx);
          const f = FOV / (FOV + p.z);
          const bin = spec[k % SPECTRUM_BINS] ?? 0;
          draws.push({
            x: cx + p.x * R * f,
            y: cy + p.y * R * f,
            r: (0.85 + bin * 1.2) * f,
            a: (0.5 + energy * 0.42) * (f - 0.38),
            c: mix(Math.min(1, energy * 0.75 + bin * 0.25)),
            z: p.z,
          });
        }
      }

      draws.sort((a, b) => b.z - a.z);
      for (const d of draws) {
        if (d.a <= 0.01 || d.r <= 0.05) continue;
        ctx.fillStyle = `rgba(${d.c},${d.a})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      /* ── inner core ───────────────────────────────────── */
      const coreR = R * (0.13 + energy * 0.09);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, `rgba(255,255,255,${0.34 + energy * 0.32})`);
      core.addColorStop(0.35, `rgba(81,255,121,${0.34 + energy * 0.28})`);
      core.addColorStop(1, 'rgba(81,255,121,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      /* ── shockwaves on transmit / completion ──────────── */
      for (let i = shocks.length - 1; i >= 0; i--) {
        const age = (t - shocks[i].born) / 1400;
        if (age >= 1) {
          shocks.splice(i, 1);
          continue;
        }
        const rr = R * (0.6 + age * 2.1);
        ctx.strokeStyle = `rgba(${mix(age * 0.8)},${(1 - age) * 0.45})`;
        ctx.lineWidth = 1.4 * (1 - age) + 0.2;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }

      /* ── sweeping radar arc ───────────────────────────── */
      // Segmented dial and opposing illuminated arcs.
      ctx.save();
      ctx.translate(cx, cy);
      const dial = R * 1.48;
      ctx.lineWidth = 1;
      for (let i = 0; i < 120; i++) {
        const major = i % 10 === 0;
        ctx.strokeStyle = major ? '#abff91' : 'rgba(100,255,146,0.32)';
        ctx.beginPath();
        ctx.moveTo(0, -dial);
        ctx.lineTo(0, -dial - (major ? 8 : 3));
        ctx.stroke();
        ctx.rotate(Math.PI / 60);
      }
      ctx.rotate(t * 0.0002);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.strokeStyle = i % 3 === 0 ? '#baff69' : 'rgba(91,255,131,0.45)';
        ctx.lineWidth = i % 3 === 0 ? 2.5 : 1;
        ctx.beginPath();
        ctx.arc(0, 0, R * 1.39, 0, 0.86);
        ctx.stroke();
      }
      ctx.restore();
      const sweep = (t * 0.00035) % (Math.PI * 2);
      ctx.strokeStyle = `rgba(81,255,121,${0.1 + energy * 0.12})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.72, sweep, sweep + 0.7);
      ctx.stroke();
      ctx.strokeStyle = `rgba(195,255,71,${0.08 + energy * 0.1})`;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.72, sweep + Math.PI, sweep + Math.PI + 0.42);
      ctx.stroke();

      raf = requestAnimationFrame(frame);
    };

    if (reduceMotion) {
      frame();
      running = false;
      cancelAnimationFrame(raf);
    } else {
      raf = requestAnimationFrame(frame);
    }

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [levelRef, pulseRef, spectrumRef]);

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
