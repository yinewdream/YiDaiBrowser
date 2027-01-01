import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import dotenv from 'dotenv';
import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  session,
} from 'electron';
import { DataStore } from './store';
import { DiscordRpcManager } from './discordRpc';
import { ChromeExtensionManager } from './extensions';
import { SystemMediaController } from './mediaControl';
import { OAuthManager } from './oauth';
import {
  requestSetAsDefaultBrowser,
  setOpenAtLoginEnabled,
} from './systemIntegration';
import { resolveLanguageForTimezone } from './timezoneLocale';
import { AppUpdater } from './updater';
import { BrowserWindowManager } from './windowManager';
import {
  BrowserSettings,
  DiscordRpcConfig,
  HomeCustomization,
  ImageSearchEngine,
  LayoutStatePayload,
  LocalAudioTrack,
  OAuthConfigUpdate,
} from '../shared/types';

// Load optional .env from app root
dotenv.config({ path: path.join(process.cwd(), '.env') });

app.setName('YiDai Browser');

// Auto-detect webpage/Chromium language from the user's current timezone
try {
  const tzLang = resolveLanguageForTimezone();
  app.commandLine.appendSwitch('lang', tzLang.primaryLocale);
} catch {
  // ignore
}

// Prevent Chromium's native C++ WebAuthn Conditional UI from triggering Windows Hello "使用金鑰登入" popups on password inputs!
app.commandLine.appendSwitch(
  'disable-features',
  'WebAuthenticationConditionalUI,WebAuthenticationPasskeyUpgrade'
);

// Register custom local media protocol for streaming imported MP3s & background images smoothly
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'yidai-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let store: DataStore;
let oauthManager: OAuthManager;
let discordRpc: DiscordRpcManager;
let appUpdater: AppUpdater;
let extensionManager: ChromeExtensionManager;
let mediaController: SystemMediaController;
let windowManager: BrowserWindowManager;

function copyMediaToStore(srcPath: string, prefix: string): { filePath: string; mediaUrl: string } {
  const ext = path.extname(srcPath) || '.bin';
  const safeName = `${prefix}-${crypto.randomUUID()}${ext}`;
  const destPath = path.join(store.getMediaDir(), safeName);
  fs.copyFileSync(srcPath, destPath);
  return {
    filePath: destPath,
    mediaUrl: `yidai-media://local/${encodeURIComponent(safeName)}`,
  };
}

