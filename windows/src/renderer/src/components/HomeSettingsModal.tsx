import React, { useState } from 'react';
import {
  Check,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Music,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  HomeCustomization,
  MusicSourceType,
  UserAccount,
  WorkspaceProfile,
} from '@shared/types';
import {
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_ICON_OPTIONS,
  WorkspaceIcon,
} from './WorkspaceIcons';

interface HomeSettingsModalProps {
  activeAccount: UserAccount;
  workspaces: WorkspaceProfile[];
  activeWorkspaceId: string;
  homeCustomization: HomeCustomization;
  isLight: boolean;
  onClose: () => void;
  onOpenAccounts: () => void;
  onOpenDiscordRpc: () => void;
  onToast: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

export const HomeSettingsModal: React.FC<HomeSettingsModalProps> = ({
  activeAccount,
  workspaces,
  activeWorkspaceId,
  homeCustomization,
  isLight,
  onClose,
  onOpenAccounts,
  onOpenDiscordRpc,
  onToast,
}) => {
  const [tab, setTab] = useState<'shortcuts' | 'workspaces' | 'discord'>('shortcuts');

  // Symmetrical Shortcuts form
  const [shortcutSide, setShortcutSide] = useState<'left' | 'right'>('left');
  const [shortcutTitle, setShortcutTitle] = useState('');
  const [shortcutUrl, setShortcutUrl] = useState('');

  // Create/Edit Workspace form
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [wsName, setWsName] = useState('');
  const [wsIcon, setWsIcon] = useState('sparkles');
  const [wsColor, setWsColor] = useState('#38bdf8');

  // Background URL & Music URL inputs
  const [bgUrlInput, setBgUrlInput] = useState(
    homeCustomization.backgroundImageUrl.startsWith('http')
      ? homeCustomization.backgroundImageUrl
      : ''
  );
  const [musicUrlInput, setMusicUrlInput] = useState(homeCustomization.musicEmbedUrl || '');

  const isDiscordLoggedIn = activeAccount.provider === 'discord';
  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0];

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const cardBg = isLight
    ? 'bg-slate-50 border-slate-200'
    : 'bg-white/[0.03] border-white/10';

  const inputCls = isLight
    ? 'bg-white border-slate-200 text-slate-900 focus:border-violet-400'
    : 'bg-white/5 border-white/10 text-slate-100 focus:border-sky-400';

