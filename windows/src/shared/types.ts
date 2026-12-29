export type ThemeMode = 'dark' | 'light';
export type SearchEngine = 'google' | 'bing' | 'duckduckgo' | 'yahoo';
export type ImageSearchEngine = 'google_lens' | 'bing_visual' | 'yandex';
export type AccountProvider = 'guest' | 'local' | 'google' | 'discord';

export const YIDAI_HOME_URL = 'yidai://home';
export const YIDAI_NINJA_HOME_URL = 'yidai://ninja';

export interface UserAccount {
  id: string;
  provider: AccountProvider;
  username: string;
  displayName: string;
  avatarUrl?: string;
  avatarColor: string;
  providerId?: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface OAuthConfigPublic {
  discordClientId: string;
  hasDiscordSecret: boolean;
  googleClientId: string;
  hasGoogleSecret: boolean;
  port: number;
  discordRedirectUri: string;
  googleRedirectUri: string;
}

export interface OAuthConfigUpdate {
  discordClientId?: string;
  discordClientSecret?: string;
  googleClientId?: string;
  googleClientSecret?: string;
  port?: number;
}

export interface BrowserSettings {
  theme: ThemeMode;
  searchEngine: SearchEngine;
  imageSearchEngine: ImageSearchEngine;
  adBlockEnabled: boolean;
  hudPinned: boolean;
  downloadDockVisible: boolean;
  customAdBlockDomains: string[];
}

export interface TabInfo {
  id: string;
  title: string;
  url: string;
  displayUrl: string;
  favicon: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  isHome: boolean;
  isMuted: boolean;
  isPinned: boolean;
  blockedAds: number;
  zoomFactor: number;
}

export interface HistoryEntry {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  visitedAt: number;
}

export interface TopSiteEntry {
  url: string;
  origin: string;
  hostname: string;
  title: string;
  favicon?: string;
  visitCount: number;
  lastVisitedAt: number;
  pinned?: boolean;
}

export interface BookmarkEntry {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  createdAt: number;
}

export type DownloadState =
  | 'progressing'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'interrupted';

export interface DownloadItemInfo {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  mimeType: string;
  totalBytes: number;
  receivedBytes: number;
  state: DownloadState;
  startTime: number;
  endTime?: number;
  speedBytesPerSec: number;
  exists?: boolean;
}

export interface FindState {
  active: boolean;
  query: string;
  activeMatchOrdinal: number;
  matches: number;
}

export interface WindowSnapshot {
  windowId: number;
  isNinja: boolean;
  isMaximized: boolean;
  isFullScreen: boolean;
  tabs: TabInfo[];
  activeTabId: string | null;
  totalBlockedAds: number;
  activeAccount: UserAccount;
  accounts: UserAccount[];
  settings: BrowserSettings;
  downloads: DownloadItemInfo[];
  findState: FindState;
  bookmarks: BookmarkEntry[];
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export interface UIEventPayload {
  type:
    | 'focus-url'
    | 'open-modal'
    | 'close-modal'
    | 'toggle-find'
    | 'toast'
    | 'toggle-downloads';
  modal?: 'history' | 'bookmarks' | 'accounts' | 'settings' | 'about' | 'image-search';
  toast?: Omit<ToastMessage, 'id'>;
}

export interface LayoutStatePayload {
  hudVisible: boolean;
  findBarOpen: boolean;
  modalOpen: boolean;
  downloadDockVisible: boolean;
}

export interface YidaiAPI {
  window: {
    getSnapshot: () => Promise<WindowSnapshot>;
    minimize: () => Promise<void>;
    toggleMaximize: () => Promise<void>;
    close: () => Promise<void>;
    openNormalWindow: (url?: string) => Promise<void>;
    openNinjaWindow: (url?: string) => Promise<void>;
    setLayout: (layout: LayoutStatePayload) => Promise<void>;
  };
  tabs: {
    create: (url?: string, activate?: boolean) => Promise<TabInfo>;
    close: (tabId: string) => Promise<void>;
    reopenClosed: () => Promise<void>;
    activate: (tabId: string) => Promise<void>;
    navigate: (tabId: string, input: string) => Promise<void>;
    goBack: (tabId: string) => Promise<void>;
    goForward: (tabId: string) => Promise<void>;
    reload: (tabId: string, hard?: boolean) => Promise<void>;
    stop: (tabId: string) => Promise<void>;
    goHome: (tabId: string) => Promise<void>;
    toggleMute: (tabId: string) => Promise<void>;
    togglePin: (tabId: string) => Promise<void>;
    duplicate: (tabId: string) => Promise<void>;
    openDevTools: (tabId: string) => Promise<void>;
    zoom: (tabId: string, action: 'in' | 'out' | 'reset') => Promise<void>;
  };
  find: {
    query: (text: string, forward?: boolean, findNext?: boolean) => Promise<void>;
    stop: () => Promise<void>;
  };
  history: {
    list: (query?: string) => Promise<HistoryEntry[]>;
    deleteItem: (id: string) => Promise<void>;
    clearAll: (includeSiteData?: boolean) => Promise<{ cleared: number }>;
    getTopSites: () => Promise<TopSiteEntry[]>;
    pinTopSite: (site: { url: string; title: string; favicon?: string }) => Promise<TopSiteEntry[]>;
    hideTopSite: (origin: string) => Promise<TopSiteEntry[]>;
  };
  bookmarks: {
    list: () => Promise<BookmarkEntry[]>;
    toggle: (item: { url: string; title: string; favicon?: string }) => Promise<{ bookmarked: boolean; bookmarks: BookmarkEntry[] }>;
    remove: (id: string) => Promise<BookmarkEntry[]>;
  };
  downloads: {
    list: () => Promise<DownloadItemInfo[]>;
    open: (id: string) => Promise<boolean>;
    showInFolder: (id: string) => Promise<boolean>;
    pause: (id: string) => Promise<void>;
    resume: (id: string) => Promise<void>;
    cancel: (id: string) => Promise<void>;
    remove: (id: string) => Promise<void>;
    clearCompleted: () => Promise<void>;
    startDrag: (id: string) => void;
  };
  settings: {
    update: (partial: Partial<BrowserSettings>) => Promise<BrowserSettings>;
  };
  accounts: {
    list: () => Promise<{ activeAccount: UserAccount; accounts: UserAccount[] }>;
    registerLocal: (payload: {
      username: string;
      password: string;
      displayName?: string;
      avatarColor?: string;
    }) => Promise<{ ok: boolean; error?: string; account?: UserAccount }>;
    loginLocal: (payload: {
      username: string;
      password: string;
    }) => Promise<{ ok: boolean; error?: string; account?: UserAccount }>;
    loginWithOAuth: (provider: 'google' | 'discord') => Promise<{
      ok: boolean;
      error?: string;
      account?: UserAccount;
    }>;
    switchAccount: (accountId: string) => Promise<{ ok: boolean; account?: UserAccount }>;
    logoutToGuest: () => Promise<{ ok: boolean; account: UserAccount }>;
    deleteAccount: (accountId: string) => Promise<{ ok: boolean; error?: string }>;
    getOAuthConfig: () => Promise<OAuthConfigPublic>;
    saveOAuthConfig: (update: OAuthConfigUpdate) => Promise<OAuthConfigPublic>;
  };
  imageSearch: {
    searchByUrl: (imageUrl: string, engine?: ImageSearchEngine) => Promise<void>;
    searchByFile: (filePath: string, engine?: ImageSearchEngine) => Promise<{ ok: boolean; message: string }>;
    searchByDataUrl: (dataUrl: string, engine?: ImageSearchEngine) => Promise<{ ok: boolean; message: string }>;
    pickFileAndSearch: (engine?: ImageSearchEngine) => Promise<{ ok: boolean; canceled?: boolean; message?: string }>;
  };
  onStateChange: (callback: (snapshot: WindowSnapshot) => void) => () => void;
  onUIEvent: (callback: (event: UIEventPayload) => void) => () => void;
}
