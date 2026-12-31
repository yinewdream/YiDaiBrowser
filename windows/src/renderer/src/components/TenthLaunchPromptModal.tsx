import React, { useState } from 'react';
import { CheckCircle2, Globe, Power, Sparkles, X } from 'lucide-react';
import { SystemIntegrationInfo } from '@shared/types';

interface TenthLaunchPromptModalProps {
  system: SystemIntegrationInfo;
  isLight: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

export const TenthLaunchPromptModal: React.FC<TenthLaunchPromptModalProps> = ({
  system,
  isLight,
  onClose,
  onToast,
}) => {
  const [wantAutoStart, setWantAutoStart] = useState(!system.openAtLogin);
  const [wantDefaultBrowser, setWantDefaultBrowser] = useState(!system.isDefaultBrowser);
  const [applying, setApplying] = useState(false);

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.04] border-white/10';

  const handleApply = async () => {
    setApplying(true);
    try {
      const doneNotes: string[] = [];
      if (wantAutoStart && !system.openAtLogin) {
        const res = await window.yidai.system.setOpenAtLogin(true);
        if (res.ok && res.enabled) {
          doneNotes.push('已開啟開機自動啟動');
        }
      }
      if (wantDefaultBrowser && !system.isDefaultBrowser) {
        const res = await window.yidai.system.setDefaultBrowser();
        if (res.message) doneNotes.push(res.message);
      }
      await window.yidai.system.dismissTenthLaunchPrompt(true);
      if (doneNotes.length > 0) {
        onToast('success', '系統整合設定已更新', doneNotes.join('・'));
      }
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const handleLater = async () => {
    await window.yidai.system.dismissTenthLaunchPrompt(false);
    onClose();
  };

  const handleNever = async () => {
    await window.yidai.system.dismissTenthLaunchPrompt(true);
    onToast('info', '已記住你的選擇', '隨時可在「設定 → 系統整合」手動調整');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={() => void handleLater()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-[490px] rounded-3xl border shadow-2xl overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-sky-500/20 to-violet-500/20 border border-sky-400/35 text-sky-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">
                感謝你已第 {system.launchCount} 次開啟揖代虛界！
              </h2>
              <p className="text-xs opacity-65">
                要不要把 YiDai Browser 設為更順手的日常主力瀏覽器？
              </p>
            </div>
          </div>
          <button
            onClick={() => void handleLater()}
            className="p-2 rounded-xl hover:bg-white/10"
            title="稍後再說"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Options */}
        <div className="p-6 space-y-3 text-xs">
          <label
            className={`flex items-start justify-between gap-3 p-4 rounded-2xl border cursor-pointer transition ${cardBg} ${
              wantAutoStart && !system.openAtLogin ? 'ring-1 ring-sky-400/60 border-sky-400/40' : ''
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                <Power className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-sm flex items-center gap-1.5">
                  開機自動啟動 YiDai Browser
                  {system.openAtLogin && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" /> 已開啟
                    </span>
                  )}
                </div>
                <p className="opacity-65 mt-0.5 leading-relaxed">
                  電腦開機後自動在背景準備好你的揖代虛界首頁與常用分頁（預設為關閉）。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              disabled={system.openAtLogin}
              checked={system.openAtLogin || wantAutoStart}
              onChange={(e) => setWantAutoStart(e.target.checked)}
              className="w-4 h-4 mt-1 accent-sky-500 shrink-0"
            />
          </label>

          <label
            className={`flex items-start justify-between gap-3 p-4 rounded-2xl border cursor-pointer transition ${cardBg} ${
              wantDefaultBrowser && !system.isDefaultBrowser
                ? 'ring-1 ring-violet-400/60 border-violet-400/40'
                : ''
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0 mt-0.5">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <div className="font-bold text-sm flex items-center gap-1.5">
                  設為系統預設瀏覽器
                  {system.isDefaultBrowser && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                      <CheckCircle2 className="w-3 h-3" /> 已設為預設
                    </span>
                  )}
                </div>
                <p className="opacity-65 mt-0.5 leading-relaxed">
                  在 Discord、LINE 或其他軟體點擊網址連結時，直接以 YiDai Browser 開啟。
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              disabled={system.isDefaultBrowser}
              checked={system.isDefaultBrowser || wantDefaultBrowser}
              onChange={(e) => setWantDefaultBrowser(e.target.checked)}
              className="w-4 h-4 mt-1 accent-violet-500 shrink-0"
            />
          </label>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
            <button
              type="button"
              onClick={() => void handleNever()}
              className="px-3 h-9 rounded-xl opacity-65 hover:opacity-100 hover:bg-white/10 transition"
            >
              不再提示
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleLater()}
                className="px-3.5 h-9 rounded-xl bg-white/5 hover:bg-white/15 font-semibold transition"
              >
                稍後再說
              </button>
              <button
                type="button"
                disabled={applying || (!wantAutoStart && !wantDefaultBrowser)}
                onClick={() => void handleApply()}
                className="px-5 h-9 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold shadow-lg shadow-sky-500/25 hover:opacity-95 transition disabled:opacity-45"
              >
                {applying ? '套用中...' : '立即套用'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
