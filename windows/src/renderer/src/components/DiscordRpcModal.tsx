import React, { useEffect, useState } from 'react';
import {
  Clock,
  Image as ImageIcon,
  Power,
  Radio,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  DiscordRpcConfig,
  DiscordRpcStatus,
  RpcTimestampMode,
  UserAccount,
} from '@shared/types';

interface DiscordRpcModalProps {
  activeAccount: UserAccount;
  config: DiscordRpcConfig;
  status: DiscordRpcStatus;
  isLight: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const RPC_PRESETS: Array<{ label: string; details: string; state: string; mode: RpcTimestampMode; mins?: number }> = [
  { label: '預設瀏覽', details: '正在瀏覽 揖代虛界', state: 'YiDai Browser ・ 小揖資訊服務', mode: 'elapsed' },
  { label: '工作專注', details: '專注工作中', state: '使用 YiDai Browser 工作模式', mode: 'elapsed' },
  { label: '番茄鐘 25 分', details: '🍅 番茄鐘專注倒數中', state: 'YiDai Browser 學習設定檔', mode: 'countdown', mins: 25 },
  { label: '開發寫程式', details: '撰寫程式碼與查文件中', state: 'YiDai Browser 開發設定檔', mode: 'elapsed' },
  { label: '聽歌放鬆', details: '正在主頁聽音樂放鬆', state: 'YiDai Browser 休閒模式', mode: 'elapsed' },
];

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
}

