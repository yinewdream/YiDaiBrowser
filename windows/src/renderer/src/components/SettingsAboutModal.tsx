import React, { useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  Globe,
  Info,
  KeyRound,
  Keyboard,
  Languages,
  Moon,
  PlayCircle,
  Power,
  Puzzle,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  BrowserSettings,
  ImageSearchEngine,
  SearchEngine,
  SystemIntegrationInfo,
  UpdateStatus,
} from '@shared/types';

interface SettingsAboutModalProps {
  initialTab?: 'general' | 'shortcuts' | 'about';
  settings: BrowserSettings;
  system: SystemIntegrationInfo;
  updateStatus: UpdateStatus;
  isLight: boolean;
  onUpdateSettings: (partial: Partial<BrowserSettings>) => Promise<void>;
  onOpenUpdateModal: () => void;
  onReplayOnboarding: () => void;
  onOpenPasswords: () => void;
  onOpenExtensions: () => void;
  onToast: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; desc: string }> = [
  { keys: 'Ctrl + L / Alt + D', desc: '滑出並聚焦上方網址列' },
  { keys: 'Ctrl + T', desc: '開啟新分頁（揖代虛界首頁）' },
  { keys: 'Ctrl + W', desc: '關閉目前分頁' },
  { keys: 'Ctrl + Shift + T', desc: '重新開啟剛關閉的分頁' },
  { keys: 'Ctrl + Shift + N', desc: '開啟「忍者模式」無痕視窗' },
  { keys: 'Ctrl + N', desc: '開啟新的一般視窗' },
  { keys: 'Ctrl + Tab / Ctrl + 1~9', desc: '切換分頁' },
  { keys: 'Alt + ← / Alt + →', desc: '上一頁 / 下一頁' },
  { keys: 'Ctrl + R / F5', desc: '重新整理（Ctrl+Shift+R 強制重整）' },
  { keys: 'Ctrl + F', desc: '在網頁內尋找文字' },
  { keys: 'Ctrl + D', desc: '加入 / 移除書籤' },
  { keys: 'Ctrl + H', desc: '開啟瀏覽紀錄' },
  { keys: 'Ctrl + Shift + B', desc: '開啟書籤管理' },
  { keys: 'Ctrl + J', desc: '顯示 / 隱藏常駐可拖拉下載列' },
  { keys: 'Ctrl + + / - / 0', desc: '網頁放大 / 縮小 / 重設縮放' },
  { keys: 'F11 / F12', desc: '全螢幕模式 / 開發者工具（DevTools）' },
];

