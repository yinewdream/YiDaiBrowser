import React, { useEffect, useRef } from 'react';
import { AudioVisualizerStyle } from '@shared/types';

interface AudioVisualizerBgProps {
  /** Local HTMLAudioElement for true real-time Web Audio API FFT spectrum */
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** True when music is actively playing (local MP3 playing OR ambient embed active) */
  isActive: boolean;
  /** True when using real Web Audio analyser; false for YouTube/Spotify ambient reactive waves */
  useRealAudio: boolean;
  styleMode: AudioVisualizerStyle;
  isLight: boolean;
  accentColor?: string;
}

interface AudioGraphEntry {
  ctx: AudioContext;
  analyser: AnalyserNode;
  source: MediaElementAudioSourceNode;
}

// WeakMap prevents InvalidStateError ("HTMLMediaElement already connected") across React re-renders
const AUDIO_GRAPH_CACHE = new WeakMap<HTMLAudioElement, AudioGraphEntry>();

function getOrCreateAnalyser(audioEl: HTMLAudioElement): AudioGraphEntry | null {
  try {
    const cached = AUDIO_GRAPH_CACHE.get(audioEl);
    if (cached) {
      if (cached.ctx.state === 'suspended') {
        void cached.ctx.resume();
      }
      return cached;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    const source = ctx.createMediaElementSource(audioEl);
    source.connect(analyser);
    analyser.connect(ctx.destination);
    const entry: AudioGraphEntry = { ctx, analyser, source };
    AUDIO_GRAPH_CACHE.set(audioEl, entry);
    return entry;
  } catch {
    return null;
  }
}

interface Particle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  hue: number;
  alpha: number;
}

/**
 * 60fps Canvas background audio visualizer supporting:
 * - 'prism': Mirrored glowing spectrum bars + neon wave ribbon + bass halo
 * - 'radial': YiDai ring-inspired orbital FFT spectrum ring + drifting particles
 * - 'aurora': Layered silky audio-reactive aurora borealis ribbons
 * Automatically decays smoothly to zero and halts requestAnimationFrame when paused (0% idle CPU).
 */
