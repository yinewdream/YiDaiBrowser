import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  DownloadItem,
  Event,
  Input,
  Menu,
  nativeImage,
  screen,
  Session,
  session,
  shell,
  WebContents,
  WebContentsView,
} from 'electron';
import { AdBlocker } from './adblock';
import { DiscordRpcManager } from './discordRpc';
import { ChromeExtensionManager } from './extensions';
import { DataStore } from './store';
import {
  getOpenAtLoginStatus,
  isDefaultBrowserStatus,
  setOpenAtLoginEnabled,
} from './systemIntegration';
import { resolveLanguageForTimezone } from './timezoneLocale';
import { AppUpdater } from './updater';
import {
  DownloadItemInfo,
  FindState,
  ImageSearchEngine,
  LayoutStatePayload,
  SearchEngine,
  SystemIntegrationInfo,
  TabInfo,
  UIEventPayload,
  WindowSnapshot,
  YIDAI_HOME_URL,
  YIDAI_NINJA_HOME_URL,
} from '../shared/types';

interface ManagedTab {
  id: string;
  view: WebContentsView;
  info: TabInfo;
}

interface ClosedTabRecord {
  url: string;
  title: string;
}

interface ManagedWindow {
  id: number;
  win: BrowserWindow;
  isNinja: boolean;
  session: Session;
  tabs: ManagedTab[];
  activeTabId: string | null;
  closedTabs: ClosedTabRecord[];
  totalBlockedAds: number;
  layout: LayoutStatePayload;
  htmlFullScreen: boolean;
  findState: FindState;
  ninjaDownloads: DownloadItemInfo[];
  hudProgress: number;
  lastSentHudProgress: number;
  currentTopInset: number;
  hudTrackerTimer: NodeJS.Timeout | null;
}

export const COLLAPSED_TOP_HEIGHT = 6;
export const EXPANDED_TOP_HEIGHT = 92;
const FIND_BAR_HEIGHT = 44;
const PASSWORD_PROMPT_HEIGHT = 54;
const DOWNLOAD_DOCK_HEIGHT = 46;

export interface HudCursorEvalInput {
  cursorX: number;
  cursorY: number;
  winX: number;
  winY: number;
  winWidth: number;
  winHeight: number;
  isFocused: boolean;
  isForcedOpen: boolean;
  isBlocked: boolean;
  expandedHeight?: number;
}

/**
 * Pure proportional HUD reveal curve:
 * - Below top 20% of window -> 0 (hidden)
 * - Inside top 20% -> 10% -> smoothly increases 0..1 as cursor approaches 10%
 * - Within top 0%..10% (and at least full HUD height + 4px top border tolerance) -> locked 1.0 (zero twitch!)
 */
export function computeHudTargetProgress(input: HudCursorEvalInput): number {
  if (input.isBlocked) return 0;
  if (input.isForcedOpen) return 1;
  if (!input.isFocused) return 0;

  const { cursorX, cursorY, winX, winY, winWidth, winHeight } = input;
  if (winWidth <= 0 || winHeight <= 0) return 0;

  // Must be horizontally within window bounds (small 4px edge grace)
  if (cursorX < winX - 4 || cursorX > winX + winWidth + 4) return 0;

  const relY = cursorY - winY;
  // Allow -4px top border tolerance so pushing mouse against top screen edge never flickers!
  if (relY < -4) return 0;

  const expandedH = input.expandedHeight ?? EXPANDED_TOP_HEIGHT;
  // Top 10% (or at least the full 92px HUD height so clicking buttons/URL bar never collapses it)
  const fullZoneY = Math.max(winHeight * 0.1, expandedH);
  // Top 20% (with a minimum 60px travel band on short windows for smooth proportional motion)
  const startZoneY = Math.max(winHeight * 0.2, fullZoneY + 60);

  if (relY <= fullZoneY) return 1;
  if (relY >= startZoneY) return 0;

  return (startZoneY - relY) / (startZoneY - fullZoneY);
}

function buildSearchUrl(query: string, engine: SearchEngine): string {
  const q = encodeURIComponent(query);
  switch (engine) {
    case 'bing':
      return `https://www.bing.com/search?q=${q}`;
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${q}`;
    case 'yahoo':
      return `https://tw.search.yahoo.com/search?p=${q}`;
    case 'google':
    default:
      return `https://www.google.com/search?q=${q}`;
  }
}

function buildImageSearchUrl(imageUrl: string, engine: ImageSearchEngine): string {
  const encoded = encodeURIComponent(imageUrl);
  switch (engine) {
    case 'bing_visual':
      return `https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIIRP&sbisrc=UrlPaste&q=imgurl:${encoded}`;
    case 'yandex':
      return `https://yandex.com/images/search?rpt=imageview&url=${encoded}`;
    case 'google_lens':
    default:
      return `https://lens.google.com/uploadbyurl?url=${encoded}`;
  }
}

function getImageSearchLandingUrl(engine: ImageSearchEngine): string {
  switch (engine) {
    case 'bing_visual':
      return 'https://www.bing.com/visualsearch';
    case 'yandex':
      return 'https://yandex.com/images/';
    case 'google_lens':
    default:
      return 'https://lens.google.com/';
  }
}

export function resolveInputToUrl(rawInput: string, searchEngine: SearchEngine): string {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed === YIDAI_HOME_URL || trimmed === YIDAI_NINJA_HOME_URL) {
    return trimmed || YIDAI_HOME_URL;
  }

  if (/^(https?:\/\/|file:\/\/|about:|yidai:\/\/)/i.test(trimmed)) {
    return trimmed;
  }

  const hasSpaces = /\s/.test(trimmed);
  const looksLikeLocalhost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/.*)?$/i.test(trimmed);
  const looksLikeIp = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(trimmed);
  const looksLikeDomain =
    !hasSpaces && /^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(:\d+)?(\/.*)?$/.test(trimmed);

  if (looksLikeLocalhost || looksLikeIp) {
    return `http://${trimmed}`;
  }
  if (looksLikeDomain) {
    return `https://${trimmed}`;
  }
  return buildSearchUrl(trimmed, searchEngine);
}

