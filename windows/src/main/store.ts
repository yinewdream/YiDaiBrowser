import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { app, safeStorage } from 'electron';
import {
  BookmarkEntry,
  BrowserSettings,
  DownloadItemInfo,
  HistoryEntry,
  OAuthConfigPublic,
  OAuthConfigUpdate,
  TopSiteEntry,
  UserAccount,
} from '../shared/types';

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
  downloads: DownloadItemInfo[];
}

export const GUEST_ACCOUNT_ID = 'guest';

const DEFAULT_SETTINGS: BrowserSettings = {
  theme: 'dark',
  searchEngine: 'google',
  imageSearchEngine: 'google_lens',
  adBlockEnabled: true,
  hudPinned: false,
  downloadDockVisible: true,
  customAdBlockDomains: [],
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
  private readonly accountsPath: string;
  private readonly oauthPath: string;
  private accountsState: AccountsFile;
  private profileCache = new Map<string, ProfileData>();
  private oauthState: StoredOAuthFile;

  constructor(customBaseDir?: string) {
    this.baseDir = customBaseDir || path.join(app.getPath('userData'), 'yidai-data');
    this.profilesDir = path.join(this.baseDir, 'profiles');
    this.accountsPath = path.join(this.baseDir, 'accounts.json');
    this.oauthPath = path.join(this.baseDir, 'oauth.json');

    fs.mkdirSync(this.profilesDir, { recursive: true });
    this.accountsState = this.loadAccounts();
    this.oauthState = this.loadOAuth();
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
      // Fallback to plain local config when OS keyring unavailable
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
      this.oauthState.discordClientId.trim() || (process.env.DISCORD_CLIENT_ID || '').trim();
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

    const fallback: ProfileData = {
      settings: { ...DEFAULT_SETTINGS },
      history: [],
      siteVisits: {},
      pinnedTopSites: [],
      hiddenTopSiteOrigins: [],
      bookmarks: [],
      downloads: [],
    };
    const loaded = this.readJsonSafe<ProfileData>(this.getProfilePath(accountId), fallback);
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
      downloads: Array.isArray(loaded.downloads) ? loaded.downloads : [],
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
    // Ignore local OAuth callback URLs
    if (parsed.hostname === '127.0.0.1' && parsed.pathname.startsWith('/auth/')) return;

    const profile = this.getProfile(accountId);
    const now = Date.now();
    const cleanTitle = (payload.title || '').trim() || parsed.hostname;
    const favicon =
      payload.favicon ||
      `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`;

    // Deduplicate immediate consecutive visits to the exact same URL within 10s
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

    // Aggregate top sites by origin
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

    // 1. Pinned sites first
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

    // 2. Auto-ranked frequent sites from non-Ninja browsing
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

    // 3. Fill with starter sites only when user has fewer than 6 sites so home looks vibrant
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

  // ===== Bookmarks =====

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
}
