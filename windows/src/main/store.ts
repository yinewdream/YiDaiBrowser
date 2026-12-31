import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app, safeStorage } from 'electron';
import {
  BookmarkEntry,
  BrowserSettings,
  DiscordRpcConfig,
  DownloadItemInfo,
  HistoryEntry,
  HomeCustomization,
  LocalAudioTrack,
  OAuthConfigPublic,
  OAuthConfigUpdate,
  SavedLinkEntry,
  SavedPasswordPublic,
  TopSiteEntry,
  UserAccount,
  WorkspaceProfile,
} from '../shared/types';

interface StoredPasswordRecord {
  id: string;
  origin: string;
  url: string;
  siteTitle: string;
  username: string;
  passwordEnc?: string;
  passwordAes?: string;
  passwordPlain?: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredAccount extends UserAccount {
  passwordHash?: string;
  passwordSalt?: string;
}

interface AccountsFile {
  activeAccountId: string;
  accounts: StoredAccount[];
}

interface StoredOAuthFile {
  discordClientId: string;
  discordClientSecretEnc?: string;
  discordClientSecretPlain?: string;
  googleClientId: string;
  googleClientSecretEnc?: string;
  googleClientSecretPlain?: string;
  port: number;
}

interface ProfileData {
  settings: BrowserSettings;
  history: HistoryEntry[];
  siteVisits: Record<
    string,
    {
      url: string;
      origin: string;
      hostname: string;
      title: string;
      favicon?: string;
      visitCount: number;
      lastVisitedAt: number;
    }
  >;
  pinnedTopSites: Array<{ url: string; origin: string; hostname: string; title: string; favicon?: string }>;
  hiddenTopSiteOrigins: string[];
  bookmarks: BookmarkEntry[];
  toolsList: SavedLinkEntry[];
  readLaterList: SavedLinkEntry[];
  workspaces: WorkspaceProfile[];
  activeWorkspaceId: string;
  homeCustomization: HomeCustomization;
  discordRpcConfig: DiscordRpcConfig;
  downloads: DownloadItemInfo[];
  savedPasswords: StoredPasswordRecord[];
  neverSavePasswordOrigins: string[];
}

export const GUEST_ACCOUNT_ID = 'guest';
/** Public Discord Application ID (safe to ship in client; zero client secret required) */
export const DEFAULT_DISCORD_CLIENT_ID = '1587454982855335968';

interface AppMetaFile {
  launchCount: number;
  tenthLaunchPromptDismissed: boolean;
  lastPromptedLaunchCount: number;
}

const DEFAULT_SETTINGS: BrowserSettings = {
  theme: 'dark',
  searchEngine: 'google',
  imageSearchEngine: 'google_lens',
  adBlockEnabled: true,
  hudPinned: false,
  downloadDockVisible: true,
  customAdBlockDomains: [],
  hasCompletedOnboarding: false,
  autoCheckUpdates: true,
  githubUpdateToken: '',
  savePasswordsEnabled: true,
  autoFillPasswords: true,
  passkeyBlockMode: 'conditional',
  openAtLogin: false,
  autoTimezoneLanguage: true,
  showNewYearCountdown: true,
};

function createDefaultWorkspaces(): WorkspaceProfile[] {
  return [
    {
      id: 'default',
      name: '預設',
      icon: 'sparkles',
      color: '#38bdf8',
      isBuiltin: true,
      leftShortcuts: [],
      rightShortcuts: [],
    },
    {
      id: 'work',
      name: '工作',
      icon: 'briefcase',
      color: '#3b82f6',
      isBuiltin: true,
      leftShortcuts: [],
      rightShortcuts: [],
    },
    {
      id: 'leisure',
      name: '休閒',
      icon: 'gamepad-2',
      color: '#ec4899',
      isBuiltin: true,
      leftShortcuts: [],
      rightShortcuts: [],
    },
    {
      id: 'dev',
      name: '開發',
      icon: 'code-2',
      color: '#10b981',
      isBuiltin: true,
      leftShortcuts: [],
      rightShortcuts: [],
    },
    {
      id: 'study',
      name: '學習',
      icon: 'graduation-cap',
      color: '#f59e0b',
      isBuiltin: true,
      leftShortcuts: [],
      rightShortcuts: [],
    },
  ];
}

const DEFAULT_HOME_CUSTOMIZATION: HomeCustomization = {
  customBackgroundEnabled: false,
  backgroundType: 'none',
  backgroundImageUrl: '',
  backgroundBlur: 4,
  backgroundDim: 40,
  homeMusicEnabled: false,
  musicSourceType: 'local',
  musicEmbedUrl: '',
  localTracks: [],
  musicVolume: 0.65,
  musicVisualizerStyle: 'prism',
  discordRpcWidgetEnabled: false,
};

const DEFAULT_DISCORD_RPC: DiscordRpcConfig = {
  enabled: false,
  clientId: '',
  details: '正在瀏覽 揖代虛界',
  state: 'YiDai Browser ・ 小揖資訊服務',
  syncActiveTabTitle: false,
  largeImageUrl: '',
  largeImagePreview: '',
  largeImageText: 'YiDai Browser 揖代虛界',
  smallImageUrl: '',
  smallImagePreview: '',
  smallImageText: '小揖資訊服務',
  timestampMode: 'elapsed',
  countdownMinutes: 25,
  customStartOffsetMinutes: 0,
  button1Label: '',
  button1Url: '',
  button2Label: '',
  button2Url: '',
};

const AVATAR_PALETTE = [
  '#38bdf8',
  '#8b5cf6',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#06b6d4',
  '#6366f1',
];

const DEFAULT_STARTER_SITES: TopSiteEntry[] = [
  {
    url: 'https://www.google.com',
    origin: 'https://www.google.com',
    hostname: 'www.google.com',
    title: 'Google',
    favicon: 'https://www.google.com/s2/favicons?domain=google.com&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
  {
    url: 'https://www.youtube.com',
    origin: 'https://www.youtube.com',
    hostname: 'www.youtube.com',
    title: 'YouTube',
    favicon: 'https://www.google.com/s2/favicons?domain=youtube.com&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
  {
    url: 'https://discord.com/app',
    origin: 'https://discord.com',
    hostname: 'discord.com',
    title: 'Discord',
    favicon: 'https://www.google.com/s2/favicons?domain=discord.com&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
  {
    url: 'https://github.com',
    origin: 'https://github.com',
    hostname: 'github.com',
    title: 'GitHub',
    favicon: 'https://www.google.com/s2/favicons?domain=github.com&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
  {
    url: 'https://zh.wikipedia.org',
    origin: 'https://zh.wikipedia.org',
    hostname: 'zh.wikipedia.org',
    title: '維基百科',
    favicon: 'https://www.google.com/s2/favicons?domain=wikipedia.org&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
  {
    url: 'https://www.gamer.com.tw',
    origin: 'https://www.gamer.com.tw',
    hostname: 'www.gamer.com.tw',
    title: '巴哈姆特',
    favicon: 'https://www.google.com/s2/favicons?domain=gamer.com.tw&sz=64',
    visitCount: 0,
    lastVisitedAt: 0,
  },
];

function createGuestAccount(): StoredAccount {
  const now = Date.now();
  return {
    id: GUEST_ACCOUNT_ID,
    provider: 'guest',
    username: 'guest',
    displayName: '訪客模式',
    avatarColor: '#38bdf8',
    createdAt: now,
    lastLoginAt: now,
  };
}

function sanitizeAccount(acc: StoredAccount): UserAccount {
  return {
    id: acc.id,
    provider: acc.provider,
    username: acc.username,
    displayName: acc.displayName,
    avatarUrl: acc.avatarUrl,
    avatarColor: acc.avatarColor,
    providerId: acc.providerId,
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
  };
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export class DataStore {
  private readonly baseDir: string;
  private readonly profilesDir: string;
  private readonly mediaDir: string;
  private readonly accountsPath: string;
  private readonly oauthPath: string;
  private readonly metaPath: string;
  private accountsState: AccountsFile;
  private profileCache = new Map<string, ProfileData>();
  private oauthState: StoredOAuthFile;
  private metaState: AppMetaFile;

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir || path.join(app.getPath('userData'), 'yidai-data');
    this.profilesDir = path.join(this.baseDir, 'profiles');
    this.mediaDir = path.join(this.baseDir, 'media');
    this.accountsPath = path.join(this.baseDir, 'accounts.json');
    this.oauthPath = path.join(this.baseDir, 'oauth.json');
    this.metaPath = path.join(this.baseDir, 'app-meta.json');

    fs.mkdirSync(this.profilesDir, { recursive: true });
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.accountsState = this.loadAccounts();
    this.oauthState = this.loadOAuth();
    this.metaState = this.readJsonSafe<AppMetaFile>(this.metaPath, {
      launchCount: 0,
      tenthLaunchPromptDismissed: false,
      lastPromptedLaunchCount: 0,
    });
  }

  recordAppLaunch(): number {
    this.metaState.launchCount = (this.metaState.launchCount || 0) + 1;
    this.writeJsonSafe(this.metaPath, this.metaState);
    return this.metaState.launchCount;
  }

  getAppMeta(): AppMetaFile {
    return { ...this.metaState };
  }

  dismissTenthLaunchPrompt(neverAskAgain = true): void {
    this.metaState.lastPromptedLaunchCount = this.metaState.launchCount;
    if (neverAskAgain) {
      this.metaState.tenthLaunchPromptDismissed = true;
    }
    this.writeJsonSafe(this.metaPath, this.metaState);
  }

  shouldShowTenthLaunchPrompt(openAtLogin: boolean, isDefaultBrowser: boolean): boolean {
    if (this.metaState.tenthLaunchPromptDismissed) return false;
    if (this.metaState.launchCount < 10) return false;
    if (this.metaState.lastPromptedLaunchCount >= this.metaState.launchCount) return false;
    // Only prompt if at least one of auto-start or default browser is still disabled
    return !openAtLogin || !isDefaultBrowser;
  }

  getMediaDir(): string {
    return this.mediaDir;
  }

  private readJsonSafe<T>(filePath: string, fallback: T): T {
    try {
      if (!fs.existsSync(filePath)) return fallback;
      const raw = fs.readFileSync(filePath, 'utf-8');
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private writeJsonSafe(filePath: string, data: unknown): void {
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  }

  private loadAccounts(): AccountsFile {
    const guest = createGuestAccount();
    const loaded = this.readJsonSafe<AccountsFile>(this.accountsPath, {
      activeAccountId: GUEST_ACCOUNT_ID,
      accounts: [guest],
    });
    if (!loaded.accounts.some((a) => a.id === GUEST_ACCOUNT_ID)) {
      loaded.accounts.unshift(guest);
    }
    if (!loaded.accounts.some((a) => a.id === loaded.activeAccountId)) {
      loaded.activeAccountId = GUEST_ACCOUNT_ID;
    }
    return loaded;
  }

  private saveAccounts(): void {
    this.writeJsonSafe(this.accountsPath, this.accountsState);
  }

  private encryptSecret(value: string): { enc?: string; plain?: string } {
    if (!value) return {};
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        return { enc: safeStorage.encryptString(value).toString('base64') };
      }
    } catch {
      // Fallback to local config
    }
    return { plain: value };
  }

  private decryptSecret(enc?: string, plain?: string): string {
    if (enc) {
      try {
        if (safeStorage && safeStorage.isEncryptionAvailable()) {
          return safeStorage.decryptString(Buffer.from(enc, 'base64'));
        }
      } catch {
        // ignore decryption failure
      }
    }
    return plain || '';
  }

  private loadOAuth(): StoredOAuthFile {
    const envPort = Number(process.env.YIDAI_OAUTH_PORT || 43821);
    const defaultPort = Number.isFinite(envPort) && envPort > 1024 ? envPort : 43821;
    return this.readJsonSafe<StoredOAuthFile>(this.oauthPath, {
      discordClientId: '',
      googleClientId: '',
      port: defaultPort,
    });
  }

  private saveOAuth(): void {
    this.writeJsonSafe(this.oauthPath, this.oauthState);
  }

  getOAuthSecrets(): {
    discordClientId: string;
    discordClientSecret: string;
    googleClientId: string;
    googleClientSecret: string;
    port: number;
  } {
    const discordClientId =
      this.oauthState.discordClientId.trim() ||
      (process.env.DISCORD_CLIENT_ID || '').trim() ||
      DEFAULT_DISCORD_CLIENT_ID;
    const discordClientSecret =
      this.decryptSecret(
        this.oauthState.discordClientSecretEnc,
        this.oauthState.discordClientSecretPlain
      ).trim() || (process.env.DISCORD_CLIENT_SECRET || '').trim();

    const googleClientId =
      this.oauthState.googleClientId.trim() || (process.env.GOOGLE_CLIENT_ID || '').trim();
    const googleClientSecret =
      this.decryptSecret(
        this.oauthState.googleClientSecretEnc,
        this.oauthState.googleClientSecretPlain
      ).trim() || (process.env.GOOGLE_CLIENT_SECRET || '').trim();

    const port = this.oauthState.port || 43821;
    return {
      discordClientId,
      discordClientSecret,
      googleClientId,
      googleClientSecret,
      port,
    };
  }

  getOAuthConfigPublic(): OAuthConfigPublic {
    const s = this.getOAuthSecrets();
    return {
      discordClientId: s.discordClientId,
      hasDiscordSecret: Boolean(s.discordClientSecret),
      googleClientId: s.googleClientId,
      hasGoogleSecret: Boolean(s.googleClientSecret),
      port: s.port,
      discordRedirectUri: `http://127.0.0.1:${s.port}/auth/discord/callback`,
      googleRedirectUri: `http://127.0.0.1:${s.port}/auth/google/callback`,
    };
  }

  saveOAuthConfig(update: OAuthConfigUpdate): OAuthConfigPublic {
    if (typeof update.discordClientId === 'string') {
      this.oauthState.discordClientId = update.discordClientId.trim();
    }
    if (typeof update.discordClientSecret === 'string' && update.discordClientSecret.trim() !== '') {
      const stored = this.encryptSecret(update.discordClientSecret.trim());
      this.oauthState.discordClientSecretEnc = stored.enc;
      this.oauthState.discordClientSecretPlain = stored.plain;
    }
    if (typeof update.googleClientId === 'string') {
      this.oauthState.googleClientId = update.googleClientId.trim();
    }
    if (typeof update.googleClientSecret === 'string' && update.googleClientSecret.trim() !== '') {
      const stored = this.encryptSecret(update.googleClientSecret.trim());
      this.oauthState.googleClientSecretEnc = stored.enc;
      this.oauthState.googleClientSecretPlain = stored.plain;
    }
    if (typeof update.port === 'number' && update.port >= 1025 && update.port <= 65535) {
      this.oauthState.port = Math.floor(update.port);
    }
    this.saveOAuth();
    return this.getOAuthConfigPublic();
  }

  private getProfilePath(accountId: string): string {
    const safeId = accountId.replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.profilesDir, `${safeId}.json`);
  }

  private getProfile(accountId: string): ProfileData {
    const cached = this.profileCache.get(accountId);
    if (cached) return cached;

    const defaultWorkspaces = createDefaultWorkspaces();
    const fallback: ProfileData = {
      settings: { ...DEFAULT_SETTINGS },
      history: [],
      siteVisits: {},
      pinnedTopSites: [],
      hiddenTopSiteOrigins: [],
      bookmarks: [],
      toolsList: [],
      readLaterList: [],
      workspaces: defaultWorkspaces,
      activeWorkspaceId: 'default',
      homeCustomization: { ...DEFAULT_HOME_CUSTOMIZATION, localTracks: [] },
      discordRpcConfig: {
        ...DEFAULT_DISCORD_RPC,
        clientId: this.getOAuthSecrets().discordClientId,
      },
      downloads: [],
      savedPasswords: [],
      neverSavePasswordOrigins: [],
    };
    const loaded = this.readJsonSafe<Partial<ProfileData>>(this.getProfilePath(accountId), fallback);

    // Ensure built-in workspaces exist for migrated v1.0 profiles
    const loadedWorkspaces = Array.isArray(loaded.workspaces) && loaded.workspaces.length > 0
      ? loaded.workspaces
      : defaultWorkspaces;

    const activeWorkspaceId =
      loaded.activeWorkspaceId && loadedWorkspaces.some((w) => w.id === loaded.activeWorkspaceId)
        ? loaded.activeWorkspaceId
        : loadedWorkspaces[0].id;

    const merged: ProfileData = {
      ...fallback,
      ...loaded,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(loaded.settings || {}),
        customAdBlockDomains: Array.isArray(loaded.settings?.customAdBlockDomains)
          ? loaded.settings.customAdBlockDomains
          : [],
      },
      history: Array.isArray(loaded.history) ? loaded.history : [],
      siteVisits: loaded.siteVisits && typeof loaded.siteVisits === 'object' ? loaded.siteVisits : {},
      pinnedTopSites: Array.isArray(loaded.pinnedTopSites) ? loaded.pinnedTopSites : [],
      hiddenTopSiteOrigins: Array.isArray(loaded.hiddenTopSiteOrigins)
        ? loaded.hiddenTopSiteOrigins
        : [],
      bookmarks: Array.isArray(loaded.bookmarks) ? loaded.bookmarks : [],
      toolsList: Array.isArray(loaded.toolsList) ? loaded.toolsList : [],
      readLaterList: Array.isArray(loaded.readLaterList) ? loaded.readLaterList : [],
      workspaces: loadedWorkspaces.map((w) => ({
        ...w,
        leftShortcuts: Array.isArray(w.leftShortcuts) ? w.leftShortcuts : [],
        rightShortcuts: Array.isArray(w.rightShortcuts) ? w.rightShortcuts : [],
      })),
      activeWorkspaceId,
      homeCustomization: {
        ...DEFAULT_HOME_CUSTOMIZATION,
        ...(loaded.homeCustomization || {}),
        localTracks: Array.isArray(loaded.homeCustomization?.localTracks)
          ? loaded.homeCustomization.localTracks
          : [],
      },
      discordRpcConfig: {
        ...DEFAULT_DISCORD_RPC,
        clientId: this.getOAuthSecrets().discordClientId,
        ...(loaded.discordRpcConfig || {}),
      },
      downloads: Array.isArray(loaded.downloads) ? loaded.downloads : [],
      savedPasswords: Array.isArray(loaded.savedPasswords) ? loaded.savedPasswords : [],
      neverSavePasswordOrigins: Array.isArray(loaded.neverSavePasswordOrigins)
        ? loaded.neverSavePasswordOrigins
        : [],
    };
    this.profileCache.set(accountId, merged);
    return merged;
  }

  private saveProfile(accountId: string): void {
    const profile = this.profileCache.get(accountId);
    if (!profile) return;
    this.writeJsonSafe(this.getProfilePath(accountId), profile);
  }

  // ===== Accounts =====

  getActiveAccount(): UserAccount {
    const found =
      this.accountsState.accounts.find((a) => a.id === this.accountsState.activeAccountId) ||
      this.accountsState.accounts[0];
    return sanitizeAccount(found);
  }

  listAccounts(): UserAccount[] {
    return this.accountsState.accounts.map(sanitizeAccount);
  }

  registerLocalAccount(payload: {
    username: string;
    password: string;
    displayName?: string;
    avatarColor?: string;
  }): { ok: boolean; error?: string; account?: UserAccount } {
    const username = payload.username.trim();
    const password = payload.password;

    if (username.length < 2 || username.length > 32) {
      return { ok: false, error: '帳號名稱長度需介於 2 到 32 個字元之間。' };
    }
    if (!/^[\p{L}\p{N}_.-]+$/u.test(username)) {
      return { ok: false, error: '帳號名稱僅可包含中文、英數字、底線、連字號與句點。' };
    }
    if (password.length < 4) {
      return { ok: false, error: '密碼長度至少需要 4 個字元。' };
    }

    const exists = this.accountsState.accounts.some(
      (a) => a.provider === 'local' && a.username.toLowerCase() === username.toLowerCase()
    );
    if (exists) {
      return { ok: false, error: '此帳號名稱已被註冊，請換一個名稱。' };
    }

    const { hash, salt } = hashPassword(password);
    const now = Date.now();
    const color =
      payload.avatarColor ||
      AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    const newAcc: StoredAccount = {
      id: `local-${crypto.randomUUID()}`,
      provider: 'local',
      username,
      displayName: (payload.displayName || '').trim() || username,
      avatarColor: color,
      passwordHash: hash,
      passwordSalt: salt,
      createdAt: now,
      lastLoginAt: now,
    };

    this.accountsState.accounts.push(newAcc);
    this.accountsState.activeAccountId = newAcc.id;
    this.saveAccounts();
    return { ok: true, account: sanitizeAccount(newAcc) };
  }

  loginLocalAccount(payload: {
    username: string;
    password: string;
  }): { ok: boolean; error?: string; account?: UserAccount } {
    const username = payload.username.trim();
    const target = this.accountsState.accounts.find(
      (a) => a.provider === 'local' && a.username.toLowerCase() === username.toLowerCase()
    );
    if (!target || !target.passwordHash || !target.passwordSalt) {
      return { ok: false, error: '找不到此本機帳號或密碼錯誤。' };
    }
    if (!verifyPassword(payload.password, target.passwordHash, target.passwordSalt)) {
      return { ok: false, error: '帳號或密碼錯誤，請再試一次。' };
    }

    target.lastLoginAt = Date.now();
    this.accountsState.activeAccountId = target.id;
    this.saveAccounts();
    return { ok: true, account: sanitizeAccount(target) };
  }

  upsertOAuthAccount(payload: {
    provider: 'google' | 'discord';
    providerId: string;
    username: string;
    displayName: string;
    avatarUrl?: string;
  }): UserAccount {
    const now = Date.now();
    let existing = this.accountsState.accounts.find(
      (a) => a.provider === payload.provider && a.providerId === payload.providerId
    );
    if (existing) {
      existing.username = payload.username;
      existing.displayName = payload.displayName || payload.username;
      if (payload.avatarUrl) existing.avatarUrl = payload.avatarUrl;
      existing.lastLoginAt = now;
    } else {
      existing = {
        id: `${payload.provider}-${crypto.randomUUID()}`,
        provider: payload.provider,
        providerId: payload.providerId,
        username: payload.username,
        displayName: payload.displayName || payload.username,
        avatarUrl: payload.avatarUrl,
        avatarColor: payload.provider === 'discord' ? '#5865F2' : '#4285F4',
        createdAt: now,
        lastLoginAt: now,
      };
      this.accountsState.accounts.push(existing);
    }
    this.accountsState.activeAccountId = existing.id;
    this.saveAccounts();
    return sanitizeAccount(existing);
  }

  switchAccount(accountId: string): { ok: boolean; account?: UserAccount } {
    const found = this.accountsState.accounts.find((a) => a.id === accountId);
    if (!found) return { ok: false };
    found.lastLoginAt = Date.now();
    this.accountsState.activeAccountId = found.id;
    this.saveAccounts();
    return { ok: true, account: sanitizeAccount(found) };
  }

  logoutToGuest(): UserAccount {
    this.accountsState.activeAccountId = GUEST_ACCOUNT_ID;
    this.saveAccounts();
    return this.getActiveAccount();
  }

  deleteAccount(accountId: string): { ok: boolean; error?: string } {
    if (accountId === GUEST_ACCOUNT_ID) {
      return { ok: false, error: '訪客設定檔無法刪除。' };
    }
    const idx = this.accountsState.accounts.findIndex((a) => a.id === accountId);
    if (idx === -1) return { ok: false, error: '找不到此帳號。' };

    this.accountsState.accounts.splice(idx, 1);
    if (this.accountsState.activeAccountId === accountId) {
      this.accountsState.activeAccountId = GUEST_ACCOUNT_ID;
    }
    this.saveAccounts();

    this.profileCache.delete(accountId);
    const p = this.getProfilePath(accountId);
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // ignore
      }
    }
    return { ok: true };
  }

  // ===== Settings =====

  getSettings(accountId: string): BrowserSettings {
    return { ...this.getProfile(accountId).settings };
  }

  updateSettings(accountId: string, partial: Partial<BrowserSettings>): BrowserSettings {
    const profile = this.getProfile(accountId);
    profile.settings = {
      ...profile.settings,
      ...partial,
    };
    this.saveProfile(accountId);
    return { ...profile.settings };
  }

  // ===== History & Top Sites (Strictly Non-Ninja!) =====

  recordVisit(
    accountId: string,
    payload: { url: string; title: string; favicon?: string }
  ): void {
    let parsed: URL;
    try {
      parsed = new URL(payload.url);
    } catch {
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    if (parsed.hostname === '127.0.0.1' && parsed.pathname.startsWith('/auth/')) return;

    const profile = this.getProfile(accountId);
    const now = Date.now();
    const cleanTitle = (payload.title || '').trim() || parsed.hostname;
    const favicon =
      payload.favicon ||
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;

    const latest = profile.history[0];
    if (latest && latest.url === payload.url && now - latest.visitedAt < 10_000) {
      latest.title = cleanTitle;
      latest.favicon = favicon;
      latest.visitedAt = now;
    } else {
      profile.history.unshift({
        id: crypto.randomUUID(),
        url: payload.url,
        title: cleanTitle,
        favicon,
        visitedAt: now,
      });
      if (profile.history.length > 3000) {
        profile.history.length = 3000;
      }
    }

    const origin = parsed.origin;
    const existingSite = profile.siteVisits[origin];
    if (existingSite) {
      existingSite.visitCount += 1;
      existingSite.lastVisitedAt = now;
      if (parsed.pathname === '/' || parsed.pathname === '') {
        existingSite.title = cleanTitle;
        existingSite.url = payload.url;
      }
      if (favicon) existingSite.favicon = favicon;
    } else {
      profile.siteVisits[origin] = {
        url: `${origin}/`,
        origin,
        hostname: parsed.hostname,
        title: cleanTitle,
        favicon,
        visitCount: 1,
        lastVisitedAt: now,
      };
    }

    this.saveProfile(accountId);
  }

  getHistory(accountId: string, query?: string): HistoryEntry[] {
    const profile = this.getProfile(accountId);
    const q = (query || '').trim().toLowerCase();
    if (!q) return profile.history.slice(0, 500);
    return profile.history
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
      )
      .slice(0, 500);
  }

  deleteHistoryItem(accountId: string, id: string): void {
    const profile = this.getProfile(accountId);
    profile.history = profile.history.filter((h) => h.id !== id);
    this.saveProfile(accountId);
  }

  clearHistory(accountId: string): number {
    const profile = this.getProfile(accountId);
    const count = profile.history.length;
    profile.history = [];
    profile.siteVisits = {};
    this.saveProfile(accountId);
    return count;
  }

  getTopSites(accountId: string, limit = 10): TopSiteEntry[] {
    const profile = this.getProfile(accountId);
    const hidden = new Set(profile.hiddenTopSiteOrigins);
    const results: TopSiteEntry[] = [];
    const seenOrigins = new Set<string>();

    for (const pinned of profile.pinnedTopSites) {
      if (hidden.has(pinned.origin)) continue;
      seenOrigins.add(pinned.origin);
      const stats = profile.siteVisits[pinned.origin];
      results.push({
        url: pinned.url,
        origin: pinned.origin,
        hostname: pinned.hostname,
        title: pinned.title,
        favicon:
          pinned.favicon ||
          `https://www.google.com/s2/favicons?domain=${encodeURIComponent(pinned.hostname)}&sz=64`,
        visitCount: stats?.visitCount || 0,
        lastVisitedAt: stats?.lastVisitedAt || 0,
        pinned: true,
      });
    }

    const ranked = Object.values(profile.siteVisits)
      .filter((s) => !hidden.has(s.origin) && !seenOrigins.has(s.origin))
      .sort((a, b) => {
        if (b.visitCount !== a.visitCount) return b.visitCount - a.visitCount;
        return b.lastVisitedAt - a.lastVisitedAt;
      });

    for (const site of ranked) {
      if (results.length >= limit) break;
      seenOrigins.add(site.origin);
      results.push({ ...site, pinned: false });
    }

    if (results.length < 6) {
      for (const starter of DEFAULT_STARTER_SITES) {
        if (results.length >= 6) break;
        if (hidden.has(starter.origin) || seenOrigins.has(starter.origin)) continue;
        seenOrigins.add(starter.origin);
        results.push({ ...starter });
      }
    }

    return results.slice(0, limit);
  }

  pinTopSite(
    accountId: string,
    site: { url: string; title: string; favicon?: string }
  ): TopSiteEntry[] {
    let parsed: URL;
    try {
      parsed = new URL(site.url);
    } catch {
      return this.getTopSites(accountId);
    }
    const profile = this.getProfile(accountId);
    profile.hiddenTopSiteOrigins = profile.hiddenTopSiteOrigins.filter(
      (o) => o !== parsed.origin
    );
    const existsIdx = profile.pinnedTopSites.findIndex((p) => p.origin === parsed.origin);
    if (existsIdx >= 0) {
      profile.pinnedTopSites.splice(existsIdx, 1);
    } else {
      profile.pinnedTopSites.unshift({
        url: site.url,
        origin: parsed.origin,
        hostname: parsed.hostname,
        title: site.title || parsed.hostname,
        favicon: site.favicon,
      });
    }
    this.saveProfile(accountId);
    return this.getTopSites(accountId);
  }

  hideTopSite(accountId: string, origin: string): TopSiteEntry[] {
    const profile = this.getProfile(accountId);
    if (!profile.hiddenTopSiteOrigins.includes(origin)) {
      profile.hiddenTopSiteOrigins.push(origin);
    }
    profile.pinnedTopSites = profile.pinnedTopSites.filter((p) => p.origin !== origin);
    delete profile.siteVisits[origin];
    this.saveProfile(accountId);
    return this.getTopSites(accountId);
  }

  // ===== Bookmarks, Tools List & Read Later List =====

  getBookmarks(accountId: string): BookmarkEntry[] {
    return [...this.getProfile(accountId).bookmarks];
  }

  toggleBookmark(
    accountId: string,
    item: { url: string; title: string; favicon?: string }
  ): { bookmarked: boolean; bookmarks: BookmarkEntry[] } {
    const profile = this.getProfile(accountId);
    const existingIdx = profile.bookmarks.findIndex((b) => b.url === item.url);
    if (existingIdx >= 0) {
      profile.bookmarks.splice(existingIdx, 1);
      this.saveProfile(accountId);
      return { bookmarked: false, bookmarks: [...profile.bookmarks] };
    }
    profile.bookmarks.unshift({
      id: crypto.randomUUID(),
      url: item.url,
      title: (item.title || '').trim() || item.url,
      favicon: item.favicon,
      createdAt: Date.now(),
    });
    this.saveProfile(accountId);
    return { bookmarked: true, bookmarks: [...profile.bookmarks] };
  }

  removeBookmark(accountId: string, id: string): BookmarkEntry[] {
    const profile = this.getProfile(accountId);
    profile.bookmarks = profile.bookmarks.filter((b) => b.id !== id);
    this.saveProfile(accountId);
    return [...profile.bookmarks];
  }

  getToolsList(accountId: string): SavedLinkEntry[] {
    return [...this.getProfile(accountId).toolsList];
  }

  toggleTool(
    accountId: string,
    item: { url: string; title: string; favicon?: string }
  ): { saved: boolean; list: SavedLinkEntry[] } {
    const profile = this.getProfile(accountId);
    const idx = profile.toolsList.findIndex((t) => t.url === item.url);
    if (idx >= 0) {
      profile.toolsList.splice(idx, 1);
      this.saveProfile(accountId);
      return { saved: false, list: [...profile.toolsList] };
    }
    profile.toolsList.unshift({
      id: crypto.randomUUID(),
      url: item.url,
      title: (item.title || '').trim() || item.url,
      favicon: item.favicon,
      createdAt: Date.now(),
    });
    this.saveProfile(accountId);
    return { saved: true, list: [...profile.toolsList] };
  }

  removeTool(accountId: string, id: string): SavedLinkEntry[] {
    const profile = this.getProfile(accountId);
    profile.toolsList = profile.toolsList.filter((t) => t.id !== id);
    this.saveProfile(accountId);
    return [...profile.toolsList];
  }

  getReadLaterList(accountId: string): SavedLinkEntry[] {
    return [...this.getProfile(accountId).readLaterList];
  }

  toggleReadLater(
    accountId: string,
    item: { url: string; title: string; favicon?: string }
  ): { saved: boolean; list: SavedLinkEntry[] } {
    const profile = this.getProfile(accountId);
    const idx = profile.readLaterList.findIndex((t) => t.url === item.url);
    if (idx >= 0) {
      profile.readLaterList.splice(idx, 1);
      this.saveProfile(accountId);
      return { saved: false, list: [...profile.readLaterList] };
    }
    profile.readLaterList.unshift({
      id: crypto.randomUUID(),
      url: item.url,
      title: (item.title || '').trim() || item.url,
      favicon: item.favicon,
      createdAt: Date.now(),
    });
    this.saveProfile(accountId);
    return { saved: true, list: [...profile.readLaterList] };
  }

  removeReadLater(accountId: string, id: string): SavedLinkEntry[] {
    const profile = this.getProfile(accountId);
    profile.readLaterList = profile.readLaterList.filter((t) => t.id !== id);
    this.saveProfile(accountId);
    return [...profile.readLaterList];
  }

  // ===== Workspace Profiles (預設 / 工作 / 休閒 / 開發 / 學習 + 自訂) =====

  getWorkspaces(accountId: string): { workspaces: WorkspaceProfile[]; activeWorkspaceId: string } {
    const p = this.getProfile(accountId);
    return {
      workspaces: p.workspaces.map((w) => ({
        ...w,
        leftShortcuts: [...w.leftShortcuts],
        rightShortcuts: [...w.rightShortcuts],
      })),
      activeWorkspaceId: p.activeWorkspaceId,
    };
  }

  selectWorkspace(accountId: string, workspaceId: string) {
    const p = this.getProfile(accountId);
    if (p.workspaces.some((w) => w.id === workspaceId)) {
      p.activeWorkspaceId = workspaceId;
      this.saveProfile(accountId);
    }
    return this.getWorkspaces(accountId);
  }

  createWorkspace(accountId: string, payload: { name: string; icon: string; color: string }) {
    const p = this.getProfile(accountId);
    const name = payload.name.trim() || '自訂設定檔';
    const created: WorkspaceProfile = {
      id: `ws-${crypto.randomUUID()}`,
      name,
      icon: payload.icon || 'sparkles',
      color: payload.color || '#38bdf8',
      isBuiltin: false,
      leftShortcuts: [],
      rightShortcuts: [],
    };
    p.workspaces.push(created);
    p.activeWorkspaceId = created.id;
    this.saveProfile(accountId);
    return this.getWorkspaces(accountId);
  }

  updateWorkspace(
    accountId: string,
    payload: { id: string; name?: string; icon?: string; color?: string }
  ): WorkspaceProfile[] {
    const p = this.getProfile(accountId);
    const target = p.workspaces.find((w) => w.id === payload.id);
    if (target) {
      if (typeof payload.name === 'string' && payload.name.trim()) target.name = payload.name.trim();
      if (typeof payload.icon === 'string' && payload.icon.trim()) target.icon = payload.icon.trim();
      if (typeof payload.color === 'string' && payload.color.trim()) target.color = payload.color.trim();
      this.saveProfile(accountId);
    }
    return this.getWorkspaces(accountId).workspaces;
  }

  deleteWorkspace(accountId: string, workspaceId: string) {
    const p = this.getProfile(accountId);
    if (workspaceId === 'default' || p.workspaces.length <= 1) {
      return this.getWorkspaces(accountId);
    }
    p.workspaces = p.workspaces.filter((w) => w.id !== workspaceId);
    if (p.activeWorkspaceId === workspaceId) {
      p.activeWorkspaceId = p.workspaces[0].id;
    }
    this.saveProfile(accountId);
    return this.getWorkspaces(accountId);
  }

  addWorkspaceShortcut(
    accountId: string,
    payload: { workspaceId: string; side: 'left' | 'right'; title: string; url: string }
  ): WorkspaceProfile[] {
    const p = this.getProfile(accountId);
    const ws = p.workspaces.find((w) => w.id === payload.workspaceId);
    if (!ws) return this.getWorkspaces(accountId).workspaces;

    let normalizedUrl = payload.url.trim();
    if (!normalizedUrl) return this.getWorkspaces(accountId).workspaces;
    if (!/^https?:\/\//i.test(normalizedUrl)) normalizedUrl = `https://${normalizedUrl}`;

    let hostname = normalizedUrl;
    try {
      hostname = new URL(normalizedUrl).hostname;
    } catch {
      // keep raw
    }

    const entry = {
      id: crypto.randomUUID(),
      side: payload.side,
      title: payload.title.trim() || hostname,
      url: normalizedUrl,
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`,
    };
    if (payload.side === 'left') ws.leftShortcuts.push(entry);
    else ws.rightShortcuts.push(entry);

    this.saveProfile(accountId);
    return this.getWorkspaces(accountId).workspaces;
  }

  removeWorkspaceShortcut(
    accountId: string,
    payload: { workspaceId: string; side: 'left' | 'right'; shortcutId: string }
  ): WorkspaceProfile[] {
    const p = this.getProfile(accountId);
    const ws = p.workspaces.find((w) => w.id === payload.workspaceId);
    if (!ws) return this.getWorkspaces(accountId).workspaces;

    if (payload.side === 'left') {
      ws.leftShortcuts = ws.leftShortcuts.filter((s) => s.id !== payload.shortcutId);
    } else {
      ws.rightShortcuts = ws.rightShortcuts.filter((s) => s.id !== payload.shortcutId);
    }
    this.saveProfile(accountId);
    return this.getWorkspaces(accountId).workspaces;
  }

  // ===== Home Customization (Discord-Unlocked Background / Music / RPC Widget) =====

  getHomeCustomization(accountId: string): HomeCustomization {
    const h = this.getProfile(accountId).homeCustomization;
    return { ...h, localTracks: [...h.localTracks] };
  }

  updateHomeCustomization(
    accountId: string,
    partial: Partial<HomeCustomization>
  ): HomeCustomization {
    const p = this.getProfile(accountId);
    p.homeCustomization = {
      ...p.homeCustomization,
      ...partial,
      localTracks: partial.localTracks ?? p.homeCustomization.localTracks,
    };
    this.saveProfile(accountId);
    return this.getHomeCustomization(accountId);
  }

  addLocalAudioTracks(accountId: string, tracks: LocalAudioTrack[]): HomeCustomization {
    const p = this.getProfile(accountId);
    p.homeCustomization.localTracks.push(...tracks);
    this.saveProfile(accountId);
    return this.getHomeCustomization(accountId);
  }

  removeLocalAudioTrack(accountId: string, trackId: string): HomeCustomization {
    const p = this.getProfile(accountId);
    const removed = p.homeCustomization.localTracks.find((t) => t.id === trackId);
    p.homeCustomization.localTracks = p.homeCustomization.localTracks.filter(
      (t) => t.id !== trackId
    );
    if (removed && removed.filePath.startsWith(this.mediaDir) && fs.existsSync(removed.filePath)) {
      try {
        fs.unlinkSync(removed.filePath);
      } catch {
        // ignore
      }
    }
    this.saveProfile(accountId);
    return this.getHomeCustomization(accountId);
  }

  // ===== Discord RPC Config =====

  getDiscordRpcConfig(accountId: string): DiscordRpcConfig {
    const cfg = this.getProfile(accountId).discordRpcConfig;
    return {
      ...cfg,
      clientId: cfg.clientId || this.getOAuthSecrets().discordClientId,
    };
  }

  updateDiscordRpcConfig(
    accountId: string,
    partial: Partial<DiscordRpcConfig>
  ): DiscordRpcConfig {
    const p = this.getProfile(accountId);
    p.discordRpcConfig = {
      ...p.discordRpcConfig,
      ...partial,
    };
    this.saveProfile(accountId);
    return this.getDiscordRpcConfig(accountId);
  }

  // ===== Downloads =====

  getDownloads(accountId: string): DownloadItemInfo[] {
    const list = this.getProfile(accountId).downloads;
    return list.map((d) => ({
      ...d,
      exists: d.savePath ? fs.existsSync(d.savePath) : false,
    }));
  }

  upsertDownload(accountId: string, item: DownloadItemInfo): void {
    const profile = this.getProfile(accountId);
    const idx = profile.downloads.findIndex((d) => d.id === item.id);
    if (idx >= 0) {
      profile.downloads[idx] = { ...item };
    } else {
      profile.downloads.unshift({ ...item });
      if (profile.downloads.length > 60) {
        profile.downloads.length = 60;
      }
    }
    this.saveProfile(accountId);
  }

  removeDownload(accountId: string, id: string): void {
    const profile = this.getProfile(accountId);
    profile.downloads = profile.downloads.filter((d) => d.id !== id);
    this.saveProfile(accountId);
  }

  clearCompletedDownloads(accountId: string): void {
    const profile = this.getProfile(accountId);
    profile.downloads = profile.downloads.filter(
      (d) => d.state === 'progressing' || d.state === 'paused'
    );
    this.saveProfile(accountId);
  }

  getBaseDir(): string {
    return this.baseDir;
  }

  // ===== Encrypted Password Vault (OS safeStorage + AES-256-GCM fallback) =====

  private getOrCreateVaultKey(): Buffer {
    const keyPath = path.join(this.baseDir, 'vault.key');
    if (fs.existsSync(keyPath)) {
      const hex = fs.readFileSync(keyPath, 'utf-8').trim();
      if (hex.length === 64) return Buffer.from(hex, 'hex');
    }
    const key = crypto.randomBytes(32);
    fs.writeFileSync(keyPath, key.toString('hex'), { encoding: 'utf-8', mode: 0o600 });
    return key;
  }

  private encryptVaultPassword(plain: string): {
    passwordEnc?: string;
    passwordAes?: string;
  } {
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        return { passwordEnc: safeStorage.encryptString(plain).toString('base64') };
      }
    } catch {
      // Fall through to AES-256-GCM
    }
    const key = this.getOrCreateVaultKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      passwordAes: Buffer.concat([iv, tag, enc]).toString('base64'),
    };
  }

  private decryptVaultPassword(rec: StoredPasswordRecord): string {
    if (rec.passwordEnc) {
      try {
        if (safeStorage && safeStorage.isEncryptionAvailable()) {
          return safeStorage.decryptString(Buffer.from(rec.passwordEnc, 'base64'));
        }
      } catch {
        // ignore
      }
    }
    if (rec.passwordAes) {
      try {
        const raw = Buffer.from(rec.passwordAes, 'base64');
        const iv = raw.subarray(0, 12);
        const tag = raw.subarray(12, 28);
        const enc = raw.subarray(28);
        const key = this.getOrCreateVaultKey();
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
      } catch {
        // ignore
      }
    }
    return rec.passwordPlain || '';
  }

  private toPublicPassword(rec: StoredPasswordRecord): SavedPasswordPublic {
    return {
      id: rec.id,
      origin: rec.origin,
      url: rec.url,
      siteTitle: rec.siteTitle,
      username: rec.username,
      createdAt: rec.createdAt,
      updatedAt: rec.updatedAt,
    };
  }

  private normalizeOrigin(raw: string): string {
    try {
      const u = new URL(raw.includes('://') ? raw : `https://${raw}`);
      return u.origin.toLowerCase();
    } catch {
      return raw.trim().toLowerCase();
    }
  }

  listSavedPasswords(accountId: string, query?: string): SavedPasswordPublic[] {
    const list = this.getProfile(accountId).savedPasswords;
    const q = (query || '').trim().toLowerCase();
    const filtered = q
      ? list.filter(
          (p) =>
            p.origin.toLowerCase().includes(q) ||
            p.siteTitle.toLowerCase().includes(q) ||
            p.username.toLowerCase().includes(q)
        )
      : list;
    return filtered.map((p) => this.toPublicPassword(p));
  }

  getSavedPasswordsCount(accountId: string): number {
    return this.getProfile(accountId).savedPasswords.length;
  }

  getSavedPasswordsForOriginPublic(accountId: string, rawUrlOrOrigin: string): SavedPasswordPublic[] {
    if (!rawUrlOrOrigin || !/^https?:\/\//i.test(rawUrlOrOrigin)) return [];
    const origin = this.normalizeOrigin(rawUrlOrOrigin);
    return this.getProfile(accountId)
      .savedPasswords.filter((p) => p.origin === origin)
      .map((p) => this.toPublicPassword(p));
  }

  getCredentialsForOrigin(
    accountId: string,
    rawOrigin: string
  ): Array<{ id: string; username: string; password: string }> {
    const origin = this.normalizeOrigin(rawOrigin);
    return this.getProfile(accountId)
      .savedPasswords.filter((p) => p.origin === origin)
      .map((p) => ({
        id: p.id,
        username: p.username,
        password: this.decryptVaultPassword(p),
      }))
      .filter((c) => Boolean(c.password));
  }

  revealSavedPassword(accountId: string, id: string): { ok: boolean; password?: string } {
    const rec = this.getProfile(accountId).savedPasswords.find((p) => p.id === id);
    if (!rec) return { ok: false };
    return { ok: true, password: this.decryptVaultPassword(rec) };
  }

  findExistingPasswordMatch(
    accountId: string,
    rawOrigin: string,
    username: string
  ): { id: string; password: string } | null {
    const origin = this.normalizeOrigin(rawOrigin);
    const cleanUser = username.trim().toLowerCase();
    const rec = this.getProfile(accountId).savedPasswords.find(
      (p) => p.origin === origin && p.username.trim().toLowerCase() === cleanUser
    );
    if (!rec) return null;
    return { id: rec.id, password: this.decryptVaultPassword(rec) };
  }

  savePassword(
    accountId: string,
    payload: {
      id?: string;
      origin: string;
      url: string;
      siteTitle: string;
      username: string;
      password: string;
    }
  ): SavedPasswordPublic {
    const profile = this.getProfile(accountId);
    const origin = this.normalizeOrigin(payload.origin || payload.url);
    const now = Date.now();
    const encrypted = this.encryptVaultPassword(payload.password);

    const existingIdx = payload.id
      ? profile.savedPasswords.findIndex((p) => p.id === payload.id)
      : profile.savedPasswords.findIndex(
          (p) =>
            p.origin === origin &&
            p.username.trim().toLowerCase() === payload.username.trim().toLowerCase()
        );

    let saved: StoredPasswordRecord;
    if (existingIdx >= 0) {
      const prev = profile.savedPasswords[existingIdx];
      saved = {
        ...prev,
        origin,
        url: payload.url || prev.url || origin,
        siteTitle: payload.siteTitle || prev.siteTitle || origin,
        username: payload.username.trim(),
        passwordEnc: encrypted.passwordEnc,
        passwordAes: encrypted.passwordAes,
        passwordPlain: undefined,
        updatedAt: now,
      };
      profile.savedPasswords.splice(existingIdx, 1);
      profile.savedPasswords.unshift(saved);
    } else {
      saved = {
        id: crypto.randomUUID(),
        origin,
        url: payload.url || origin,
        siteTitle: payload.siteTitle || origin,
        username: payload.username.trim(),
        passwordEnc: encrypted.passwordEnc,
        passwordAes: encrypted.passwordAes,
        createdAt: now,
        updatedAt: now,
      };
      profile.savedPasswords.unshift(saved);
    }

    // If user explicitly saves a password for an origin, remove it from never-save list
    profile.neverSavePasswordOrigins = profile.neverSavePasswordOrigins.filter((o) => o !== origin);
    this.saveProfile(accountId);
    return this.toPublicPassword(saved);
  }

  removeSavedPassword(accountId: string, id: string): SavedPasswordPublic[] {
    const profile = this.getProfile(accountId);
    profile.savedPasswords = profile.savedPasswords.filter((p) => p.id !== id);
    this.saveProfile(accountId);
    return this.listSavedPasswords(accountId);
  }

  listNeverSavePasswordOrigins(accountId: string): string[] {
    return [...this.getProfile(accountId).neverSavePasswordOrigins];
  }

  isNeverSavePasswordOrigin(accountId: string, rawOrigin: string): boolean {
    const origin = this.normalizeOrigin(rawOrigin);
    return this.getProfile(accountId).neverSavePasswordOrigins.includes(origin);
  }

  addNeverSavePasswordOrigin(accountId: string, rawOrigin: string): string[] {
    const profile = this.getProfile(accountId);
    const origin = this.normalizeOrigin(rawOrigin);
    if (origin && !profile.neverSavePasswordOrigins.includes(origin)) {
      profile.neverSavePasswordOrigins.unshift(origin);
      this.saveProfile(accountId);
    }
    return [...profile.neverSavePasswordOrigins];
  }

  removeNeverSavePasswordOrigin(accountId: string, rawOrigin: string): string[] {
    const profile = this.getProfile(accountId);
    const origin = this.normalizeOrigin(rawOrigin);
    profile.neverSavePasswordOrigins = profile.neverSavePasswordOrigins.filter((o) => o !== origin);
    this.saveProfile(accountId);
    return [...profile.neverSavePasswordOrigins];
  }
}