function deduplicatePath(dir: string, filename: string): string {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  let candidate = path.join(dir, filename);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base} (${counter})${ext}`);
    counter += 1;
  }
  return candidate;
}

function getCleanUserAgent(rawUA: string): string {
  return rawUA
    .replace(/Electron\/[^\s]+\s*/g, '')
    .replace(/yidai-browser\/[^\s]+\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export class BrowserWindowManager {
  private windows = new Map<number, ManagedWindow>();
  private webContentsToWindow = new Map<number, { winId: number; tabId: string }>();
  private activeDownloads = new Map<string, DownloadItem>();
  private hookedSessions = new WeakSet<Session>();
  private readonly adBlocker: AdBlocker;

  constructor(
    private readonly store: DataStore,
    private readonly discordRpc?: DiscordRpcManager,
    private readonly appUpdater?: AppUpdater,
    private readonly extensionManager?: ChromeExtensionManager
  ) {
    const account = this.store.getActiveAccount();
    const settings = this.store.getSettings(account.id);
    this.adBlocker = new AdBlocker(
      settings.adBlockEnabled,
      settings.customAdBlockDomains,
      this.store.getBaseDir()
    );
    if (this.discordRpc) {
      this.discordRpc.setStatusListener(() => {
        this.broadcastAllWindows();
      });
    }
    if (this.appUpdater) {
      this.appUpdater.setListener(() => {
        this.broadcastAllWindows();
      });
    }
  }

  private getAssetPath(filename: string): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'app.asar', 'build', filename);
    }
    return path.join(app.getAppPath(), 'build', filename);
  }

  getActiveNormalSessions(): Session[] {
    const set = new Set<Session>();
    for (const mw of this.windows.values()) {
      if (!mw.isNinja) set.add(mw.session);
    }
    return Array.from(set);
  }

  getAudibleMainFrame(): Electron.WebFrameMain | null {
    for (const mw of this.windows.values()) {
      for (const tab of mw.tabs) {
        if (!tab.info.isHome && !tab.view.webContents.isDestroyed()) {
          if (tab.view.webContents.isCurrentlyAudible()) {
            return tab.view.webContents.mainFrame;
          }
        }
      }
    }
    return null;
  }

  getManagedWindowByTabWebContentsId(wcId: number): { mw: ManagedWindow; tabId: string } | undefined {
    const mapping = this.webContentsToWindow.get(wcId);
    if (!mapping) return undefined;
    const mw = this.windows.get(mapping.winId);
    if (!mw) return undefined;
    return { mw, tabId: mapping.tabId };
  }

  fillCredentialInActiveTab(mw: ManagedWindow, credentialId: string): boolean {
    if (mw.isNinja) return false;
    const tab = mw.tabs.find((t) => t.id === mw.activeTabId);
    if (!tab || tab.info.isHome || !tab.info.url.startsWith('http')) return false;
    const accountId = this.store.getActiveAccount().id;
    const creds = this.store.getCredentialsForOrigin(accountId, tab.info.url);
    const matched = creds.find((c) => c.id === credentialId);
    if (!matched) return false;
    tab.view.webContents.send('yidai-web:fill-credential', matched);
    return true;
  }

  private getSessionForWindow(isNinja: boolean, windowNonce: string): Session {
    const accountId = this.store.getActiveAccount().id;
    const targetSession = isNinja
      ? session.fromPartition(`ninja-${windowNonce}`)
      : session.fromPartition(`persist:account-${accountId}`);

    const cleanUA = getCleanUserAgent(targetSession.getUserAgent());
    targetSession.setUserAgent(cleanUA);

    this.adBlocker.attachToSession(targetSession, (wcId) => {
      if (!wcId) return;
      const mapping = this.webContentsToWindow.get(wcId);
      if (!mapping) return;
      const mw = this.windows.get(mapping.winId);
      if (!mw) return;
      mw.totalBlockedAds += 1;
      const tab = mw.tabs.find((t) => t.id === mapping.tabId);
      if (tab) {
        tab.info.blockedAds += 1;
      }
      this.broadcastState(mw);
    });

    this.attachDownloadHandler(targetSession, isNinja);

    if (!isNinja && this.extensionManager) {
      void this.extensionManager.attachToSession(targetSession).then(() => {
        this.broadcastAllNormalWindows();
      });
    }

    return targetSession;
  }

  private attachDownloadHandler(targetSession: Session, isNinja: boolean): void {
    if (this.hookedSessions.has(targetSession)) return;
    this.hookedSessions.add(targetSession);

    // Automatically set webpage Accept-Language header from the user's current timezone
    targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
      try {
        const accountId = this.store.getActiveAccount().id;
        const settings = this.store.getSettings(accountId);
        if (settings.autoTimezoneLanguage !== false) {
          const tzLang = resolveLanguageForTimezone();
          const headers = { ...details.requestHeaders };
          // Remove any existing case-variant Accept-Language header before setting
          for (const key of Object.keys(headers)) {
            if (key.toLowerCase() === 'accept-language') {
              delete headers[key];
            }
          }
          headers['Accept-Language'] = tzLang.acceptLanguage;
          callback({ requestHeaders: headers });
          return;
        }
      } catch {
        // ignore header error
      }
      callback({ requestHeaders: details.requestHeaders });
    });

    targetSession.on('will-download', (_event, item, webContents) => {
      const id = crypto.randomUUID();
      const downloadsDir = app.getPath('downloads');
      const rawFilename = item.getFilename() || 'download';
      const savePath = deduplicatePath(downloadsDir, rawFilename);
      item.setSavePath(savePath);

      this.activeDownloads.set(id, item);

      const startTime = Date.now();
      let lastBytes = 0;
      let lastTick = startTime;

      const mapping = this.webContentsToWindow.get(webContents.id);
      const sourceWindow = mapping ? this.windows.get(mapping.winId) : undefined;
      const accountId = this.store.getActiveAccount().id;

      const buildRecord = (state: DownloadItemInfo['state'], speed = 0): DownloadItemInfo => ({
        id,
        filename: path.basename(savePath),
        url: item.getURL(),
        savePath,
        mimeType: item.getMimeType() || 'application/octet-stream',
        totalBytes: item.getTotalBytes(),
        receivedBytes: item.getReceivedBytes(),
        state,
        startTime,
        endTime: state === 'completed' || state === 'cancelled' || state === 'interrupted' ? Date.now() : undefined,
        speedBytesPerSec: speed,
        exists: fs.existsSync(savePath),
      });

      const persistRecord = (rec: DownloadItemInfo) => {
        if (isNinja && sourceWindow) {
          const idx = sourceWindow.ninjaDownloads.findIndex((d) => d.id === rec.id);
          if (idx >= 0) sourceWindow.ninjaDownloads[idx] = rec;
          else sourceWindow.ninjaDownloads.unshift(rec);
          this.broadcastState(sourceWindow);
        } else {
          this.store.upsertDownload(accountId, rec);
          this.broadcastAllNormalWindows();
        }
      };

      // Ensure download dock is visible on new download
      if (!isNinja) {
        const curSettings = this.store.getSettings(accountId);
        if (!curSettings.downloadDockVisible) {
          this.store.updateSettings(accountId, { downloadDockVisible: true });
        }
      }
      persistRecord(buildRecord('progressing', 0));

      item.on('updated', (_ev, state) => {
        const now = Date.now();
        const dt = Math.max(0.1, (now - lastTick) / 1000);
        const curBytes = item.getReceivedBytes();
        const speed = Math.max(0, Math.round((curBytes - lastBytes) / dt));
        lastBytes = curBytes;
        lastTick = now;

        const mappedState: DownloadItemInfo['state'] = item.isPaused()
          ? 'paused'
          : state === 'interrupted'
            ? 'interrupted'
            : 'progressing';

        persistRecord(buildRecord(mappedState, item.isPaused() ? 0 : speed));
      });

      item.once('done', (_ev, state) => {
        this.activeDownloads.delete(id);
        const finalState: DownloadItemInfo['state'] =
          state === 'completed'
            ? 'completed'
            : state === 'cancelled'
              ? 'cancelled'
              : 'interrupted';

        const finalRec = buildRecord(finalState, 0);
        persistRecord(finalRec);

        if (finalState === 'completed') {
          const targetWin = sourceWindow || Array.from(this.windows.values())[0];
          if (targetWin) {
            this.sendUIEvent(targetWin, {
              type: 'toast',
              toast: {
                type: 'success',
                title: '下載完成，可直接從底部拖拉檔案',
                description: finalRec.filename,
              },
            });
          }
        }
      });
    });
  }

  createWindow(options: { isNinja?: boolean; initialUrl?: string } = {}): ManagedWindow {
    const isNinja = Boolean(options.isNinja);
    const account = this.store.getActiveAccount();
    const settings = this.store.getSettings(account.id);
    const windowNonce = crypto.randomUUID();
    const winSession = this.getSessionForWindow(isNinja, windowNonce);

    const pngIcon = this.getAssetPath('icon.png');
    let iconPath = pngIcon;
    if (process.platform === 'win32') {
      const icoFile = isNinja
        ? this.getAssetPath('icon-dark.ico')
        : this.getAssetPath('icon.ico');
      iconPath = fs.existsSync(icoFile) ? icoFile : pngIcon;
    }

    const win = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 940,
      minHeight: 600,
      frame: false,
      resizable: true,
      movable: true,
      hasShadow: true,
      ...(process.platform === 'win32' ? { thickFrame: true } : {}),
      title: isNinja
        ? 'YiDai Browser 揖代虛界 — 忍者模式'
        : 'YiDai Browser 揖代虛界',
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      backgroundColor: isNinja ? '#07050c' : settings.theme === 'light' ? '#f6f7fb' : '#07090f',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    const initialProgress = settings.hudPinned || !options.initialUrl ? 1 : 0;
    const managed: ManagedWindow = {
      id: win.id,
      win,
      isNinja,
      session: winSession,
      tabs: [],
      activeTabId: null,
      closedTabs: [],
      totalBlockedAds: 0,
      layout: {
        hudVisible: settings.hudPinned,
        hudUrlFocused: false,
        findBarOpen: false,
        modalOpen: false,
        downloadDockVisible: settings.downloadDockVisible,
      },
      htmlFullScreen: false,
      findState: {
        active: false,
        query: '',
        activeMatchOrdinal: 0,
        matches: 0,
      },
      ninjaDownloads: [],
      hudProgress: initialProgress,
      lastSentHudProgress: initialProgress,
      currentTopInset:
        COLLAPSED_TOP_HEIGHT + (EXPANDED_TOP_HEIGHT - COLLAPSED_TOP_HEIGHT) * initialProgress,
      hudTrackerTimer: null,
    };

    this.windows.set(win.id, managed);

    // Attach keyboard shortcuts to the shell renderer itself
    win.webContents.on('before-input-event', (event, input) => {
      this.handleShortcut(managed, event, input);
    });

    win.on('resize', () => this.updateActiveViewBounds(managed));
    win.on('maximize', () => {
      this.updateActiveViewBounds(managed);
      this.broadcastState(managed);
    });
    win.on('unmaximize', () => {
      this.updateActiveViewBounds(managed);
      this.broadcastState(managed);
    });
    win.on('enter-full-screen', () => {
      this.updateActiveViewBounds(managed);
      this.broadcastState(managed);
    });
    win.on('leave-full-screen', () => {
      managed.htmlFullScreen = false;
      this.updateActiveViewBounds(managed);
      this.broadcastState(managed);
    });

    win.on('closed', () => {
      if (managed.hudTrackerTimer) {
        clearInterval(managed.hudTrackerTimer);
        managed.hudTrackerTimer = null;
      }
      for (const t of managed.tabs) {
        this.webContentsToWindow.delete(t.view.webContents.id);
        try {
          if (!t.view.webContents.isDestroyed()) {
            t.view.webContents.close();
          }
        } catch {
          // ignore
        }
      }
      if (managed.isNinja) {
        // Completely shred all in-memory Ninja Mode cookies, cache, storage
        void managed.session.clearStorageData();
        void managed.session.clearCache();
      }
      this.windows.delete(managed.id);
    });

    // Load renderer shell
    const isDevMode = !app.isPackaged && (process.argv.includes('--dev') || Boolean(process.env.VITE_DEV_SERVER_URL));
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    if (isDevMode) {
      win.loadURL(devUrl).catch(() => {
        win.loadFile(path.join(__dirname, '../../dist/index.html'));
      });
    } else {
      win.loadFile(path.join(__dirname, '../../dist/index.html'));
    }

    const startUrl =
      options.initialUrl || (isNinja ? YIDAI_NINJA_HOME_URL : YIDAI_HOME_URL);
    this.createTab(managed, startUrl, true);
    this.startHudCursorTracker(managed);

    return managed;
  }

  private startHudCursorTracker(mw: ManagedWindow): void {
    if (mw.hudTrackerTimer) clearInterval(mw.hudTrackerTimer);
    mw.hudTrackerTimer = setInterval(() => {
      if (mw.win.isDestroyed()) {
        if (mw.hudTrackerTimer) clearInterval(mw.hudTrackerTimer);
        mw.hudTrackerTimer = null;
        return;
      }
      if (mw.win.isMinimized() || mw.layout.modalOpen) return;

      const settings = this.store.getSettings(this.store.getActiveAccount().id);
      const activeTab = mw.tabs.find((t) => t.id === mw.activeTabId);
      const isHome = Boolean(activeTab?.info.isHome);
      const isFullScreen = mw.win.isFullScreen() || mw.htmlFullScreen;
      const isForcedOpen = Boolean(settings.hudPinned || isHome || mw.layout.hudUrlFocused);

      let target = 0;
      if (isFullScreen) {
        target = 0;
      } else if (isForcedOpen) {
        target = 1;
      } else {
        const cursor = screen.getCursorScreenPoint();
        const bounds = mw.win.getContentBounds();
        target = computeHudTargetProgress({
          cursorX: cursor.x,
          cursorY: cursor.y,
          winX: bounds.x,
          winY: bounds.y,
          winWidth: bounds.width,
          winHeight: bounds.height,
          isFocused: mw.win.isFocused(),
          isForcedOpen: false,
          isBlocked: false,
        });
      }

      if (isHome || isFullScreen) {
        mw.hudProgress = target;
      } else {
        const diff = target - mw.hudProgress;
        if (Math.abs(diff) < 0.004) {
          mw.hudProgress = target;
        } else {
          // Smooth proportional spring follow (60fps, zero overshoot, zero top-edge twitch)
          mw.hudProgress += diff * 0.26;
        }
      }

      if (Math.abs(mw.hudProgress - mw.lastSentHudProgress) > 0.002) {
        mw.lastSentHudProgress = mw.hudProgress;
        this.syncViewTopAndNotifyHud(mw);
      }
    }, 16);
  }

  private syncViewTopAndNotifyHud(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    const topInset =
      COLLAPSED_TOP_HEIGHT +
      (EXPANDED_TOP_HEIGHT - COLLAPSED_TOP_HEIGHT) * mw.hudProgress +
      (mw.layout.findBarOpen ? FIND_BAR_HEIGHT : 0) +
      (mw.layout.passwordPromptOpen ? PASSWORD_PROMPT_HEIGHT : 0);
    mw.currentTopInset = topInset;
    this.applyViewBoundsWithTop(mw, topInset);
    mw.win.webContents.send('yidai:hud-progress', mw.hudProgress);
  }

  getManagedWindow(winId: number): ManagedWindow | undefined {
    return this.windows.get(winId);
  }

  getManagedWindowFromWebContents(wc: WebContents): ManagedWindow | undefined {
    const bw = BrowserWindow.fromWebContents(wc);
    if (!bw) return undefined;
    return this.windows.get(bw.id);
  }

  getSystemIntegrationInfo(): SystemIntegrationInfo {
    const openAtLogin = getOpenAtLoginStatus();
    const isDefaultBrowser = isDefaultBrowserStatus();
    const meta = this.store.getAppMeta();
    const tzLang = resolveLanguageForTimezone();
    return {
      openAtLogin,
      isDefaultBrowser,
      launchCount: meta.launchCount || 1,
      shouldShowTenthLaunchPrompt: this.store.shouldShowTenthLaunchPrompt(
        openAtLogin,
        isDefaultBrowser
      ),
      detectedTimeZone: tzLang.timeZone,
      detectedLanguageLabel: tzLang.displayName,
      detectedAcceptLanguage: tzLang.acceptLanguage,
    };
  }

  getSnapshot(mw: ManagedWindow): WindowSnapshot {
    const activeAccount = this.store.getActiveAccount();
    const settings = this.store.getSettings(activeAccount.id);
    const wsState = this.store.getWorkspaces(activeAccount.id);
    const activeTab = mw.tabs.find((t) => t.id === mw.activeTabId);
    const currentSitePasswords =
      !mw.isNinja && activeTab && !activeTab.info.isHome
        ? this.store.getSavedPasswordsForOriginPublic(activeAccount.id, activeTab.info.url)
        : [];
    return {
      windowId: mw.id,
      platform: process.platform,
      isNinja: mw.isNinja,
      isMaximized: mw.win.isMaximized(),
      isFullScreen: mw.win.isFullScreen() || mw.htmlFullScreen,
      tabs: mw.tabs.map((t) => ({ ...t.info })),
      activeTabId: mw.activeTabId,
      totalBlockedAds: mw.totalBlockedAds,
      activeAccount,
      accounts: this.store.listAccounts(),
      settings,
      downloads: mw.isNinja
        ? [...mw.ninjaDownloads]
        : this.store.getDownloads(activeAccount.id),
      findState: { ...mw.findState },
      bookmarks: this.store.getBookmarks(activeAccount.id),
      toolsList: this.store.getToolsList(activeAccount.id),
      readLaterList: this.store.getReadLaterList(activeAccount.id),
      workspaces: wsState.workspaces,
      activeWorkspaceId: wsState.activeWorkspaceId,
      homeCustomization: this.store.getHomeCustomization(activeAccount.id),
      discordRpcConfig: this.store.getDiscordRpcConfig(activeAccount.id),
      discordRpcStatus: this.discordRpc
        ? this.discordRpc.getStatus()
        : { connected: false, active: false },
      updateStatus: this.appUpdater
        ? this.appUpdater.getStatus()
        : { phase: 'idle', currentVersion: app.getVersion() || '1.5.0' },
      savedPasswordsCount: mw.isNinja ? 0 : this.store.getSavedPasswordsCount(activeAccount.id),
      currentSitePasswords,
      extensions: this.extensionManager ? this.extensionManager.listExtensions() : [],
      system: this.getSystemIntegrationInfo(),
    };
  }

  broadcastState(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    mw.win.webContents.send('yidai:state', this.getSnapshot(mw));
  }

  broadcastAllWindows(): void {
    for (const mw of this.windows.values()) {
      this.broadcastState(mw);
    }
  }

  broadcastAllNormalWindows(): void {
    for (const mw of this.windows.values()) {
      if (!mw.isNinja) this.broadcastState(mw);
    }
  }

  sendUIEvent(mw: ManagedWindow, payload: UIEventPayload): void {
    if (mw.win.isDestroyed()) return;
    mw.win.webContents.send('yidai:ui-event', payload);
  }

  setLayout(mw: ManagedWindow, layout: LayoutStatePayload): void {
    mw.layout = { ...layout };
    this.updateActiveViewBounds(mw);
  }

  private applyViewBoundsWithTop(mw: ManagedWindow, topInset: number): void {
    if (mw.win.isDestroyed()) return;
    const [width, height] = mw.win.getContentSize();
    const activeTab = mw.tabs.find((t) => t.id === mw.activeTabId);
    const isMax = mw.win.isMaximized();

    for (const tab of mw.tabs) {
      const isCurrent = tab.id === activeTab?.id;
      const shouldShow = isCurrent && !tab.info.isHome && !mw.layout.modalOpen;
      if (!shouldShow) {
        tab.view.setVisible(false);
        continue;
      }

      if (mw.win.isFullScreen() || mw.htmlFullScreen) {
        tab.view.setBounds({ x: 0, y: 0, width, height });
        tab.view.setVisible(true);
        continue;
      }

      const bottomInset = mw.layout.downloadDockVisible ? DOWNLOAD_DOCK_HEIGHT : 0;
      const platformEdge = process.platform === 'darwin' ? 0 : process.platform === 'linux' ? 4 : 5;
      const edgeInset = isMax ? 0 : platformEdge;
      const bottomEdgeInset = isMax || mw.layout.downloadDockVisible ? 0 : platformEdge;
      const y = Math.round(topInset);

      tab.view.setBounds({
        x: edgeInset,
        y,
        width: Math.max(200, width - edgeInset * 2),
        height: Math.max(120, height - y - bottomInset - bottomEdgeInset),
      });
      tab.view.setVisible(true);
    }
  }

  updateActiveViewBounds(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    const settings = this.store.getSettings(this.store.getActiveAccount().id);
    const activeTab = mw.tabs.find((t) => t.id === mw.activeTabId);
    const isHome = Boolean(activeTab?.info.isHome);
    if (isHome || settings.hudPinned) {
      mw.hudProgress = 1;
      if (Math.abs(mw.lastSentHudProgress - 1) > 0.002) {
        mw.lastSentHudProgress = 1;
        mw.win.webContents.send('yidai:hud-progress', 1);
      }
    }
    const topInset =
      COLLAPSED_TOP_HEIGHT +
      (EXPANDED_TOP_HEIGHT - COLLAPSED_TOP_HEIGHT) * mw.hudProgress +
      (mw.layout.findBarOpen ? FIND_BAR_HEIGHT : 0) +
      (mw.layout.passwordPromptOpen ? PASSWORD_PROMPT_HEIGHT : 0);
    mw.currentTopInset = topInset;
    this.applyViewBoundsWithTop(mw, topInset);
  }

  // ===== Tab Lifecycle =====

  createTab(mw: ManagedWindow, rawUrl?: string, activate = true): TabInfo {
    const id = crypto.randomUUID();
    const homeUrl = mw.isNinja ? YIDAI_NINJA_HOME_URL : YIDAI_HOME_URL;
    const accountId = this.store.getActiveAccount().id;
    const settings = this.store.getSettings(accountId);
    const targetUrl = rawUrl ? resolveInputToUrl(rawUrl, settings.searchEngine) : homeUrl;
    const isHome = targetUrl === YIDAI_HOME_URL || targetUrl === YIDAI_NINJA_HOME_URL;

    const view = new WebContentsView({
      webPreferences: {
        session: mw.session,
        preload: path.join(__dirname, '../preload/webPreload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        plugins: true,
      },
    });

    const wc = view.webContents;
    wc.setUserAgent(getCleanUserAgent(wc.getUserAgent()));

    const info: TabInfo = {
      id,
      title: isHome ? (mw.isNinja ? '忍者模式・新分頁' : '揖代虛界・首頁') : targetUrl,
      url: targetUrl,
      displayUrl: isHome ? '' : targetUrl,
      favicon: '',
      isLoading: !isHome,
      canGoBack: false,
      canGoForward: false,
      isHome,
      isMuted: false,
      isPinned: false,
      blockedAds: 0,
      zoomFactor: 1,
    };

    const tab: ManagedTab = { id, view, info };
    mw.tabs.push(tab);
    mw.win.contentView.addChildView(view);
    view.setVisible(false);

    this.webContentsToWindow.set(wc.id, { winId: mw.id, tabId: id });
    this.wireWebContentsEvents(mw, tab);

    if (!isHome) {
      void wc.loadURL(targetUrl);
    }

    if (activate) {
      this.activateTab(mw, id);
    } else {
      this.broadcastState(mw);
    }

    return { ...info };
  }

  private wireWebContentsEvents(mw: ManagedWindow, tab: ManagedTab): void {
    const wc = tab.view.webContents;

    // Keyboard shortcuts work even when focus is inside the webpage!
    wc.on('before-input-event', (event, input) => {
      this.handleShortcut(mw, event, input);
    });

    // Handle target="_blank" & OAuth popups smartly
    wc.setWindowOpenHandler(({ url, disposition }) => {
      // Allow real OAuth / payment / small popup windows to open as popup windows
      const isAuthPopup =
        /accounts\.google\.com|discord\.com\/oauth2|github\.com\/login\/oauth|login\.microsoftonline\.com|appleid\.apple\.com/i.test(
          url
        );
      if (disposition === 'new-window' && isAuthPopup) {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            width: 540,
            height: 700,
            autoHideMenuBar: true,
            webPreferences: {
              session: mw.session,
              contextIsolation: true,
              nodeIntegration: false,
            },
          },
        };
      }
      if (url && url !== 'about:blank') {
        this.createTab(mw, url, disposition !== 'background-tab');
      }
      return { action: 'deny' };
    });

    wc.on('did-start-loading', () => {
      if (tab.info.isHome) return;
      tab.info.isLoading = true;
      this.broadcastState(mw);
    });

    wc.on('did-stop-loading', () => {
      tab.info.isLoading = false;
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();
      this.broadcastState(mw);
    });

    const syncNavigation = (url: string) => {
      if (!url || url === 'about:blank') return;
      tab.info.isHome = false;
      tab.info.url = url;
      tab.info.displayUrl = url;
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();

      // Strictly record history & top sites ONLY outside Ninja Mode!
      if (!mw.isNinja) {
        const accountId = this.store.getActiveAccount().id;
        this.store.recordVisit(accountId, {
          url,
          title: tab.info.title || url,
          favicon: tab.info.favicon,
        });
      }
      this.updateActiveViewBounds(mw);
      this.broadcastState(mw);
    };

    wc.on('did-navigate', (_e, url) => syncNavigation(url));
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame) syncNavigation(url);
    });

    wc.on('page-title-updated', (_e, title) => {
      if (tab.info.isHome) return;
      tab.info.title = title || tab.info.url;
      if (!mw.isNinja && tab.info.url.startsWith('http')) {
        const accountId = this.store.getActiveAccount().id;
        this.store.recordVisit(accountId, {
          url: tab.info.url,
          title: tab.info.title,
          favicon: tab.info.favicon,
        });
        if (this.discordRpc && mw.activeTabId === tab.id) {
          const rpcCfg = this.store.getDiscordRpcConfig(accountId);
          if (rpcCfg.syncActiveTabTitle && this.discordRpc.getStatus().active) {
            void this.discordRpc.applyActivity(rpcCfg, tab.info.title);
          }
        }
      }
      this.broadcastState(mw);
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons.length > 0) {
        tab.info.favicon = favicons[0];
        this.broadcastState(mw);
      }
    });

    wc.on('enter-html-full-screen', () => {
      mw.htmlFullScreen = true;
      this.updateActiveViewBounds(mw);
      this.broadcastState(mw);
    });

    wc.on('leave-html-full-screen', () => {
      mw.htmlFullScreen = false;
      this.updateActiveViewBounds(mw);
      this.broadcastState(mw);
    });

    wc.on('found-in-page', (_e, result) => {
      mw.findState = {
        ...mw.findState,
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
      };
      this.broadcastState(mw);
    });

    // Rich Traditional Chinese right-click context menu
    wc.on('context-menu', (_e, params) => {
      const template: Electron.MenuItemConstructorOptions[] = [];

      if (params.linkURL) {
        template.push(
          {
            label: '在新分頁開啟連結',
            click: () => this.createTab(mw, params.linkURL, true),
          },
          {
            label: '在忍者模式開啟連結',
            click: () => this.createWindow({ isNinja: true, initialUrl: params.linkURL }),
          },
          {
            label: '複製連結網址',
            click: () => clipboard.writeText(params.linkURL),
          },
          { type: 'separator' }
        );
      }

      if (params.mediaType === 'image' && params.srcURL) {
        template.push(
          {
            label: '以圖搜圖（Google Lens）',
            click: () => this.searchImageByUrl(mw, params.srcURL, 'google_lens'),
          },
          {
            label: '另存圖片...',
            click: () => wc.downloadURL(params.srcURL),
          },
          {
            label: '複製圖片網址',
            click: () => clipboard.writeText(params.srcURL),
          },
          { type: 'separator' }
        );
      }

      if (params.selectionText) {
        const preview =
          params.selectionText.length > 24
            ? `${params.selectionText.slice(0, 24)}…`
            : params.selectionText;
        template.push(
          { label: '複製', role: 'copy' },
          {
            label: `搜尋「${preview}」`,
            click: () => this.createTab(mw, params.selectionText, true),
          },
          { type: 'separator' }
        );
      }

      if (params.isEditable) {
        template.push(
          { label: '剪下', role: 'cut' },
          { label: '複製', role: 'copy' },
          { label: '貼上', role: 'paste' },
          { label: '全選', role: 'selectAll' },
          { type: 'separator' }
        );
      }

      template.push(
        {
          label: '上一頁',
          enabled: wc.navigationHistory.canGoBack(),
          click: () => wc.navigationHistory.goBack(),
        },
        {
          label: '下一頁',
          enabled: wc.navigationHistory.canGoForward(),
          click: () => wc.navigationHistory.goForward(),
        },
        {
          label: '重新整理',
          click: () => wc.reload(),
        },
        { type: 'separator' },
        {
          label: '檢查元素（DevTools）',
          click: () => wc.inspectElement(params.x, params.y),
        }
      );

      Menu.buildFromTemplate(template).popup({ window: mw.win });
    });
  }

  activateTab(mw: ManagedWindow, tabId: string): void {
    const exists = mw.tabs.find((t) => t.id === tabId);
    if (!exists) return;
    mw.activeTabId = tabId;
    this.updateActiveViewBounds(mw);
    this.broadcastState(mw);
  }

  closeTab(mw: ManagedWindow, tabId: string): void {
    const idx = mw.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const [removed] = mw.tabs.splice(idx, 1);

    if (!removed.info.isHome && removed.info.url.startsWith('http')) {
      mw.closedTabs.push({ url: removed.info.url, title: removed.info.title });
      if (mw.closedTabs.length > 25) mw.closedTabs.shift();
    }

    this.webContentsToWindow.delete(removed.view.webContents.id);
    try {
      mw.win.contentView.removeChildView(removed.view);
      if (!removed.view.webContents.isDestroyed()) {
        removed.view.webContents.close();
      }
    } catch {
      // ignore
    }

    if (mw.tabs.length === 0) {
      mw.win.close();
      return;
    }

    if (mw.activeTabId === tabId) {
      const nextTab = mw.tabs[Math.min(idx, mw.tabs.length - 1)];
      mw.activeTabId = nextTab.id;
    }
    this.updateActiveViewBounds(mw);
    this.broadcastState(mw);
  }

  reopenClosedTab(mw: ManagedWindow): void {
    const last = mw.closedTabs.pop();
    if (!last) return;
    this.createTab(mw, last.url, true);
  }

  navigateTab(mw: ManagedWindow, tabId: string, rawInput: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;

    const settings = this.store.getSettings(this.store.getActiveAccount().id);
    const targetUrl = resolveInputToUrl(rawInput, settings.searchEngine);
    const isHome = targetUrl === YIDAI_HOME_URL || targetUrl === YIDAI_NINJA_HOME_URL;

    if (isHome) {
      this.goHomeTab(mw, tabId);
      return;
    }

    tab.info.isHome = false;
    tab.info.url = targetUrl;
    tab.info.displayUrl = targetUrl;
    tab.info.isLoading = true;
    tab.info.blockedAds = 0;
    this.updateActiveViewBounds(mw);
    void tab.view.webContents.loadURL(targetUrl);
    this.broadcastState(mw);
  }

  goHomeTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const homeUrl = mw.isNinja ? YIDAI_NINJA_HOME_URL : YIDAI_HOME_URL;
    tab.info.isHome = true;
    tab.info.url = homeUrl;
    tab.info.displayUrl = '';
    tab.info.title = mw.isNinja ? '忍者模式・新分頁' : '揖代虛界・首頁';
    tab.info.favicon = '';
    tab.info.isLoading = false;
    this.updateActiveViewBounds(mw);
    this.broadcastState(mw);
  }

  goBack(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.view.webContents.navigationHistory.canGoBack()) {
      tab.info.isHome = false;
      tab.view.webContents.navigationHistory.goBack();
      this.updateActiveViewBounds(mw);
    } else if (!tab.info.isHome) {
      this.goHomeTab(mw, tabId);
    }
  }

  goForward(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.view.webContents.navigationHistory.canGoForward()) {
      tab.info.isHome = false;
      tab.view.webContents.navigationHistory.goForward();
      this.updateActiveViewBounds(mw);
    }
  }

  reloadTab(mw: ManagedWindow, tabId: string, hard = false): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || tab.info.isHome) return;
    if (hard) tab.view.webContents.reloadIgnoringCache();
    else tab.view.webContents.reload();
  }

  stopTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.view.webContents.stop();
    tab.info.isLoading = false;
    this.broadcastState(mw);
  }

  toggleMute(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.info.isMuted = !tab.info.isMuted;
    tab.view.webContents.setAudioMuted(tab.info.isMuted);
    this.broadcastState(mw);
  }

  togglePin(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.info.isPinned = !tab.info.isPinned;
    mw.tabs.sort((a, b) => Number(b.info.isPinned) - Number(a.info.isPinned));
    this.broadcastState(mw);
  }

  duplicateTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    this.createTab(mw, tab.info.url, true);
  }

  openDevTools(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || tab.info.isHome) return;
    const wc = tab.view.webContents;
    if (wc.isDevToolsOpened()) wc.closeDevTools();
    else wc.openDevTools({ mode: 'detach' });
  }

  zoomTab(mw: ManagedWindow, tabId: string, action: 'in' | 'out' | 'reset'): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || tab.info.isHome) return;
    let next = tab.info.zoomFactor;
    if (action === 'in') next = Math.min(3, Number((next + 0.1).toFixed(2)));
    else if (action === 'out') next = Math.max(0.3, Number((next - 0.1).toFixed(2)));
    else next = 1;
    tab.info.zoomFactor = next;
    tab.view.webContents.setZoomFactor(next);
    this.broadcastState(mw);
  }

  // ===== Find in Page =====

  findInPage(mw: ManagedWindow, text: string, forward = true, findNext = false): void {
    const tab = mw.tabs.find((t) => t.id === mw.activeTabId);
    mw.findState.active = true;
    mw.findState.query = text;
    if (!tab || tab.info.isHome || !text.trim()) {
      mw.findState.matches = 0;
      mw.findState.activeMatchOrdinal = 0;
      if (tab && !tab.info.isHome) {
        tab.view.webContents.stopFindInPage('clearSelection');
      }
      this.broadcastState(mw);
      return;
    }
    tab.view.webContents.findInPage(text, { forward, findNext });
    this.broadcastState(mw);
  }

  stopFindInPage(mw: ManagedWindow): void {
    const tab = mw.tabs.find((t) => t.id === mw.activeTabId);
    if (tab && !tab.info.isHome) {
      tab.view.webContents.stopFindInPage('clearSelection');
    }
    mw.findState = { active: false, query: '', activeMatchOrdinal: 0, matches: 0 };
    mw.layout.findBarOpen = false;
    this.updateActiveViewBounds(mw);
    this.broadcastState(mw);
  }

  // ===== Settings & AdBlock Sync =====

  applySettingsUpdate(partial: Partial<import('../shared/types').BrowserSettings>) {
    const accountId = this.store.getActiveAccount().id;
    if (typeof partial.openAtLogin === 'boolean') {
      const res = setOpenAtLoginEnabled(partial.openAtLogin);
      partial = { ...partial, openAtLogin: res.enabled };
    }
    const updated = this.store.updateSettings(accountId, partial);

    this.adBlocker.setEnabled(updated.adBlockEnabled);
    this.adBlocker.setCustomDomains(updated.customAdBlockDomains);

    for (const mw of this.windows.values()) {
      mw.layout.downloadDockVisible = updated.downloadDockVisible;
      if (!mw.isNinja) {
        mw.win.setBackgroundColor(updated.theme === 'light' ? '#f6f7fb' : '#07090f');
      }
      this.updateActiveViewBounds(mw);
    }
    this.broadcastAllWindows();
    return updated;
  }

  async clearBrowsingHistory(mw: ManagedWindow, includeSiteData = false): Promise<number> {
    const accountId = this.store.getActiveAccount().id;
    const cleared = this.store.clearHistory(accountId);
    if (includeSiteData) {
      await mw.session.clearCache();
      await mw.session.clearStorageData({ storages: ['cookies', 'localstorage', 'shadercache'] });
    }
    this.broadcastAllWindows();
    return cleared;
  }

  // ===== Account Switching =====

  onAccountSwitched(): void {
    const account = this.store.getActiveAccount();
    const settings = this.store.getSettings(account.id);
    this.adBlocker.setEnabled(settings.adBlockEnabled);
    this.adBlocker.setCustomDomains(settings.customAdBlockDomains);

    // Refresh normal windows onto the new account's isolated Chromium session
    for (const mw of this.windows.values()) {
      if (mw.isNinja) continue;
      const newSession = this.getSessionForWindow(false, crypto.randomUUID());
      mw.session = newSession;
      mw.layout.downloadDockVisible = settings.downloadDockVisible;
      mw.win.setBackgroundColor(settings.theme === 'light' ? '#f6f7fb' : '#07090f');

      const previousUrls = mw.tabs.map((t) => ({
        url: t.info.url,
        wasActive: t.id === mw.activeTabId,
      }));
      for (const oldTab of mw.tabs) {
        this.webContentsToWindow.delete(oldTab.view.webContents.id);
        try {
          mw.win.contentView.removeChildView(oldTab.view);
          if (!oldTab.view.webContents.isDestroyed()) oldTab.view.webContents.close();
        } catch {
          // ignore
        }
      }
      mw.tabs = [];
      mw.activeTabId = null;

      if (previousUrls.length === 0) {
        this.createTab(mw, YIDAI_HOME_URL, true);
      } else {
        for (const item of previousUrls) {
          this.createTab(mw, item.url, item.wasActive);
        }
      }
    }
    this.broadcastAllWindows();
  }

  // ===== Downloads Actions & Native Drag =====

  private findDownloadInfo(mw: ManagedWindow, id: string): DownloadItemInfo | undefined {
    if (mw.isNinja) {
      return mw.ninjaDownloads.find((d) => d.id === id);
    }
    return this.store.getDownloads(this.store.getActiveAccount().id).find((d) => d.id === id);
  }

  async openDownload(mw: ManagedWindow, id: string): Promise<boolean> {
    const rec = this.findDownloadInfo(mw, id);
    if (!rec || !rec.savePath || !fs.existsSync(rec.savePath)) return false;
    const err = await shell.openPath(rec.savePath);
    return err === '';
  }

  showDownloadInFolder(mw: ManagedWindow, id: string): boolean {
    const rec = this.findDownloadInfo(mw, id);
    if (!rec || !rec.savePath || !fs.existsSync(rec.savePath)) return false;
    shell.showItemInFolder(rec.savePath);
    return true;
  }

  pauseDownload(id: string): void {
    const item = this.activeDownloads.get(id);
    if (item && !item.isPaused()) item.pause();
  }

  resumeDownload(id: string): void {
    const item = this.activeDownloads.get(id);
    if (item && item.canResume()) item.resume();
  }

  cancelDownload(id: string): void {
    const item = this.activeDownloads.get(id);
    if (item) item.cancel();
  }

  removeDownload(mw: ManagedWindow, id: string): void {
    if (mw.isNinja) {
      mw.ninjaDownloads = mw.ninjaDownloads.filter((d) => d.id !== id);
      this.broadcastState(mw);
    } else {
      this.store.removeDownload(this.store.getActiveAccount().id, id);
      this.broadcastAllNormalWindows();
    }
  }

  clearCompletedDownloads(mw: ManagedWindow): void {
    if (mw.isNinja) {
      mw.ninjaDownloads = mw.ninjaDownloads.filter(
        (d) => d.state === 'progressing' || d.state === 'paused'
      );
      this.broadcastState(mw);
    } else {
      this.store.clearCompletedDownloads(this.store.getActiveAccount().id);
      this.broadcastAllNormalWindows();
    }
  }

  async startDownloadDrag(mw: ManagedWindow, id: string, sender: WebContents): Promise<void> {
    const rec = this.findDownloadInfo(mw, id);
    if (!rec || !rec.savePath || !fs.existsSync(rec.savePath)) return;

    let icon = nativeImage.createEmpty();
    try {
      icon = await app.getFileIcon(rec.savePath, { size: 'normal' });
    } catch {
      // fallback below
    }
    if (icon.isEmpty()) {
      const fallback = this.getAssetPath('drag-icon.png');
      if (fs.existsSync(fallback)) {
        icon = nativeImage.createFromPath(fallback).resize({ width: 32, height: 32 });
      }
    }

    sender.startDrag({
      file: rec.savePath,
      icon,
    });
  }

  // ===== Image Search =====

  searchImageByUrl(mw: ManagedWindow, imageUrl: string, engine?: ImageSearchEngine): void {
    const settings = this.store.getSettings(this.store.getActiveAccount().id);
    const chosen = engine || settings.imageSearchEngine;
    const target = buildImageSearchUrl(imageUrl.trim(), chosen);
    this.createTab(mw, target, true);
  }

  searchImageByNativeImage(
    mw: ManagedWindow,
    img: Electron.NativeImage,
    engine?: ImageSearchEngine
  ): { ok: boolean; message: string } {
    if (img.isEmpty()) {
      return { ok: false, message: '無法讀取圖片內容，請確認檔案格式（PNG / JPG / WebP）。' };
    }
    clipboard.writeImage(img);
    const settings = this.store.getSettings(this.store.getActiveAccount().id);
    const chosen = engine || settings.imageSearchEngine;
    const landing = getImageSearchLandingUrl(chosen);
    this.createTab(mw, landing, true);
    const pasteKey = process.platform === 'darwin' ? '⌘V' : 'Ctrl+V';
    this.sendUIEvent(mw, {
      type: 'toast',
      toast: {
        type: 'info',
        title: '圖片已複製到剪貼簿',
        description: `頁面載入後直接按 ${pasteKey} 即可立即以圖搜圖！`,
      },
    });
    return { ok: true, message: `已開啟以圖搜圖頁面並將圖片複製到剪貼簿，按 ${pasteKey} 即可貼上搜尋。` };
  }

  async pickImageAndSearch(
    mw: ManagedWindow,
    engine?: ImageSearchEngine
  ): Promise<{ ok: boolean; canceled?: boolean; message?: string }> {
    const res = await dialog.showOpenDialog(mw.win, {
      title: '選擇要搜尋的圖片 — YiDai Browser',
      properties: ['openFile'],
      filters: [{ name: '圖片檔案', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const img = nativeImage.createFromPath(res.filePaths[0]);
    return this.searchImageByNativeImage(mw, img, engine);
  }

  // ===== Cross-Platform Chrome/Safari Keyboard Shortcuts (Windows / macOS / Linux) =====

  private handleShortcut(mw: ManagedWindow, event: Event, input: Input): void {
    if (input.type !== 'keyDown') return;

    const isMac = process.platform === 'darwin';
    const mod = isMac ? input.meta : input.control || input.meta;
    const shift = input.shift;
    const alt = input.alt;
    const key = input.key.toLowerCase();
    const activeTabId = mw.activeTabId;

    // F-keys
    if (key === 'f5') {
      event.preventDefault();
      if (activeTabId) this.reloadTab(mw, activeTabId, mod || shift);
      return;
    }
    if (key === 'f6') {
      event.preventDefault();
      this.sendUIEvent(mw, { type: 'focus-url' });
      return;
    }
    if (key === 'f11') {
      event.preventDefault();
      mw.win.setFullScreen(!mw.win.isFullScreen());
      return;
    }
    if (key === 'f12') {
      event.preventDefault();
      if (activeTabId) this.openDevTools(mw, activeTabId);
      return;
    }
    if (key === 'escape') {
      if (mw.layout.modalOpen) {
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'close-modal' });
      } else if (mw.layout.findBarOpen) {
        event.preventDefault();
        this.stopFindInPage(mw);
      } else if (activeTabId) {
        const tab = mw.tabs.find((t) => t.id === activeTabId);
        if (tab?.info.isLoading) {
          event.preventDefault();
          this.stopTab(mw, activeTabId);
        }
      }
      return;
    }

    // Alt shortcuts (Windows / Linux)
    if (alt && !mod && !shift) {
      if (key === 'arrowleft' && activeTabId) {
        event.preventDefault();
        this.goBack(mw, activeTabId);
        return;
      }
      if (key === 'arrowright' && activeTabId) {
        event.preventDefault();
        this.goForward(mw, activeTabId);
        return;
      }
      if (key === 'd') {
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'focus-url' });
        return;
      }
    }

    // macOS Ctrl+Tab / Ctrl+Shift+Tab tab switching & Cmd+Ctrl+F fullscreen
    if (isMac && input.control && !input.meta) {
      if (key === 'tab') {
        event.preventDefault();
        this.cycleTab(mw, shift ? -1 : 1);
        return;
      }
    }
    if (isMac && input.meta && input.control && key === 'f') {
      event.preventDefault();
      mw.win.setFullScreen(!mw.win.isFullScreen());
      return;
    }

    if (!mod) return;

    // macOS Cmd+Option+I DevTools
    if (isMac && alt && !shift && key === 'i') {
      event.preventDefault();
      if (activeTabId) this.openDevTools(mw, activeTabId);
      return;
    }

    // Ctrl/Cmd + Shift combinations
    if (shift) {
      if (key === 'n') {
        event.preventDefault();
        this.createWindow({ isNinja: true });
        return;
      }
      if (key === 't') {
        event.preventDefault();
        this.reopenClosedTab(mw);
        return;
      }
      if (key === 'i') {
        event.preventDefault();
        if (activeTabId) this.openDevTools(mw, activeTabId);
        return;
      }
      if (key === 'r') {
        event.preventDefault();
        if (activeTabId) this.reloadTab(mw, activeTabId, true);
        return;
      }
      if (key === 'b') {
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'open-modal', modal: 'bookmarks' });
        return;
      }
      if (key === 'tab') {
        event.preventDefault();
        this.cycleTab(mw, -1);
        return;
      }
      return;
    }

    // Ctrl/Cmd + key combinations
    switch (key) {
      case 't':
        event.preventDefault();
        this.createTab(mw, undefined, true);
        break;
      case 'w':
      case 'f4':
        event.preventDefault();
        if (activeTabId) this.closeTab(mw, activeTabId);
        break;
      case 'q':
        if (isMac) {
          event.preventDefault();
          app.quit();
        }
        break;
      case ',':
        if (isMac) {
          event.preventDefault();
          this.sendUIEvent(mw, { type: 'open-modal', modal: 'settings' });
        }
        break;
      case '[':
      case 'arrowleft':
        if (isMac && activeTabId) {
          event.preventDefault();
          this.goBack(mw, activeTabId);
        }
        break;
      case ']':
      case 'arrowright':
        if (isMac && activeTabId) {
          event.preventDefault();
          this.goForward(mw, activeTabId);
        }
        break;
      case 'n':
        event.preventDefault();
        this.createWindow({ isNinja: false });
        break;
      case 'l':
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'focus-url' });
        break;
      case 'r':
        event.preventDefault();
        if (activeTabId) this.reloadTab(mw, activeTabId, false);
        break;
      case 'f':
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'toggle-find' });
        break;
      case 'h':
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'open-modal', modal: 'history' });
        break;
      case 'j':
        event.preventDefault();
        this.sendUIEvent(mw, { type: 'toggle-downloads' });
        break;
      case 'd': {
        event.preventDefault();
        const tab = mw.tabs.find((t) => t.id === activeTabId);
        if (tab && !tab.info.isHome && tab.info.url.startsWith('http')) {
          const res = this.store.toggleBookmark(this.store.getActiveAccount().id, {
            url: tab.info.url,
            title: tab.info.title,
            favicon: tab.info.favicon,
          });
          this.broadcastAllWindows();
          this.sendUIEvent(mw, {
            type: 'toast',
            toast: {
              type: 'success',
              title: res.bookmarked ? '已加入書籤' : '已移除書籤',
              description: tab.info.title,
            },
          });
        }
        break;
      }
      case 'p': {
        event.preventDefault();
        const tab = mw.tabs.find((t) => t.id === activeTabId);
        if (tab && !tab.info.isHome) tab.view.webContents.print();
        break;
      }
      case 'tab':
      case 'pagedown':
        event.preventDefault();
        this.cycleTab(mw, 1);
        break;
      case 'pageup':
        event.preventDefault();
        this.cycleTab(mw, -1);
        break;
      case '=':
      case '+':
        event.preventDefault();
        if (activeTabId) this.zoomTab(mw, activeTabId, 'in');
        break;
      case '-':
        event.preventDefault();
        if (activeTabId) this.zoomTab(mw, activeTabId, 'out');
        break;
      case '0':
        event.preventDefault();
        if (activeTabId) this.zoomTab(mw, activeTabId, 'reset');
        break;
      default:
        if (/^[1-9]$/.test(key)) {
          event.preventDefault();
          const num = Number(key);
          const target = num === 9 ? mw.tabs[mw.tabs.length - 1] : mw.tabs[num - 1];
          if (target) this.activateTab(mw, target.id);
        }
        break;
    }
  }

  private cycleTab(mw: ManagedWindow, delta: number): void {
    if (mw.tabs.length <= 1 || !mw.activeTabId) return;
    const curIdx = mw.tabs.findIndex((t) => t.id === mw.activeTabId);
    const nextIdx = (curIdx + delta + mw.tabs.length) % mw.tabs.length;
    this.activateTab(mw, mw.tabs[nextIdx].id);
  }
}
