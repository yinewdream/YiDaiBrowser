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
  Session,
  session,
  shell,
  WebContents,
  WebContentsView,
} from 'electron';
import { AdBlocker } from './adblock';
import { DiscordRpcManager } from './discordRpc';
import { DataStore } from './store';
import {
  DownloadItemInfo,
  FindState,
  ImageSearchEngine,
  LayoutStatePayload,
  SearchEngine,
  TabInfo,
  UIEventPayload,
  WindowSnapshot,
  YIDAI_HOME_URL,
  YIDAI_NINJA_HOME_URL,
} from '../shared/types';

interface ManagedTab {
  id: string;
  /** Lazily allocated ONLY for non-home active/awake webpages; null for Home or Hibernated tabs */
  view: WebContentsView | null;
  info: TabInfo;
  lastActiveAt: number;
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
  broadcastTimer: NodeJS.Timeout | null;
  hibernationInterval: NodeJS.Timeout | null;
}

const COLLAPSED_TOP_HEIGHT = 6;
const EXPANDED_TOP_HEIGHT = 92;
const FIND_BAR_HEIGHT = 44;
const DOWNLOAD_DOCK_HEIGHT = 46;
const BROADCAST_COALESCE_MS = 50;
const DEFAULT_HIBERNATE_MINUTES = 5;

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
    private readonly discordRpc?: DiscordRpcManager
  ) {
    const account = this.store.getActiveAccount();
    const settings = this.store.getSettings(account.id);
    this.adBlocker = new AdBlocker(settings.adBlockEnabled, settings.customAdBlockDomains);
    if (this.discordRpc) {
      this.discordRpc.setStatusListener(() => {
        this.broadcastAllWindows();
      });
    }
  }

  dispose(): void {
    for (const mw of this.windows.values()) {
      if (mw.broadcastTimer) clearTimeout(mw.broadcastTimer);
      if (mw.hibernationInterval) clearInterval(mw.hibernationInterval);
      mw.broadcastTimer = null;
      mw.hibernationInterval = null;
    }
  }

  private getAssetPath(filename: string): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, 'app.asar', 'build', filename);
    }
    return path.join(app.getAppPath(), 'build', filename);
  }

  private getTotalAppMemoryMB(): number {
    try {
      if (typeof app.getAppMetrics === 'function') {
        const metrics = app.getAppMetrics();
        const totalKB = metrics.reduce((sum, m) => sum + (m.memory?.workingSetSize || 0), 0);
        return Math.round(totalKB / 1024);
      }
    } catch {
      // ignore in headless tests
    }
    return Math.round(process.memoryUsage().rss / (1024 * 1024));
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
      // Coalesced broadcast prevents 200 ad hits from triggering 200 full IPC serializations!
      this.scheduleBroadcast(mw);
    });

    this.attachDownloadHandler(targetSession, isNinja);
    return targetSession;
  }

  private attachDownloadHandler(targetSession: Session, isNinja: boolean): void {
    if (this.hookedSessions.has(targetSession)) return;
    this.hookedSessions.add(targetSession);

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
        endTime:
          state === 'completed' || state === 'cancelled' || state === 'interrupted'
            ? Date.now()
            : undefined,
        speedBytesPerSec: speed,
        exists: fs.existsSync(savePath),
      });

      const persistRecord = (rec: DownloadItemInfo) => {
        if (isNinja && sourceWindow) {
          const idx = sourceWindow.ninjaDownloads.findIndex((d) => d.id === rec.id);
          if (idx >= 0) sourceWindow.ninjaDownloads[idx] = rec;
          else sourceWindow.ninjaDownloads.unshift(rec);
          this.scheduleBroadcast(sourceWindow);
        } else {
          this.store.upsertDownload(accountId, rec);
          this.broadcastAllNormalWindows();
        }
      };

      if (!isNinja) {
        const curSettings = this.store.getSettings(accountId);
        if (!curSettings.downloadDockVisible) {
          this.store.updateSettings(accountId, { downloadDockVisible: true });
        }
      }
      persistRecord(buildRecord('progressing', 0));

      item.on('updated', (_ev, state) => {
        const now = Date.now();
        // Throttle download progress updates to 250ms to reduce IPC churn
        if (now - lastTick < 250 && !item.isPaused()) return;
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

    const iconFile = isNinja
      ? this.getAssetPath('icon-dark.ico')
      : this.getAssetPath('icon.ico');
    const fallbackIcon = this.getAssetPath('icon.png');
    const iconPath = fs.existsSync(iconFile) ? iconFile : fallbackIcon;

    const win = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 940,
      minHeight: 600,
      frame: false,
      resizable: true,
      movable: true,
      thickFrame: true,
      title: isNinja
        ? 'YiDai Browser 揖代虛界 — 忍者模式（低記憶體版）'
        : 'YiDai Browser 揖代虛界（低記憶體版）',
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      backgroundColor: isNinja ? '#07050c' : settings.theme === 'light' ? '#f6f7fb' : '#07090f',
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        backgroundThrottling: true,
        spellcheck: false,
      },
    });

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
      broadcastTimer: null,
      hibernationInterval: null,
    };

    this.windows.set(win.id, managed);

    // Periodic Smart Background Tab Hibernation sweep (every 60s, zero CPU when idle)
    managed.hibernationInterval = setInterval(() => {
      const curSettings = this.store.getSettings(this.store.getActiveAccount().id);
      if (curSettings.memorySaverEnabled === false) return;
      const mins = Math.max(1, curSettings.tabHibernateMinutes ?? DEFAULT_HIBERNATE_MINUTES);
      const count = this.hibernateIdleTabs(managed, mins * 60_000);
      if (count > 0) {
        this.scheduleBroadcast(managed);
      }
    }, 60_000);
    managed.hibernationInterval.unref?.();

    win.webContents.on('before-input-event', (event, input) => {
      this.handleShortcut(managed, event, input);
    });

    win.on('resize', () => this.updateActiveViewBounds(managed));
    win.on('minimize', () => {
      // Gently trim bytecode caches when user minimizes the browser
      void managed.session.clearCodeCaches?.({});
      managed.session.flushStorageData?.();
    });
    win.on('maximize', () => {
      this.updateActiveViewBounds(managed);
      this.scheduleBroadcast(managed);
    });
    win.on('unmaximize', () => {
      this.updateActiveViewBounds(managed);
      this.scheduleBroadcast(managed);
    });
    win.on('enter-full-screen', () => {
      this.updateActiveViewBounds(managed);
      this.scheduleBroadcast(managed);
    });
    win.on('leave-full-screen', () => {
      managed.htmlFullScreen = false;
      this.updateActiveViewBounds(managed);
      this.scheduleBroadcast(managed);
    });

    win.on('closed', () => {
      if (managed.broadcastTimer) clearTimeout(managed.broadcastTimer);
      if (managed.hibernationInterval) clearInterval(managed.hibernationInterval);
      for (const t of managed.tabs) {
        this.destroyTabView(managed, t);
      }
      if (managed.isNinja) {
        void managed.session.clearStorageData();
        void managed.session.clearCache();
      }
      this.windows.delete(managed.id);
    });

    const isDevMode =
      !app.isPackaged && (process.argv.includes('--dev') || Boolean(process.env.VITE_DEV_SERVER_URL));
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

    return managed;
  }

  getManagedWindow(winId: number): ManagedWindow | undefined {
    return this.windows.get(winId);
  }

  getManagedWindowFromWebContents(wc: WebContents): ManagedWindow | undefined {
    const bw = BrowserWindow.fromWebContents(wc);
    if (!bw) return undefined;
    return this.windows.get(bw.id);
  }

  getSnapshot(mw: ManagedWindow): WindowSnapshot {
    const activeAccount = this.store.getActiveAccount();
    const settings = this.store.getSettings(activeAccount.id);
    const wsState = this.store.getWorkspaces(activeAccount.id);
    let liveViews = 0;
    let hibernatedTabs = 0;
    for (const t of mw.tabs) {
      if (t.view) liveViews += 1;
      if (t.info.isHibernated) hibernatedTabs += 1;
    }

    return {
      windowId: mw.id,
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
      memoryStats: {
        totalMB: this.getTotalAppMemoryMB(),
        liveViews,
        hibernatedTabs,
      },
    };
  }

  /** Coalesces rapid state changes into a single IPC payload per 50ms window */
  scheduleBroadcast(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    if (typeof mw.win.isMinimized === 'function' && mw.win.isMinimized()) return;
    if (mw.broadcastTimer) return;
    mw.broadcastTimer = setTimeout(() => {
      mw.broadcastTimer = null;
      this.broadcastStateNow(mw);
    }, BROADCAST_COALESCE_MS);
    mw.broadcastTimer.unref?.();
  }

  broadcastState(mw: ManagedWindow): void {
    this.scheduleBroadcast(mw);
  }

  private broadcastStateNow(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    mw.win.webContents.send('yidai:state', this.getSnapshot(mw));
  }

  broadcastAllWindows(): void {
    for (const mw of this.windows.values()) {
      this.scheduleBroadcast(mw);
    }
  }

  broadcastAllNormalWindows(): void {
    for (const mw of this.windows.values()) {
      if (!mw.isNinja) this.scheduleBroadcast(mw);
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

  updateActiveViewBounds(mw: ManagedWindow): void {
    if (mw.win.isDestroyed()) return;
    const [width, height] = mw.win.getContentSize();
    const activeTab = mw.tabs.find((t) => t.id === mw.activeTabId);
    const isMax = mw.win.isMaximized();

    for (const tab of mw.tabs) {
      if (!tab.view) continue;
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

      const settings = this.store.getSettings(this.store.getActiveAccount().id);
      const hudShown = mw.layout.hudVisible || settings.hudPinned;
      const topInset =
        (hudShown ? EXPANDED_TOP_HEIGHT : COLLAPSED_TOP_HEIGHT) +
        (mw.layout.findBarOpen ? FIND_BAR_HEIGHT : 0);
      const bottomInset = mw.layout.downloadDockVisible ? DOWNLOAD_DOCK_HEIGHT : 0;

      const edgeInset = isMax ? 0 : 5;
      const bottomEdgeInset = isMax || mw.layout.downloadDockVisible ? 0 : 5;

      tab.view.setBounds({
        x: edgeInset,
        y: topInset,
        width: Math.max(200, width - edgeInset * 2),
        height: Math.max(120, height - topInset - bottomInset - bottomEdgeInset),
      });
      tab.view.setVisible(true);
    }
  }

  // ===== Lazy WebContentsView Allocation & Smart Tab Hibernation =====

  private ensureTabView(mw: ManagedWindow, tab: ManagedTab): WebContentsView {
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      return tab.view;
    }

    const view = new WebContentsView({
      webPreferences: {
        session: mw.session,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        plugins: true,
        backgroundThrottling: true,
        spellcheck: false,
      },
    });

    const wc = view.webContents;
    wc.setUserAgent(getCleanUserAgent(wc.getUserAgent()));
    wc.setBackgroundThrottling(mw.activeTabId !== tab.id);

    tab.view = view;
    tab.info.isHibernated = false;

    mw.win.contentView.addChildView(view);
    view.setVisible(false);

    this.webContentsToWindow.set(wc.id, { winId: mw.id, tabId: tab.id });
    this.wireWebContentsEvents(mw, tab, view);

    if (tab.info.zoomFactor !== 1) {
      wc.setZoomFactor(tab.info.zoomFactor);
    }
    if (tab.info.isMuted) {
      wc.setAudioMuted(true);
    }
    return view;
  }

  private destroyTabView(mw: ManagedWindow, tab: ManagedTab): void {
    const view = tab.view;
    if (!view) return;
    tab.view = null;
    try {
      this.webContentsToWindow.delete(view.webContents.id);
      if (!mw.win.isDestroyed()) {
        mw.win.contentView.removeChildView(view);
      }
      if (!view.webContents.isDestroyed()) {
        view.webContents.close();
      }
    } catch {
      // ignore teardown race
    }
  }

  /**
   * Hibernates idle background tabs to immediately return renderer RAM to OS.
   * Preserves pinned tabs, audible tabs (music/video), active tab, loading tabs, and DevTools tabs.
   */
  hibernateIdleTabs(mw: ManagedWindow, idleThresholdMs: number): number {
    const now = Date.now();
    let hibernated = 0;
    for (const tab of mw.tabs) {
      if (tab.id === mw.activeTabId) continue;
      if (tab.info.isHome || tab.info.isPinned) continue;
      if (!tab.view) continue;
      const idleDuration = now - tab.lastActiveAt;
      if (idleDuration < idleThresholdMs) continue;
      // Only protect actively loading tabs for the first 60s; lingering ad/tracker beacons shouldn't block hibernation
      if (tab.info.isLoading && idleDuration < 60_000) continue;

      const wc = tab.view.webContents;
      if (!wc.isDestroyed()) {
        if (typeof wc.isCurrentlyAudible === 'function' && wc.isCurrentlyAudible()) continue;
        if (typeof wc.isDevToolsOpened === 'function' && wc.isDevToolsOpened()) continue;
      }

      this.destroyTabView(mw, tab);
      tab.info.isHibernated = true;
      tab.info.isLoading = false;
      hibernated += 1;
    }
    return hibernated;
  }

  async reclaimMemoryNow(mw: ManagedWindow): Promise<{ hibernated: number; totalMB: number }> {
    const hibernated = this.hibernateIdleTabs(mw, 0);
    await mw.session.clearCodeCaches?.({});
    mw.session.flushStorageData?.();
    if (typeof global.gc === 'function') {
      global.gc();
    }
    this.broadcastStateNow(mw);
    return { hibernated, totalMB: this.getTotalAppMemoryMB() };
  }

  // ===== Tab Lifecycle =====

  createTab(mw: ManagedWindow, rawUrl?: string, activate = true): TabInfo {
    const id = crypto.randomUUID();
    const homeUrl = mw.isNinja ? YIDAI_NINJA_HOME_URL : YIDAI_HOME_URL;
    const accountId = this.store.getActiveAccount().id;
    const settings = this.store.getSettings(accountId);
    const targetUrl = rawUrl ? resolveInputToUrl(rawUrl, settings.searchEngine) : homeUrl;
    const isHome = targetUrl === YIDAI_HOME_URL || targetUrl === YIDAI_NINJA_HOME_URL;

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
      isHibernated: false,
      blockedAds: 0,
      zoomFactor: 1,
    };

    const tab: ManagedTab = {
      id,
      view: null, // LAZY: Zero Chromium WebContentsView allocated for Home tabs!
      info,
      lastActiveAt: Date.now(),
    };
    mw.tabs.push(tab);

    if (!isHome) {
      const view = this.ensureTabView(mw, tab);
      void view.webContents.loadURL(targetUrl);
    }

    if (activate) {
      this.activateTab(mw, id);
    } else {
      this.scheduleBroadcast(mw);
    }

    return { ...info };
  }

  private wireWebContentsEvents(mw: ManagedWindow, tab: ManagedTab, view: WebContentsView): void {
    const wc = view.webContents;

    wc.on('before-input-event', (event, input) => {
      this.handleShortcut(mw, event, input);
    });

    wc.setWindowOpenHandler(({ url, disposition }) => {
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
      this.scheduleBroadcast(mw);
    });

    wc.on('did-stop-loading', () => {
      tab.info.isLoading = false;
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();
      this.scheduleBroadcast(mw);
    });

    const syncNavigation = (url: string) => {
      if (!url || url === 'about:blank') return;
      tab.info.isHome = false;
      tab.info.isHibernated = false;
      tab.info.url = url;
      tab.info.displayUrl = url;
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();

      if (!mw.isNinja) {
        const accountId = this.store.getActiveAccount().id;
        this.store.recordVisit(accountId, {
          url,
          title: tab.info.title || url,
          favicon: tab.info.favicon,
        });
      }
      this.updateActiveViewBounds(mw);
      this.scheduleBroadcast(mw);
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
      this.scheduleBroadcast(mw);
    });

    wc.on('page-favicon-updated', (_e, favicons) => {
      if (favicons.length > 0) {
        tab.info.favicon = favicons[0];
        this.scheduleBroadcast(mw);
      }
    });

    wc.on('enter-html-full-screen', () => {
      mw.htmlFullScreen = true;
      this.updateActiveViewBounds(mw);
      this.scheduleBroadcast(mw);
    });

    wc.on('leave-html-full-screen', () => {
      mw.htmlFullScreen = false;
      this.updateActiveViewBounds(mw);
      this.scheduleBroadcast(mw);
    });

    wc.on('found-in-page', (_e, result) => {
      mw.findState = {
        ...mw.findState,
        activeMatchOrdinal: result.activeMatchOrdinal,
        matches: result.matches,
      };
      this.scheduleBroadcast(mw);
    });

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
    const nextTab = mw.tabs.find((t) => t.id === tabId);
    if (!nextTab) return;

    // Throttle previously active background tab to save CPU/RAM
    const prevTab = mw.tabs.find((t) => t.id === mw.activeTabId);
    if (prevTab && prevTab.id !== tabId) {
      prevTab.lastActiveAt = Date.now();
      if (prevTab.view && !prevTab.view.webContents.isDestroyed()) {
        prevTab.view.webContents.setBackgroundThrottling(true);
      }
    }

    mw.activeTabId = tabId;
    nextTab.lastActiveAt = Date.now();

    // Seamlessly wake up hibernated tab on click!
    if (!nextTab.info.isHome && (!nextTab.view || nextTab.info.isHibernated)) {
      const view = this.ensureTabView(mw, nextTab);
      nextTab.info.isLoading = true;
      void view.webContents.loadURL(nextTab.info.url);
    } else if (nextTab.view && !nextTab.view.webContents.isDestroyed()) {
      nextTab.view.webContents.setBackgroundThrottling(false);
    }

    this.updateActiveViewBounds(mw);
    this.broadcastStateNow(mw);
  }

  closeTab(mw: ManagedWindow, tabId: string): void {
    const idx = mw.tabs.findIndex((t) => t.id === tabId);
    if (idx === -1) return;
    const [removed] = mw.tabs.splice(idx, 1);

    if (!removed.info.isHome && removed.info.url.startsWith('http')) {
      mw.closedTabs.push({ url: removed.info.url, title: removed.info.title });
      if (mw.closedTabs.length > 25) mw.closedTabs.shift();
    }

    this.destroyTabView(mw, removed);

    if (mw.tabs.length === 0) {
      mw.win.close();
      return;
    }

    if (mw.activeTabId === tabId) {
      const nextTab = mw.tabs[Math.min(idx, mw.tabs.length - 1)];
      this.activateTab(mw, nextTab.id);
      return;
    }
    this.updateActiveViewBounds(mw);
    this.scheduleBroadcast(mw);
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
    tab.info.isHibernated = false;
    tab.info.url = targetUrl;
    tab.info.displayUrl = targetUrl;
    tab.info.isLoading = true;
    tab.info.blockedAds = 0;
    tab.lastActiveAt = Date.now();

    const view = this.ensureTabView(mw, tab);
    this.updateActiveViewBounds(mw);
    void view.webContents.loadURL(targetUrl);
    this.scheduleBroadcast(mw);
  }

  goHomeTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const homeUrl = mw.isNinja ? YIDAI_NINJA_HOME_URL : YIDAI_HOME_URL;
    // Reclaim WebContentsView RAM immediately when returning to Home!
    this.destroyTabView(mw, tab);
    tab.info.isHome = true;
    tab.info.isHibernated = false;
    tab.info.url = homeUrl;
    tab.info.displayUrl = '';
    tab.info.title = mw.isNinja ? '忍者模式・新分頁' : '揖代虛界・首頁';
    tab.info.favicon = '';
    tab.info.isLoading = false;
    tab.info.canGoBack = false;
    tab.info.canGoForward = false;
    this.updateActiveViewBounds(mw);
    this.broadcastStateNow(mw);
  }

  goBack(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    if (tab.view && tab.view.webContents.navigationHistory.canGoBack()) {
      tab.info.isHome = false;
      tab.view.webContents.navigationHistory.goBack();
      this.updateActiveViewBounds(mw);
    } else if (!tab.info.isHome) {
      this.goHomeTab(mw, tabId);
    }
  }

  goForward(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || !tab.view) return;
    if (tab.view.webContents.navigationHistory.canGoForward()) {
      tab.info.isHome = false;
      tab.view.webContents.navigationHistory.goForward();
      this.updateActiveViewBounds(mw);
    }
  }

  reloadTab(mw: ManagedWindow, tabId: string, hard = false): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || tab.info.isHome) return;
    if (!tab.view) {
      const view = this.ensureTabView(mw, tab);
      void view.webContents.loadURL(tab.info.url);
      return;
    }
    if (hard) tab.view.webContents.reloadIgnoringCache();
    else tab.view.webContents.reload();
  }

  stopTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.view?.webContents.stop();
    tab.info.isLoading = false;
    this.scheduleBroadcast(mw);
  }

  toggleMute(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.info.isMuted = !tab.info.isMuted;
    tab.view?.webContents.setAudioMuted(tab.info.isMuted);
    this.scheduleBroadcast(mw);
  }

  togglePin(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    tab.info.isPinned = !tab.info.isPinned;
    mw.tabs.sort((a, b) => Number(b.info.isPinned) - Number(a.info.isPinned));
    this.scheduleBroadcast(mw);
  }

  duplicateTab(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    this.createTab(mw, tab.info.url, true);
  }

  openDevTools(mw: ManagedWindow, tabId: string): void {
    const tab = mw.tabs.find((t) => t.id === tabId);
    if (!tab || tab.info.isHome || !tab.view) return;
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
    tab.view?.webContents.setZoomFactor(next);
    this.scheduleBroadcast(mw);
  }

  // ===== Find in Page =====

  findInPage(mw: ManagedWindow, text: string, forward = true, findNext = false): void {
    const tab = mw.tabs.find((t) => t.id === mw.activeTabId);
    mw.findState.active = true;
    mw.findState.query = text;
    if (!tab || tab.info.isHome || !tab.view || !text.trim()) {
      mw.findState.matches = 0;
      mw.findState.activeMatchOrdinal = 0;
      if (tab && tab.view && !tab.info.isHome) {
        tab.view.webContents.stopFindInPage('clearSelection');
      }
      this.scheduleBroadcast(mw);
      return;
    }
    tab.view.webContents.findInPage(text, { forward, findNext });
    this.scheduleBroadcast(mw);
  }

  stopFindInPage(mw: ManagedWindow): void {
    const tab = mw.tabs.find((t) => t.id === mw.activeTabId);
    if (tab && tab.view && !tab.info.isHome) {
      tab.view.webContents.stopFindInPage('clearSelection');
    }
    mw.findState = { active: false, query: '', activeMatchOrdinal: 0, matches: 0 };
    mw.layout.findBarOpen = false;
    this.updateActiveViewBounds(mw);
    this.scheduleBroadcast(mw);
  }

  // ===== Settings & AdBlock Sync =====

  applySettingsUpdate(partial: Partial<import('../shared/types').BrowserSettings>) {
    const accountId = this.store.getActiveAccount().id;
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
        this.destroyTabView(mw, oldTab);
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
      this.scheduleBroadcast(mw);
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
      this.scheduleBroadcast(mw);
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
      // fallback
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
    this.sendUIEvent(mw, {
      type: 'toast',
      toast: {
        type: 'info',
        title: '圖片已複製到剪貼簿',
        description: '頁面載入後直接按 Ctrl+V 即可立即以圖搜圖！',
      },
    });
    return { ok: true, message: '已開啟以圖搜圖頁面並將圖片複製到剪貼簿，按 Ctrl+V 即可貼上搜尋。' };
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

  // ===== Keyboard Shortcuts =====

  private handleShortcut(mw: ManagedWindow, event: Event, input: Input): void {
    if (input.type !== 'keyDown') return;

    const mod = input.control || input.meta;
    const shift = input.shift;
    const alt = input.alt;
    const key = input.key.toLowerCase();
    const activeTabId = mw.activeTabId;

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

    if (!mod) return;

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
        if (tab && tab.view && !tab.info.isHome) tab.view.webContents.print();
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