function registerIpcHandlers(): void {
  const getMW = (event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent) => {
    const mw = windowManager.getManagedWindowFromWebContents(event.sender);
    if (!mw) throw new Error('Window not found');
    return mw;
  };

  // ===== Window =====
  ipcMain.handle('window:get-snapshot', (event) => {
    return windowManager.getSnapshot(getMW(event));
  });
  ipcMain.handle('window:minimize', (event) => {
    getMW(event).win.minimize();
  });
  ipcMain.handle('window:toggle-maximize', (event) => {
    const win = getMW(event).win;
    if (win.isMaximized()) win.unmaximize();
    else win.maximize();
  });
  ipcMain.handle('window:close', (event) => {
    getMW(event).win.close();
  });
  ipcMain.handle('window:open-normal', (_event, url?: string) => {
    windowManager.createWindow({ isNinja: false, initialUrl: url });
  });
  ipcMain.handle('window:open-ninja', (_event, url?: string) => {
    windowManager.createWindow({ isNinja: true, initialUrl: url });
  });
  ipcMain.handle('window:set-layout', (event, layout: LayoutStatePayload) => {
    windowManager.setLayout(getMW(event), layout);
  });

  // ===== Tabs =====
  ipcMain.handle('tabs:create', (event, url?: string, activate = true) => {
    return windowManager.createTab(getMW(event), url, activate);
  });
  ipcMain.handle('tabs:close', (event, tabId: string) => {
    windowManager.closeTab(getMW(event), tabId);
  });
  ipcMain.handle('tabs:reopen-closed', (event) => {
    windowManager.reopenClosedTab(getMW(event));
  });
  ipcMain.handle('tabs:activate', (event, tabId: string) => {
    windowManager.activateTab(getMW(event), tabId);
  });
  ipcMain.handle('tabs:navigate', (event, tabId: string, input: string) => {
    windowManager.navigateTab(getMW(event), tabId, input);
  });
  ipcMain.handle('tabs:go-back', (event, tabId: string) => {
    windowManager.goBack(getMW(event), tabId);
  });
  ipcMain.handle('tabs:go-forward', (event, tabId: string) => {
    windowManager.goForward(getMW(event), tabId);
  });
  ipcMain.handle('tabs:reload', (event, tabId: string, hard = false) => {
    windowManager.reloadTab(getMW(event), tabId, hard);
  });
  ipcMain.handle('tabs:stop', (event, tabId: string) => {
    windowManager.stopTab(getMW(event), tabId);
  });
  ipcMain.handle('tabs:go-home', (event, tabId: string) => {
    windowManager.goHomeTab(getMW(event), tabId);
  });
  ipcMain.handle('tabs:toggle-mute', (event, tabId: string) => {
    windowManager.toggleMute(getMW(event), tabId);
  });
  ipcMain.handle('tabs:toggle-pin', (event, tabId: string) => {
    windowManager.togglePin(getMW(event), tabId);
  });
  ipcMain.handle('tabs:duplicate', (event, tabId: string) => {
    windowManager.duplicateTab(getMW(event), tabId);
  });
  ipcMain.handle('tabs:open-devtools', (event, tabId: string) => {
    windowManager.openDevTools(getMW(event), tabId);
  });
  ipcMain.handle('tabs:zoom', (event, tabId: string, action: 'in' | 'out' | 'reset') => {
    windowManager.zoomTab(getMW(event), tabId, action);
  });

  // ===== Find in Page =====
  ipcMain.handle('find:query', (event, text: string, forward = true, findNext = false) => {
    windowManager.findInPage(getMW(event), text, forward, findNext);
  });
  ipcMain.handle('find:stop', (event) => {
    windowManager.stopFindInPage(getMW(event));
  });

  // ===== History & Top Sites =====
  ipcMain.handle('history:list', (_event, query?: string) => {
    return store.getHistory(store.getActiveAccount().id, query);
  });
  ipcMain.handle('history:delete-item', (_event, id: string) => {
    store.deleteHistoryItem(store.getActiveAccount().id, id);
  });
  ipcMain.handle('history:clear-all', async (event, includeSiteData = false) => {
    const cleared = await windowManager.clearBrowsingHistory(getMW(event), includeSiteData);
    return { cleared };
  });
  ipcMain.handle('history:top-sites', () => {
    return store.getTopSites(store.getActiveAccount().id, 10);
  });
  ipcMain.handle(
    'history:pin-top-site',
    (_event, site: { url: string; title: string; favicon?: string }) => {
      return store.pinTopSite(store.getActiveAccount().id, site);
    }
  );
  ipcMain.handle('history:hide-top-site', (_event, origin: string) => {
    return store.hideTopSite(store.getActiveAccount().id, origin);
  });

  // ===== Bookmarks, Tools List & Read Later List =====
  ipcMain.handle('bookmarks:list', () => {
    return store.getBookmarks(store.getActiveAccount().id);
  });
  ipcMain.handle(
    'bookmarks:toggle',
    (_event, item: { url: string; title: string; favicon?: string }) => {
      const res = store.toggleBookmark(store.getActiveAccount().id, item);
      windowManager.broadcastAllWindows();
      return res;
    }
  );
  ipcMain.handle('bookmarks:remove', (_event, id: string) => {
    const bookmarks = store.removeBookmark(store.getActiveAccount().id, id);
    windowManager.broadcastAllWindows();
    return bookmarks;
  });

  ipcMain.handle(
    'lists:toggle-tool',
    (_event, item: { url: string; title: string; favicon?: string }) => {
      const res = store.toggleTool(store.getActiveAccount().id, item);
      windowManager.broadcastAllWindows();
      return res;
    }
  );
  ipcMain.handle('lists:remove-tool', (_event, id: string) => {
    const list = store.removeTool(store.getActiveAccount().id, id);
    windowManager.broadcastAllWindows();
    return list;
  });
  ipcMain.handle(
    'lists:toggle-read-later',
    (_event, item: { url: string; title: string; favicon?: string }) => {
      const res = store.toggleReadLater(store.getActiveAccount().id, item);
      windowManager.broadcastAllWindows();
      return res;
    }
  );
  ipcMain.handle('lists:remove-read-later', (_event, id: string) => {
    const list = store.removeReadLater(store.getActiveAccount().id, id);
    windowManager.broadcastAllWindows();
    return list;
  });

  // ===== Workspace Profiles & Symmetrical Shortcuts =====
  ipcMain.handle('workspaces:select', (_event, workspaceId: string) => {
    const res = store.selectWorkspace(store.getActiveAccount().id, workspaceId);
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle(
    'workspaces:create',
    (_event, payload: { name: string; icon: string; color: string }) => {
      const res = store.createWorkspace(store.getActiveAccount().id, payload);
      windowManager.broadcastAllWindows();
      return res;
    }
  );
  ipcMain.handle(
    'workspaces:update',
    (_event, payload: { id: string; name?: string; icon?: string; color?: string }) => {
      const list = store.updateWorkspace(store.getActiveAccount().id, payload);
      windowManager.broadcastAllWindows();
      return list;
    }
  );
  ipcMain.handle('workspaces:delete', (_event, workspaceId: string) => {
    const res = store.deleteWorkspace(store.getActiveAccount().id, workspaceId);
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle(
    'workspaces:add-shortcut',
    (
      _event,
      payload: { workspaceId: string; side: 'left' | 'right'; title: string; url: string }
    ) => {
      const list = store.addWorkspaceShortcut(store.getActiveAccount().id, payload);
      windowManager.broadcastAllWindows();
      return list;
    }
  );
  ipcMain.handle(
    'workspaces:remove-shortcut',
    (_event, payload: { workspaceId: string; side: 'left' | 'right'; shortcutId: string }) => {
      const list = store.removeWorkspaceShortcut(store.getActiveAccount().id, payload);
      windowManager.broadcastAllWindows();
      return list;
    }
  );

  // ===== Home Customization (Background Image & Local/Embed Music) =====
  ipcMain.handle('home:update-customization', (_event, partial: Partial<HomeCustomization>) => {
    const updated = store.updateHomeCustomization(store.getActiveAccount().id, partial);
    windowManager.broadcastAllWindows();
    return updated;
  });
  ipcMain.handle('home:pick-bg-image', async (event) => {
    const mw = getMW(event);
    const res = await dialog.showOpenDialog(mw.win, {
      title: '選擇首頁背景圖片 — YiDai Browser',
      properties: ['openFile'],
      filters: [{ name: '圖片檔案', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const copied = copyMediaToStore(res.filePaths[0], 'bg');
    store.updateHomeCustomization(store.getActiveAccount().id, {
      customBackgroundEnabled: true,
      backgroundType: 'image',
      backgroundImageUrl: copied.mediaUrl,
    });
    windowManager.broadcastAllWindows();
    return { ok: true, dataUrl: copied.mediaUrl };
  });
  ipcMain.handle('home:pick-audio-files', async (event) => {
    const mw = getMW(event);
    const res = await dialog.showOpenDialog(mw.win, {
      title: '匯入主頁背景音樂（MP3 / WAV / OGG / M4A）',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '音訊檔案', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const tracks: LocalAudioTrack[] = res.filePaths.map((fp) => {
      const copied = copyMediaToStore(fp, 'audio');
      return {
        id: crypto.randomUUID(),
        name: path.basename(fp, path.extname(fp)),
        filePath: copied.filePath,
        mediaUrl: copied.mediaUrl,
      };
    });
    store.addLocalAudioTracks(store.getActiveAccount().id, tracks);
    store.updateHomeCustomization(store.getActiveAccount().id, {
      homeMusicEnabled: true,
      musicSourceType: 'local',
    });
    windowManager.broadcastAllWindows();
    return { ok: true, tracks };
  });
  ipcMain.handle('home:remove-local-track', (_event, trackId: string) => {
    const updated = store.removeLocalAudioTrack(store.getActiveAccount().id, trackId);
    windowManager.broadcastAllWindows();
    return updated;
  });

  // ===== Discord RPC =====
  ipcMain.handle('discord-rpc:update-config', (_event, partial: Partial<DiscordRpcConfig>) => {
    const updated = store.updateDiscordRpcConfig(store.getActiveAccount().id, partial);
    windowManager.broadcastAllWindows();
    return updated;
  });
  ipcMain.handle('discord-rpc:apply', async (event, partial?: Partial<DiscordRpcConfig>) => {
    const accountId = store.getActiveAccount().id;
    const cfg = partial
      ? store.updateDiscordRpcConfig(accountId, { ...partial, enabled: true })
      : store.updateDiscordRpcConfig(accountId, { enabled: true });
    const mw = getMW(event);
    const snap = windowManager.getSnapshot(mw);
    const activeTab = snap.tabs.find((t) => t.id === snap.activeTabId);
    const status = await discordRpc.applyActivity(
      cfg,
      activeTab && !activeTab.isHome ? activeTab.title : undefined
    );
    windowManager.broadcastAllWindows();
    return status;
  });
  ipcMain.handle('discord-rpc:disconnect', async () => {
    const accountId = store.getActiveAccount().id;
    store.updateDiscordRpcConfig(accountId, { enabled: false });
    const status = await discordRpc.clearAndDisconnect();
    windowManager.broadcastAllWindows();
    return status;
  });
  ipcMain.handle('discord-rpc:pick-preview-image', async (event) => {
    const mw = getMW(event);
    const res = await dialog.showOpenDialog(mw.win, {
      title: '匯入 Discord RPC 預覽圖片',
      properties: ['openFile'],
      filters: [{ name: '圖片檔案', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const copied = copyMediaToStore(res.filePaths[0], 'rpc');
    return { ok: true, dataUrl: copied.mediaUrl };
  });

  // ===== Downloads =====
  ipcMain.handle('downloads:list', (event) => {
    const mw = getMW(event);
    return windowManager.getSnapshot(mw).downloads;
  });
  ipcMain.handle('downloads:open', (event, id: string) => {
    return windowManager.openDownload(getMW(event), id);
  });
  ipcMain.handle('downloads:show-in-folder', (event, id: string) => {
    return windowManager.showDownloadInFolder(getMW(event), id);
  });
  ipcMain.handle('downloads:pause', (_event, id: string) => {
    windowManager.pauseDownload(id);
  });
  ipcMain.handle('downloads:resume', (_event, id: string) => {
    windowManager.resumeDownload(id);
  });
  ipcMain.handle('downloads:cancel', (_event, id: string) => {
    windowManager.cancelDownload(id);
  });
  ipcMain.handle('downloads:remove', (event, id: string) => {
    windowManager.removeDownload(getMW(event), id);
  });
  ipcMain.handle('downloads:clear-completed', (event) => {
    windowManager.clearCompletedDownloads(getMW(event));
  });
  ipcMain.on('downloads:start-drag', (event, id: string) => {
    try {
      void windowManager.startDownloadDrag(getMW(event), id, event.sender);
    } catch {
      // ignore
    }
  });

  // ===== Settings & In-App Updater =====
  ipcMain.handle('settings:update', (_event, partial: Partial<BrowserSettings>) => {
    return windowManager.applySettingsUpdate(partial);
  });
  ipcMain.handle('updater:get-status', () => appUpdater.getStatus());
  ipcMain.handle('updater:check', (_event, silent = false) => appUpdater.checkForUpdates(silent));
  ipcMain.handle('updater:download', () => appUpdater.downloadUpdate());
  ipcMain.handle('updater:cancel', () => {
    appUpdater.cancelDownload();
  });
  ipcMain.handle('updater:install', () => appUpdater.installAndRestart());
  ipcMain.handle('updater:open-page', () => appUpdater.openReleasePage());

  // ===== Accounts & OAuth2 =====
  ipcMain.handle('accounts:list', () => ({
    activeAccount: store.getActiveAccount(),
    accounts: store.listAccounts(),
  }));
  ipcMain.handle(
    'accounts:register-local',
    (
      _event,
      payload: {
        username: string;
        password: string;
        displayName?: string;
        avatarColor?: string;
      }
    ) => {
      const res = store.registerLocalAccount(payload);
      if (res.ok) windowManager.onAccountSwitched();
      return res;
    }
  );
  ipcMain.handle(
    'accounts:login-local',
    (_event, payload: { username: string; password: string }) => {
      const res = store.loginLocalAccount(payload);
      if (res.ok) windowManager.onAccountSwitched();
      return res;
    }
  );
  ipcMain.handle('accounts:login-oauth', async (event, provider: 'google' | 'discord') => {
    const parent = BrowserWindow.fromWebContents(event.sender) || undefined;
    const res = await oauthManager.login(provider, parent);
    if (res.ok) windowManager.onAccountSwitched();
    return res;
  });
  ipcMain.handle('accounts:switch', (_event, accountId: string) => {
    const res = store.switchAccount(accountId);
    if (res.ok) windowManager.onAccountSwitched();
    return res;
  });
  ipcMain.handle('accounts:logout', () => {
    const account = store.logoutToGuest();
    windowManager.onAccountSwitched();
    return { ok: true, account };
  });
  ipcMain.handle('accounts:delete', (_event, accountId: string) => {
    const res = store.deleteAccount(accountId);
    if (res.ok) windowManager.onAccountSwitched();
    return res;
  });
  ipcMain.handle('accounts:oauth-get', () => store.getOAuthConfigPublic());
  ipcMain.handle('accounts:oauth-save', (_event, update: OAuthConfigUpdate) => {
    return store.saveOAuthConfig(update);
  });

  // ===== Image Search =====
  ipcMain.handle(
    'image-search:url',
    (event, imageUrl: string, engine?: ImageSearchEngine) => {
      windowManager.searchImageByUrl(getMW(event), imageUrl, engine);
    }
  );
  ipcMain.handle(
    'image-search:file',
    (event, filePath: string, engine?: ImageSearchEngine) => {
      const img = nativeImage.createFromPath(filePath);
      return windowManager.searchImageByNativeImage(getMW(event), img, engine);
    }
  );
  ipcMain.handle(
    'image-search:data-url',
    (event, dataUrl: string, engine?: ImageSearchEngine) => {
      const img = nativeImage.createFromDataURL(dataUrl);
      return windowManager.searchImageByNativeImage(getMW(event), img, engine);
    }
  );
  ipcMain.handle('image-search:pick', (event, engine?: ImageSearchEngine) => {
    return windowManager.pickImageAndSearch(getMW(event), engine);
  });

  // ===== Webpage Preload IPC (Passkey Shield & Password Auto-Fill / Save) =====
  ipcMain.on('yidai-web:get-page-policy', (event) => {
    const found = windowManager.getManagedWindowByTabWebContentsId(event.sender.id);
    const isNinja = Boolean(found?.mw.isNinja);
    const settings = store.getSettings(store.getActiveAccount().id);
    event.returnValue = {
      isNinja,
      adBlockEnabled: settings.adBlockEnabled !== false,
      passkeyBlockMode: settings.passkeyBlockMode || 'conditional',
      savePasswordsEnabled: !isNinja && settings.savePasswordsEnabled !== false,
      autoFillPasswords: !isNinja && settings.autoFillPasswords !== false,
    };
  });

  ipcMain.handle('yidai-web:get-credentials', (event, origin: string) => {
    const found = windowManager.getManagedWindowByTabWebContentsId(event.sender.id);
    if (!found || found.mw.isNinja) return [];
    const accountId = store.getActiveAccount().id;
    const settings = store.getSettings(accountId);
    if (settings.autoFillPasswords === false) return [];
    return store.getCredentialsForOrigin(accountId, origin);
  });

  ipcMain.on(
    'yidai-web:password-submitted',
    (
      event,
      payload: { origin: string; url: string; siteTitle: string; username: string; password: string }
    ) => {
      const found = windowManager.getManagedWindowByTabWebContentsId(event.sender.id);
      if (!found || found.mw.isNinja) return;
      const accountId = store.getActiveAccount().id;
      const settings = store.getSettings(accountId);
      if (settings.savePasswordsEnabled === false) return;
      if (!payload?.origin || !payload?.password) return;
      if (store.isNeverSavePasswordOrigin(accountId, payload.origin)) return;

      const existing = store.findExistingPasswordMatch(
        accountId,
        payload.origin,
        payload.username || ''
      );
      if (existing && existing.password === payload.password) {
        return; // Already saved with exact same password
      }

      windowManager.sendUIEvent(found.mw, {
        type: 'password-prompt',
        passwordPrompt: {
          origin: payload.origin,
          url: payload.url || payload.origin,
          siteTitle: payload.siteTitle || payload.origin,
          username: (payload.username || '').trim(),
          password: payload.password,
          isUpdate: Boolean(existing),
          existingId: existing?.id,
        },
      });
    }
  );

  // ===== Password Vault Management =====
  ipcMain.handle('passwords:list', (_event, query?: string) => {
    return store.listSavedPasswords(store.getActiveAccount().id, query);
  });
  ipcMain.handle('passwords:reveal', (_event, id: string) => {
    return store.revealSavedPassword(store.getActiveAccount().id, id);
  });
  ipcMain.handle(
    'passwords:save',
    (
      _event,
      payload: {
        id?: string;
        origin: string;
        url: string;
        siteTitle: string;
        username: string;
        password: string;
      }
    ) => {
      const saved = store.savePassword(store.getActiveAccount().id, payload);
      windowManager.broadcastAllNormalWindows();
      return saved;
    }
  );
  ipcMain.handle('passwords:remove', (_event, id: string) => {
    const list = store.removeSavedPassword(store.getActiveAccount().id, id);
    windowManager.broadcastAllNormalWindows();
    return list;
  });
  ipcMain.handle('passwords:never-list', () => {
    return store.listNeverSavePasswordOrigins(store.getActiveAccount().id);
  });
  ipcMain.handle('passwords:never-add', (_event, origin: string) => {
    return store.addNeverSavePasswordOrigin(store.getActiveAccount().id, origin);
  });
  ipcMain.handle('passwords:never-remove', (_event, origin: string) => {
    return store.removeNeverSavePasswordOrigin(store.getActiveAccount().id, origin);
  });
  ipcMain.handle('passwords:fill-active', (event, id: string) => {
    return windowManager.fillCredentialInActiveTab(getMW(event), id);
  });

  // ===== Google Chrome Extensions =====
  ipcMain.handle('extensions:list', () => {
    return extensionManager.listExtensions();
  });
  ipcMain.handle('extensions:install-webstore', async (_event, urlOrId: string) => {
    const res = await extensionManager.installFromWebStore(
      urlOrId,
      windowManager.getActiveNormalSessions()
    );
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('extensions:install-file', async (event) => {
    const mw = getMW(event);
    const pick = await dialog.showOpenDialog(mw.win, {
      title: '選擇 Chrome 插件安裝檔（.crx / .zip）',
      properties: ['openFile'],
      filters: [{ name: 'Chrome 插件檔案', extensions: ['crx', 'zip'] }],
    });
    if (pick.canceled || pick.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const res = await extensionManager.installFromArchiveFile(
      pick.filePaths[0],
      windowManager.getActiveNormalSessions()
    );
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('extensions:install-folder', async (event) => {
    const mw = getMW(event);
    const pick = await dialog.showOpenDialog(mw.win, {
      title: '選擇已解壓縮的 Chrome 插件資料夾（含 manifest.json）',
      properties: ['openDirectory'],
    });
    if (pick.canceled || pick.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const res = await extensionManager.installFromFolder(
      pick.filePaths[0],
      windowManager.getActiveNormalSessions()
    );
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('extensions:toggle', async (_event, id: string, enabled: boolean) => {
    const res = await extensionManager.toggleEnabled(
      id,
      enabled,
      windowManager.getActiveNormalSessions()
    );
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('extensions:remove', (_event, id: string) => {
    const res = extensionManager.removeExtension(id, windowManager.getActiveNormalSessions());
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('extensions:open-popup', (event, id: string) => {
    const mw = getMW(event);
    return extensionManager.openPopup(id, mw.win, mw.session, (url) => {
      windowManager.createTab(mw, url, true);
    });
  });
  ipcMain.handle('extensions:open-options', (event, id: string) => {
    const mw = getMW(event);
    const res = extensionManager.getOptionsUrl(id);
    if (res.ok && res.url) {
      windowManager.createTab(mw, res.url, true);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  });

  // ===== System Now Playing & Media Controls (Spotify / YouTube / Desktop Players) =====
  ipcMain.handle('media:get-state', () => {
    return mediaController.getState();
  });
  ipcMain.handle('media:control', (_event, action: 'toggle' | 'next' | 'prev') => {
    return mediaController.control(action);
  });

  // ===== System Integration (Auto-Start, Default Browser, 10th-Launch Prompt, Timezone Language) =====
  ipcMain.handle('system:get-status', () => {
    return windowManager.getSystemIntegrationInfo();
  });
  ipcMain.handle('system:set-open-at-login', (_event, enabled: boolean) => {
    const res = setOpenAtLoginEnabled(enabled);
    const acc = store.getActiveAccount();
    store.updateSettings(acc.id, { openAtLogin: res.enabled });
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('system:set-default-browser', async () => {
    const res = await requestSetAsDefaultBrowser();
    windowManager.broadcastAllWindows();
    return res;
  });
  ipcMain.handle('system:dismiss-tenth-prompt', (_event, neverAskAgain = true) => {
    store.dismissTenthLaunchPrompt(neverAskAgain);
    windowManager.broadcastAllWindows();
  });
}

app.whenReady().then(() => {
  dotenv.config({ path: path.join(app.getPath('userData'), '.env') });
  if (app.isPackaged) {
    if (process.env.PORTABLE_EXECUTABLE_DIR) {
      dotenv.config({ path: path.join(process.env.PORTABLE_EXECUTABLE_DIR, '.env') });
    }
    dotenv.config({ path: path.join(path.dirname(app.getPath('exe')), '.env') });
    dotenv.config({ path: path.join(process.resourcesPath, '.env') });
  }

  store = new DataStore();
  // Increment global launch counter once per app startup (triggers auto-start / default browser prompt from 10th launch)
  store.recordAppLaunch();
  oauthManager = new OAuthManager(store);
  discordRpc = new DiscordRpcManager();
  appUpdater = new AppUpdater(() => {
    const acc = store.getActiveAccount();
    return store.getSettings(acc.id).githubUpdateToken || process.env.YIDAI_UPDATE_TOKEN || '';
  });
  extensionManager = new ChromeExtensionManager(store.getBaseDir());
  mediaController = new SystemMediaController();
  windowManager = new BrowserWindowManager(store, discordRpc, appUpdater, extensionManager);

  // Enable real-time system audio loopback capture for the Home Page 60fps Audio Visualizer
  // (Windows WASAPI loopback captures Spotify/YouTube/system audio with zero echo; macOS/Linux fallback captures audible tabs)
  session.defaultSession.setDisplayMediaRequestHandler(
    async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({ types: ['screen'] });
        if (sources.length > 0) {
          if (process.platform === 'win32') {
            callback({ video: sources[0], audio: 'loopback' });
            return;
          }
          const audibleFrame = windowManager.getAudibleMainFrame();
          if (audibleFrame) {
            callback({ video: sources[0], audio: audibleFrame, enableLocalEcho: true });
            return;
          }
        }
      } catch {
        // ignore and fall back gracefully
      }
      callback({});
    },
    { useSystemPicker: false }
  );

  // Silent background check for updates 6s after launch
  setTimeout(() => {
    const acc = store.getActiveAccount();
    const s = store.getSettings(acc.id);
    if (s.autoCheckUpdates !== false) {
      void appUpdater.checkForUpdates(true);
    }
  }, 6000);

  // Safe local media handler for imported background images & MP3 files (CORS-enabled for Web Audio API visualizer)
  protocol.handle('yidai-media', async (request) => {
    try {
      const url = new URL(request.url);
      const fileName = path.basename(decodeURIComponent(url.pathname));
      const fullPath = path.join(store.getMediaDir(), fileName);
      if (!fullPath.startsWith(store.getMediaDir()) || !fs.existsSync(fullPath)) {
        return new Response('Not Found', { status: 404 });
      }
      const upstream = await net.fetch(pathToFileURL(fullPath).toString(), {
        headers: request.headers,
      });
      const headers = new Headers(upstream.headers);
      headers.set('Access-Control-Allow-Origin', '*');
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers,
      });
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
  });

  registerIpcHandlers();

  if (process.platform === 'darwin') {
    const macMenu = Menu.buildFromTemplate([
      {
        label: 'YiDai Browser',
        submenu: [
          { role: 'about', label: '關於 YiDai Browser（揖代虛界）' },
          { type: 'separator' },
          { role: 'hide', label: '隱藏 YiDai Browser' },
          { role: 'hideOthers', label: '隱藏其他' },
          { role: 'unhide', label: '全部顯示' },
          { type: 'separator' },
          { role: 'quit', label: '結束 YiDai Browser' },
        ],
      },
      {
        label: '檔案',
        submenu: [
          {
            label: '開新視窗',
            accelerator: 'CmdOrCtrl+N',
            click: () => windowManager.createWindow({ isNinja: false }),
          },
          {
            label: '開啟忍者模式視窗',
            accelerator: 'CmdOrCtrl+Shift+N',
            click: () => windowManager.createWindow({ isNinja: true }),
          },
        ],
      },
      {
        label: '編輯',
        submenu: [
          { role: 'undo', label: '還原' },
          { role: 'redo', label: '重做' },
          { type: 'separator' },
          { role: 'cut', label: '剪下' },
          { role: 'copy', label: '複製' },
          { role: 'paste', label: '貼上' },
          { role: 'selectAll', label: '全選' },
        ],
      },
      {
        label: '視窗',
        submenu: [
          { role: 'minimize', label: '最小化' },
          { role: 'zoom', label: '縮放' },
          { role: 'front', label: '全部移至最前' },
        ],
      },
    ]);
    Menu.setApplicationMenu(macMenu);
  } else {
    Menu.setApplicationMenu(null);
  }

  windowManager.createWindow({ isNinja: false });

  app.on('second-instance', () => {
    windowManager.createWindow({ isNinja: false });
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      windowManager.createWindow({ isNinja: false });
    }
  });
});

app.on('before-quit', () => {
  if (discordRpc) {
    void discordRpc.clearAndDisconnect();
  }
  if (mediaController) {
    mediaController.dispose();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
