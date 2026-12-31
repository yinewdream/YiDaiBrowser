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

export interface SavedLinkEntry {
  id: string;
  url: string;
  title: string;
  favicon?: string;
  createdAt: number;
}

export type BookmarkEntry = SavedLinkEntry;

export interface ManualShortcut {
  id: string;
  side: 'left' | 'right';
  title: string;
  url: string;
  favicon?: string;
}

export interface WorkspaceProfile {
  id: string;
  name: string;
  icon: string;
  color: string;
  isBuiltin?: boolean;
  leftShortcuts: ManualShortcut[];
  rightShortcuts: ManualShortcut[];
}

export interface LocalAudioTrack {
  id: string;
  name: string;
  filePath: string;
  mediaUrl: string;
}

export type MusicSourceType = 'local' | 'youtube' | 'spotify';
export type AudioVisualizerStyle = 'prism' | 'radial' | 'aurora' | 'off';

export interface HomeCustomization {
  // Discord-unlocked features (all OFF by default; toggled in Home top-right settings)
  customBackgroundEnabled: boolean;
  backgroundType: 'none' | 'image';
  backgroundImageUrl: string; // data URL, media URL, or https URL
  backgroundBlur: number; // 0..20
  backgroundDim: number; // 0..85

  homeMusicEnabled: boolean;
  musicSourceType: MusicSourceType;
  musicEmbedUrl: string; // YouTube or Spotify playlist/video/track URL
  localTracks: LocalAudioTrack[];
  musicVolume: number; // 0..1
  musicVisualizerStyle?: AudioVisualizerStyle;

  discordRpcWidgetEnabled: boolean;
}

export interface SystemMediaState {
  available: boolean;
  title: string;
  artist: string;
  album: string;
  appName: string;
  isPlaying: boolean;
  thumbnailDataUrl?: string;
  updatedAt: number;
}

export type RpcTimestampMode = 'none' | 'elapsed' | 'countdown' | 'custom_start';

export interface DiscordRpcConfig {
  enabled: boolean;
  clientId: string;
  details: string;
  state: string;
  syncActiveTabTitle: boolean;
  largeImageUrl: string;
  largeImagePreview: string;
  largeImageText: string;
  smallImageUrl: string;
  smallImagePreview: string;
  smallImageText: string;
  timestampMode: RpcTimestampMode;
  countdownMinutes: number;
  customStartOffsetMinutes: number;
  button1Label: string;
  button1Url: string;
  button2Label: string;
  button2Url: string;
}

export interface DiscordRpcStatus {
  connected: boolean;
  active: boolean;
  error?: string;
  startedAt?: number;
  endsAt?: number;
}

export type PasskeyBlockMode = 'conditional' | 'all' | 'off';

export interface SavedPasswordPublic {
  id: string;
  origin: string;
  url: string;
  siteTitle: string;
  username: string;
  createdAt: number;
  updatedAt: number;
}

export interface PendingPasswordPrompt {
  origin: string;
  url: string;
  siteTitle: string;
  username: string;
  password: string;
  isUpdate: boolean;
  existingId?: string;
}

export interface ChromeExtensionInfo {
  id: string; // Store ID or local ID
  runtimeId: string; // Electron session loaded extension ID
  name: string;
  version: string;
  description: string;
  dirPath: string;
  enabled: boolean;
  iconDataUrl?: string;
  popupPage?: string;
  optionsPage?: string;
  source: 'webstore' | 'crx' | 'local';
  storeUrl?: string;
  installedAt: number;
  loadError?: string;
}

export interface BrowserSettings {
  theme: ThemeMode;
  searchEngine: SearchEngine;
  imageSearchEngine: ImageSearchEngine;
  adBlockEnabled: boolean;
  hudPinned: boolean;
  downloadDockVisible: boolean;
  customAdBlockDomains: string[];
  hasCompletedOnboarding?: boolean;
  autoCheckUpdates?: boolean;
  githubUpdateToken?: string;
  savePasswordsEnabled?: boolean;
  autoFillPasswords?: boolean;
  passkeyBlockMode?: PasskeyBlockMode;
  openAtLogin?: boolean;
  autoTimezoneLanguage?: boolean;
  showNewYearCountdown?: boolean;
}

