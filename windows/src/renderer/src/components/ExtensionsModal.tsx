import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  FolderOpen,
  PackagePlus,
  Puzzle,
  RefreshCw,
  Settings2,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { ChromeExtensionInfo } from '@shared/types';

interface ExtensionsModalProps {
  extensions: ChromeExtensionInfo[];
  isLight: boolean;
  onOpenStoreTab: () => void;
  onToast: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  onClose: () => void;
}

const POPULAR_SUGGESTIONS = [
  { name: 'Dark Reader（深色模式）', id: 'eimadpbcbfnmbkopoojfekhnkhdbieeh' },
  { name: '沉浸式翻譯', id: 'bpoadfkcbjbfhfodiogcnhhhpibjhbnh' },
  { name: 'Bitwarden 密碼管理', id: 'nngceckbapebfimnlniiiahkandclblb' },
  { name: 'SponsorBlock for YouTube', id: 'mnjggcdmjocbbbhaepdhchncahnbgone' },
];

export const ExtensionsModal: React.FC<ExtensionsModalProps> = ({
  extensions,
  isLight,
  onOpenStoreTab,
  onToast,
  onClose,
}) => {
  const [storeInput, setStoreInput] = useState('');
  const [installing, setInstalling] = useState(false);

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.04] border-white/10';

  const inputBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-slate-900/90 border-white/15 text-slate-100';

  const handleInstallWebStore = async (rawValue = storeInput) => {
    const val = rawValue.trim();
    if (!val || installing) return;
    setInstalling(true);
    try {
      const res = await window.yidai.extensions.installFromWebStore(val);
      if (res.ok && res.extension) {
        setStoreInput('');
        onToast(
          'success',
          `已安裝 Chrome 插件：${res.extension.name}`,
          res.extension.loadError
            ? `已解壓但部分 API 受限：${res.extension.loadError}`
            : '插件已立即啟用，可在頂部工具列點擊使用！'
        );
      } else {
        onToast('error', '安裝 Chrome 插件失敗', res.error);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleInstallFile = async () => {
    setInstalling(true);
    try {
      const res = await window.yidai.extensions.installFromFile();
      if (res.canceled) return;
      if (res.ok && res.extension) {
        onToast('success', `已安裝本地插件：${res.extension.name}`);
      } else {
        onToast('error', '安裝 .crx / .zip 失敗', res.error);
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleInstallFolder = async () => {
    setInstalling(true);
    try {
      const res = await window.yidai.extensions.installFromFolder();
      if (res.canceled) return;
      if (res.ok && res.extension) {
        onToast('success', `已載入未封裝插件：${res.extension.name}`);
      } else {
        onToast('error', '載入插件資料夾失敗', res.error);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-[780px] max-h-[86vh] rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-sky-500/15 border border-sky-400/35 text-sky-400 flex items-center justify-center">
              <Puzzle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Google Chrome 插件（擴充功能）管理</h2>
              <p className="text-xs opacity-60">
                支援從 Chrome 線上應用程式商店直接安裝、或匯入 .crx / .zip / 解壓縮插件資料夾
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs">
          {/* Install from Chrome Web Store */}
          <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm flex items-center gap-1.5">
                <Store className="w-4 h-4 text-sky-400" />
                從 Chrome 線上應用程式商店安裝
              </div>
              <button
                onClick={() => {
                  onOpenStoreTab();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-400 font-semibold transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                開啟 Chrome 線上應用程式商店
              </button>
            </div>

            <p className="opacity-65 leading-relaxed">
              貼上 Chrome 商店的插件網址或 32 碼 ID 即可直接下載並解壓安裝；在 YiDai Browser 瀏覽 Chrome 商店插件頁面時，網址列也會自動出現「一鍵安裝此插件」按鈕！
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleInstallWebStore();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={storeInput}
                onChange={(e) => setStoreInput(e.target.value)}
                placeholder="貼上 https://chromewebstore.google.com/detail/... 或 32 碼插件 ID"
                className={`flex-1 h-9 px-3 rounded-xl border outline-none ${inputBg}`}
              />
              <button
                type="submit"
                disabled={installing || !storeInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold shadow-md hover:opacity-95 disabled:opacity-45 shrink-0 transition"
              >
                {installing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {installing ? '下載解壓中...' : '一鍵安裝'}
              </button>
            </form>

            {/* Quick Local Install & Popular Picks */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-current/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={installing}
                  onClick={() => void handleInstallFile()}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/10 hover:bg-white/20 font-semibold transition"
                >
                  <PackagePlus className="w-3.5 h-3.5 text-emerald-400" />
                  匯入 .crx / .zip 檔
                </button>
                <button
                  disabled={installing}
                  onClick={() => void handleInstallFolder()}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/10 hover:bg-white/20 font-semibold transition"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                  載入已解壓縮資料夾
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="opacity-55 text-[11px]">熱門常用：</span>
              {POPULAR_SUGGESTIONS.map((s) => (
                <button
                  key={s.id}
                  disabled={installing}
                  onClick={() => void handleInstallWebStore(s.id)}
                  className="px-2.5 py-1 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 text-[11px] font-medium transition"
                >
                  + {s.name}
                </button>
              ))}
            </div>
          </div>

          {/* Installed Extensions List */}
          <div className="space-y-2.5">
            <div className="font-bold opacity-75">已安裝的 Chrome 插件（{extensions.length}）</div>

            {extensions.length === 0 ? (
              <div className={`p-8 rounded-2xl border text-center opacity-60 ${cardBg}`}>
                目前尚未安裝任何 Chrome 插件。可從上方直接貼上 Chrome 商店連結，或點擊熱門推薦一鍵安裝！
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {extensions.map((ext) => (
                  <div
                    key={ext.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${cardBg} ${
                      !ext.enabled ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                        {ext.iconDataUrl ? (
                          <img src={ext.iconDataUrl} alt="" className="w-7 h-7 object-contain" />
                        ) : (
                          <Puzzle className="w-5 h-5 text-sky-400" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm truncate">{ext.name}</span>
                          <span className="text-[10px] opacity-55 font-mono shrink-0">
                            v{ext.version}
                          </span>
                        </div>
                        <p className="text-[11px] opacity-65 line-clamp-2 mt-0.5">
                          {ext.description || 'Chrome 擴充功能'}
                        </p>
                        {ext.loadError && (
                          <div className="mt-1.5 flex items-center gap-1 text-[10px] text-amber-400">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate" title={ext.loadError}>
                              {ext.loadError}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
                      <div className="flex items-center gap-1.5">
                        {ext.enabled && (ext.popupPage || ext.optionsPage) && (
                          <button
                            onClick={async () => {
                              const res = await window.yidai.extensions.openPopup(ext.id);
                              if (!res.ok && res.error) {
                                onToast('info', ext.name, res.error);
                              } else {
                                onClose();
                              }
                            }}
                            className="px-2.5 h-7 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-400 font-semibold transition"
                          >
                            開啟介面
                          </button>
                        )}
                        {ext.enabled && ext.optionsPage && (
                          <button
                            onClick={async () => {
                              const res = await window.yidai.extensions.openOptions(ext.id);
                              if (res.ok) onClose();
                            }}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition"
                            title="插件設定頁"
                          >
                            <Settings2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <span className="text-[11px] opacity-70">
                            {ext.enabled ? '已啟用' : '已停用'}
                          </span>
                          <input
                            type="checkbox"
                            checked={ext.enabled}
                            onChange={async (e) => {
                              const res = await window.yidai.extensions.toggleEnabled(
                                ext.id,
                                e.target.checked
                              );
                              if (res.error) onToast('error', ext.name, res.error);
                            }}
                            className="w-4 h-4 accent-sky-500"
                          />
                        </label>
                        <button
                          onClick={async () => {
                            await window.yidai.extensions.remove(ext.id);
                            onToast('info', `已移除插件：${ext.name}`);
                          }}
                          className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition"
                          title="移除插件"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