export const AudioVisualizerBg: React.FC<AudioVisualizerBgProps> = ({
  audioRef,
  isActive,
  useRealAudio,
  styleMode,
  isLight,
  accentColor = '#38bdf8',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedBinsRef = useRef<Float32Array>(new Float32Array(64));
  const masterFadeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || styleMode === 'off') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let graph: AudioGraphEntry | null = null;
    if (isActive && useRealAudio && audioRef.current) {
      graph = getOrCreateAnalyser(audioRef.current);
    }

    const binCount = 64;
    const rawFreq = new Uint8Array(graph ? graph.analyser.frequencyBinCount : 128);
    const smoothed = smoothedBinsRef.current;

    const particles: Particle[] = Array.from({ length: 34 }, (_, i) => ({
      angle: (i / 34) * Math.PI * 2,
      radius: 135 + Math.random() * 140,
      speed: (0.002 + Math.random() * 0.004) * (i % 2 === 0 ? 1 : -1),
      size: 1.5 + Math.random() * 2.4,
      hue: 190 + Math.random() * 110,
      alpha: 0.25 + Math.random() * 0.5,
    }));

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let t = 0;

    const drawFrame = () => {
      t += 0.018;

      // Smooth fade-in when playing, smooth fade-out when paused
      const targetFade = isActive ? 1 : 0;
      masterFadeRef.current += (targetFade - masterFadeRef.current) * (isActive ? 0.08 : 0.06);
      const fade = masterFadeRef.current;

      if (!isActive && fade < 0.005) {
        ctx.clearRect(0, 0, width, height);
        masterFadeRef.current = 0;
        return; // Sleep at 0% CPU when music is paused!
      }

      // Compute normalized frequency bins [0..1]
      if (isActive && useRealAudio && audioRef.current) {
        if (!graph) graph = getOrCreateAnalyser(audioRef.current);
        if (graph) {
          if (graph.ctx.state === 'suspended') {
            void graph.ctx.resume();
          }
          graph.analyser.getByteFrequencyData(rawFreq);
          for (let i = 0; i < binCount; i++) {
            // Slight logarithmic weighting so bass & mid-highs look balanced and musical
            const idx = Math.min(rawFreq.length - 1, Math.floor(Math.pow(i / binCount, 1.25) * (rawFreq.length * 0.72)));
            const v = rawFreq[idx] / 255;
            smoothed[i] = smoothed[i] * 0.72 + v * 0.28;
          }
        }
      } else if (isActive && !useRealAudio) {
        // Ambient harmonic synthesis for YouTube / Spotify embeds
        const beat = Math.pow(Math.max(0, Math.sin(t * 2.15)), 4) * 0.38;
        for (let i = 0; i < binCount; i++) {
          const norm = i / binCount;
          const wave1 = Math.sin(t * 2.4 + norm * 8.5) * 0.5 + 0.5;
          const wave2 = Math.cos(t * 1.5 - norm * 14.0) * 0.5 + 0.5;
          const bassBoost = Math.exp(-norm * 3.5) * beat;
          const v = Math.min(1, (wave1 * 0.38 + wave2 * 0.28 + bassBoost) * (1 - norm * 0.35));
          smoothed[i] = smoothed[i] * 0.8 + v * 0.2;
        }
      } else {
        // Decay smoothly toward 0
        for (let i = 0; i < binCount; i++) {
          smoothed[i] *= 0.88;
        }
      }

      // Compute bass energy (first 8 bins) and overall energy
      let bassSum = 0;
      let totalSum = 0;
      for (let i = 0; i < binCount; i++) {
        if (i < 8) bassSum += smoothed[i];
        totalSum += smoothed[i];
      }
      const bass = bassSum / 8;
      const energy = totalSum / binCount;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalAlpha = fade * (isLight ? 0.55 : 0.92);

      // Shared soft bass-reactive radial glow behind center hero
      const cx = width * 0.5;
      const cy = height * 0.36;
      const haloRadius = Math.max(220, Math.min(width, height) * (0.28 + bass * 0.16));
      const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, haloRadius);
      halo.addColorStop(0, isLight ? `rgba(139, 92, 246, ${0.18 + bass * 0.22})` : `rgba(56, 189, 248, ${0.16 + bass * 0.28})`);
      halo.addColorStop(0.5, isLight ? `rgba(56, 189, 248, ${0.08 + energy * 0.1})` : `rgba(139, 92, 246, ${0.1 + energy * 0.16})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      if (styleMode === 'prism') {
        // 1. Mirrored Neon Spectrum Bars rising from the bottom
        const halfBars = 36;
        const barAreaW = width * 0.92;
        const step = barAreaW / (halfBars * 2);
        const barW = Math.max(3, step * 0.56);
        const maxBarH = height * 0.34;
        const baseY = height;

        const barGrad = ctx.createLinearGradient(0, baseY - maxBarH, 0, baseY);
        if (isLight) {
          barGrad.addColorStop(0, '#ec4899');
          barGrad.addColorStop(0.45, '#8b5cf6');
          barGrad.addColorStop(1, '#0284c7');
        } else {
          barGrad.addColorStop(0, '#f472b6');
          barGrad.addColorStop(0.45, '#a78bfa');
          barGrad.addColorStop(1, '#38bdf8');
        }

        ctx.fillStyle = barGrad;
        ctx.shadowColor = isLight ? 'rgba(139,92,246,0.35)' : 'rgba(56,189,248,0.55)';
        ctx.shadowBlur = 14;

        for (let i = 0; i < halfBars; i++) {
          const val = smoothed[Math.min(binCount - 1, Math.floor((i / halfBars) * 48))];
          const h = Math.max(4, Math.pow(val, 1.15) * maxBarH);
          const xRight = cx + i * step + step * 0.2;
          const xLeft = cx - (i + 1) * step + step * 0.2;
          const r = barW / 2;

          // Right bar
          ctx.beginPath();
          ctx.roundRect(xRight, baseY - h, barW, h + 4, [r, r, 0, 0]);
          ctx.fill();

          // Symmetrical left bar
          ctx.beginPath();
          ctx.roundRect(xLeft, baseY - h, barW, h + 4, [r, r, 0, 0]);
          ctx.fill();
        }

        // Smooth glowing neon wave ribbon gliding above the bars
        ctx.shadowBlur = 18;
        ctx.lineWidth = 2.2;
        const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
        lineGrad.addColorStop(0, 'rgba(56,189,248,0.05)');
        lineGrad.addColorStop(0.25, '#38bdf8');
        lineGrad.addColorStop(0.5, '#a855f7');
        lineGrad.addColorStop(0.75, '#ec4899');
        lineGrad.addColorStop(1, 'rgba(236,72,153,0.05)');
        ctx.strokeStyle = lineGrad;

        ctx.beginPath();
        const points = 90;
        for (let p = 0; p <= points; p++) {
          const ratio = p / points;
          const distFromCenter = Math.abs(ratio - 0.5) * 2;
          const binIdx = Math.min(binCount - 1, Math.floor(distFromCenter * 42));
          const amp = smoothed[binIdx] * (height * 0.14);
          const x = ratio * width;
          const y =
            height * 0.84 -
            amp -
            Math.sin(t * 2.2 + ratio * 10) * (10 + bass * 22);
          if (p === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (styleMode === 'radial') {
        // 2. YiDai Ring-Inspired Orbital FFT Spectrum Halo + Drifting Particles
        const ringCx = width * 0.5;
        const ringCy = height * 0.42;
        const baseR = Math.min(width, height) * 0.19 + bass * 24;
        const spokes = 72;

        ctx.shadowColor = isLight ? 'rgba(139,92,246,0.4)' : 'rgba(56,189,248,0.65)';
        ctx.shadowBlur = 14;

        // Inner ethereal dashed ring
        ctx.beginPath();
        ctx.arc(ringCx, ringCy, baseR - 6, 0, Math.PI * 2);
        ctx.strokeStyle = isLight ? 'rgba(124,58,237,0.22)' : 'rgba(56,189,248,0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Radial frequency spokes
        for (let i = 0; i < spokes; i++) {
          const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2 + t * 0.14;
          const mirrorIdx = i < spokes / 2 ? i : spokes - i;
          const binIdx = Math.min(binCount - 1, Math.floor((mirrorIdx / (spokes / 2)) * 44));
          const val = smoothed[binIdx];
          const len = 8 + Math.pow(val, 1.15) * (Math.min(width, height) * 0.16);

          const x1 = ringCx + Math.cos(angle) * baseR;
          const y1 = ringCy + Math.sin(angle) * baseR;
          const x2 = ringCx + Math.cos(angle) * (baseR + len);
          const y2 = ringCy + Math.sin(angle) * (baseR + len);

          const hue = 195 + (mirrorIdx / (spokes / 2)) * 115;
          ctx.strokeStyle = `hsla(${hue}, 92%, ${isLight ? 52 : 66}%, ${0.42 + val * 0.55})`;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        // Orbiting stardust particles accelerated by bass
        ctx.shadowBlur = 8;
        for (const pt of particles) {
          pt.angle += pt.speed * (1 + bass * 3.5);
          const r = pt.radius + bass * 42 + Math.sin(t + pt.angle * 3) * 10;
          const px = ringCx + Math.cos(pt.angle) * r;
          const py = ringCy + Math.sin(pt.angle) * r;
          ctx.fillStyle = `hsla(${pt.hue}, 90%, ${isLight ? 55 : 72}%, ${pt.alpha * (0.45 + energy)})`;
          ctx.beginPath();
          ctx.arc(px, py, pt.size * (0.85 + bass * 0.7), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (styleMode === 'aurora') {
        // 3. Layered Silky Aurora Borealis Wave Ribbons
        const layers = [
          { color: isLight ? 'rgba(56,189,248,0.22)' : 'rgba(56,189,248,0.26)', offset: 0, baseY: 0.74, freq: 3.2 },
          { color: isLight ? 'rgba(139,92,246,0.20)' : 'rgba(139,92,246,0.26)', offset: 1.8, baseY: 0.80, freq: 4.4 },
          { color: isLight ? 'rgba(236,72,153,0.16)' : 'rgba(236,72,153,0.22)', offset: 3.4, baseY: 0.86, freq: 5.2 },
        ];

        for (let l = 0; l < layers.length; l++) {
          const layer = layers[l];
          const grad = ctx.createLinearGradient(0, height * (layer.baseY - 0.25), 0, height);
          grad.addColorStop(0, layer.color);
          grad.addColorStop(1, 'rgba(0,0,0,0)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, height);
          const steps = 64;
          for (let s = 0; s <= steps; s++) {
            const rx = s / steps;
            const bin = smoothed[Math.min(binCount - 1, Math.floor(rx * 44))];
            const wave =
              Math.sin(rx * layer.freq * Math.PI + t * (1.2 + l * 0.3) + layer.offset) *
                (22 + bass * 52) +
              bin * (height * 0.22);
            const x = rx * width;
            const y = height * layer.baseY - wave;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Subtle accent pulse border glow along bottom edge
      const bottomGlow = ctx.createLinearGradient(0, height - 4, width, height - 4);
      bottomGlow.addColorStop(0, 'transparent');
      bottomGlow.addColorStop(0.5, accentColor);
      bottomGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = bottomGlow;
      ctx.globalAlpha = fade * (0.25 + bass * 0.55);
      ctx.fillRect(0, height - 3, width, 3);

      ctx.restore();
      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [audioRef, isActive, useRealAudio, styleMode, isLight, accentColor]);

  if (styleMode === 'off') return null;

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none fixed inset-0 w-full h-full z-[1] ${
        isLight ? '' : 'mix-blend-screen'
      }`}
    />
  );
};
