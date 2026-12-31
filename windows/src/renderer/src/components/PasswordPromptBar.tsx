import React, { useState } from 'react';
import { Ban, Check, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { PendingPasswordPrompt } from '@shared/types';

interface PasswordPromptBarProps {
  prompt: PendingPasswordPrompt;
  isLight: boolean;
  onSave: (username: string, password: string) => void;
  onNeverSave: (origin: string) => void;
  onDismiss: () => void;
}

export const PasswordPromptBar: React.FC<PasswordPromptBarProps> = ({
  prompt,
  isLight,
  onSave,
  onNeverSave,
  onDismiss,
}) => {
  const [username, setUsername] = useState(prompt.username);
  const [password, setPassword] = useState(prompt.password);
  const [showPwd, setShowPwd] = useState(false);

  const barBg = isLight
    ? 'bg-gradient-to-r from-amber-50 via-white to-sky-50 border-amber-200/90 text-slate-900'
    : 'bg-gradient-to-r from-[#161b2e] via-[#111827] to-[#132036] border-amber-400/30 text-slate-100';

  const inputBg = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-white/10 border-white/15 text-white';

  return (
    <div
      className={`h-[54px] w-full px-4 border-b flex items-center gap-3 shrink-0 z-30 text-xs ${barBg}`}
    >
      <div className="flex items-center gap-2 shrink-0">
        <div className="w-7 h-7 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-400 flex items-center justify-center">
          <KeyRound className="w-4 h-4" />
        </div>
        <div className="leading-tight">
          <div className="font-bold">
            {prompt.isUpdate ? '要更新此網站的已儲存密碼嗎？' : '要儲存此網站的帳號與密碼嗎？'}
          </div>
          <div className="text-[11px] opacity-65 max-w-[200px] truncate">{prompt.origin}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-1 max-w-[440px]">
        <input
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="帳號 / Email"
          className={`h-8 flex-1 min-w-[120px] px-2.5 rounded-lg border outline-none text-xs ${inputBg}`}
        />
        <div className="relative flex-1 min-w-[120px]">
          <input
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="密碼"
            className={`h-8 w-full pl-2.5 pr-8 rounded-lg border outline-none text-xs ${inputBg}`}
          />
          <button
            type="button"
            onClick={() => setShowPwd((v) => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 opacity-65 hover:opacity-100"
            title={showPwd ? '隱藏密碼' : '顯示密碼'}
          >
            {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 ml-auto shrink-0">
        <button
          onClick={() => onSave(username, password)}
          disabled={!password}
          className="inline-flex items-center gap-1 px-3.5 h-8 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-white font-bold shadow-sm transition disabled:opacity-40"
        >
          <Check className="w-3.5 h-3.5" />
          {prompt.isUpdate ? '更新密碼' : '儲存密碼'}
        </button>
        <button
          onClick={() => onNeverSave(prompt.origin)}
          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg font-medium transition ${
            isLight
              ? 'bg-slate-200/80 hover:bg-slate-300/80 text-slate-700'
              : 'bg-white/10 hover:bg-white/15 text-slate-300'
          }`}
          title="將此網站加入永不提示儲存清單"
        >
          <Ban className="w-3.5 h-3.5" />
          永不儲存
        </button>
        <button
          onClick={onDismiss}
          className="p-1.5 rounded-lg opacity-65 hover:opacity-100 hover:bg-white/10 transition"
          title="略過"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
