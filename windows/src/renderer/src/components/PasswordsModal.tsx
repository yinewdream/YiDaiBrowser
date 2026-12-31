import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BrowserSettings, PasskeyBlockMode, SavedPasswordPublic } from '@shared/types';

interface PasswordsModalProps {
  settings: BrowserSettings;
  currentTabUrl?: string;
  isLight: boolean;
  isNinja: boolean;
  onUpdateSettings: (partial: Partial<BrowserSettings>) => Promise<void>;
  onToast: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  onClose: () => void;
}

export const PasswordsModal: React.FC<PasswordsModalProps> = ({
  settings,
  currentTabUrl,
  isLight,
  isNinja,
  onUpdateSettings,
  onToast,
  onClose,
}) => {
  const [items, setItems] = useState<SavedPasswordPublic[]>([]);
  const [neverList, setNeverList] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string>('');
  const [showAdd, setShowAdd] = useState(false);

  const [newSite, setNewSite] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const refresh = async (q = query) => {
    const [list, never] = await Promise.all([
      window.yidai.passwords.list(q),
      window.yidai.passwords.listNeverSave(),
    ]);
    setItems(list);
    setNeverList(never);
  };

  useEffect(() => {
    void refresh(query);
  }, [query]);

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.04] border-white/10';

  const inputBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-slate-900/90 border-white/15 text-slate-100';

  const currentOrigin = (() => {
    try {
      if (currentTabUrl && /^https?:\/\//i.test(currentTabUrl)) {
        return new URL(currentTabUrl).origin.toLowerCase();
      }
    } catch {
      // ignore
    }
    return '';
  })();

  const handleRevealToggle = async (id: string) => {
    if (revealed[id]) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const res = await window.yidai.passwords.reveal(id);
    if (res.ok && res.password !== undefined) {
      setRevealed((prev) => ({ ...prev, [id]: res.password! }));
    }
  };

  const handleCopyPassword = async (id: string) => {
    const res = await window.yidai.passwords.reveal(id);
    if (res.ok && res.password) {
      await navigator.clipboard.writeText(res.password);
      setCopiedId(`pwd-${id}`);
      onToast('success', '已複製密碼到剪貼簿');
      window.setTimeout(() => setCopiedId(''), 1800);
    }
  };

  const handleCopyUsername = async (id: string, username: string) => {
    await navigator.clipboard.writeText(username);
    setCopiedId(`usr-${id}`);
    onToast('success', '已複製帳號到剪貼簿');
    window.setTimeout(() => setCopiedId(''), 1800);
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSite.trim() || !newPassword.trim()) return;
    const rawUrl = /^https?:\/\//i.test(newSite.trim())
      ? newSite.trim()
      : `https://${newSite.trim()}`;
    let origin = rawUrl;
    let siteTitle = newSite.trim();
    try {
      const u = new URL(rawUrl);
      origin = u.origin;
      siteTitle = u.hostname;
    } catch {
      // keep raw
    }
    await window.yidai.passwords.save({
      origin,
      url: rawUrl,
      siteTitle,
      username: newUsername.trim(),
      password: newPassword,
    });
    setNewSite('');
    setNewUsername('');
    setNewPassword('');
    setShowAdd(false);
    await refresh();
    onToast('success', '已加密儲存新密碼', siteTitle);
  };

  const passkeyMode: PasskeyBlockMode = settings.passkeyBlockMode || 'conditional';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-[740px] max-h-[86vh] rounded-3xl border shadow-2xl overflow-hidden flex flex-col ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-400/35 text-amber-400 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">密碼管理庫與金鑰（Passkey）防護</h2>
              <p className="text-xs opacity-60">
                採用系統級加密（Windows DPAPI / macOS Keychain / AES-256-GCM），忍者模式嚴格不記錄密碼
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* Protection & Autofill Controls */}
          <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
            <div className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              自動記錄、自動填入與防金鑰彈窗設定
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-black/10 cursor-pointer">
                <div>
                  <div className="font-semibold">登入時自動詢問儲存密碼</div>
                  <div className="opacity-60 text-[11px]">偵測到新帳號密碼時於上方彈出儲存列</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.savePasswordsEnabled !== false}
                  onChange={(e) => void onUpdateSettings({ savePasswordsEnabled: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-black/10 cursor-pointer">
                <div>
                  <div className="font-semibold">自動填入已儲存的帳號密碼</div>
                  <div className="opacity-60 text-[11px]">開啟登入頁時自動填入（忍者模式停用）</div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoFillPasswords !== false}
                  onChange={(e) => void onUpdateSettings({ autoFillPasswords: e.target.checked })}
                  className="w-4 h-4 accent-amber-500"
                />
              </label>
            </div>

            <div className="pt-1">
              <div className="font-semibold mb-1.5">
                防止打密碼時跳出「Windows 使用金鑰登入（Passkey）」視窗
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'conditional',
                      label: '智慧封鎖（推薦）',
                      desc: '封鎖打密碼自動彈窗，保留手動點擊金鑰',
                    },
                    {
                      id: 'all',
                      label: '完全封鎖',
                      desc: '徹底停用所有網站金鑰彈窗',
                    },
                    {
                      id: 'off',
                      label: '允許系統預設',
                      desc: '允許網站彈出 Windows 金鑰視窗',
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      void onUpdateSettings({ passkeyBlockMode: opt.id });
                      onToast(
                        'info',
                        `已切換金鑰防護：${opt.label}`,
                        '重新整理目前分頁即可立即套用'
                      );
                    }}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      passkeyMode === opt.id
                        ? 'border-emerald-400 bg-emerald-500/15'
                        : 'border-current/15 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="font-bold">{opt.label}</div>
                    <div className="text-[10px] opacity-70 mt-0.5 leading-snug">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Search & Add Row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜尋網站、網址或帳號名稱..."
                className={`w-full h-9 pl-8 pr-3 rounded-xl border outline-none ${inputBg}`}
              />
            </div>
            <button
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-bold shrink-0 transition"
            >
              <Plus className="w-4 h-4" />
              手動新增密碼
            </button>
          </div>

          {/* Manual Add Form */}
          {showAdd && (
            <form
              onSubmit={handleAddManual}
              className={`p-4 rounded-2xl border grid grid-cols-1 sm:grid-cols-3 gap-2.5 ${cardBg}`}
            >
              <input
                type="text"
                value={newSite}
                onChange={(e) => setNewSite(e.target.value)}
                placeholder="網站（如 github.com）"
                required
                className={`h-9 px-3 rounded-xl border outline-none ${inputBg}`}
              />
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="帳號 / Email"
                className={`h-9 px-3 rounded-xl border outline-none ${inputBg}`}
              />
              <div className="flex gap-2">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="密碼"
                  required
                  className={`h-9 flex-1 px-3 rounded-xl border outline-none ${inputBg}`}
                />
                <button
                  type="submit"
                  className="px-3.5 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold shrink-0"
                >
                  儲存
                </button>
              </div>
            </form>
          )}

          {/* Saved Passwords List */}
          <div className="space-y-2">
            <div className="font-bold opacity-70">已儲存的密碼（{items.length}）</div>
            {items.length === 0 ? (
              <div className={`p-8 rounded-2xl border text-center opacity-60 ${cardBg}`}>
                尚未儲存任何網站密碼。下次登入網站時點擊上方「儲存密碼」，或點右上角手動新增即可！
              </div>
            ) : (
              items.map((item) => {
                const isSameOrigin = Boolean(currentOrigin && item.origin === currentOrigin);
                const plain = revealed[item.id];
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${cardBg} ${
                      isSameOrigin ? 'ring-1 ring-amber-400/60' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm truncate">
                          {item.siteTitle || item.origin}
                        </span>
                        {isSameOrigin && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400">
                            目前網站
                          </span>
                        )}
                      </div>
                      <div className="opacity-60 text-[11px] truncate">{item.origin}</div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3">
                        <span className="font-mono text-xs">
                          帳號：<strong>{item.username || '（無帳號名稱）'}</strong>
                        </span>
                        <span className="font-mono text-xs">
                          密碼：<strong>{plain ? plain : '••••••••••••'}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSameOrigin && !isNinja && (
                        <button
                          onClick={async () => {
                            const ok = await window.yidai.passwords.fillInActiveTab(item.id);
                            if (ok) {
                              onToast('success', '已自動填入此帳號密碼');
                              onClose();
                            } else {
                              onToast('info', '目前網頁尚未偵測到登入輸入框');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-amber-500 hover:bg-amber-400 text-white font-bold transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          立即填入
                        </button>
                      )}
                      <button
                        onClick={() => void handleRevealToggle(item.id)}
                        className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition"
                        title={plain ? '隱藏密碼' : '顯示密碼'}
                      >
                        {plain ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => void handleCopyUsername(item.id, item.username)}
                        className="px-2 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold transition"
                        title="複製帳號"
                      >
                        {copiedId === `usr-${item.id}` ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : '帳號'}
                      </button>
                      <button
                        onClick={() => void handleCopyPassword(item.id)}
                        className="inline-flex items-center gap-1 px-2 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold transition"
                        title="複製密碼"
                      >
                        {copiedId === `pwd-${item.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            密碼
                          </>
                        )}
                      </button>
                      <button
                        onClick={async () => {
                          await window.yidai.passwords.remove(item.id);
                          await refresh();
                          onToast('info', '已刪除該筆密碼');
                        }}
                        className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/20 transition"
                        title="刪除"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Never-Save Origins */}
          {neverList.length > 0 && (
            <div className={`p-4 rounded-2xl border space-y-2 ${cardBg}`}>
              <div className="font-bold opacity-75">永不詢問儲存密碼的網站（{neverList.length}）</div>
              <div className="flex flex-wrap gap-2">
                {neverList.map((origin) => (
                  <span
                    key={origin}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[11px]"
                  >
                    <span>{origin}</span>
                    <button
                      onClick={async () => {
                        await window.yidai.passwords.removeNeverSave(origin);
                        await refresh();
                      }}
                      className="opacity-70 hover:opacity-100 hover:text-rose-400"
                      title="恢復提示"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
