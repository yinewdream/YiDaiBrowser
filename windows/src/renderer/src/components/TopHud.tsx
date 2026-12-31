import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Download,
  Eraser,
  EyeOff,
  Globe,
  History,
  Home,
  KeyRound,
  Layers,
  Lock,
  Minimize2,
  Minus,
  Moon,
  Pin,
  PinOff,
  Plus,
  Puzzle,
  RotateCw,
  Settings,
  Shield,
  ShieldOff,
  Square,
  Star,
  Sun,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { ModalKind, TabInfo, WindowSnapshot } from '@shared/types';
import { WorkspaceIcon } from './WorkspaceIcons';

interface TopHudProps {
  snapshot: WindowSnapshot;
  hudProgress: number;
  isLight: boolean;
  urlInputRef: React.RefObject<HTMLInputElement>;
  onUrlFocusChange: (focused: boolean) => void;
  onRequestReveal: () => void;
  onOpenModal: (modal: ModalKind) => void;
  onQuickClearHistory: () => void;
  onToggleAdBlock: () => void;
  onToggleTheme: () => void;
  onToggleHudPin: () => void;
  onToggleDownloadDock: () => void;
  onOpenNinja: () => void;
  onToggleTool: (tab: TabInfo) => void;
  onToggleReadLater: (tab: TabInfo) => void;
  onInstallStoreExtension: (url: string) => void;
  onOpenExtensionPopup: (id: string, name: string) => void;
  onQuickFillSitePassword: () => void;
}

