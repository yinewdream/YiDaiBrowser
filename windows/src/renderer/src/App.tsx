import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BrowserSettings,
  ImageSearchEngine,
  ModalKind,
  PendingPasswordPrompt,
  SearchEngine,
  TabInfo,
  ToastMessage,
  WindowSnapshot,
} from '@shared/types';
import { TopHud } from './components/TopHud';
import { FindBar } from './components/FindBar';
import { PasswordPromptBar } from './components/PasswordPromptBar';
import { HomePage } from './components/HomePage';
import { DownloadDock } from './components/DownloadDock';
import { AccountModal } from './components/AccountModal';
import { HistoryBookmarksModal } from './components/HistoryBookmarksModal';
import { SettingsAboutModal } from './components/SettingsAboutModal';
import { ListsModal } from './components/ListsModal';
import { HomeSettingsModal } from './components/HomeSettingsModal';
import { DiscordRpcModal } from './components/DiscordRpcModal';
import { OnboardingModal } from './components/OnboardingModal';
import { UpdateModal } from './components/UpdateModal';
import { PasswordsModal } from './components/PasswordsModal';
import { ExtensionsModal } from './components/ExtensionsModal';
import { TenthLaunchPromptModal } from './components/TenthLaunchPromptModal';

export default function App() {
  const [snapshot, setSnapshot] = useState<WindowSnapshot | null>(null);
  const [hudProgress, setHudProgress] = useState(1);
  const [hudUrlFocused, setHudUrlFocused] = useState(false);
  const [findBarOpen, setFindBarOpen] = useState(false);
  const [pendingPasswordPrompt, setPendingPasswordPrompt] =
    useState<PendingPasswordPrompt | null>(null);
  const [activeModal, setActiveModal] = useState<ModalKind | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const urlInputRef = useRef<HTMLInputElement>(null);
  const onboardingCheckedRef = useRef(false);
  const tenthLaunchCheckedRef = useRef(false);
  const notifiedUpdateVerRef = useRef<string>('');

  const pushToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  useEffect(() => {
    void window.yidai.window.getSnapshot().then((initial) => {
      setSnapshot(initial);
      if (
        !onboardingCheckedRef.current &&
        !initial.isNinja &&
        initial.settings.hasCompletedOnboarding === false
      ) {
        onboardingCheckedRef.current = true;
        setActiveModal('onboarding');
      } else if (
        !tenthLaunchCheckedRef.current &&
        !initial.isNinja &&
        initial.system?.shouldShowTenthLaunchPrompt
      ) {
        tenthLaunchCheckedRef.current = true;
        setActiveModal('tenth-launch');
      }
    });
    const unsubState = window.yidai.onStateChange((next) => {
      setSnapshot(next);
      if (
        next.updateStatus.phase === 'available' &&
        next.updateStatus.latestVersion &&
        notifiedUpdateVerRef.current !== next.updateStatus.latestVersion
      ) {
        notifiedUpdateVerRef.current = next.updateStatus.latestVersion;
        pushToast(
          'info',
          `發現新版本 v${next.updateStatus.latestVersion}`,
          '點擊頂部綠色「有新版」按鈕即可直接應用內下載更新！'
        );
      }
    });
    const unsubHud = window.yidai.onHudProgress((progress) => {
      setHudProgress(progress);
    });
    const unsubUI = window.yidai.onUIEvent((ev) => {
      switch (ev.type) {
        case 'focus-url':
          setHudUrlFocused(true);
          setHudProgress(1);
          window.setTimeout(() => {
            urlInputRef.current?.focus();
            urlInputRef.current?.select();
          }, 40);
          break;
        case 'open-modal':
          if (ev.modal) setActiveModal(ev.modal);
          break;
        case 'close-modal':
          setActiveModal(null);
          break;
        case 'toggle-find':
          setFindBarOpen((prev) => {
            const next = !prev;
            if (!next) void window.yidai.find.stop();
            return next;
          });
          break;
        case 'toggle-downloads':
          setSnapshot((cur) => {
            if (cur) {
              void window.yidai.settings.update({
                downloadDockVisible: !cur.settings.downloadDockVisible,
              });
            }
            return cur;
          });
          break;
        case 'password-prompt':
          if (ev.passwordPrompt) {
            setPendingPasswordPrompt(ev.passwordPrompt);
          }
          break;
        case 'toast':
          if (ev.toast) {
            pushToast(ev.toast.type, ev.toast.title, ev.toast.description);
          }
          break;
      }
    });

    return () => {
      unsubState();
      unsubHud();
      unsubUI();
    };
  }, [pushToast]);

  const activeTab = snapshot?.tabs.find((t) => t.id === snapshot.activeTabId);
  const hudVisible = Boolean(
    hudUrlFocused || snapshot?.settings.hudPinned || activeTab?.isHome
  );
  const downloadDockVisible = Boolean(snapshot?.settings.downloadDockVisible);
  const passwordPromptOpen = Boolean(pendingPasswordPrompt && !snapshot?.isFullScreen);
  const modalOpen = activeModal !== null;

  useEffect(() => {
    if (!snapshot) return;
    void window.yidai.window.setLayout({
      hudVisible,
      hudUrlFocused,
      findBarOpen,
      passwordPromptOpen,
      modalOpen,
      downloadDockVisible,
    });
  }, [
    snapshot?.windowId,
    hudVisible,
    hudUrlFocused,
    findBarOpen,
    passwordPromptOpen,
    modalOpen,
    downloadDockVisible,
  ]);

  if (!snapshot) {
    return (
      <div className="w-full h-full bg-[#07090f] flex items-center justify-center text-slate-300 text-sm">
        正在啟動 YiDai Browser（揖代虛界）...
      </div>
    );
  }

  const isLight = !snapshot.isNinja && snapshot.settings.theme === 'light';

  const handleUpdateSettings = async (partial: Partial<BrowserSettings>) => {
    await window.yidai.settings.update(partial);
  };

  const handleQuickClearHistory = async (includeSiteData = false) => {
    const res = await window.yidai.history.clearAll(includeSiteData);
    pushToast(
      'success',
      includeSiteData ? '已完成深層清除' : '已一鍵刪除全部瀏覽紀錄',
      `共清除 ${res.cleared} 筆瀏覽紀錄${includeSiteData ? '與網站快取 / Cookie' : ''}`
    );
  };

  const handleToggleTool = async (tab: TabInfo) => {
    const res = await window.yidai.lists.toggleTool({
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
    });
    pushToast(
      'success',
      res.saved ? '已一鍵加入「工具清單」' : '已從「工具清單」移除',
      tab.title
    );
  };

  const handleToggleReadLater = async (tab: TabInfo) => {
    const res = await window.yidai.lists.toggleReadLater({
      url: tab.url,
      title: tab.title,
      favicon: tab.favicon,
    });
    pushToast(
      'success',
      res.saved ? '已一鍵加入「稍後瀏覽清單」' : '已從「稍後瀏覽清單」移除',
      tab.title
    );
  };

  return (
    <div
      className={`w-full h-full flex flex-col overflow-hidden ${
        snapshot.isNinja
          ? 'bg-[#07050c] text-slate-100'
          : isLight
            ? 'bg-[#f4f6fc] text-slate-900'
            : 'bg-[#07090f] text-slate-100'
      }`}
    >
      {/* Top Immersive Auto-Hide HUD */}
      {!snapshot.isFullScreen && (
        <TopHud
          snapshot={snapshot}
          hudProgress={hudProgress}
          isLight={isLight}
          urlInputRef={urlInputRef}
          onUrlFocusChange={(focused) => setHudUrlFocused(focused)}
          onRequestReveal={() => {
            setHudUrlFocused(true);
            setHudProgress(1);
            window.setTimeout(() => {
              urlInputRef.current?.focus();
              urlInputRef.current?.select();
            }, 30);
          }}
          onOpenModal={(m) => setActiveModal(m)}
          onQuickClearHistory={() => void handleQuickClearHistory(false)}
          onToggleAdBlock={() => {
            const next = !snapshot.settings.adBlockEnabled;
            void handleUpdateSettings({ adBlockEnabled: next });
            pushToast(
              'info',
              next ? '廣告過濾已開啟' : '廣告過濾已暫時關閉',
              next ? '已重新啟用廣告與追蹤器攔截' : '部分廣告可能會重新顯示'
            );
          }}
          onToggleTheme={() => {
            const next = snapshot.settings.theme === 'dark' ? 'light' : 'dark';
            void handleUpdateSettings({ theme: next });
          }}
          onToggleHudPin={() => {
            const next = !snapshot.settings.hudPinned;
            void handleUpdateSettings({ hudPinned: next });
            pushToast(
              'info',
              next ? '已釘選上方控制列' : '已恢復潔淨自動隱藏模式',
              next
                ? '網址列將固定顯示於頂部'
                : '瀏覽網頁時自動收起，滑鼠移至頂部 20% 內越接近 10% 越平滑滑出'
            );
          }}
          onToggleDownloadDock={() =>
            void handleUpdateSettings({
              downloadDockVisible: !snapshot.settings.downloadDockVisible,
            })
          }
          onOpenNinja={() => void window.yidai.window.openNinjaWindow()}
          onToggleTool={(t) => void handleToggleTool(t)}
          onToggleReadLater={(t) => void handleToggleReadLater(t)}
          onInstallStoreExtension={async (url) => {
            pushToast('info', '正在從 Chrome 商店下載並安裝插件...', '完成後會立即啟用');
            const res = await window.yidai.extensions.installFromWebStore(url);
            if (res.ok && res.extension) {
              pushToast('success', `已安裝插件：${res.extension.name}`, '可於頂部工具列點擊使用！');
            } else {
              pushToast('error', '安裝 Chrome 插件失敗', res.error);
            }
          }}
          onOpenExtensionPopup={async (id, name) => {
            const res = await window.yidai.extensions.openPopup(id);
            if (!res.ok && res.error) {
              pushToast('info', name, res.error);
            }
          }}
          onQuickFillSitePassword={async () => {
            if (snapshot.currentSitePasswords.length === 1) {
              const target = snapshot.currentSitePasswords[0];
              const ok = await window.yidai.passwords.fillInActiveTab(target.id);
              if (ok) {
                pushToast('success', '已自動填入密碼', target.username || target.origin);
                return;
              }
            }
            setActiveModal('passwords');
          }}
        />
      )}

      {/* Optional Find-in-Page Bar (Ctrl+F) */}
      {findBarOpen && !snapshot.isFullScreen && (
        <FindBar
          findState={snapshot.findState}
          isLight={isLight}
          isNinja={snapshot.isNinja}
          onQueryChange={(q) => void window.yidai.find.query(q, true, false)}
          onNext={() => void window.yidai.find.query(snapshot.findState.query, true, true)}
          onPrev={() => void window.yidai.find.query(snapshot.findState.query, false, true)}
          onClose={() => {
            setFindBarOpen(false);
            void window.yidai.find.stop();
          }}
        />
      )}

      {/* Chrome-Style Save / Update Password Prompt Bar */}
      {pendingPasswordPrompt && !snapshot.isFullScreen && (
        <PasswordPromptBar
          prompt={pendingPasswordPrompt}
          isLight={isLight}
          onSave={async (username, password) => {
            await window.yidai.passwords.save({
              id: pendingPasswordPrompt.existingId,
              origin: pendingPasswordPrompt.origin,
              url: pendingPasswordPrompt.url,
              siteTitle: pendingPasswordPrompt.siteTitle,
              username,
              password,
            });
            setPendingPasswordPrompt(null);
            pushToast(
              'success',
              pendingPasswordPrompt.isUpdate ? '已加密更新網站密碼' : '已加密儲存網站密碼',
              `${pendingPasswordPrompt.origin}${username ? ` (${username})` : ''}`
            );
          }}
          onNeverSave={async (origin) => {
            await window.yidai.passwords.addNeverSave(origin);
            setPendingPasswordPrompt(null);
            pushToast('info', '此網站已設為永不詢問儲存密碼', origin);
          }}
          onDismiss={() => setPendingPasswordPrompt(null)}
        />
      )}

      {/* Viewport Area */}
      <div className="flex-1 min-h-0 flex flex-col relative">
        {activeTab?.isHome ? (
          <HomePage
            snapshot={snapshot}
            isLight={isLight}
            onNavigate={(input) => {
              if (activeTab) void window.yidai.tabs.navigate(activeTab.id, input);
            }}
            onOpenNinja={() => void window.yidai.window.openNinjaWindow()}
            onQuickClearHistory={() => void handleQuickClearHistory(false)}
            onChangeSearchEngine={(engine: SearchEngine) =>
              void handleUpdateSettings({ searchEngine: engine })
            }
            onChangeImageSearchEngine={(engine: ImageSearchEngine) =>
              void handleUpdateSettings({ imageSearchEngine: engine })
            }
            onOpenModal={(m) => setActiveModal(m)}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-xs opacity-40">
            {modalOpen ? '已暫時隱藏網頁以顯示操作視窗' : ''}
          </div>
        )}
      </div>

      {/* Persistent Draggable Bottom Download Dock */}
      {downloadDockVisible && !snapshot.isFullScreen && (
        <DownloadDock
          downloads={snapshot.downloads}
          isLight={isLight}
          isNinja={snapshot.isNinja}
          latestToast={toasts[toasts.length - 1] || null}
          onHide={() => void handleUpdateSettings({ downloadDockVisible: false })}
        />
      )}

      {/* Modals */}
      {activeModal === 'accounts' && (
        <AccountModal
          activeAccount={snapshot.activeAccount}
          accounts={snapshot.accounts}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
        />
      )}

      {activeModal === 'passwords' && (
        <PasswordsModal
          settings={snapshot.settings}
          currentTabUrl={activeTab?.url}
          isLight={isLight}
          isNinja={snapshot.isNinja}
          onUpdateSettings={handleUpdateSettings}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'extensions' && (
        <ExtensionsModal
          extensions={snapshot.extensions}
          isLight={isLight}
          onOpenStoreTab={() => {
            void window.yidai.tabs.create('https://chromewebstore.google.com/', true);
          }}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'lists' && (
        <ListsModal
          toolsList={snapshot.toolsList}
          readLaterList={snapshot.readLaterList}
          activeTab={activeTab}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onOpenUrl={(url) => {
            if (activeTab) void window.yidai.tabs.navigate(activeTab.id, url);
            else void window.yidai.tabs.create(url, true);
          }}
          onToggleTool={(t) => void handleToggleTool(t)}
          onToggleReadLater={(t) => void handleToggleReadLater(t)}
        />
      )}

      {activeModal === 'home-settings' && (
        <HomeSettingsModal
          activeAccount={snapshot.activeAccount}
          workspaces={snapshot.workspaces}
          activeWorkspaceId={snapshot.activeWorkspaceId}
          homeCustomization={snapshot.homeCustomization}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onOpenAccounts={() => setActiveModal('accounts')}
          onOpenDiscordRpc={() => setActiveModal('discord-rpc')}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
        />
      )}

      {activeModal === 'discord-rpc' && (
        <DiscordRpcModal
          activeAccount={snapshot.activeAccount}
          config={snapshot.discordRpcConfig}
          status={snapshot.discordRpcStatus}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
        />
      )}

      {(activeModal === 'history' || activeModal === 'bookmarks') && (
        <HistoryBookmarksModal
          mode={activeModal}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onOpenUrl={(url) => {
            if (activeTab) void window.yidai.tabs.navigate(activeTab.id, url);
            else void window.yidai.tabs.create(url, true);
          }}
          onClearHistory={handleQuickClearHistory}
        />
      )}

      {(activeModal === 'settings' || activeModal === 'about') && (
        <SettingsAboutModal
          initialTab={activeModal === 'about' ? 'about' : 'general'}
          settings={snapshot.settings}
          system={snapshot.system}
          updateStatus={snapshot.updateStatus}
          isLight={isLight}
          onUpdateSettings={handleUpdateSettings}
          onOpenUpdateModal={() => setActiveModal('update')}
          onReplayOnboarding={() => setActiveModal('onboarding')}
          onOpenPasswords={() => setActiveModal('passwords')}
          onOpenExtensions={() => setActiveModal('extensions')}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'tenth-launch' && (
        <TenthLaunchPromptModal
          system={snapshot.system}
          isLight={isLight}
          onClose={() => setActiveModal(null)}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
        />
      )}

      {activeModal === 'update' && (
        <UpdateModal
          status={snapshot.updateStatus}
          settings={snapshot.settings}
          isLight={isLight}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setActiveModal(null)}
          onToast={(type, title, desc) => pushToast(type, title, desc)}
        />
      )}

      {activeModal === 'onboarding' && (
        <OnboardingModal
          theme={snapshot.settings.theme}
          onSelectTheme={(t) => void handleUpdateSettings({ theme: t })}
          onFinish={() => {
            void handleUpdateSettings({ hasCompletedOnboarding: true });
            setActiveModal(null);
            pushToast('success', '歡迎進入揖代虛界！', '隨時可在「設定」重看新手教學動畫');
          }}
        />
      )}

      {/* Floating Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-14 right-4 z-[60] flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2.5 rounded-2xl border backdrop-blur-xl shadow-2xl max-w-[340px] ${
                t.type === 'success'
                  ? 'bg-emerald-950/90 border-emerald-400/40 text-emerald-100'
                  : t.type === 'error'
                    ? 'bg-rose-950/90 border-rose-400/40 text-rose-100'
                    : 'bg-slate-900/90 border-sky-400/40 text-slate-100'
              }`}
            >
              <div className="text-xs font-bold">{t.title}</div>
              {t.description && <div className="text-[11px] opacity-80 mt-0.5">{t.description}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