  const handleAddShortcut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs || !shortcutUrl.trim()) return;
    await window.yidai.workspaces.addShortcut({
      workspaceId: activeWs.id,
      side: shortcutSide,
      title: shortcutTitle.trim(),
      url: shortcutUrl.trim(),
    });
    setShortcutTitle('');
    setShortcutUrl('');
    onToast(
      'success',
      `已加入「${activeWs.name}」的${shortcutSide === 'left' ? '左側' : '右側'}捷徑`
    );
  };

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    if (editingWsId) {
      await window.yidai.workspaces.update({
        id: editingWsId,
        name: wsName.trim(),
        icon: wsIcon,
        color: wsColor,
      });
      onToast('success', `已更新設定檔「${wsName.trim()}」`);
      setEditingWsId(null);
    } else {
      await window.yidai.workspaces.create({
        name: wsName.trim(),
        icon: wsIcon,
        color: wsColor,
      });
      onToast('success', `已建立並切換至「${wsName.trim()}」設定檔`);
    }
    setWsName('');
  };

  const startEditWorkspace = (ws: WorkspaceProfile) => {
    setEditingWsId(ws.id);
    setWsName(ws.name);
    setWsIcon(ws.icon);
    setWsColor(ws.color);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[740px] max-h-[86vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">主頁設定 — YiDai Browser</h2>
            <p className="text-xs opacity-60">
              管理左右對稱捷徑、情境設定檔（工作/休閒/開發/學習），以及 Discord 專屬背景與音樂開關
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 py-3 border-b border-current/10 flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'shortcuts', label: '左右對稱捷徑', icon: LayoutGrid },
            { id: 'workspaces', label: '情境設定檔管理', icon: FolderKanban },
            { id: 'discord', label: 'Discord 背景 / 音樂 / RPC 開關', icon: Sparkles },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 ${
                  tab === item.id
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

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-xs">
          {tab === 'shortcuts' && activeWs && (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WorkspaceIcon name={activeWs.icon} className="w-4 h-4" color={activeWs.color} />
                  <span className="text-sm font-bold">目前設定檔：{activeWs.name}</span>
                  <span className="opacity-55">（無捷徑時主頁兩側會保持乾淨空白）</span>
                </div>
                <select
                  value={activeWs.id}
                  onChange={(e) => void window.yidai.workspaces.select(e.target.value)}
                  className={`h-8 px-2.5 rounded-xl border text-xs outline-none ${inputCls}`}
                >
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id} className="text-slate-900">
                      切換：{w.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Add Shortcut Form */}
              <form onSubmit={handleAddShortcut} className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                <div className="font-bold text-sm">新增手動捷徑</div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <div className="flex rounded-xl overflow-hidden border border-current/15">
                    <button
                      type="button"
                      onClick={() => setShortcutSide('left')}
                      className={`flex-1 py-2 text-xs font-semibold transition ${
                        shortcutSide === 'left' ? 'bg-sky-500 text-white' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      左側欄
                    </button>
                    <button
                      type="button"
                      onClick={() => setShortcutSide('right')}
                      className={`flex-1 py-2 text-xs font-semibold transition ${
                        shortcutSide === 'right' ? 'bg-sky-500 text-white' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      右側欄
                    </button>
                  </div>
                  <input
                    type="text"
                    value={shortcutTitle}
                    onChange={(e) => setShortcutTitle(e.target.value)}
                    placeholder="捷徑名稱（例：LeetCode）"
                    className={`h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                  <input
                    type="text"
                    required
                    value={shortcutUrl}
                    onChange={(e) => setShortcutUrl(e.target.value)}
                    placeholder="網址（例：leetcode.com）"
                    className={`h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                  <button
                    type="submit"
                    className="h-9 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-bold flex items-center justify-center gap-1 transition"
                  >
                    <Plus className="w-4 h-4" />
                    加入捷徑
                  </button>
                </div>
              </form>

              {/* Symmetrical Preview Columns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(['left', 'right'] as const).map((side) => {
                  const items = side === 'left' ? activeWs.leftShortcuts : activeWs.rightShortcuts;
                  return (
                    <div key={side} className={`p-4 rounded-2xl border space-y-2.5 ${cardBg}`}>
                      <div className="flex items-center justify-between font-bold">
                        <span>{side === 'left' ? '◀ 左側捷徑欄' : '右側捷徑欄 ▶'}</span>
                        <span className="opacity-55">{items.length} 個</span>
                      </div>
                      {items.length === 0 ? (
                        <div className="py-8 text-center opacity-50 border border-dashed border-current/15 rounded-xl">
                          空白（主頁此側不顯示）
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {items.map((sc) => (
                            <div
                              key={sc.id}
                              className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-black/10"
                            >
                              {sc.favicon ? (
                                <img src={sc.favicon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
                              ) : (
                                <Globe className="w-4 h-4 opacity-50 shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold truncate">{sc.title}</div>
                                <div className="text-[10px] opacity-50 truncate">{sc.url}</div>
                              </div>
                              <button
                                onClick={() =>
                                  void window.yidai.workspaces.removeShortcut({
                                    workspaceId: activeWs.id,
                                    side,
                                    shortcutId: sc.id,
                                  })
                                }
                                className="p-1 rounded-lg hover:bg-rose-500/20 hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'workspaces' && (
            <>
              <div className="space-y-2">
                {workspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspaceId;
                  return (
                    <div
                      key={ws.id}
                      className={`flex items-center justify-between p-3 rounded-2xl border transition ${
                        isActive
                          ? 'border-sky-400/60 bg-sky-500/10'
                          : cardBg
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: `${ws.color}22` }}
                        >
                          <WorkspaceIcon name={ws.icon} className="w-4 h-4" color={ws.color} />
                        </div>
                        <div>
                          <div className="font-bold text-sm flex items-center gap-2">
                            <span>{ws.name}</span>
                            {ws.id === 'default' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 opacity-70">
                                系統預設
                              </span>
                            )}
                          </div>
                          <div className="opacity-55">
                            左 {ws.leftShortcuts.length} ・ 右 {ws.rightShortcuts.length} 個捷徑
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-400 font-semibold">
                            <Check className="w-3.5 h-3.5" />
                            使用中
                          </span>
                        ) : (
                          <button
                            onClick={() => void window.yidai.workspaces.select(ws.id)}
                            className="px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 font-semibold"
                          >
                            切換
                          </button>
                        )}
                        <button
                          onClick={() => startEditWorkspace(ws)}
                          className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/15 font-semibold"
                        >
                          編輯
                        </button>
                        {ws.id !== 'default' && (
                          <button
                            onClick={() => void window.yidai.workspaces.delete(ws.id)}
                            className="p-1.5 rounded-xl hover:bg-rose-500/20 hover:text-rose-400"
                            title="刪除此設定檔"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Create / Edit Workspace Form */}
              <form onSubmit={handleSaveWorkspace} className={`p-4 rounded-2xl border space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">
                    {editingWsId ? '編輯設定檔（名稱 / Icon / 顏色）' : '新增自訂設定檔'}
                  </span>
                  {editingWsId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWsId(null);
                        setWsName('');
                      }}
                      className="text-xs opacity-65 hover:opacity-100"
                    >
                      取消編輯
                    </button>
                  )}
                </div>

                <div>
                  <label className="block font-semibold mb-1">設定檔名稱</label>
                  <input
                    type="text"
                    required
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    placeholder="例如：剪輯創作、股票投資、追劇放鬆..."
                    className={`w-full h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1.5">選擇 Icon</label>
                  <div className="grid grid-cols-8 gap-1.5">
                    {WORKSPACE_ICON_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setWsIcon(opt.id)}
                        className={`h-9 rounded-xl border flex items-center justify-center transition ${
                          wsIcon === opt.id
                            ? 'border-sky-400 bg-sky-500/20 scale-105'
                            : 'border-current/10 opacity-70 hover:opacity-100'
                        }`}
                        title={opt.label}
                      >
                        <WorkspaceIcon name={opt.id} className="w-4 h-4" color={wsColor} />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1.5">選擇代表顏色</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {WORKSPACE_COLOR_OPTIONS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setWsColor(c)}
                        className={`w-7 h-7 rounded-full transition ${
                          wsColor === c ? 'ring-2 ring-offset-2 ring-sky-400 scale-110' : 'opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                    <input
                      type="color"
                      value={wsColor}
                      onChange={(e) => setWsColor(e.target.value)}
                      className="w-8 h-7 rounded cursor-pointer bg-transparent border-0"
                      title="自訂任意色碼"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white font-bold transition hover:opacity-95"
                >
                  {editingWsId ? '儲存設定檔修改' : '建立並切換至新設定檔'}
                </button>
              </form>
            </>
          )}

          {tab === 'discord' && (
            !isDiscordLoggedIn ? (
              <div className={`p-8 rounded-3xl border text-center space-y-4 ${cardBg}`}>
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#5865F2]/20 border border-[#5865F2]/40 flex items-center justify-center text-[#5865F2]">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-base font-bold">登入 Discord 解鎖進階主頁功能</h3>
                  <p className="opacity-65 max-w-md mx-auto leading-relaxed">
                    登入你的 Discord 帳號後，即可在此自由開關：<strong>自訂首頁圖片背景</strong>、<strong>主頁音樂播放器（支援 MP3 / YouTube / Spotify）</strong>，以及 <strong>Discord RPC 小工具</strong>！
                  </p>
                </div>
                <button
                  onClick={() => {
                    onClose();
                    onOpenAccounts();
                  }}
                  className="px-6 h-10 rounded-2xl bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold transition shadow-lg shadow-indigo-500/25"
                >
                  前往帳號中心使用 Discord 登入
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* 1. Custom Image Background */}
                <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-sky-400" />
                      <div>
                        <div className="font-bold text-sm">首頁自訂圖片背景</div>
                        <div className="opacity-60">開啟後主頁會顯示你的專屬背景圖（預設關閉）</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={homeCustomization.customBackgroundEnabled}
                      onChange={(e) =>
                        void window.yidai.home.updateCustomization({
                          customBackgroundEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-sky-500"
                    />
                  </label>

                  {homeCustomization.customBackgroundEnabled && (
                    <div className="pt-2 border-t border-current/10 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={async () => {
                            const res = await window.yidai.home.pickBackgroundImage();
                            if (res.ok) onToast('success', '已套用電腦圖片作為首頁背景');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold transition"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          從電腦匯入圖片
                        </button>
                        <input
                          type="url"
                          value={bgUrlInput}
                          onChange={(e) => setBgUrlInput(e.target.value)}
                          placeholder="或貼上圖片網址 https://..."
                          className={`flex-1 min-w-[200px] h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                        />
                        <button
                          onClick={() => {
                            if (!bgUrlInput.trim()) return;
                            void window.yidai.home.updateCustomization({
                              customBackgroundEnabled: true,
                              backgroundType: 'image',
                              backgroundImageUrl: bgUrlInput.trim(),
                            });
                            onToast('success', '已套用網路圖片背景');
                          }}
                          className="px-3.5 h-9 rounded-xl bg-white/10 hover:bg-white/20 font-semibold"
                        >
                          套用網址
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="flex justify-between mb-1">
                            <span>背景模糊度</span>
                            <span>{homeCustomization.backgroundBlur}px</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={20}
                            value={homeCustomization.backgroundBlur}
                            onChange={(e) =>
                              void window.yidai.home.updateCustomization({
                                backgroundBlur: Number(e.target.value),
                              })
                            }
                            className="w-full accent-sky-400"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between mb-1">
                            <span>暗角遮罩強度</span>
                            <span>{homeCustomization.backgroundDim}%</span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={85}
                            value={homeCustomization.backgroundDim}
                            onChange={(e) =>
                              void window.yidai.home.updateCustomization({
                                backgroundDim: Number(e.target.value),
                              })
                            }
                            className="w-full accent-sky-400"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Home Music Player */}
                <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-2">
                      <Music className="w-4 h-4 text-emerald-400" />
                      <div>
                        <div className="font-bold text-sm">主頁音樂播放器</div>
                        <div className="opacity-60">開啟後主頁右下角出現迷你播放器（支援匯入 MP3、YouTube、Spotify）</div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={homeCustomization.homeMusicEnabled}
                      onChange={(e) =>
                        void window.yidai.home.updateCustomization({
                          homeMusicEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-emerald-500"
                    />
                  </label>

                  {homeCustomization.homeMusicEnabled && (
                    <div className="pt-2 border-t border-current/10 space-y-3">
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'local', label: '本機匯入 MP3' },
                            { id: 'spotify', label: 'Spotify / 系統現正播放' },
                            { id: 'youtube', label: 'YouTube 影片/播放清單' },
                          ] as Array<{ id: MusicSourceType; label: string }>
                        ).map((src) => (
                          <button
                            key={src.id}
                            onClick={() =>
                              void window.yidai.home.updateCustomization({
                                musicSourceType: src.id,
                              })
                            }
                            className={`px-3 py-1.5 rounded-xl font-semibold transition ${
                              homeCustomization.musicSourceType === src.id
                                ? 'bg-emerald-500 text-white'
                                : 'bg-white/5 hover:bg-white/15 opacity-75'
                            }`}
                          >
                            {src.label}
                          </button>
                        ))}
                      </div>

                      {/* Background Audio Visualizer Style Picker */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold opacity-75">
                          播放音樂時的首頁背景音訊視覺化風格
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              { id: 'prism', label: '霓虹頻譜' },
                              { id: 'radial', label: '虛界光環' },
                              { id: 'aurora', label: '極光音律' },
                              { id: 'off', label: '關閉' },
                            ] as const
                          ).map((viz) => {
                            const active = (homeCustomization.musicVisualizerStyle || 'prism') === viz.id;
                            return (
                              <button
                                key={viz.id}
                                type="button"
                                onClick={() =>
                                  void window.yidai.home.updateCustomization({
                                    musicVisualizerStyle: viz.id,
                                  })
                                }
                                className={`py-1.5 rounded-xl text-[11px] font-semibold transition ${
                                  active
                                    ? 'bg-sky-500 text-white shadow-sm'
                                    : 'bg-white/5 hover:bg-white/15 opacity-75'
                                }`}
                              >
                                {viz.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {homeCustomization.musicSourceType === 'local' ? (
                        <div className="space-y-2">
                          <button
                            onClick={async () => {
                              const res = await window.yidai.home.pickLocalAudioFiles();
                              if (res.ok) {
                                onToast('success', `已匯入 ${res.tracks?.length || 0} 首本機音樂`);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            匯入本機 MP3 / WAV / M4A 檔案（可多選）
                          </button>

                          {homeCustomization.localTracks.length > 0 && (
                            <div className="space-y-1 max-h-[130px] overflow-y-auto">
                              {homeCustomization.localTracks.map((tr, i) => (
                                <div
                                  key={tr.id}
                                  className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-black/15"
                                >
                                  <span className="truncate">
                                    {i + 1}. {tr.name}
                                  </span>
                                  <button
                                    onClick={() => void window.yidai.home.removeLocalTrack(tr.id)}
                                    className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <input
                              type="url"
                              value={musicUrlInput}
                              onChange={(e) => setMusicUrlInput(e.target.value)}
                              placeholder={
                                homeCustomization.musicSourceType === 'youtube'
                                  ? '貼上 YouTube 影片或播放清單網址...'
                                  : '選填：貼上常用 Spotify 歌單連結（點右下角可一鍵開啟）'
                              }
                              className={`flex-1 h-9 px-3 rounded-xl border outline-none ${inputCls}`}
                            />
                            <button
                              onClick={() => {
                                void window.yidai.home.updateCustomization({
                                  musicEmbedUrl: musicUrlInput.trim(),
                                });
                                onToast('success', '已儲存連結');
                              }}
                              className="px-4 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-semibold"
                            >
                              套用連結
                            </button>
                          </div>
                          {homeCustomization.musicSourceType === 'spotify' && (
                            <p className="text-[11px] opacity-70 leading-relaxed">
                              不需填連結也會自動同步電腦上正在播放的 Spotify（桌面版或網頁版）／系統音樂：右下角極簡卡片只顯示封面、歌名與上一首／暫停／下一首，背景音訊視覺化會透過系統音訊即時跟著真實重低音與節拍律動！
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. Discord RPC Widget Toggle */}
                <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
                  <label className="flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#5865F2]" />
                      <div>
                        <div className="font-bold text-sm">主頁顯示「DC 小工具 / RPC」按鈕</div>
                        <div className="opacity-60">
                          開啟後可在主頁右上角一鍵設定 Discord Rich Presence（文字、圖片、時間與即時預覽）
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={homeCustomization.discordRpcWidgetEnabled}
                      onChange={(e) =>
                        void window.yidai.home.updateCustomization({
                          discordRpcWidgetEnabled: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#5865F2]"
                    />
                  </label>

                  {homeCustomization.discordRpcWidgetEnabled && (
                    <button
                      onClick={() => {
                        onClose();
                        onOpenDiscordRpc();
                      }}
                      className="px-4 h-9 rounded-xl bg-[#5865F2] hover:bg-[#4752C4] text-white font-bold transition"
                    >
                      立即開啟 Discord RPC 設定器
                    </button>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