export const SettingsAboutModal: React.FC<SettingsAboutModalProps> = ({
  initialTab = 'general',
  settings,
  system,
  updateStatus,
  isLight,
  onUpdateSettings,
  onOpenUpdateModal,
  onReplayOnboarding,
  onOpenPasswords,
  onOpenExtensions,
  onToast,
  onClose,
}) => {
  const [tab, setTab] = useState<'general' | 'shortcuts' | 'about'>(initialTab);
  const [customDomainsText, setCustomDomainsText] = useState(
    settings.customAdBlockDomains.join('\n')
  );

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.03] border-white/10';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[660px] max-h-[85vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {[
              { id: 'general', label: '偏好與外掛設定', icon: Sliders },
              { id: 'shortcuts', label: '快捷鍵一覽', icon: Keyboard },
              { id: 'about', label: '關於揖代虛界', icon: Info },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    tab === item.id
                      ? 'bg-sky-500 text-white'
                      : 'opacity-70 hover:opacity-100 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {tab === 'general' && (
            <>
              {/* Theme Switcher Showing Both Logos */}
              <div className={`p-4 rounded-2xl border ${cardBg}`}>
                <div className="text-sm font-bold mb-3">外觀主題與專屬 Logo</div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => void onUpdateSettings({ theme: 'dark' })}
                    className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                      settings.theme === 'dark'
                        ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400'
                        : 'border-current/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-[#07090f] flex items-center justify-center p-1.5 shrink-0">
                      <img src="./assets/logo-dark.png" alt="白色款 Logo" className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <div className="font-bold flex items-center gap-1.5">
                        <Moon className="w-3.5 h-3.5 text-sky-400" />
                        黑暗主題
                      </div>
                      <div className="text-[11px] opacity-65 mt-0.5">搭配白色款光暈 Logo</div>
                    </div>
                  </button>

                  <button
                    onClick={() => void onUpdateSettings({ theme: 'light' })}
                    className={`p-3.5 rounded-2xl border text-left flex items-center gap-3 transition ${
                      settings.theme === 'light'
                        ? 'border-violet-500 bg-violet-500/15 ring-1 ring-violet-500'
                        : 'border-current/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1.5 shrink-0">
                      <img src="./assets/logo-light.png" alt="黑色款 Logo" className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <div className="font-bold flex items-center gap-1.5">
                        <Sun className="w-3.5 h-3.5 text-amber-500" />
                        明亮主題
                      </div>
                      <div className="text-[11px] opacity-65 mt-0.5">搭配黑色款紫暈 Logo</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* System Integration: Auto-Start, Default Browser, Timezone Auto-Language */}
              <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold flex items-center gap-2">
                    <Power className="w-4 h-4 text-sky-400" />
                    系統整合與智慧語言
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 opacity-70">
                    已開啟 {system.launchCount} 次（第 10 次主動提醒）
                  </span>
                </div>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">開機自動啟動 YiDai Browser</div>
                    <div className="opacity-60">預設關閉；開啟後電腦開機將自動啟動揖代虛界</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={system.openAtLogin}
                    onChange={async (e) => {
                      const res = await window.yidai.system.setOpenAtLogin(e.target.checked);
                      if (res.ok) {
                        onToast(
                          'success',
                          res.enabled ? '已開啟開機自動啟動' : '已關閉開機自動啟動'
                        );
                      } else {
                        onToast('error', '開機啟動設定失敗', res.error);
                      }
                    }}
                    className="w-4 h-4 accent-sky-500"
                  />
                </label>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-violet-400" />
                      系統預設瀏覽器
                    </div>
                    <div className="opacity-60">
                      預設關閉；設為預設後點擊其他程式內的網址會直接由 YiDai Browser 開啟
                    </div>
                  </div>
                  {system.isDefaultBrowser ? (
                    <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-400/30 font-semibold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      已是預設
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await window.yidai.system.setDefaultBrowser();
                        onToast(
                          res.isDefault ? 'success' : 'info',
                          res.isDefault ? '已設為預設瀏覽器' : '預設瀏覽器設定',
                          res.message
                        );
                      }}
                      className="px-3.5 h-8 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 text-violet-300 border border-violet-400/30 font-semibold transition shrink-0"
                    >
                      設為預設瀏覽器
                    </button>
                  )}
                </div>

                <label className="flex items-center justify-between gap-3 cursor-pointer pt-1 border-t border-current/10">
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5 text-emerald-400" />
                      自動根據時區選擇網頁語言
                    </div>
                    <div className="opacity-60">
                      目前偵測時區 <span className="font-mono">{system.detectedTimeZone}</span> →
                      自動送出 <span className="font-semibold">{system.detectedLanguageLabel}</span>（
                      <span className="font-mono">{system.detectedAcceptLanguage.split(',')[0]}</span>）
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoTimezoneLanguage !== false}
                    onChange={(e) =>
                      void onUpdateSettings({ autoTimezoneLanguage: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>
              </div>

              {/* Clean UI & Dock Toggles */}
              <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="text-sm font-bold">介面沉浸、跨年倒數與下載列</div>
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">自動隱藏上方網址列（潔淨沉浸模式）</div>
                    <div className="opacity-60">開啟時瀏覽網頁僅保留頂部 6px 感應條，滑鼠移入頂部 20% 內越接近 10% 越平滑滑出</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={!settings.hudPinned}
                    onChange={(e) => void onUpdateSettings({ hudPinned: !e.target.checked })}
                    className="w-4 h-4 accent-sky-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                      在首頁顯示跨年倒數與煙火特效
                    </div>
                    <div className="opacity-60">即時顯示距離新年的天／時／分／秒倒數，跨年零點自動放煙火（也可手動預覽）</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.showNewYearCountdown !== false}
                    onChange={(e) =>
                      void onUpdateSettings({ showNewYearCountdown: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">常駐底部可拖拉下載列</div>
                    <div className="opacity-60">隨時可在底部把已下載檔案拖拉至桌面、資料夾或其他應用程式</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.downloadDockVisible}
                    onChange={(e) =>
                      void onUpdateSettings({ downloadDockVisible: e.target.checked })
                    }
                    className="w-4 h-4 accent-sky-500"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">啟動時自動檢查新版本</div>
                    <div className="opacity-60">透過內建官方更新 API 自動偵測新版，免填金鑰即可直接下載重啟更新</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.autoCheckUpdates !== false}
                    onChange={(e) =>
                      void onUpdateSettings({ autoCheckUpdates: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <div className="pt-2 border-t border-current/10 flex flex-wrap gap-2">
                  <button
                    onClick={onOpenExtensions}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-violet-500/15 text-violet-400 hover:bg-violet-500/25 font-semibold transition"
                  >
                    <Puzzle className="w-4 h-4" />
                    Google Chrome 插件管理
                  </button>
                  <button
                    onClick={onOpenPasswords}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 font-semibold transition"
                  >
                    <KeyRound className="w-4 h-4" />
                    密碼庫與防金鑰彈窗設定
                  </button>
                  <button
                    onClick={onReplayOnboarding}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 font-semibold transition"
                  >
                    <PlayCircle className="w-4 h-4" />
                    重新播放新手動畫導覽
                  </button>
                  <button
                    onClick={onOpenUpdateModal}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 font-semibold transition"
                  >
                    <ArrowDownToLine className="w-4 h-4" />
                    檢查應用內更新
                  </button>
                </div>
              </div>

              {/* Search & AdBlock */}
              <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="text-sm font-bold flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-400" />
                  廣告過濾與搜尋引擎
                </div>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="font-semibold">啟用內建廣告與追蹤器過濾</div>
                    <div className="opacity-60">在網路請求層即時攔截常見廣告網域、彈窗與分析追蹤器</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.adBlockEnabled}
                    onChange={(e) => void onUpdateSettings({ adBlockEnabled: e.target.checked })}
                    className="w-4 h-4 accent-emerald-500"
                  />
                </label>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold mb-1">預設網頁搜尋引擎</label>
                    <select
                      value={settings.searchEngine}
                      onChange={(e) =>
                        void onUpdateSettings({ searchEngine: e.target.value as SearchEngine })
                      }
                      className={`w-full h-9 px-2.5 rounded-xl border outline-none ${
                        isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-white/15'
                      }`}
                    >
                      <option value="google">Google</option>
                      <option value="bing">Bing</option>
                      <option value="duckduckgo">DuckDuckGo</option>
                      <option value="yahoo">Yahoo 奇摩</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">預設圖片搜尋引擎</label>
                    <select
                      value={settings.imageSearchEngine}
                      onChange={(e) =>
                        void onUpdateSettings({
                          imageSearchEngine: e.target.value as ImageSearchEngine,
                        })
                      }
                      className={`w-full h-9 px-2.5 rounded-xl border outline-none ${
                        isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-white/15'
                      }`}
                    >
                      <option value="google_lens">Google Lens</option>
                      <option value="bing_visual">Bing 視覺搜尋</option>
                      <option value="yandex">Yandex 圖片</option>
                    </select>
                  </div>
                </div>

                <div className="pt-1">
                  <label className="block font-semibold mb-1">自訂額外封鎖網域（每行一個）</label>
                  <div className="flex gap-2">
                    <textarea
                      rows={3}
                      value={customDomainsText}
                      onChange={(e) => setCustomDomainsText(e.target.value)}
                      placeholder="例如：ads.example.com"
                      className={`flex-1 p-2.5 rounded-xl border outline-none font-mono text-[11px] ${
                        isLight ? 'bg-white border-slate-300' : 'bg-slate-900 border-white/15'
                      }`}
                    />
                    <button
                      onClick={() =>
                        void onUpdateSettings({
                          customAdBlockDomains: customDomainsText
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold transition self-end h-9"
                    >
                      套用規則
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'shortcuts' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.keys}
                  className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border ${cardBg}`}
                >
                  <span className="opacity-80">{s.desc}</span>
                  <kbd
                    className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold shrink-0 ${
                      isLight ? 'bg-slate-200 text-slate-800' : 'bg-white/10 text-sky-300'
                    }`}
                  >
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          )}

          {tab === 'about' && (
            <div className="py-6 flex flex-col items-center text-center space-y-4">
              <img
                src={isLight ? './assets/logo-light.png' : './assets/logo-dark.png'}
                alt="YiDai Browser Logo"
                className="w-24 h-24 object-contain"
              />
              <div>
                <h3 className="text-2xl font-extrabold">YiDai Browser</h3>
                <div className="text-base font-bold opacity-75">揖代虛界</div>
              </div>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-sky-500/15 text-sky-400 border border-sky-400/30 font-semibold">
                版本 v{updateStatus.currentVersion || '1.5.0'} ・ Chromium 核心
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={onOpenUpdateModal}
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 text-white font-bold shadow-md hover:opacity-95 transition"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  {updateStatus.phase === 'available'
                    ? `更新至 v${updateStatus.latestVersion}`
                    : '檢查新版本'}
                </button>
                <button
                  onClick={onReplayOnboarding}
                  className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-white/10 hover:bg-white/20 font-semibold transition"
                >
                  <PlayCircle className="w-4 h-4" />
                  重看新手教學
                </button>
              </div>
              <p className="max-w-md opacity-75 leading-relaxed">
                由 <strong>小揖資訊服務</strong> 打造的次世代跨平台桌面瀏覽器（支援 Windows / macOS / Linux 與 iPhone 版）。主打防抽搐漸進式沉浸介面、忍者模式無痕隔離、內建廣告過濾、一鍵清除瀏覽紀錄、智慧常用首頁與以圖搜圖、情境設定檔、常駐可拖拉下載列，以及應用內自動更新。
              </p>
              <div className="pt-3 text-[11px] opacity-50">
                Copyright © 2026 小揖資訊服務 All Rights Reserved.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
