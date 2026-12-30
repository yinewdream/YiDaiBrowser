import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { OAuthConfigPublic, UserAccount } from '@shared/types';

interface AccountModalProps {
  activeAccount: UserAccount;
  accounts: UserAccount[];
  isLight: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const AVATAR_COLORS = [
  '#38bdf8',
  '#8b5cf6',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#6366f1',
];

function providerBadge(provider: UserAccount['provider']) {
  switch (provider) {
    case 'google':
      return { text: 'Google', cls: 'bg-blue-500/15 text-blue-400 border-blue-500/30' };
    case 'discord':
      return { text: 'Discord', cls: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' };
    case 'local':
      return { text: '本機帳號', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' };
    default:
      return { text: '訪客', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30' };
  }
}

export const AccountModal: React.FC<AccountModalProps> = ({
  activeAccount,
  accounts,
  isLight,
  onClose,
  onToast,
}) => {
  const [tab, setTab] = useState<'profiles' | 'register' | 'login' | 'oauth'>('profiles');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // OAuth2 settings
  const [oauthCfg, setOauthCfg] = useState<OAuthConfigPublic | null>(null);
  const [discordClientId, setDiscordClientId] = useState('');
  const [discordClientSecret, setDiscordClientSecret] = useState('');
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [oauthPort, setOauthPort] = useState(43821);
  const [copiedUri, setCopiedUri] = useState('');

  useEffect(() => {
    void window.yidai.accounts.getOAuthConfig().then((cfg) => {
      setOauthCfg(cfg);
      setDiscordClientId(cfg.discordClientId);
      setGoogleClientId(cfg.googleClientId);
      setOauthPort(cfg.port);
    });
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await window.yidai.accounts.registerLocal({
        username,
        password,
        displayName,
        avatarColor,
      });
      if (!res.ok) {
        setErrorMsg(res.error || '註冊失敗');
      } else {
        onToast('success', `歡迎加入，${res.account?.displayName}！`, '已建立並切換至你的本機專屬設定檔');
        setUsername('');
        setDisplayName('');
        setPassword('');
        setTab('profiles');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLocalLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await window.yidai.accounts.loginLocal({ username, password });
      if (!res.ok) {
        setErrorMsg(res.error || '登入失敗');
      } else {
        onToast('success', `歡迎回來，${res.account?.displayName}！`);
        setUsername('');
        setPassword('');
        setTab('profiles');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOAuthLogin = async (provider: 'google' | 'discord') => {
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await window.yidai.accounts.loginWithOAuth(provider);
      if (!res.ok) {
        setErrorMsg(res.error || 'OAuth 登入失敗');
        if (res.error?.includes('OAuth2')) {
          setTab('oauth');
        }
      } else {
        onToast(
          'success',
          `${provider === 'discord' ? 'Discord' : 'Google'} 登入成功`,
          `目前使用：${res.account?.displayName}`
        );
        setTab('profiles');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const updated = await window.yidai.accounts.saveOAuthConfig({
      discordClientId,
      discordClientSecret: discordClientSecret || undefined,
      googleClientId,
      googleClientSecret: googleClientSecret || undefined,
      port: oauthPort,
    });
    setOauthCfg(updated);
    setDiscordClientSecret('');
    setGoogleClientSecret('');
    onToast('success', 'OAuth2 設定已加密儲存至本機', '現在可以直接使用 Google 與 Discord 登入');
  };

  const copyText = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedUri(text);
    setTimeout(() => setCopiedUri(''), 1800);
  };

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const inputCls = isLight
    ? 'bg-slate-100 border-slate-200 text-slate-900 focus:border-violet-400'
    : 'bg-white/5 border-white/10 text-slate-100 focus:border-sky-400';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[640px] max-h-[86vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">帳號中心 — YiDai Browser</h2>
            <p className="text-xs opacity-60">
              支援 Google 登入、Discord 登入、或免電子郵件自創本機帳號（各自獨立書籤與紀錄）
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 flex items-center gap-1.5 border-b border-current/10 pb-3 overflow-x-auto">
          {[
            { id: 'profiles', label: '帳號與第三方登入', icon: Users },
            { id: 'register', label: '創帳號（免 Email）', icon: UserPlus },
            { id: 'login', label: '本機帳密登入', icon: LogIn },
            { id: 'oauth', label: 'OAuth2 設定', icon: KeyRound },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setErrorMsg('');
                  setTab(item.id as typeof tab);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 ${
                  active
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/25'
                    : 'opacity-70 hover:opacity-100 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs leading-relaxed">
              {errorMsg}
            </div>
          )}

          {tab === 'profiles' && (
            <>
              {/* Third-party OAuth Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  disabled={loading}
                  onClick={() => void handleOAuthLogin('google')}
                  className={`flex items-center justify-center gap-2.5 h-11 rounded-2xl border font-semibold text-sm transition disabled:opacity-50 ${
                    isLight
                      ? 'bg-white border-slate-300 hover:bg-slate-50 text-slate-800 shadow-sm'
                      : 'bg-white text-slate-900 border-white/20 hover:bg-slate-100'
                  }`}
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  <span>使用 Google 登入</span>
                </button>

                <button
                  disabled={loading}
                  onClick={() => void handleOAuthLogin('discord')}
                  className="flex items-center justify-center gap-2.5 h-11 rounded-2xl bg-[#5865F2] hover:bg-[#4752C4] text-white font-semibold text-sm transition shadow-lg shadow-indigo-500/20 disabled:opacity-50"
                >
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028z" />
                  </svg>
                  <span>使用 Discord 登入</span>
                </button>
              </div>

              {/* Saved Profiles */}
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold opacity-75">已儲存的本機設定檔</span>
                  {activeAccount.provider !== 'guest' && (
                    <button
                      onClick={async () => {
                        await window.yidai.accounts.logoutToGuest();
                        onToast('info', '已登出並切換為訪客模式');
                      }}
                      className="inline-flex items-center gap-1 text-xs text-rose-400 hover:underline"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      登出目前帳號
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {accounts.map((acc) => {
                    const isCurrent = acc.id === activeAccount.id;
                    const badge = providerBadge(acc.provider);
                    return (
                      <div
                        key={acc.id}
                        className={`flex items-center justify-between p-3 rounded-2xl border transition ${
                          isCurrent
                            ? isLight
                              ? 'bg-violet-50 border-violet-300'
                              : 'bg-sky-500/12 border-sky-400/40'
                            : isLight
                              ? 'bg-slate-50 border-slate-200'
                              : 'bg-white/[0.03] border-white/10'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {acc.avatarUrl ? (
                            <img
                              src={acc.avatarUrl}
                              alt={acc.displayName}
                              className="w-10 h-10 rounded-full object-cover shrink-0"
                            />
                          ) : (
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
                              style={{ backgroundColor: acc.avatarColor }}
                            >
                              {acc.displayName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold truncate">{acc.displayName}</span>
                              <span
                                className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${badge.cls}`}
                              >
                                {badge.text}
                              </span>
                            </div>
                            <div className="text-xs opacity-55 truncate">@{acc.username}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {isCurrent ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 px-2.5 py-1 rounded-xl bg-emerald-500/10">
                              <Check className="w-3.5 h-3.5" />
                              使用中
                            </span>
                          ) : (
                            <button
                              onClick={async () => {
                                await window.yidai.accounts.switchAccount(acc.id);
                                onToast('success', `已切換至「${acc.displayName}」`);
                              }}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 transition"
                            >
                              切換
                            </button>
                          )}

                          {acc.provider !== 'guest' && (
                            <button
                              onClick={async () => {
                                await window.yidai.accounts.deleteAccount(acc.id);
                                onToast('info', `已移除帳號「${acc.displayName}」`);
                              }}
                              className="p-1.5 rounded-lg opacity-55 hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-400 transition"
                              title="刪除此本機帳號"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div
                className={`p-3 rounded-2xl border text-xs flex items-center gap-2.5 ${
                  isLight
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                }`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>免填電子郵件！僅需帳號名稱與密碼，資料安全加密儲存在你的電腦本機。</span>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">帳號名稱（必填，免 Email）</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="例如：xiaoyi_2026"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">顯示暱稱（選填）</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="例如：小揖"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">密碼（至少 4 碼）</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="請輸入密碼"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-2">頭像代表色</label>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setAvatarColor(color)}
                      className={`w-7 h-7 rounded-full transition ${
                        avatarColor === color ? 'ring-2 ring-offset-2 ring-sky-400 scale-110' : 'opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold text-sm hover:opacity-95 transition shadow-lg shadow-sky-500/20 disabled:opacity-50"
              >
                建立帳號並立即登入
              </button>
            </form>
          )}

          {tab === 'login' && (
            <form onSubmit={handleLocalLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">本機帳號名稱</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="輸入帳號名稱"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">密碼</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="輸入密碼"
                  className={`w-full h-10 px-3.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-2xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold text-sm hover:opacity-95 transition"
              >
                登入本機帳號
              </button>
            </form>
          )}

          {tab === 'oauth' && (
            <form onSubmit={handleSaveOAuth} className="space-y-4 text-xs">
              <div
                className={`p-3.5 rounded-2xl border space-y-2 ${
                  isLight ? 'bg-slate-50 border-slate-200' : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="font-bold text-sm">內建免金鑰 Discord 登入 & 進階自訂 OAuth2</div>
                <p className="opacity-70">
                  Discord 登入已內建 YiDai 官方公開 App ID（免填 Client Secret，所有使用者皆可直接一鍵登入）。若需設定 Google 登入或改用自己的 Discord App，可在此自訂並填入以下回呼網址：
                </p>
                {oauthCfg && (
                  <div className="space-y-1.5 pt-1">
                    {[
                      { label: 'Discord Redirect', uri: oauthCfg.discordRedirectUri },
                      { label: 'Google Redirect', uri: oauthCfg.googleRedirectUri },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-black/20 font-mono text-[11px]"
                      >
                        <span className="truncate">
                          <strong className="text-sky-400 mr-2">{row.label}:</strong>
                          {row.uri}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(row.uri)}
                          className="p-1 rounded hover:bg-white/10 shrink-0"
                          title="複製網址"
                        >
                          {copiedUri === row.uri ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Discord Client ID</label>
                  <input
                    type="text"
                    value={discordClientId}
                    onChange={(e) => setDiscordClientId(e.target.value)}
                    placeholder="從 Discord Developer Portal 複製"
                    className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Discord Client Secret{' '}
                    {oauthCfg?.hasDiscordSecret && (
                      <span className="text-emerald-400">(已設定)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={discordClientSecret}
                    onChange={(e) => setDiscordClientSecret(e.target.value)}
                    placeholder={oauthCfg?.hasDiscordSecret ? '留空以保留現有 Secret' : '貼上 Discord Client Secret'}
                    className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1">Google Client ID (Desktop App)</label>
                  <input
                    type="text"
                    value={googleClientId}
                    onChange={(e) => setGoogleClientId(e.target.value)}
                    placeholder="xxx.apps.googleusercontent.com"
                    className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">
                    Google Client Secret{' '}
                    {oauthCfg?.hasGoogleSecret && (
                      <span className="text-emerald-400">(已設定)</span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={googleClientSecret}
                    onChange={(e) => setGoogleClientSecret(e.target.value)}
                    placeholder={oauthCfg?.hasGoogleSecret ? '留空以保留現有 Secret' : '貼上 Google Client Secret'}
                    className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <label className="font-semibold">本機回呼埠號：</label>
                  <input
                    type="number"
                    min={1025}
                    max={65535}
                    value={oauthPort}
                    onChange={(e) => setOauthPort(Number(e.target.value))}
                    className={`w-24 h-8 px-2.5 rounded-lg border outline-none ${inputCls}`}
                  />
                </div>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold transition"
                >
                  儲存 OAuth2 設定
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