export interface SystemIntegrationInfo {
  openAtLogin: boolean;
  isDefaultBrowser: boolean;
  launchCount: number;
  shouldShowTenthLaunchPrompt: boolean;
  detectedTimeZone: string;
  detectedLanguageLabel: string;
  detectedAcceptLanguage: string;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'error';

export interface UpdateStatus {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion?: string;
  releaseTitle?: string;
  releaseNotes?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  assetName?: string;
  assetSize?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  percent?: number;
  speedBytesPerSec?: number;
  downloadedFilePath?: string;
  error?: string;
  requiresAuth?: boolean;
  checkedAt?: number;
  apiSource?: 'cdn-manifest' | 'github-api' | 'github-web';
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
  platform: 'win32' | 'darwin' | 'linux' | string;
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
  toolsList: SavedLinkEntry[];
  readLaterList: SavedLinkEntry[];
  workspaces: WorkspaceProfile[];
  activeWorkspaceId: string;
  homeCustomization: HomeCustomization;
  discordRpcConfig: DiscordRpcConfig;
  discordRpcStatus: DiscordRpcStatus;
  updateStatus: UpdateStatus;
  savedPasswordsCount: number;
  currentSitePasswords: SavedPasswordPublic[];
  extensions: ChromeExtensionInfo[];
  system: SystemIntegrationInfo;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}

export type ModalKind =
  | 'history'
  | 'bookmarks'
  | 'lists'
  | 'accounts'
  | 'settings'
  | 'about'
  | 'image-search'
  | 'home-settings'
  | 'discord-rpc'
  | 'update'
  | 'onboarding'
  | 'tenth-launch'
  | 'passwords'
  | 'extensions';

export interface UIEventPayload {
  type:
    | 'focus-url'
    | 'open-modal'
    | 'close-modal'
    | 'toggle-find'
    | 'toast'
    | 'toggle-downloads'
    | 'password-prompt';
  modal?: ModalKind;
  toast?: Omit<ToastMessage, 'id'>;
  passwordPrompt?: PendingPasswordPrompt;
}

export interface LayoutStatePayload {
  hudVisible: boolean;
  hudUrlFocused?: boolean;
  findBarOpen: boolean;
  passwordPromptOpen?: boolean;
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
  lists: {
    toggleTool: (item: { url: string; title: string; favicon?: string }) => Promise<{ saved: boolean; list: SavedLinkEntry[] }>;
    removeTool: (id: string) => Promise<SavedLinkEntry[]>;
    toggleReadLater: (item: { url: string; title: string; favicon?: string }) => Promise<{ saved: boolean; list: SavedLinkEntry[] }>;
    removeReadLater: (id: string) => Promise<SavedLinkEntry[]>;
  };
  workspaces: {
    select: (workspaceId: string) => Promise<{ workspaces: WorkspaceProfile[]; activeWorkspaceId: string }>;
    create: (payload: { name: string; icon: string; color: string }) => Promise<{ workspaces: WorkspaceProfile[]; activeWorkspaceId: string }>;
    update: (payload: { id: string; name?: string; icon?: string; color?: string }) => Promise<WorkspaceProfile[]>;
    delete: (workspaceId: string) => Promise<{ workspaces: WorkspaceProfile[]; activeWorkspaceId: string }>;
    addShortcut: (payload: { workspaceId: string; side: 'left' | 'right'; title: string; url: string }) => Promise<WorkspaceProfile[]>;
    removeShortcut: (payload: { workspaceId: string; side: 'left' | 'right'; shortcutId: string }) => Promise<WorkspaceProfile[]>;
  };
  home: {
    updateCustomization: (partial: Partial<HomeCustomization>) => Promise<HomeCustomization>;
    pickBackgroundImage: () => Promise<{ ok: boolean; canceled?: boolean; dataUrl?: string }>;
    pickLocalAudioFiles: () => Promise<{ ok: boolean; canceled?: boolean; tracks?: LocalAudioTrack[] }>;
    removeLocalTrack: (trackId: string) => Promise<HomeCustomization>;
  };
  media: {
    getState: () => Promise<SystemMediaState>;
    control: (action: 'toggle' | 'next' | 'prev') => Promise<SystemMediaState>;
  };
  discordRpc: {
    updateConfig: (partial: Partial<DiscordRpcConfig>) => Promise<DiscordRpcConfig>;
    apply: (config?: Partial<DiscordRpcConfig>) => Promise<DiscordRpcStatus>;
    disconnect: () => Promise<DiscordRpcStatus>;
    pickPreviewImage: () => Promise<{ ok: boolean; canceled?: boolean; dataUrl?: string }>;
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
  system: {
    getStatus: () => Promise<SystemIntegrationInfo>;
    setOpenAtLogin: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean; error?: string }>;
    setDefaultBrowser: () => Promise<{
      ok: boolean;
      isDefault: boolean;
      openedSystemSettings?: boolean;
      message?: string;
    }>;
    dismissTenthLaunchPrompt: (neverAskAgain?: boolean) => Promise<void>;
  };
  updater: {
    getStatus: () => Promise<UpdateStatus>;
    check: (silent?: boolean) => Promise<UpdateStatus>;
    download: () => Promise<UpdateStatus>;
    cancelDownload: () => Promise<void>;
    installAndRestart: () => Promise<{ ok: boolean; error?: string }>;
    openReleasePage: () => Promise<void>;
  };
  passwords: {
    list: (query?: string) => Promise<SavedPasswordPublic[]>;
    reveal: (id: string) => Promise<{ ok: boolean; password?: string }>;
    save: (payload: {
      id?: string;
      origin: string;
      url: string;
      siteTitle: string;
      username: string;
      password: string;
    }) => Promise<SavedPasswordPublic>;
    remove: (id: string) => Promise<SavedPasswordPublic[]>;
    listNeverSave: () => Promise<string[]>;
    addNeverSave: (origin: string) => Promise<string[]>;
    removeNeverSave: (origin: string) => Promise<string[]>;
    fillInActiveTab: (id: string) => Promise<boolean>;
  };
  extensions: {
    list: () => Promise<ChromeExtensionInfo[]>;
    installFromWebStore: (urlOrId: string) => Promise<{ ok: boolean; extension?: ChromeExtensionInfo; error?: string }>;
    installFromFile: () => Promise<{ ok: boolean; canceled?: boolean; extension?: ChromeExtensionInfo; error?: string }>;
    installFromFolder: () => Promise<{ ok: boolean; canceled?: boolean; extension?: ChromeExtensionInfo; error?: string }>;
    toggleEnabled: (id: string, enabled: boolean) => Promise<{ ok: boolean; extensions: ChromeExtensionInfo[]; error?: string }>;
    remove: (id: string) => Promise<{ ok: boolean; extensions: ChromeExtensionInfo[] }>;
    openPopup: (id: string) => Promise<{ ok: boolean; error?: string }>;
    openOptions: (id: string) => Promise<{ ok: boolean; error?: string }>;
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
  onHudProgress: (callback: (progress: number) => void) => () => void;
}