export const TopHud: React.FC<TopHudProps> = ({
  snapshot,
  hudProgress,
  isLight,
  urlInputRef,
  onUrlFocusChange,
  onRequestReveal,
  onOpenModal,
  onQuickClearHistory,
  onToggleAdBlock,
  onToggleTheme,
  onToggleHudPin,
  onToggleDownloadDock,
  onOpenNinja,
  onToggleTool,
  onToggleReadLater,
  onInstallStoreExtension,
  onOpenExtensionPopup,
  onQuickFillSitePassword,
}) => {
  const activeTab: TabInfo | undefined = snapshot.tabs.find(
    (t) => t.id === snapshot.activeTabId
  );
  const [urlValue, setUrlValue] = useState(activeTab?.displayUrl || '');
  const [isEditingUrl, setIsEditingUrl] = useState(false);

  useEffect(() => {
    if (!isEditingUrl) {
      setUrlValue(activeTab?.displayUrl || '');
    }
  }, [activeTab?.id, activeTab?.displayUrl, isEditingUrl]);

  const isMac = snapshot.platform === 'darwin';
  const modKey = isMac ? '⌘' : 'Ctrl+';

  const isBookmarked = Boolean(
    activeTab && !activeTab.isHome && snapshot.bookmarks.some((b) => b.url === activeTab.url)
  );
  const isInTools = Boolean(
    activeTab && !activeTab.isHome && snapshot.toolsList.some((t) => t.url === activeTab.url)
  );
  const isInReadLater = Boolean(
    activeTab && !activeTab.isHome && snapshot.readLaterList.some((r) => r.url === activeTab.url)
  );

  const activeWorkspace =
    snapshot.workspaces.find((w) => w.id === snapshot.activeWorkspaceId) ||
    snapshot.workspaces[0];

  const logoSrc = isLight ? './assets/logo-light.png' : './assets/logo-dark.png';
  const effectiveProgress =
    snapshot.settings.hudPinned || Boolean(activeTab?.isHome) || isEditingUrl
      ? 1
      : Math.max(0, Math.min(1, hudProgress));
  const currentHeight = 6 + 86 * effectiveProgress;
  const headerTranslateY = -(1 - effectiveProgress) * 86;
  const headerOpacity = Math.min(1, effectiveProgress * 1.35);
  const stripOpacity = Math.max(0, 1 - effectiveProgress * 2.4);

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    setIsEditingUrl(false);
    onUrlFocusChange(false);
    urlInputRef.current?.blur();
    void window.yidai.tabs.navigate(activeTab.id, urlValue);
  };

  const shellBg = snapshot.isNinja
    ? 'bg-[#0c0716]/95 border-purple-500/25 text-slate-100'
    : isLight
      ? 'bg-white/90 border-slate-200/90 text-slate-800'
      : 'bg-[#0b101b]/95 border-slate-700/50 text-slate-100';

  const tabInactive = snapshot.isNinja
    ? 'bg-white/5 hover:bg-purple-500/15 text-slate-300 border-transparent'
    : isLight
      ? 'bg-slate-100/80 hover:bg-slate-200/80 text-slate-600 border-transparent'
      : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-300 border-transparent';

  const tabActive = snapshot.isNinja
    ? 'bg-purple-500/25 text-white border-purple-400/40 shadow-[0_0_16px_rgba(168,85,247,0.22)]'
    : isLight
      ? 'bg-white text-slate-900 border-violet-300/80 shadow-sm'
      : 'bg-slate-800/95 text-white border-sky-400/40 shadow-[0_0_16px_rgba(56,189,248,0.18)]';

  const iconBtn = snapshot.isNinja
    ? 'text-slate-300 hover:text-white hover:bg-purple-500/20'
    : isLight
      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
      : 'text-slate-300 hover:text-white hover:bg-white/10';

  const savedListsCount = snapshot.toolsList.length + snapshot.readLaterList.length;
  const hasUpdateBadge =
    snapshot.updateStatus.phase === 'available' ||
    snapshot.updateStatus.phase === 'downloading' ||
    snapshot.updateStatus.phase === 'downloaded';

  return (
    <div
      style={{ height: `${currentHeight}px` }}
      className={`relative w-full z-40 overflow-hidden shrink-0 will-change-[height] ${
        snapshot.isNinja
          ? 'bg-[#090612]'
          : isLight
            ? 'bg-[#eef1f8]'
            : 'bg-[#07090f]'
      }`}
    >
      {/* Collapsed 6px Luminous Hover Sensor Strip (fades out smoothly as HUD glides down) */}
      <div
        onClick={onRequestReveal}
        style={{
          opacity: stripOpacity,
          pointerEvents: effectiveProgress > 0.25 ? 'none' : 'auto',
        }}
        className="absolute top-0 inset-x-0 h-[6px] flex items-center justify-center cursor-pointer z-20"
        title={`滑鼠移至視窗頂部 20% 內即平滑滑出（越接近 10% 越展開），或按 ${modKey}L`}
      >
        <div
          className={`h-[3px] w-16 rounded-full opacity-80 hover:opacity-100 hover:w-28 transition-all duration-200 ${
            snapshot.isNinja ? 'yidai-ninja-line' : 'yidai-prism-line'
          }`}
        />
      </div>

      {/* Full 92px Glassmorphic HUD (pixel-locked to 60fps proportional cursor progress) */}
      <header
        style={{
          transform: `translate3d(0, ${headerTranslateY}px, 0)`,
          opacity: headerOpacity,
          pointerEvents: effectiveProgress < 0.15 ? 'none' : 'auto',
        }}
        className={`absolute top-0 inset-x-0 h-[92px] w-full flex flex-col border-b backdrop-blur-xl will-change-transform ${shellBg}`}
      >
      {/* Row 1: Tabs & True Draggable Window Titlebar (38px) */}
      {/* Top 3px is left clear of drag so top-edge window resize works cleanly on Windows */}
      <div className="h-[38px] flex items-center px-2 pt-[2px] gap-1.5 app-drag">
        {/* Brand Logo Badge */}
        <button
          onClick={() => onOpenModal('about')}
          className="app-no-drag flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 transition shrink-0"
          title="關於 YiDai Browser（揖代虛界）— 小揖資訊服務"
        >
          <img src={logoSrc} alt="YiDai Logo" className="w-5 h-5 object-contain" />
          <span className="text-xs font-bold tracking-wide hidden sm:inline">
            {snapshot.isNinja ? '忍者模式' : '揖代虛界'}
          </span>
        </button>

        {snapshot.isNinja ? (
          <span className="app-no-drag inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gradient-to-r from-purple-600/30 to-rose-500/30 border border-purple-400/40 text-purple-200 shrink-0">
            <EyeOff className="w-3 h-3" />
            無痕隱身
          </span>
        ) : (
          activeWorkspace && (
            <button
              onClick={() => onOpenModal('home-settings')}
              className={`app-no-drag inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition shrink-0 ${
                isLight
                  ? 'bg-slate-100 border-slate-200 hover:bg-slate-200/80 text-slate-700'
                  : 'bg-white/[0.06] border-white/10 hover:bg-white/[0.12] text-slate-200'
              }`}
              title={`目前設定檔：${activeWorkspace.name}（點擊切換或編輯設定檔）`}
            >
              <WorkspaceIcon
                name={activeWorkspace.icon}
                className="w-3 h-3"
                color={activeWorkspace.color}
              />
              <span className="max-w-[64px] truncate">{activeWorkspace.name}</span>
            </button>
          )
        )}

        {/* Scrollable Tabs (auto-width so remaining space stays genuinely draggable!) */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 max-w-[calc(100%-340px)]">
          {snapshot.tabs.map((tab) => {
            const isActive = tab.id === snapshot.activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => void window.yidai.tabs.activate(tab.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) void window.yidai.tabs.close(tab.id);
                }}
                className={`app-no-drag group flex items-center gap-1.5 h-[28px] px-2.5 rounded-lg border text-xs cursor-pointer transition-all shrink-0 ${
                  tab.isPinned ? 'max-w-[96px]' : 'min-w-[100px] max-w-[195px]'
                } ${isActive ? tabActive : tabInactive}`}
              >
                {tab.isLoading ? (
                  <RotateCw className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
                ) : tab.isHome ? (
                  <img src={logoSrc} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                ) : tab.favicon ? (
                  <img
                    src={tab.favicon}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm object-contain shrink-0"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <Globe className="w-3.5 h-3.5 opacity-60 shrink-0" />
                )}

                <span className="truncate flex-1 font-medium">{tab.title || '新分頁'}</span>

                {tab.isMuted && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void window.yidai.tabs.toggleMute(tab.id);
                    }}
                    className="p-0.5 rounded hover:bg-white/15 shrink-0"
                    title="取消靜音"
                  >
                    <VolumeX className="w-3 h-3 text-rose-400" />
                  </button>
                )}

                {!tab.isHome && !tab.isMuted && isActive && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      void window.yidai.tabs.toggleMute(tab.id);
                    }}
                    className="opacity-0 group-hover:opacity-75 hover:!opacity-100 p-0.5 rounded hover:bg-white/15 shrink-0 transition"
                    title="靜音分頁"
                  >
                    <Volume2 className="w-3 h-3" />
                  </button>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void window.yidai.tabs.close(tab.id);
                  }}
                  className="opacity-60 hover:opacity-100 p-0.5 rounded hover:bg-rose-500/20 hover:text-rose-400 shrink-0 transition"
                  title="關閉分頁 (Ctrl+W)"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}

          <button
            onClick={() => void window.yidai.tabs.create()}
            className={`app-no-drag w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition ${iconBtn}`}
            title="開新分頁 (Ctrl+T)"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {/* Dedicated Draggable Titlebar Spacer (drag to move window, double-click to maximize!) */}
        <div
          className="flex-1 min-w-[48px] h-full app-drag"
          onDoubleClick={() => void window.yidai.window.toggleMaximize()}
          title="按住拖曳移動視窗，連點兩下最大化／還原"
        />

        {/* Window Controls */}
        <div className="flex items-center gap-0.5 app-no-drag shrink-0 ml-1">
          <button
            onClick={() => void window.yidai.window.minimize()}
            className={`w-8 h-7 rounded-md flex items-center justify-center transition ${iconBtn}`}
            title="最小化"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => void window.yidai.window.toggleMaximize()}
            className={`w-8 h-7 rounded-md flex items-center justify-center transition ${iconBtn}`}
            title={snapshot.isMaximized ? '還原視窗' : '最大化'}
          >
            {snapshot.isMaximized ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>
          <button
            onClick={() => void window.yidai.window.close()}
            className="w-8 h-7 rounded-md flex items-center justify-center text-slate-400 hover:bg-rose-500 hover:text-white transition"
            title="關閉視窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Row 2: Navigation, Prismatic Omnibox & Quick Feature Controls (54px) */}
      <div className="h-[54px] flex items-center gap-1.5 px-3 app-no-drag">
        {/* Nav buttons */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => activeTab && void window.yidai.tabs.goBack(activeTab.id)}
            disabled={!activeTab || (!activeTab.canGoBack && activeTab.isHome)}
            className={`p-1.5 rounded-lg transition disabled:opacity-30 ${iconBtn}`}
            title="上一頁 (Alt+←)"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => activeTab && void window.yidai.tabs.goForward(activeTab.id)}
            disabled={!activeTab?.canGoForward}
            className={`p-1.5 rounded-lg transition disabled:opacity-30 ${iconBtn}`}
            title="下一頁 (Alt+→)"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              if (!activeTab) return;
              if (activeTab.isLoading) void window.yidai.tabs.stop(activeTab.id);
              else void window.yidai.tabs.reload(activeTab.id);
            }}
            className={`p-1.5 rounded-lg transition ${iconBtn}`}
            title={activeTab?.isLoading ? '停止載入 (Esc)' : '重新整理 (Ctrl+R)'}
          >
            {activeTab?.isLoading ? (
              <X className="w-4 h-4" />
            ) : (
              <RotateCw className="w-4 h-4" />
            )}
          </button>
          <button
            onClick={() => activeTab && void window.yidai.tabs.goHome(activeTab.id)}
            className={`p-1.5 rounded-lg transition ${iconBtn}`}
            title="回到首頁"
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        {/* Omnibox with 1-Click Bookmark / Tool List / Read Later / AdBlock */}
        <form
          onSubmit={handleUrlSubmit}
          className={`yidai-prism-border flex-1 h-[36px] rounded-xl flex items-center px-3 gap-1.5 transition ${
            snapshot.isNinja
              ? 'bg-[#171024] text-slate-100'
              : isLight
                ? 'bg-slate-100/90 text-slate-900'
                : 'bg-[#111827]/95 text-slate-100'
          }`}
        >
          {snapshot.isNinja ? (
            <EyeOff className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          ) : activeTab?.url.startsWith('https://') ? (
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <Globe className="w-3.5 h-3.5 opacity-50 shrink-0" />
          )}

          <input
            ref={urlInputRef}
            type="text"
            value={urlValue}
            onFocus={(e) => {
              setIsEditingUrl(true);
              onUrlFocusChange(true);
              e.currentTarget.select();
            }}
            onBlur={() => {
              setIsEditingUrl(false);
              onUrlFocusChange(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsEditingUrl(false);
                onUrlFocusChange(false);
                e.currentTarget.blur();
              }
            }}
            onChange={(e) => setUrlValue(e.target.value)}
            placeholder={`輸入網址或搜尋關鍵字... (${modKey}L)`}
            className="flex-1 bg-transparent outline-none text-[13px] placeholder:opacity-50"
          />

          {activeTab && !activeTab.isHome && activeTab.zoomFactor !== 1 && (
            <button
              type="button"
              onClick={() => void window.yidai.tabs.zoom(activeTab.id, 'reset')}
              className="text-[11px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-400 hover:bg-sky-500/30"
              title="重設縮放 (Ctrl+0)"
            >
              {Math.round(activeTab.zoomFactor * 100)}%
            </button>
          )}

          {/* 1-Click Chrome Web Store Extension Install Pill */}
          {activeTab &&
            !activeTab.isHome &&
            /https?:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\/detail\/.*[a-p]{32}/i.test(
              activeTab.url
            ) && (
              <button
                type="button"
                onClick={() => onInstallStoreExtension(activeTab.url)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-gradient-to-r from-sky-500 to-violet-500 text-white shadow-sm hover:opacity-95 shrink-0 transition"
                title="直接從 Chrome 線上應用程式商店下載並安裝此插件"
              >
                <Puzzle className="w-3.5 h-3.5" />
                <span>一鍵安裝此插件</span>
              </button>
            )}

          {/* Current Site Saved Passwords Quick Fill / Vault Key */}
          {activeTab && !activeTab.isHome && !snapshot.isNinja && snapshot.currentSitePasswords.length > 0 && (
            <button
              type="button"
              onClick={onQuickFillSitePassword}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-400/35 shrink-0 transition"
              title={`此網站已儲存 ${snapshot.currentSitePasswords.length} 組密碼（點擊自動填入或管理）`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{snapshot.currentSitePasswords.length}</span>
            </button>
          )}

          {/* 1-Click Save to Tools List, Read Later List, and Bookmarks */}
          {activeTab && !activeTab.isHome && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => onToggleTool(activeTab)}
                className={`p-1 rounded-md transition ${
                  isInTools
                    ? 'text-sky-400 bg-sky-400/15'
                    : 'opacity-60 hover:opacity-100 hover:bg-white/10'
                }`}
                title={isInTools ? '已加入工具清單（點擊移除）' : '一鍵加入「工具清單」'}
              >
                <Wrench className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => onToggleReadLater(activeTab)}
                className={`p-1 rounded-md transition ${
                  isInReadLater
                    ? 'text-violet-400 bg-violet-400/15'
                    : 'opacity-60 hover:opacity-100 hover:bg-white/10'
                }`}
                title={isInReadLater ? '已加入稍後瀏覽清單（點擊移除）' : '一鍵加入「稍後瀏覽清單」'}
              >
                <Clock className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() =>
                  void window.yidai.bookmarks.toggle({
                    url: activeTab.url,
                    title: activeTab.title,
                    favicon: activeTab.favicon,
                  })
                }
                className={`p-1 rounded-md transition ${
                  isBookmarked
                    ? 'text-amber-400 hover:bg-amber-400/15'
                    : 'opacity-60 hover:opacity-100 hover:bg-white/10'
                }`}
                title={isBookmarked ? '移除書籤 (Ctrl+D)' : '加入書籤 (Ctrl+D)'}
              >
                <Star className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-amber-400' : ''}`} />
              </button>
            </div>
          )}

          {/* Ad Blocker Toggle */}
          <button
            type="button"
            onClick={onToggleAdBlock}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
              snapshot.settings.adBlockEnabled
                ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30'
                : 'bg-slate-500/15 text-slate-400 hover:bg-slate-500/25 border border-transparent'
            }`}
            title={
              snapshot.settings.adBlockEnabled
                ? `廣告過濾：開啟（本視窗已攔截 ${snapshot.totalBlockedAds} 次）點擊關閉`
                : '廣告過濾：已關閉（點擊開啟）'
            }
          >
            {snapshot.settings.adBlockEnabled ? (
              <Shield className="w-3.5 h-3.5" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5" />
            )}
            <span>{snapshot.settings.adBlockEnabled ? snapshot.totalBlockedAds : '關'}</span>
          </button>
        </form>

        {/* Quick Actions Toolbar */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Installed Enabled Chrome Extension Icons (up to 4 pinned right on HUD) */}
          {!snapshot.isNinja &&
            snapshot.extensions
              .filter((e) => e.enabled)
              .slice(0, 4)
              .map((ext) => (
                <button
                  key={ext.id}
                  onClick={() => onOpenExtensionPopup(ext.id, ext.name)}
                  className={`p-1.5 rounded-xl transition ${iconBtn}`}
                  title={`${ext.name}（點擊開啟插件介面）`}
                >
                  {ext.iconDataUrl ? (
                    <img src={ext.iconDataUrl} alt={ext.name} className="w-4 h-4 rounded-sm object-contain" />
                  ) : (
                    <Puzzle className="w-4 h-4 text-sky-400" />
                  )}
                </button>
              ))}

          {/* Chrome Extensions Manager */}
          <button
            onClick={() => onOpenModal('extensions')}
            className={`relative p-2 rounded-xl transition ${iconBtn}`}
            title={`Google Chrome 插件管理（已安裝 ${snapshot.extensions.length} 個）`}
          >
            <Puzzle className="w-4 h-4" />
            {snapshot.extensions.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-violet-500 text-white text-[9px] font-bold flex items-center justify-center">
                {snapshot.extensions.length}
              </span>
            )}
          </button>

          {/* Encrypted Password Vault */}
          <button
            onClick={() => onOpenModal('passwords')}
            className={`relative p-2 rounded-xl transition ${iconBtn}`}
            title={`密碼管理庫與防金鑰彈窗設定（已儲存 ${snapshot.savedPasswordsCount} 組密碼）`}
          >
            <KeyRound className="w-4 h-4" />
          </button>

          {/* Tools & Read Later Lists Manager */}
          <button
            onClick={() => onOpenModal('lists')}
            className={`relative p-2 rounded-xl transition ${iconBtn}`}
            title={`工具清單（${snapshot.toolsList.length}）與稍後瀏覽清單（${snapshot.readLaterList.length}）`}
          >
            <Layers className="w-4 h-4" />
            {savedListsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-sky-500 text-white text-[9px] font-bold flex items-center justify-center">
                {savedListsCount > 99 ? '99+' : savedListsCount}
              </span>
            )}
          </button>

          {/* 1-Click Delete Browsing History */}
          <button
            onClick={onQuickClearHistory}
            className={`flex items-center gap-1 px-2.5 h-[34px] rounded-xl text-xs font-medium transition border ${
              isLight
                ? 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
                : 'bg-rose-500/12 text-rose-300 border-rose-500/25 hover:bg-rose-500/22'
            }`}
            title="一鍵刪除全部瀏覽紀錄"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">一鍵清紀錄</span>
          </button>

          {/* Ninja Mode Launch */}
          <button
            onClick={onOpenNinja}
            className={`flex items-center gap-1 px-2.5 h-[34px] rounded-xl text-xs font-medium transition border ${
              snapshot.isNinja
                ? 'bg-purple-500/30 text-purple-100 border-purple-400/50'
                : isLight
                  ? 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                  : 'bg-purple-500/15 text-purple-300 border-purple-500/30 hover:bg-purple-500/25'
            }`}
            title="開啟忍者模式視窗 (Ctrl+Shift+N)"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">忍者模式</span>
          </button>

          {/* Auto-Hide / Pin HUD Toggle */}
          <button
            onClick={onToggleHudPin}
            className={`p-2 rounded-xl transition ${
              snapshot.settings.hudPinned ? 'text-sky-400 bg-sky-500/15' : iconBtn
            }`}
            title={
              snapshot.settings.hudPinned
                ? '已釘選網址列（點擊恢復自動隱藏潔淨模式）'
                : '目前為潔淨自動隱藏模式（點擊釘選常駐）'
            }
          >
            {snapshot.settings.hudPinned ? (
              <Pin className="w-4 h-4" />
            ) : (
              <PinOff className="w-4 h-4" />
            )}
          </button>

          {/* Light / Dark Theme Toggle */}
          {!snapshot.isNinja && (
            <button
              onClick={onToggleTheme}
              className={`p-2 rounded-xl transition ${iconBtn}`}
              title={isLight ? '切換黑暗主題（白色 Logo）' : '切換明亮主題（黑色 Logo）'}
            >
              {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-300" />}
            </button>
          )}

          {/* Bookmarks */}
          <button
            onClick={() => onOpenModal('bookmarks')}
            className={`p-2 rounded-xl transition ${iconBtn}`}
            title="書籤管理 (Ctrl+Shift+B)"
          >
            <Bookmark className="w-4 h-4" />
          </button>

          {/* History */}
          <button
            onClick={() => onOpenModal('history')}
            className={`p-2 rounded-xl transition ${iconBtn}`}
            title="瀏覽紀錄 (Ctrl+H)"
          >
            <History className="w-4 h-4" />
          </button>

          {/* Download Dock Toggle */}
          <button
            onClick={onToggleDownloadDock}
            className={`p-2 rounded-xl transition relative ${
              snapshot.settings.downloadDockVisible ? 'text-sky-400 bg-sky-500/15' : iconBtn
            }`}
            title="切換常駐下載拖拉列 (Ctrl+J)"
          >
            <Download className="w-4 h-4" />
            {snapshot.downloads.some((d) => d.state === 'progressing') && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            )}
          </button>

          {/* In-App Update Available Pill */}
          {hasUpdateBadge && (
            <button
              onClick={() => onOpenModal('update')}
              className="inline-flex items-center gap-1 px-2.5 h-[32px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-300 text-xs font-bold animate-pulse transition"
              title="發現新版本，點擊立即應用內更新"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              <span>
                {snapshot.updateStatus.phase === 'downloaded'
                  ? '重啟更新'
                  : snapshot.updateStatus.phase === 'downloading'
                    ? `${snapshot.updateStatus.percent || 0}%`
                    : '有新版'}
              </span>
            </button>
          )}

          {/* Settings */}
          <button
            onClick={() => onOpenModal('settings')}
            className={`p-2 rounded-xl transition ${iconBtn}`}
            title="瀏覽器設定、教學與更新"
          >
            <Settings className="w-4 h-4" />
          </button>

          {/* Account Pill */}
          <button
            onClick={() => onOpenModal('accounts')}
            className={`flex items-center gap-2 pl-1 pr-2.5 h-[34px] rounded-full border transition ml-0.5 ${
              isLight
                ? 'bg-slate-100 border-slate-200 hover:bg-slate-200/80 text-slate-800'
                : 'bg-white/[0.06] border-white/10 hover:bg-white/[0.12] text-slate-100'
            }`}
            title={`帳號中心：${snapshot.activeAccount.displayName}`}
          >
            {snapshot.activeAccount.avatarUrl ? (
              <img
                src={snapshot.activeAccount.avatarUrl}
                alt={snapshot.activeAccount.displayName}
                className="w-6 h-6 rounded-full object-cover"
              />
            ) : (
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                style={{ backgroundColor: snapshot.activeAccount.avatarColor }}
              >
                {snapshot.activeAccount.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="text-xs font-medium max-w-[82px] truncate hidden md:inline">
              {snapshot.activeAccount.displayName}
            </span>
          </button>
        </div>
      </div>
    </header>
    </div>
  );
};