export const DiscordRpcModal: React.FC<DiscordRpcModalProps> = ({
  activeAccount,
  config,
  status,
  isLight,
  onClose,
  onToast,
}) => {
  const [draft, setDraft] = useState<DiscordRpcConfig>(config);
  const [applying, setApplying] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  const updateField = <K extends keyof DiscordRpcConfig>(key: K, val: DiscordRpcConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const handleApply = async () => {
    setApplying(true);
    try {
      const res = await window.yidai.discordRpc.apply(draft);
      if (res.active) {
        onToast('success', 'Discord RPC 已啟動並同步！', '請到電腦版 Discord 查看你的個人狀態');
      } else {
        onToast('error', 'Discord RPC 連線失敗', res.error);
      }
    } finally {
      setApplying(false);
    }
  };

  const handleDisconnect = async () => {
    await window.yidai.discordRpc.disconnect();
    onToast('info', '已清除並關閉 Discord RPC 狀態');
  };

  const handlePickImage = async (which: 'large' | 'small') => {
    const res = await window.yidai.discordRpc.pickPreviewImage();
    if (!res.ok || !res.dataUrl) return;
    if (which === 'large') {
      updateField('largeImagePreview', res.dataUrl);
    } else {
      updateField('smallImagePreview', res.dataUrl);
    }
    onToast(
      'info',
      '已匯入圖片至即時預覽',
      '若要讓其他人在 Discord 上也看到此圖，建議同時貼上公開圖片網址 (https://...) 或 Discord Asset Key'
    );
  };

  // Compute live preview timer string
  const previewTimerText = (() => {
    if (draft.timestampMode === 'none') return '';
    if (draft.timestampMode === 'countdown') {
      const total = Math.max(1, draft.countdownMinutes) * 60 - tick;
      return `${formatDuration(total)} left`;
    }
    if (draft.timestampMode === 'custom_start') {
      const elapsed = Math.max(0, draft.customStartOffsetMinutes) * 60 + tick;
      return `${formatDuration(elapsed)} elapsed`;
    }
    return `${formatDuration(tick)} elapsed`;
  })();

  const resolvedLargePreview =
    draft.largeImagePreview ||
    (draft.largeImageUrl.startsWith('http') ? draft.largeImageUrl : './assets/logo-dark.png');
  const resolvedSmallPreview =
    draft.smallImagePreview ||
    (draft.smallImageUrl.startsWith('http') ? draft.smallImageUrl : '');

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const inputCls = isLight
    ? 'bg-slate-100 border-slate-200 text-slate-900 focus:border-indigo-400'
    : 'bg-white/5 border-white/10 text-slate-100 focus:border-[#5865F2]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[920px] max-h-[88vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#5865F2] flex items-center justify-center text-white shadow-lg shadow-indigo-500/30">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>Discord 小工具 & Rich Presence (RPC)</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                    status.active
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-slate-500/15 text-slate-400'
                  }`}
                >
                  {status.active ? '● 已連線至本機 Discord' : '○ 未啟用'}
                </span>
              </h2>
              <p className="text-xs opacity-60">
                直連電腦版 Discord IPC，自由設定文字、圖片、計時/倒數時間與按鈕並即時預覽
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two-column Editor + Live Discord Card Preview */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Left Editor (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Quick Presets */}
            <div>
              <div className="font-bold mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#5865F2]" />
                一鍵情境範本
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RPC_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        details: p.details,
                        state: p.state,
                        timestampMode: p.mode,
                        countdownMinutes: p.mins ?? prev.countdownMinutes,
                      }))
                    }
                    className="px-2.5 py-1 rounded-xl bg-[#5865F2]/15 hover:bg-[#5865F2]/25 text-[#8ea1e1] font-semibold transition"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {status.error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 leading-relaxed">
                {status.error}
              </div>
            )}

            {/* Text Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Discord Application Client ID</label>
                <input
                  type="text"
                  value={draft.clientId}
                  onChange={(e) => updateField('clientId', e.target.value)}
                  placeholder="自動帶入你的 Discord Client ID（或填寫任意 Discord App ID）"
                  className={`w-full h-9 px-3 rounded-xl border outline-none font-mono ${inputCls}`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">第一行文字（Details）</label>
                <input
                  type="text"
                  value={draft.details}
                  onChange={(e) => updateField('details', e.target.value)}
                  placeholder="例如：正在瀏覽 揖代虛界"
                  className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">第二行文字（State）</label>
                <input
                  type="text"
                  value={draft.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  placeholder="例如：YiDai Browser ・ 工作模式"
                  className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={draft.syncActiveTabTitle}
                onChange={(e) => updateField('syncActiveTabTitle', e.target.checked)}
                className="w-4 h-4 accent-[#5865F2]"
              />
              <span>自動將第一行文字同步為目前瀏覽的網頁標題（忍者模式絕不同步）</span>
            </label>

            {/* Images */}
            <div className="p-3.5 rounded-2xl border border-current/10 bg-black/10 space-y-3">
              <div className="font-bold flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                圖片設定（支援匯入圖片預覽 ＋ 貼上圖片網址 / Asset Key）
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">大圖（Large Image）</span>
                    <button
                      type="button"
                      onClick={() => void handlePickImage('large')}
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                    >
                      <Upload className="w-3 h-3" />
                      匯入圖片
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draft.largeImageUrl}
                    onChange={(e) => updateField('largeImageUrl', e.target.value)}
                    placeholder="https://... 圖片網址 或 Asset Key"
                    className={`w-full h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={draft.largeImageText}
                    onChange={(e) => updateField('largeImageText', e.target.value)}
                    placeholder="大圖懸停提示文字"
                    className={`w-full h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">右下角小圖（Small Image）</span>
                    <button
                      type="button"
                      onClick={() => void handlePickImage('small')}
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                    >
                      <Upload className="w-3 h-3" />
                      匯入圖片
                    </button>
                  </div>
                  <input
                    type="text"
                    value={draft.smallImageUrl}
                    onChange={(e) => updateField('smallImageUrl', e.target.value)}
                    placeholder="https://... 圖片網址 或 Asset Key"
                    className={`w-full h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                  <input
                    type="text"
                    value={draft.smallImageText}
                    onChange={(e) => updateField('smallImageText', e.target.value)}
                    placeholder="小圖懸停提示文字"
                    className={`w-full h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                </div>
              </div>
            </div>

            {/* Timestamps */}
            <div className="p-3.5 rounded-2xl border border-current/10 bg-black/10 space-y-2.5">
              <div className="font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                時間顯示模式
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'elapsed', label: '正向計時' },
                    { id: 'countdown', label: '倒數計時' },
                    { id: 'custom_start', label: '自訂已過分鐘' },
                    { id: 'none', label: '不顯示時間' },
                  ] as Array<{ id: RpcTimestampMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateField('timestampMode', m.id)}
                    className={`py-1.5 rounded-xl font-semibold transition ${
                      draft.timestampMode === m.id
                        ? 'bg-[#5865F2] text-white'
                        : 'bg-white/5 hover:bg-white/15 opacity-75'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {draft.timestampMode === 'countdown' && (
                <div className="flex items-center gap-2 pt-1">
                  <span>倒數分鐘數：</span>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={draft.countdownMinutes}
                    onChange={(e) => updateField('countdownMinutes', Number(e.target.value))}
                    className={`w-24 h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                  <span className="opacity-60">分鐘後結束</span>
                </div>
              )}

              {draft.timestampMode === 'custom_start' && (
                <div className="flex items-center gap-2 pt-1">
                  <span>設定開始於：</span>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={draft.customStartOffsetMinutes}
                    onChange={(e) =>
                      updateField('customStartOffsetMinutes', Number(e.target.value))
                    }
                    className={`w-24 h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                  <span className="opacity-60">分鐘前</span>
                </div>
              )}
            </div>

            {/* Custom Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={draft.button1Label}
                onChange={(e) => updateField('button1Label', e.target.value)}
                placeholder="按鈕 1 文字（選填，例：我的網站）"
                className={`h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
              />
              <input
                type="url"
                value={draft.button1Url}
                onChange={(e) => updateField('button1Url', e.target.value)}
                placeholder="按鈕 1 網址（https://...）"
                className={`h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
              />
              <input
                type="text"
                value={draft.button2Label}
                onChange={(e) => updateField('button2Label', e.target.value)}
                placeholder="按鈕 2 文字（選填）"
                className={`h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
              />
              <input
                type="url"
                value={draft.button2Url}
                onChange={(e) => updateField('button2Url', e.target.value)}
                placeholder="按鈕 2 網址（https://...）"
                className={`h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
              />
            </div>
          </div>

          {/* Right Live Discord Profile Card Preview (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="font-bold text-sm">即時 Discord 名片預覽</div>

              {/* Authentic Discord Dark Profile Card */}
              <div className="rounded-2xl overflow-hidden bg-[#111214] text-[#dbdee1] border border-white/10 shadow-2xl">
                {/* Banner */}
                <div className="h-16 bg-gradient-to-r from-[#5865F2] via-[#7c3aed] to-[#38bdf8]" />

                {/* Avatar + User Header */}
                <div className="px-4 pb-4 relative">
                  <div className="-mt-9 mb-2.5 flex items-end justify-between">
                    <div className="relative">
                      {activeAccount.avatarUrl ? (
                        <img
                          src={activeAccount.avatarUrl}
                          alt={activeAccount.displayName}
                          className="w-16 h-16 rounded-full border-4 border-[#111214] object-cover"
                        />
                      ) : (
                        <div
                          className="w-16 h-16 rounded-full border-4 border-[#111214] flex items-center justify-center text-xl font-bold text-white"
                          style={{ backgroundColor: activeAccount.avatarColor }}
                        >
                          {activeAccount.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-[#23a55a] border-[3px] border-[#111214]" />
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/10 text-slate-300 font-semibold">
                      YiDai RPC
                    </span>
                  </div>

                  <div className="mb-3">
                    <div className="text-base font-bold text-white leading-tight">
                      {activeAccount.displayName}
                    </div>
                    <div className="text-xs text-[#949ba4]">@{activeAccount.username}</div>
                  </div>

                  {/* Playing Activity Card */}
                  <div className="p-3 rounded-xl bg-[#1e1f22] space-y-2.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#b5bac1]">
                      Playing a game
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="relative w-16 h-16 shrink-0">
                        <img
                          src={resolvedLargePreview}
                          alt={draft.largeImageText || 'RPC Image'}
                          title={draft.largeImageText}
                          className="w-16 h-16 rounded-xl object-cover bg-[#2b2d31]"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = './assets/logo-dark.png';
                          }}
                        />
                        {resolvedSmallPreview && (
                          <img
                            src={resolvedSmallPreview}
                            alt={draft.smallImageText || 'Small Badge'}
                            title={draft.smallImageText}
                            className="w-6 h-6 rounded-full border-2 border-[#1e1f22] object-cover absolute -bottom-1 -right-1 bg-[#2b2d31]"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-sm font-bold text-white truncate">
                          YiDai Browser
                        </div>
                        {draft.details && (
                          <div className="text-xs text-[#dbdee1] truncate">
                            {draft.syncActiveTabTitle ? '（自動同步目前網頁標題）' : draft.details}
                          </div>
                        )}
                        {draft.state && (
                          <div className="text-xs text-[#b5bac1] truncate">{draft.state}</div>
                        )}
                        {previewTimerText && (
                          <div className="text-xs text-[#23a55a] font-mono font-semibold pt-0.5">
                            {previewTimerText}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Preview Buttons */}
                    {(draft.button1Label.trim() || draft.button2Label.trim()) && (
                      <div className="space-y-1.5 pt-1">
                        {draft.button1Label.trim() && (
                          <div className="w-full py-1.5 text-center rounded-md bg-[#4e5058] text-white text-xs font-semibold truncate px-2">
                            {draft.button1Label}
                          </div>
                        )}
                        {draft.button2Label.trim() && (
                          <div className="w-full py-1.5 text-center rounded-md bg-[#4e5058] text-white text-xs font-semibold truncate px-2">
                            {draft.button2Label}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <button
                disabled={applying}
                onClick={() => void handleApply()}
                className="w-full h-11 rounded-2xl bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-indigo-500/25 disabled:opacity-50"
              >
                <Radio className="w-4 h-4" />
                {applying ? '正在連線至電腦版 Discord...' : '啟動並套用到 Discord'}
              </button>

              {status.active && (
                <button
                  onClick={() => void handleDisconnect()}
                  className="w-full h-9 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Power className="w-3.5 h-3.5" />
                  清除並關閉 RPC 狀態
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
