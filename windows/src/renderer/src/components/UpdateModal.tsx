import React, { useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { BrowserSettings, UpdateStatus } from '@shared/types';

interface UpdateModalProps {
  status: UpdateStatus;
  settings: BrowserSettings;
  isLight: boolean;
  onUpdateSettings: (partial: Partial<BrowserSettings>) => Promise<void>;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  status,
  settings,
  isLight,
  onUpdateSettings,
  onClose,
  onToast,
}) => {
  const [tokenInput, setTokenInput] = useState(settings.githubUpdateToken || '');
  const [showTokenBox, setShowTokenBox] = useState(Boolean(status.requiresAuth));

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.04] border-white/10';

  const handleInstall = async () => {
    const res = await window.yidai.updater.installAndRestart();
    if (!res.ok) {
      onToast('error', '無法啟動更新程式', res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-[560px] rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">應用內更新中心</h2>
              <p className="text-xs opacity-60">
                目前版本：v{status.currentVersion}
                {status.latestVersion ? ` → 最新版本：v${status.latestVersion}` : ''}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 text-xs">
          {status.phase === 'checking' && (
            <div className={`p-6 rounded-2xl border flex items-center justify-center gap-3 ${cardBg}`}>
              <RefreshCw className="w-5 h-5 animate-spin text-sky-400" />
              <span className="text-sm font-semibold">正在檢查 GitHub 最新正式版本...</span>
            </div>
          )}

          {status.phase === 'up-to-date' && (
            <div className={`p-6 rounded-2xl border text-center space-y-2 ${cardBg}`}>
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <div className="text-sm font-bold">目前已是最新版本（v{status.currentVersion}）！</div>
              <p className="opacity-65">小揖資訊服務推出新版本時，開啟瀏覽器會自動提醒你更新。</p>
            </div>
          )}

          {(status.phase === 'available' ||
            status.phase === 'downloading' ||
            status.phase === 'downloaded') && (
            <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-emerald-400">
                  🎉 {status.releaseTitle || `發現新版本 v${status.latestVersion}`}
                </div>
                {status.assetSize ? (
                  <span className="opacity-60 font-mono">{formatBytes(status.assetSize)}</span>
                ) : null}
              </div>

              {status.releaseNotes && (
                <div className="max-h-[160px] overflow-y-auto p-3 rounded-xl bg-black/15 whitespace-pre-wrap leading-relaxed opacity-85">
                  {status.releaseNotes}
                </div>
              )}

              {status.phase === 'downloading' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span>正在下載 {status.assetName}</span>
                    <span>
                      {status.percent || 0}% · {formatBytes(status.speedBytesPerSec)}/s
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full yidai-prism-line transition-all duration-200"
                      style={{ width: `${status.percent || 0}%` }}
                    />
                  </div>
                </div>
              )}

              {status.phase === 'downloaded' && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-semibold">
                  新版本已下載完成！點擊下方按鈕即可關閉目前視窗並啟動新版安裝程式。
                </div>
              )}
            </div>
          )}

          {status.phase === 'error' && status.error && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-300 leading-relaxed">
              {status.error}
            </div>
          )}

          {/* Optional Private Repo Token Configuration */}
          <div className={`p-3.5 rounded-2xl border space-y-2 ${cardBg}`}>
            <button
              type="button"
              onClick={() => setShowTokenBox((v) => !v)}
              className="flex items-center justify-between w-full font-semibold opacity-80 hover:opacity-100"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                私人 GitHub 倉庫更新 Token（選填）
              </span>
              <span className="text-[11px] opacity-60">{showTokenBox ? '收合' : '展開設定'}</span>
            </button>

            {showTokenBox && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="ghp_...（公開倉庫無須填寫；私人倉庫填入唯讀 Token）"
                  className={`flex-1 h-8 px-2.5 rounded-xl border outline-none ${
                    isLight ? 'bg-white border-slate-300' : 'bg-white/5 border-white/10'
                  }`}
                />
                <button
                  onClick={async () => {
                    await onUpdateSettings({ githubUpdateToken: tokenInput.trim() });
                    onToast('success', '已儲存更新 Token，正在重新檢查更新...');
                    await window.yidai.updater.check(false);
                  }}
                  className="px-3 h-8 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold shrink-0"
                >
                  儲存並重查
                </button>
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              onClick={() => void window.yidai.updater.openReleasePage()}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/5 hover:bg-white/15 font-semibold transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              前往 GitHub 下載頁
            </button>

            <div className="flex items-center gap-2">
              {status.phase === 'downloading' ? (
                <button
                  onClick={() => void window.yidai.updater.cancelDownload()}
                  className="px-4 h-10 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 font-bold transition"
                >
                  取消下載
                </button>
              ) : status.phase === 'downloaded' ? (
                <button
                  onClick={() => void handleInstall()}
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white font-bold shadow-lg shadow-emerald-500/25 hover:opacity-95 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  立即重啟並安裝更新
                </button>
              ) : status.phase === 'available' ? (
                <button
                  onClick={() => void window.yidai.updater.download()}
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold shadow-lg shadow-sky-500/25 hover:opacity-95 transition"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  應用內下載 v{status.latestVersion}
                </button>
              ) : (
                <button
                  disabled={status.phase === 'checking'}
                  onClick={() => void window.yidai.updater.check(false)}
                  className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold transition disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${status.phase === 'checking' ? 'animate-spin' : ''}`} />
                  立即檢查更新
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
