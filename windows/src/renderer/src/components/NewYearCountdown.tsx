import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, PartyPopper, Sparkles, X } from 'lucide-react';

interface NewYearCountdownProps {
  isLight: boolean;
  isNinja: boolean;
  timeZoneLabel?: string;
}

interface CountdownParts {
  targetYear: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalRemainingMs: number;
  yearProgressPercent: number;
  isNewYearDay: boolean;
  celebratedYear: number;
}

interface FireworkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

const FIREWORK_COLORS = [
  '#38bdf8',
  '#f472b6',
  '#facc15',
  '#a78bfa',
  '#34d399',
  '#fb923c',
  '#f8fafc',
];

function computeCountdown(now: Date): CountdownParts {
  const curYear = now.getFullYear();
  const isNewYearDay = now.getMonth() === 0 && now.getDate() === 1;
  const targetYear = curYear + 1;
  const startOfYear = new Date(curYear, 0, 1, 0, 0, 0, 0).getTime();
  const nextNewYear = new Date(targetYear, 0, 1, 0, 0, 0, 0).getTime();
  const nowMs = now.getTime();
  const totalRemainingMs = Math.max(0, nextNewYear - nowMs);

  const totalSec = Math.floor(totalRemainingMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const yearSpan = Math.max(1, nextNewYear - startOfYear);
  const yearProgressPercent = Math.min(
    100,
    Math.max(0, ((nowMs - startOfYear) / yearSpan) * 100)
  );

  return {
    targetYear,
    days,
    hours,
    minutes,
    seconds,
    totalRemainingMs,
    yearProgressPercent,
    isNewYearDay,
    celebratedYear: curYear,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Full-screen 60fps HTML5 Canvas Fireworks overlay (auto-triggers at 00:00:00 New Year or on preview click;
 * zero CPU usage when inactive).
 */
const FireworksOverlay: React.FC<{
  year: number;
  onStop: () => void;
}> = ({ year, onStop }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: FireworkParticle[] = [];

    const spawnBurst = (cx?: number, cy?: number) => {
      const x = cx ?? width * (0.14 + Math.random() * 0.72);
      const y = cy ?? height * (0.14 + Math.random() * 0.42);
      const count = 48 + Math.floor(Math.random() * 34);
      const primaryColor = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      const secondaryColor = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = 1.8 + Math.random() * 5.2;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.8 + Math.random() * 2.4,
          color: i % 3 === 0 ? secondaryColor : primaryColor,
          trail: [],
        });
      }
    };

    // Launch an immediate celebratory salvo
    spawnBurst(width * 0.3, height * 0.28);
    spawnBurst(width * 0.7, height * 0.24);
    spawnBurst(width * 0.5, height * 0.2);

    let lastSpawn = performance.now();

    const frame = (now: number) => {
      ctx.clearRect(0, 0, width, height);

      if (now - lastSpawn > 520 && particles.length < 480) {
        spawnBurst();
        lastSpawn = now;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();

        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.982;
        p.vy = p.vy * 0.982 + 0.055; // gentle gravity
        p.alpha -= p.decay;

        if (p.alpha <= 0.02) {
          particles.splice(i, 1);
          continue;
        }

        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let t = 1; t < p.trail.length; t++) {
            ctx.lineTo(p.trail[t].x, p.trail[t].y);
          }
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = p.alpha * 0.45;
          ctx.lineWidth = Math.max(1, p.size * 0.7);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="fixed top-24 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-3 px-5 py-2.5 rounded-full bg-slate-950/85 border border-amber-400/50 text-amber-100 shadow-2xl shadow-amber-500/20 backdrop-blur-xl">
        <PartyPopper className="w-5 h-5 text-amber-300 animate-bounce" />
        <span className="text-sm font-extrabold tracking-wide bg-gradient-to-r from-amber-200 via-pink-300 to-sky-300 bg-clip-text text-transparent">
          🎉 {year} 新年快樂！Happy New Year!
        </span>
        <button
          type="button"
          onClick={onStop}
          className="ml-1 p-1 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
          title="關閉煙火特效"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const NewYearCountdown: React.FC<NewYearCountdownProps> = ({
  isLight,
  isNinja,
  timeZoneLabel,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [collapsed, setCollapsed] = useState(false);
  const [fireworksYear, setFireworksYear] = useState<number | null>(null);
  const celebratedRef = useRef<number | null>(null);

  const info = useMemo(() => computeCountdown(now), [now]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = new Date();
      setNow(current);
      // Automatically fire fireworks when the clock crosses Jan 1 00:00:00!
      if (
        current.getMonth() === 0 &&
        current.getDate() === 1 &&
        current.getHours() === 0 &&
        current.getMinutes() < 5 &&
        celebratedRef.current !== current.getFullYear()
      ) {
        celebratedRef.current = current.getFullYear();
        setFireworksYear(current.getFullYear());
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, []);

  // Auto-stop preview fireworks after 22s so it stays polite
  useEffect(() => {
    if (!fireworksYear) return;
    const stopTimer = window.setTimeout(() => {
      setFireworksYear(null);
    }, 22000);
    return () => window.clearTimeout(stopTimer);
  }, [fireworksYear]);

  const isFinalTenSeconds =
    info.days === 0 && info.hours === 0 && info.minutes === 0 && info.seconds <= 10;

  const isFinalDay = info.days === 0;

  const cardSurface = isNinja
    ? 'bg-[#130c22]/80 border-purple-400/30 text-purple-100'
    : isLight
      ? 'bg-white/85 border-amber-300/65 text-slate-900 shadow-lg shadow-amber-500/10'
      : 'bg-[#0d1527]/78 border-amber-400/30 text-slate-100 shadow-xl shadow-sky-950/40';

  const digitBox = isLight
    ? 'bg-gradient-to-b from-amber-50 to-white border-amber-200/80 text-slate-900'
    : 'bg-gradient-to-b from-white/10 to-white/[0.03] border-white/15 text-white';

  return (
    <>
      {fireworksYear && (
        <FireworksOverlay year={fireworksYear} onStop={() => setFireworksYear(null)} />
      )}

      <div className="mt-4 w-full max-w-[540px] mx-auto">
        {collapsed ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-xl text-xs font-semibold transition hover:scale-[1.02] ${cardSurface}`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {info.isNewYearDay
                  ? `🎉 ${info.celebratedYear} 新年快樂！`
                  : `距離 ${info.targetYear} 跨年還有 ${info.days > 0 ? `${info.days} 天 ` : ''}${pad2(info.hours)}:${pad2(info.minutes)}:${pad2(info.seconds)}`}
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>
          </div>
        ) : (
          <div
            className={`relative rounded-2xl border backdrop-blur-xl px-4 py-3 transition-all ${cardSurface} ${
              isFinalTenSeconds ? 'ring-2 ring-amber-400/80 animate-pulse' : ''
            }`}
          >
            {/* Header row */}
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-400 via-pink-500 to-sky-500 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold tracking-wide truncate flex items-center gap-1.5">
                    <span>
                      {info.isNewYearDay
                        ? `🎉 ${info.celebratedYear} 新年快樂！距離 ${info.targetYear} 跨年`
                        : `${info.targetYear} 跨年倒數`}
                    </span>
                    {isFinalDay && !info.isNewYearDay && (
                      <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-rose-500/20 text-rose-400 border border-rose-400/30">
                        就是今晚！
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] opacity-60 truncate">
                    時區 {timeZoneLabel || Intl.DateTimeFormat().resolvedOptions().timeZone} ・{' '}
                    {now.getFullYear()} 年進度 {info.yearProgressPercent.toFixed(2)}%
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setFireworksYear(
                      fireworksYear
                        ? null
                        : info.isNewYearDay
                          ? info.celebratedYear
                          : info.targetYear
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold transition ${
                    fireworksYear
                      ? 'bg-amber-500 text-slate-950'
                      : isLight
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-400/25'
                  }`}
                  title="預覽跨年煙火特效"
                >
                  <PartyPopper className="w-3 h-3" />
                  <span>{fireworksYear ? '停止煙火' : '放煙火'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:bg-white/10 transition"
                  title="收合跨年倒數"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Countdown Digits */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '天 DAYS', val: String(info.days).padStart(2, '0') },
                { label: '時 HRS', val: pad2(info.hours) },
                { label: '分 MIN', val: pad2(info.minutes) },
                { label: '秒 SEC', val: pad2(info.seconds) },
              ].map((cell) => (
                <div
                  key={cell.label}
                  className={`rounded-xl border py-2 px-1 text-center ${digitBox}`}
                >
                  <div
                    className={`text-xl sm:text-2xl font-black font-mono tabular-nums leading-none ${
                      isFinalTenSeconds
                        ? 'text-amber-400'
                        : 'bg-gradient-to-r from-amber-400 via-pink-400 to-sky-400 bg-clip-text text-transparent'
                    }`}
                  >
                    {cell.val}
                  </div>
                  <div className="text-[9px] font-semibold tracking-wider opacity-55 mt-1">
                    {cell.label}
                  </div>
                </div>
              ))}
            </div>

            {/* Year Progress Bar */}
            <div className="mt-2.5 h-1.5 rounded-full bg-current/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-violet-400 to-amber-400 transition-all duration-500"
                style={{ width: `${info.yearProgressPercent}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
};
