import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Download,
  Eraser,
  EyeOff,
  FileText,
  FolderKanban,
  Moon,
  MousePointer2,
  Shield,
  Sparkles,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { ThemeMode } from '@shared/types';

interface OnboardingModalProps {
  theme: ThemeMode;
  onSelectTheme: (theme: ThemeMode) => void;
  onFinish: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  theme,
  onSelectTheme,
  onFinish,
}) => {
  const [step, setStep] = useState(0);
  const isLight = theme === 'light';
  const totalSteps = 4;

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0c1324] text-slate-100 border-slate-700/70';

  const cardSurface = isLight
    ? 'bg-slate-100/90 border-slate-200'
    : 'bg-white/[0.04] border-white/10';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div
        className={`animate-modal-in w-full max-w-[700px] rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${modalBg}`}
      >
        {/* Top Progress Bar */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {Array.from({ length: totalSteps }).map((_, idx) => (
              <button
                key={idx}
                onClick={() => setStep(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === step
                    ? 'w-10 yidai-prism-line'
                    : idx < step
                      ? 'w-5 bg-sky-400/70'
                      : 'w-5 bg-slate-500/30'
                }`}
                aria-label={`步驟 ${idx + 1}`}
              />
            ))}
          </div>
          <button
            onClick={onFinish}
            className="inline-flex items-center gap-1 text-xs opacity-60 hover:opacity-100 px-2.5 py-1 rounded-xl hover:bg-white/10 transition"
          >
            <span>略過教學</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Step Content */}
        <div key={step} className="animate-modal-in px-7 py-4 min-h-[370px] flex flex-col justify-between">
          {step === 0 && (
            <div className="flex flex-col items-center text-center space-y-5 py-2">
              <div className="relative animate-float">
                <img
                  src={isLight ? './assets/logo-light.png' : './assets/logo-dark.png'}
                  alt="YiDai Browser Logo"
                  className="w-24 h-24 object-contain drop-shadow-[0_12px_28px_rgba(56,189,248,0.3)]"
                />
              </div>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 text-sky-400 text-[11px] font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  歡迎初次使用 ・ 小揖資訊服務
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight">
                  歡迎來到 YiDai Browser（揖代虛界）
                </h2>
                <p className="text-xs opacity-70 max-w-md mx-auto leading-relaxed">
                  只要 30 秒，帶你快速認識專屬的沉浸式介面、動畫滑動控制列、忍者模式與 Discord 個人化玩法！先挑選你喜歡的外觀主題吧：
                </p>
              </div>

              {/* Instant Interactive Theme Picker with Both Logos */}
              <div className="grid grid-cols-2 gap-3 w-full max-w-md pt-1">
                <button
                  onClick={() => onSelectTheme('dark')}
                  className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                    !isLight
                      ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400'
                      : 'border-current/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-[#07090f] flex items-center justify-center p-1.5 shrink-0">
                    <img src="./assets/logo-dark.png" alt="黑暗主題" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5 text-sky-400" />
                      黑暗主題
                    </div>
                    <div className="text-[11px] opacity-60">白色青暈 Logo</div>
                  </div>
                </button>

                <button
                  onClick={() => onSelectTheme('light')}
                  className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                    isLight
                      ? 'border-violet-500 bg-violet-500/15 ring-1 ring-violet-500'
                      : 'border-current/15 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0">
                    <img src="./assets/logo-light.png" alt="明亮主題" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                      明亮主題
                    </div>
                    <div className="text-[11px] opacity-60">黑色紫暈 Logo</div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-extrabold">絲滑漸進滑動控制列：網頁滿版不擋畫面</h2>
                <p className="text-xs opacity-70">
                  瀏覽網頁時自動收合；滑鼠進入視窗頂部 20% 內越接近 10% 控制列越平滑滑下（頂部鎖定不抽搐），也可按 <kbd className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 font-mono">Ctrl+L / ⌘L</kbd> 叫出！
                </p>
              </div>

              {/* Animated Miniature Browser HUD Slide Demo */}
              <div className="relative mx-auto w-full max-w-[480px] h-[185px] rounded-2xl border border-sky-400/35 bg-[#080d18] overflow-hidden shadow-2xl">
                {/* 6px Luminous Top Sensor Strip */}
                <div className="absolute top-0 inset-x-0 h-[6px] flex items-center justify-center z-10">
                  <div className="h-[3px] w-20 rounded-full yidai-prism-line" />
                </div>

                {/* Animated Sliding Mini HUD */}
                <div className="animate-demo-hud absolute top-0 inset-x-0 h-[40px] bg-slate-900/95 border-b border-sky-400/30 px-3 flex items-center gap-2 z-20">
                  <div className="w-3 h-3 rounded-full bg-sky-400" />
                  <div className="h-4 w-20 rounded-md bg-white/15" />
                  <div className="h-5 flex-1 rounded-lg bg-slate-800 border border-sky-400/40 px-2 flex items-center text-[10px] text-sky-300 font-mono">
                    https://yidai.browser
                  </div>
                  <div className="flex gap-1">
                    <div className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  </div>
                </div>

                {/* Animated Shifting Mini Webpage */}
                <div className="animate-demo-page absolute inset-x-3 top-3 bottom-3 rounded-xl bg-gradient-to-br from-slate-800/80 to-slate-900/90 border border-white/10 p-4 space-y-2.5">
                  <div className="h-3.5 w-36 rounded bg-sky-400/30" />
                  <div className="h-2.5 w-full rounded bg-white/10" />
                  <div className="h-2.5 w-4/5 rounded bg-white/10" />
                  <div className="grid grid-cols-3 gap-2 pt-2">
                    <div className="h-12 rounded-lg bg-white/5 border border-white/10" />
                    <div className="h-12 rounded-lg bg-white/5 border border-white/10" />
                    <div className="h-12 rounded-lg bg-white/5 border border-white/10" />
                  </div>
                </div>

                {/* Animated Mouse Pointer */}
                <div className="animate-demo-cursor absolute top-0 left-0 z-30 pointer-events-none text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                  <MousePointer2 className="w-5 h-5 fill-white text-slate-900" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px] text-center">
                <div className={`p-2.5 rounded-xl border ${cardSurface}`}>
                  <div className="font-bold text-sky-400">拖曳移動視窗</div>
                  <div className="opacity-65 mt-0.5">按住分頁右側空白處即可拖曳</div>
                </div>
                <div className={`p-2.5 rounded-xl border ${cardSurface}`}>
                  <div className="font-bold text-violet-400">自由拉大縮小</div>
                  <div className="opacity-65 mt-0.5">拖拉視窗四邊或角落自由縮放</div>
                </div>
                <div className={`p-2.5 rounded-xl border ${cardSurface}`}>
                  <div className="font-bold text-emerald-400">想常駐也能釘選</div>
                  <div className="opacity-65 mt-0.5">按工具列圖釘鈕可隨時固定</div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-extrabold">隱私守護 × 一鍵收藏清單</h2>
                <p className="text-xs opacity-70">
                  所有最常用的神工具都放在網址列伸手可及的地方
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className={`p-4 rounded-2xl border space-y-1.5 ${cardSurface}`}>
                  <div className="flex items-center gap-2 font-bold text-sm text-purple-400">
                    <EyeOff className="w-4 h-4" />
                    忍者模式（Ctrl+Shift+N）
                  </div>
                  <p className="text-xs opacity-70 leading-relaxed">
                    獨立無痕記憶體視窗，關閉即銷毀全部痕跡，且絕不寫入首頁常用網頁。
                  </p>
                </div>

                <div className={`p-4 rounded-2xl border space-y-1.5 ${cardSurface}`}>
                  <div className="flex items-center gap-2 font-bold text-sm text-emerald-400">
                    <Shield className="w-4 h-4" />
                    廣告過濾開關
                  </div>
                  <p className="text-xs opacity-70 leading-relaxed">
                    網址列內建即時盾牌開關與攔截數統計，還能在設定新增自訂封鎖網域。
                  </p>
                </div>

                <div className={`p-4 rounded-2xl border space-y-1.5 ${cardSurface}`}>
                  <div className="flex items-center gap-2 font-bold text-sm text-sky-400">
                    <Wrench className="w-4 h-4" />
                    <Clock className="w-4 h-4 text-violet-400" />
                    工具清單 & 稍後瀏覽
                  </div>
                  <p className="text-xs opacity-70 leading-relaxed">
                    逛到好網站時，點網址列的「扳手」或「時鐘」即可一鍵收藏分類，隨時快速開啟。
                  </p>
                </div>

                <div className={`p-4 rounded-2xl border space-y-1.5 ${cardSurface}`}>
                  <div className="flex items-center gap-2 font-bold text-sm text-rose-400">
                    <Eraser className="w-4 h-4" />
                    一鍵刪除瀏覽紀錄
                  </div>
                  <p className="text-xs opacity-70 leading-relaxed">
                    控制列與首頁皆有一鍵清除按鈕，瞬間清空歷史紀錄，零等待不囉嗦。
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <h2 className="text-xl font-extrabold">情境設定檔 × 可拉檔下載列 × Discord 專屬玩法</h2>
                <p className="text-xs opacity-70">
                  從「主頁右上角設定」就能自訂左右對稱捷徑，登入 Discord 再解鎖圖片背景、音樂與 RPC！
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Animated File Drag Demo */}
                <div className={`p-4 rounded-2xl border space-y-2.5 ${cardSurface}`}>
                  <div className="flex items-center gap-2 font-bold text-sm text-sky-400">
                    <Download className="w-4 h-4" />
                    底部常駐可拖拉下載列
                  </div>
                  <div className="relative h-[118px] rounded-xl bg-slate-950/80 border border-white/10 overflow-hidden p-2.5 flex flex-col justify-between">
                    <div className="self-end px-2.5 py-1.5 rounded-lg border border-dashed border-sky-400/50 text-[10px] text-sky-300 bg-sky-500/10">
                      桌面 / Discord / 資料夾
                    </div>
                    <div className="animate-demo-drag inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-emerald-400/50 text-white text-[11px] font-semibold w-fit shadow-lg">
                      <FileText className="w-3.5 h-3.5 text-emerald-400" />
                      <span>報告.pdf</span>
                    </div>
                  </div>
                  <p className="text-[11px] opacity-65">
                    下載完成直接按住底部卡片拖出，即可拉進桌面或聊天室！
                  </p>
                </div>

                {/* Profiles + Discord Unlocks */}
                <div className={`p-4 rounded-2xl border space-y-2.5 flex flex-col justify-between ${cardSurface}`}>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm text-violet-400">
                      <FolderKanban className="w-4 h-4" />
                      工作 / 休閒 / 開發 / 學習設定檔
                    </div>
                    <p className="text-xs opacity-70 leading-relaxed">
                      主頁左上角一鍵切換不同場景與左右對稱捷徑，還能自訂名稱、Icon 與代表色。
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-[#5865F2]/15 border border-[#5865F2]/35 space-y-1">
                    <div className="text-xs font-bold text-[#8ea1e1]">登入 Discord 解鎖隱藏玩法</div>
                    <div className="text-[11px] opacity-80 leading-relaxed">
                      到主頁右上角「主頁設定」開啟：自訂圖片背景、MP3 / YouTube / Spotify 主頁音樂、以及 Discord RPC 小工具！
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-7 py-4 border-t border-current/10 flex items-center justify-between">
          <button
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl text-xs font-semibold hover:bg-white/10 disabled:opacity-30 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            上一步
          </button>

          <span className="text-xs opacity-50 font-mono">
            {step + 1} / {totalSteps}
          </span>

          {step < totalSteps - 1 ? (
            <button
              onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
              className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white text-xs font-bold hover:opacity-95 transition shadow-lg shadow-sky-500/25"
            >
              下一步
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={onFinish}
              className="inline-flex items-center gap-1.5 px-6 h-10 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white text-xs font-bold hover:opacity-95 transition shadow-lg shadow-emerald-500/25"
            >
              <Check className="w-4 h-4" />
              開始探索揖代虛界！
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
