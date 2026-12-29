import path from 'path';
import dotenv from 'dotenv';
import { app, BrowserWindow, ipcMain, nativeImage } from 'electron';
import { DataStore } from './store';
import { OAuthManager } from './oauth';
import { BrowserWindowManager } from './windowManager';
import {
  BrowserSettings,
  ImageSearchEngine,
  LayoutStatePayload,
  OAuthConfigUpdate,
} from '../shared/types';

// Load optional .env from app root or userData
dotenv.config({ path: path.join(process.cwd(), '.env') });

app.setName('YiDai Browser');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let store: DataStore;
let oauthManager: OAuthManager;
let windowManager: BrowserWindowManager;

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

  // ===== Bookmarks =====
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
      // ignore if window already gone
    }
  });

  // ===== Settings =====
  ipcMain.handle('settings:update', (_event, partial: Partial<BrowserSettings>) => {
    return windowManager.applySettingsUpdate(partial);
  });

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
  oauthManager = new OAuthManager(store);
  windowManager = new BrowserWindowManager(store);

  registerIpcHandlers();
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

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
