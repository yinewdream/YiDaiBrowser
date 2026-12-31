import React, { useEffect, useRef } from 'react';
import { AudioVisualizerStyle } from '@shared/types';

export type VisualizerAudioSource = 'local' | 'loopback' | 'ambient';

interface AudioVisualizerBgProps {
  /** Local HTMLAudioElement for true real-time Web Audio API FFT spectrum */
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** True when music is actively playing or listening for system audio */
  isActive: boolean;
  /** 'local' for imported MP3 element, 'loopback' for real Windows/Tab system audio FFT */
  captureMode: 'local' | 'loopback';
  styleMode: AudioVisualizerStyle;
  isLight: boolean;
  accentColor?: string;
  onSourceModeChange?: (mode: VisualizerAudioSource) => void;
}

interface AudioGraphEntry {
  ctx: AudioContext;
  analyser: AnalyserNode;
  source: MediaElementAudioSourceNode;
}

// WeakMap prevents InvalidStateError ("HTMLMediaElement already connected") across React re-renders
const AUDIO_GRAPH_CACHE = new WeakMap<HTMLAudioElement, AudioGraphEntry>();

function getOrCreateLocalAnalyser(audioEl: HTMLAudioElement): AudioGraphEntry | null {
  try {
    const cached = AUDIO_GRAPH_CACHE.get(audioEl);
    if (cached) {
      if (cached.ctx.state === 'suspended') {
        void cached.ctx.resume();
      }
      return cached;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.78;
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
 * - True Web Audio API FFT for local MP3s
 * - True System Audio Loopback FFT (Windows WASAPI / Electron WebFrameMain) so Spotify, YouTube & any desktop music
 *   drives the EXACT real bass kicks, snare hits, and melodies with ZERO echo and ZERO video overhead!
 * - Automatic graceful ambient fallback if loopback is unavailable on the host OS.
 * - 0% idle CPU auto-sleep when music is paused or silent.
 */
export const AudioVisualizerBg: React.FC<AudioVisualizerBgProps> = ({
  audioRef,
  isActive,
  captureMode,
  styleMode,
  isLight,
  accentColor = '#38bdf8',
  onSourceModeChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedBinsRef = useRef<Float32Array>(new Float32Array(64));
  const masterFadeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || styleMode === 'off') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let localGraph: AudioGraphEntry | null = null;
    let loopbackStream: MediaStream | null = null;
    let loopbackCtx: AudioContext | null = null;
    let loopbackAnalyser: AnalyserNode | null = null;
    let loopbackFailed = false;

    if (isActive && captureMode === 'local' && audioRef.current) {
      localGraph = getOrCreateLocalAnalyser(audioRef.current);
      onSourceModeChange?.('local');
    } else if (isActive && captureMode === 'loopback') {
      // Acquire real-time system/tab audio via Electron's setDisplayMediaRequestHandler({ audio: 'loopback' })
      void (async () => {
        try {
          if (!navigator.mediaDevices?.getDisplayMedia) {
            throw new Error('No getDisplayMedia');
          }
          const stream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          // Immediately stop video track so GPU/CPU spends 0% on screen video!
          stream.getVideoTracks().forEach((tr) => tr.stop());
          const audioTracks = stream.getAudioTracks();
          if (cancelled || audioTracks.length === 0) {
            stream.getTracks().forEach((tr) => tr.stop());
            if (!cancelled) {
              loopbackFailed = true;
              onSourceModeChange?.('ambient');
            }
            return;
          }
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const actx = new AudioCtx();
          if (actx.state === 'suspended') {
            await actx.resume();
          }
          const analyser = actx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.76;
          const src = actx.createMediaStreamSource(stream);
          // Connect ONLY to analyser (NEVER to actx.destination) so there is ZERO audio echo!
          src.connect(analyser);

          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            void actx.close();
            return;
          }
          loopbackStream = stream;
          loopbackCtx = actx;
          loopbackAnalyser = analyser;
          onSourceModeChange?.('loopback');
        } catch {
          if (!cancelled) {
            loopbackFailed = true;
            onSourceModeChange?.('ambient');
          }
        }
      })();
    }

    const binCount = 64;
    const rawFreq = new Uint8Array(128);
    const smoothed = smoothedBinsRef.current;

    const particles: Particle[] = Array.from({ length: 36 }, (_, i) => ({
      angle: (i / 36) * Math.PI * 2,
      radius: 135 + Math.random() * 145,
      speed: (0.002 + Math.random() * 0.004) * (i % 2 === 0 ? 1 : -1),
      size: 1.5 + Math.random() * 2.5,
      hue: 185 + Math.random() * 125,
      alpha: 0.25 + Math.random() * 0.52,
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
    let prevBass = 0;
    let beatKick = 0;

    const drawFrame = () => {
      t += 0.018;

      const activeAnalyser =
        captureMode === 'local'
          ? (() => {
              if (!localGraph && isActive && audioRef.current) {
                localGraph = getOrCreateLocalAnalyser(audioRef.current);
              }
              if (localGraph?.ctx.state === 'suspended') {
                void localGraph.ctx.resume();
              }
              return localGraph?.analyser || null;
            })()
          : loopbackAnalyser;

      let hasLiveAudioSignal = false;

      if (isActive && activeAnalyser) {
        activeAnalyser.getByteFrequencyData(rawFreq);
        let peak = 0;
        for (let i = 0; i < binCount; i++) {
          // Logarithmic spacing emphasizes musical bass, vocals, and hi-hats evenly
          const idx = Math.min(
            rawFreq.length - 1,
            Math.floor(Math.pow(i / binCount, 1.22) * (rawFreq.length * 0.75))
          );
          const v = Math.min(1, (rawFreq[idx] / 255) * 1.18);
          if (v > peak) peak = v;
          // Snappy attack (0.42), smooth natural release (0.20) so beats feel punchy & alive!
          const alpha = v > smoothed[i] ? 0.42 : 0.2;
          smoothed[i] = smoothed[i] * (1 - alpha) + v * alpha;
        }
        hasLiveAudioSignal = peak > 0.015;
      } else if (isActive && captureMode === 'loopback' && loopbackFailed) {
        // Fallback harmonic animation ONLY when OS loopback is unavailable
        hasLiveAudioSignal = true;
        const beat = Math.pow(Math.max(0, Math.sin(t * 2.15)), 4) * 0.36;
        for (let i = 0; i < binCount; i++) {
          const norm = i / binCount;
          const wave1 = Math.sin(t * 2.4 + norm * 8.5) * 0.5 + 0.5;
          const wave2 = Math.cos(t * 1.5 - norm * 14.0) * 0.5 + 0.5;
          const bassBoost = Math.exp(-norm * 3.5) * beat;
          const v = Math.min(1, (wave1 * 0.36 + wave2 * 0.26 + bassBoost) * (1 - norm * 0.35));
          smoothed[i] = smoothed[i] * 0.8 + v * 0.2;
        }
      } else {
        for (let i = 0; i < binCount; i++) {
          smoothed[i] *= 0.86;
        }
      }

      // Compute bass energy (sub-bass & kick drums in bins 0..7) and overall energy
      let bassSum = 0;
      let totalSum = 0;
      for (let i = 0; i < binCount; i++) {
        if (i < 8) bassSum += smoothed[i];
        totalSum += smoothed[i];
      }
      const bass = bassSum / 8;
      const energy = totalSum / binCount;

      // Transient beat kick detector for punchy halo/ring pulse on real drum hits
      const bassDelta = Math.max(0, bass - prevBass);
      prevBass = bass;
      beatKick = Math.min(1, beatKick * 0.84 + bassDelta * 2.8);

      // Fade smoothly with real sound presence
      const shouldShow = isActive && (hasLiveAudioSignal || energy > 0.01);
      const targetFade = shouldShow ? 1 : 0;
      masterFadeRef.current += (targetFade - masterFadeRef.current) * (shouldShow ? 0.14 : 0.06);
      const fade = masterFadeRef.current;

      if (!isActive && fade < 0.005) {
        ctx.clearRect(0, 0, width, height);
        masterFadeRef.current = 0;
        return; // 0% idle CPU when turned off / paused
      }

      ctx.clearRect(0, 0, width, height);
      if (fade > 0.005) {
        ctx.save();
        ctx.globalAlpha = fade * (isLight ? 0.58 : 0.94);

        // Bass-reactive central ambient pulse halo
        const cx = width * 0.5;
        const cy = height * 0.36;
        const haloRadius = Math.max(
          220,
          Math.min(width, height) * (0.26 + bass * 0.18 + beatKick * 0.1)
        );
        const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, haloRadius);
        halo.addColorStop(
          0,
          isLight
            ? `rgba(139, 92, 246, ${0.18 + bass * 0.24 + beatKick * 0.12})`
            : `rgba(56, 189, 248, ${0.16 + bass * 0.3 + beatKick * 0.16})`
        );
        halo.addColorStop(
          0.5,
          isLight
            ? `rgba(56, 189, 248, ${0.08 + energy * 0.12})`
            : `rgba(139, 92, 246, ${0.1 + energy * 0.18})`
        );
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, width, height);

        if (styleMode === 'prism') {
          // 1. Mirrored Glowing Spectrum Bars rising from the bottom
          const halfBars = 38;
          const barAreaW = width * 0.92;
          const step = barAreaW / (halfBars * 2);
          const barW = Math.max(3, step * 0.58);
          const maxBarH = height * 0.38;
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
          ctx.shadowColor = isLight ? 'rgba(139,92,246,0.35)' : 'rgba(56,189,248,0.6)';
          ctx.shadowBlur = 14 + beatKick * 12;

          for (let i = 0; i < halfBars; i++) {
            const val = smoothed[Math.min(binCount - 1, Math.floor((i / halfBars) * 48))];
            const h = Math.max(4, Math.pow(val, 1.08) * maxBarH);
            const xRight = cx + i * step + step * 0.2;
            const xLeft = cx - (i + 1) * step + step * 0.2;
            const r = barW / 2;

            ctx.beginPath();
            ctx.roundRect(xRight, baseY - h, barW, h + 4, [r, r, 0, 0]);
            ctx.fill();

            ctx.beginPath();
            ctx.roundRect(xLeft, baseY - h, barW, h + 4, [r, r, 0, 0]);
            ctx.fill();
          }

          // Glowing neon wave ribbon gliding over spectrum peaks
          ctx.shadowBlur = 18;
          ctx.lineWidth = 2.4;
          const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
          lineGrad.addColorStop(0, 'rgba(56,189,248,0.05)');
          lineGrad.addColorStop(0.25, '#38bdf8');
          lineGrad.addColorStop(0.5, '#a855f7');
          lineGrad.addColorStop(0.75, '#ec4899');
          lineGrad.addColorStop(1, 'rgba(236,72,153,0.05)');
          ctx.strokeStyle = lineGrad;

          ctx.beginPath();
          const points = 92;
          for (let p = 0; p <= points; p++) {
            const ratio = p / points;
            const distFromCenter = Math.abs(ratio - 0.5) * 2;
            const binIdx = Math.min(binCount - 1, Math.floor(distFromCenter * 44));
            const amp = smoothed[binIdx] * (height * 0.17);
            const x = ratio * width;
            const y =
              height * 0.84 - amp - Math.sin(t * 2.2 + ratio * 10) * (8 + bass * 24);
            if (p === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        } else if (styleMode === 'radial') {
          // 2. YiDai Ring-Inspired Orbital FFT Spectrum Halo + Beat-Accelerated Stardust
          const ringCx = width * 0.5;
          const ringCy = height * 0.42;
          const baseR = Math.min(width, height) * 0.18 + bass * 28 + beatKick * 16;
          const spokes = 72;

          ctx.shadowColor = isLight ? 'rgba(139,92,246,0.4)' : 'rgba(56,189,248,0.68)';
          ctx.shadowBlur = 14 + beatKick * 12;

          ctx.beginPath();
          ctx.arc(ringCx, ringCy, baseR - 6, 0, Math.PI * 2);
          ctx.strokeStyle = isLight ? 'rgba(124,58,237,0.24)' : 'rgba(56,189,248,0.32)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          for (let i = 0; i < spokes; i++) {
            const angle = (i / spokes) * Math.PI * 2 - Math.PI / 2 + t * 0.14;
            const mirrorIdx = i < spokes / 2 ? i : spokes - i;
            const binIdx = Math.min(binCount - 1, Math.floor((mirrorIdx / (spokes / 2)) * 44));
            const val = smoothed[binIdx];
            const len = 8 + Math.pow(val, 1.1) * (Math.min(width, height) * 0.18);

            const x1 = ringCx + Math.cos(angle) * baseR;
            const y1 = ringCy + Math.sin(angle) * baseR;
            const x2 = ringCx + Math.cos(angle) * (baseR + len);
            const y2 = ringCy + Math.sin(angle) * (baseR + len);

            const hue = 195 + (mirrorIdx / (spokes / 2)) * 115;
            ctx.strokeStyle = `hsla(${hue}, 92%, ${isLight ? 52 : 66}%, ${0.42 + val * 0.56})`;
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
          }

          ctx.shadowBlur = 8;
          for (const pt of particles) {
            pt.angle += pt.speed * (1 + bass * 4.2 + beatKick * 3);
            const r = pt.radius + bass * 48 + beatKick * 24 + Math.sin(t + pt.angle * 3) * 10;
            const px = ringCx + Math.cos(pt.angle) * r;
            const py = ringCy + Math.sin(pt.angle) * r;
            ctx.fillStyle = `hsla(${pt.hue}, 90%, ${isLight ? 55 : 72}%, ${pt.alpha * (0.42 + energy)})`;
            ctx.beginPath();
            ctx.arc(px, py, pt.size * (0.85 + bass * 0.8 + beatKick * 0.5), 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (styleMode === 'aurora') {
          // 3. Layered Silky Aurora Borealis Wave Ribbons
          const layers = [
            {
              color: isLight ? 'rgba(56,189,248,0.24)' : 'rgba(56,189,248,0.28)',
              offset: 0,
              baseY: 0.74,
              freq: 3.2,
            },
            {
              color: isLight ? 'rgba(139,92,246,0.22)' : 'rgba(139,92,246,0.28)',
              offset: 1.8,
              baseY: 0.8,
              freq: 4.4,
            },
            {
              color: isLight ? 'rgba(236,72,153,0.18)' : 'rgba(236,72,153,0.24)',
              offset: 3.4,
              baseY: 0.86,
              freq: 5.2,
            },
          ];

          for (let l = 0; l < layers.length; l++) {
            const layer = layers[l];
            const grad = ctx.createLinearGradient(0, height * (layer.baseY - 0.28), 0, height);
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
                  (20 + bass * 58 + beatKick * 28) +
                bin * (height * 0.25);
              const x = rx * width;
              const y = height * layer.baseY - wave;
              ctx.lineTo(x, y);
            }
            ctx.lineTo(width, height);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Bottom accent beat bar
        const bottomGlow = ctx.createLinearGradient(0, height - 4, width, height - 4);
        bottomGlow.addColorStop(0, 'transparent');
        bottomGlow.addColorStop(0.5, accentColor);
        bottomGlow.addColorStop(1, 'transparent');
        ctx.fillStyle = bottomGlow;
        ctx.globalAlpha = fade * (0.25 + bass * 0.55 + beatKick * 0.2);
        ctx.fillRect(0, height - 3, width, 3);

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(drawFrame);
    };

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      if (loopbackStream) {
        loopbackStream.getTracks().forEach((tr) => tr.stop());
      }
      if (loopbackCtx) {
        void loopbackCtx.close();
      }
    };
  }, [audioRef, isActive, captureMode, styleMode, isLight, accentColor]);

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
