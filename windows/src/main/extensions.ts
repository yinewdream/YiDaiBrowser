import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { BrowserWindow, Session } from 'electron';
import { ChromeExtensionInfo } from '../shared/types';

interface ExtensionRegistryFile {
  extensions: ChromeExtensionInfo[];
}

/**
 * Extracts a 32-char Chrome Web Store extension ID ([a-p]{32}) from a URL or raw ID.
 */
export function parseChromeExtensionId(rawInput: string): string | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  if (/^[a-p]{32}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }

  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host.includes('chromewebstore.google.com') || host.includes('chrome.google.com')) {
      const segments = u.pathname.split('/').filter(Boolean);
      for (let i = segments.length - 1; i >= 0; i--) {
        if (/^[a-p]{32}$/i.test(segments[i])) {
          return segments[i].toLowerCase();
        }
      }
    }
  } catch {
    // fallback regex below
  }

  const m = trimmed.match(/(?:^|[/=?&])([a-p]{32})(?:$|[/=?&#])/i);
  return m ? m[1].toLowerCase() : null;
}

/**
 * Strips CRX2 or CRX3 binary header and returns the embedded ZIP payload buffer.
 */
export function stripCrxHeader(buf: Buffer): Buffer {
  if (buf.length < 16) {
    throw new Error('插件檔案損毀或大小不正確。');
  }

  // CRX magic: "Cr24" (0x43 0x72 0x32 0x34)
  if (buf[0] === 0x43 && buf[1] === 0x72 && buf[2] === 0x32 && buf[3] === 0x34) {
    const version = buf.readUInt32LE(4);
    if (version === 3) {
      const headerSize = buf.readUInt32LE(8);
      const zipStart = 12 + headerSize;
      if (zipStart >= buf.length) throw new Error('CRX3 標頭長度異常。');
      return buf.subarray(zipStart);
    }
    if (version === 2) {
      const pubKeyLen = buf.readUInt32LE(8);
      const sigLen = buf.readUInt32LE(12);
      const zipStart = 16 + pubKeyLen + sigLen;
      if (zipStart >= buf.length) throw new Error('CRX2 標頭長度異常。');
      return buf.subarray(zipStart);
    }
    throw new Error(`不支援的 CRX 格式版本：v${version}`);
  }

  // Plain ZIP ("PK\x03\x04")
  const pkIdx = buf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (pkIdx >= 0) {
    return buf.subarray(pkIdx);
  }
  throw new Error('檔案不是有效的 Chrome .crx 或 .zip 壓縮檔。');
}

/**
 * Pure Node.js ZIP extractor (STORED + DEFLATE) with zip-slip protection. Zero native addons.
 */
export function extractZipBufferToDir(zipBuf: Buffer, destDir: string): void {
  // Find End of Central Directory record (0x06054b50) scanning from end
  const minEocdSize = 22;
  const maxSearch = Math.min(zipBuf.length, 65557);
  let eocdOffset = -1;
  for (let i = zipBuf.length - minEocdSize; i >= zipBuf.length - maxSearch; i--) {
    if (
      zipBuf[i] === 0x50 &&
      zipBuf[i + 1] === 0x4b &&
      zipBuf[i + 2] === 0x05 &&
      zipBuf[i + 3] === 0x06
    ) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('無法解析插件壓縮檔（找不到 ZIP 目錄結尾）。');
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  fs.mkdirSync(destDir, { recursive: true });
  const resolvedDest = path.resolve(destDir);

  let pos = cdOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > zipBuf.length) break;
    const sig = zipBuf.readUInt32LE(pos);
    if (sig !== 0x02014b50) break;

    const method = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);

    const entryName = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    const normalized = entryName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..')) continue;

    const targetPath = path.resolve(resolvedDest, normalized);
    if (!targetPath.startsWith(resolvedDest + path.sep) && targetPath !== resolvedDest) {
      continue;
    }

    if (normalized.endsWith('/')) {
      fs.mkdirSync(targetPath, { recursive: true });
      continue;
    }

    if (localHeaderOffset + 30 > zipBuf.length) continue;
    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressed = zipBuf.subarray(dataStart, dataStart + compressedSize);

    let output: Buffer;
    if (method === 0) {
      output = compressed;
    } else if (method === 8) {
      output = zlib.inflateRawSync(compressed);
    } else {
      throw new Error(`不支援的 ZIP 壓縮方式 (${method})：${normalized}`);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, output);
  }
}

function readJsonClean(filePath: string): Record<string, unknown> {
  const raw = fs.readFileSync(filePath, 'utf-8').replace(/^\uFEFF/, '');
  return JSON.parse(raw) as Record<string, unknown>;
}

function resolveLocalizedString(
  raw: string,
  extDir: string,
  defaultLocale?: string
): string {
  const match = raw.match(/^__MSG_([A-Za-z0-9_@]+)__$/);
  if (!match) return raw;
  const key = match[1];

  const localesToTry = Array.from(
    new Set(['zh_TW', 'zh_CN', 'zh', defaultLocale || '', 'en', 'en_US'].filter(Boolean))
  );

  for (const loc of localesToTry) {
    const msgPath = path.join(extDir, '_locales', loc, 'messages.json');
    if (!fs.existsSync(msgPath)) continue;
    try {
      const msgs = readJsonClean(msgPath) as Record<string, { message?: string }>;
      const direct = msgs[key]?.message;
      if (direct) return direct;
      const lowerKey = key.toLowerCase();
      for (const [k, v] of Object.entries(msgs)) {
        if (k.toLowerCase() === lowerKey && v?.message) return v.message;
      }
    } catch {
      // try next locale
    }
  }
  return raw;
}

function readExtensionMetadata(extDir: string): {
  name: string;
  version: string;
  description: string;
  iconDataUrl?: string;
  popupPage?: string;
  optionsPage?: string;
} {
  const manifestPath = path.join(extDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('資料夾內找不到 manifest.json，這不是有效的 Chrome 插件。');
  }
  const manifest = readJsonClean(manifestPath);
  const defaultLocale = typeof manifest.default_locale === 'string' ? manifest.default_locale : undefined;

  const rawName = typeof manifest.name === 'string' ? manifest.name : path.basename(extDir);
  const rawDesc = typeof manifest.description === 'string' ? manifest.description : '';
  const name = resolveLocalizedString(rawName, extDir, defaultLocale);
  const description = resolveLocalizedString(rawDesc, extDir, defaultLocale);
  const version = typeof manifest.version === 'string' ? manifest.version : '1.0.0';

  // Extract popup page (Manifest V3 action OR V2 browser_action / page_action)
  const actionObj = (manifest.action || manifest.browser_action || manifest.page_action) as
    | Record<string, unknown>
    | undefined;
  const popupPage =
    typeof actionObj?.default_popup === 'string' ? actionObj.default_popup.replace(/^\/+/, '') : undefined;

  // Extract options page
  const optionsUi = manifest.options_ui as Record<string, unknown> | undefined;
  const optionsPage =
    typeof optionsUi?.page === 'string'
      ? optionsUi.page.replace(/^\/+/, '')
      : typeof manifest.options_page === 'string'
        ? manifest.options_page.replace(/^\/+/, '')
        : undefined;

  // Pick best icon and convert to inline data URL for fast HUD rendering
  let iconRelPath = '';
  const iconMaps = [
    manifest.icons as Record<string, string> | undefined,
    typeof actionObj?.default_icon === 'object'
      ? (actionObj.default_icon as Record<string, string>)
      : undefined,
  ];
  for (const map of iconMaps) {
    if (!map) continue;
    for (const sz of ['128', '64', '48', '32', '16']) {
      if (typeof map[sz] === 'string') {
        iconRelPath = map[sz];
        break;
      }
    }
    if (!iconRelPath) {
      const first = Object.values(map).find((v) => typeof v === 'string');
      if (first) iconRelPath = first;
    }
    if (iconRelPath) break;
  }
  if (!iconRelPath && typeof actionObj?.default_icon === 'string') {
    iconRelPath = actionObj.default_icon;
  }

  let iconDataUrl: string | undefined;
  if (iconRelPath) {
    const fullIconPath = path.join(extDir, iconRelPath.replace(/^\/+/, ''));
    if (fs.existsSync(fullIconPath)) {
      try {
        const ext = path.extname(fullIconPath).toLowerCase();
        const mime =
          ext === '.svg'
            ? 'image/svg+xml'
            : ext === '.jpg' || ext === '.jpeg'
              ? 'image/jpeg'
              : ext === '.webp'
                ? 'image/webp'
                : 'image/png';
        iconDataUrl = `data:${mime};base64,${fs.readFileSync(fullIconPath).toString('base64')}`;
      } catch {
        // ignore icon failure
      }
    }
  }

  return { name, version, description, iconDataUrl, popupPage, optionsPage };
}

function findManifestRootDir(extractedDir: string): string {
  if (fs.existsSync(path.join(extractedDir, 'manifest.json'))) {
    return extractedDir;
  }
  // Handle ZIPs that wrap files inside a single top-level folder
  const entries = fs.readdirSync(extractedDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const candidate = path.join(extractedDir, entry.name);
      if (fs.existsSync(path.join(candidate, 'manifest.json'))) {
        return candidate;
      }
    }
  }
  throw new Error('壓縮檔內找不到 manifest.json，請確認這是 Google Chrome 插件。');
}

export class ChromeExtensionManager {
  private readonly extBaseDir: string;
  private readonly registryPath: string;
  private registry: ExtensionRegistryFile;
  private popupWindows = new Map<string, BrowserWindow>();

  constructor(baseDataDir: string) {
    this.extBaseDir = path.join(baseDataDir, 'extensions');
    this.registryPath = path.join(this.extBaseDir, 'registry.json');
    fs.mkdirSync(this.extBaseDir, { recursive: true });
    this.registry = this.loadRegistry();
  }

  private loadRegistry(): ExtensionRegistryFile {
    try {
      if (fs.existsSync(this.registryPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.registryPath, 'utf-8')) as ExtensionRegistryFile;
        if (Array.isArray(parsed.extensions)) {
          return {
            extensions: parsed.extensions.filter((e) => e.dirPath && fs.existsSync(e.dirPath)),
          };
        }
      }
    } catch {
      // ignore corrupted registry
    }
    return { extensions: [] };
  }

  private saveRegistry(): void {
    const tmp = `${this.registryPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.registry, null, 2), 'utf-8');
    fs.renameSync(tmp, this.registryPath);
  }

  listExtensions(): ChromeExtensionInfo[] {
    return this.registry.extensions.map((e) => ({ ...e }));
  }

  async attachToSession(targetSession: Session): Promise<void> {
    let changed = false;
    for (const ext of this.registry.extensions) {
      if (!ext.enabled) continue;
      if (!fs.existsSync(ext.dirPath)) {
        ext.loadError = '找不到插件資料夾';
        changed = true;
        continue;
      }
      try {
        const existing = targetSession
          .getAllExtensions()
          .find((loaded) => loaded.path === ext.dirPath || loaded.id === ext.runtimeId);
        if (existing) {
          ext.runtimeId = existing.id;
          ext.loadError = undefined;
          continue;
        }
        const loaded = await targetSession.loadExtension(ext.dirPath, { allowFileAccess: true });
        ext.runtimeId = loaded.id;
        ext.loadError = undefined;
        changed = true;
      } catch (err) {
        ext.loadError = err instanceof Error ? err.message : '載入插件失敗';
        changed = true;
      }
    }
    if (changed) this.saveRegistry();
  }

  private async loadSingleIntoSessions(ext: ChromeExtensionInfo, sessions: Session[]): Promise<void> {
    for (const s of sessions) {
      try {
        const existing = s
          .getAllExtensions()
          .find((loaded) => loaded.path === ext.dirPath || loaded.id === ext.runtimeId);
        if (existing) {
          ext.runtimeId = existing.id;
          ext.loadError = undefined;
          continue;
        }
        const loaded = await s.loadExtension(ext.dirPath, { allowFileAccess: true });
        ext.runtimeId = loaded.id;
        ext.loadError = undefined;
      } catch (err) {
        ext.loadError = err instanceof Error ? err.message : '載入插件失敗';
      }
    }
  }

  private unloadFromSessions(ext: ChromeExtensionInfo, sessions: Session[]): void {
    for (const s of sessions) {
      try {
        const loaded = s
          .getAllExtensions()
          .find((e) => e.id === ext.runtimeId || e.path === ext.dirPath);
        if (loaded) {
          s.removeExtension(loaded.id);
        }
      } catch {
        // ignore
      }
    }
  }

  async installFromWebStore(
    urlOrId: string,
    sessions: Session[]
  ): Promise<{ ok: boolean; extension?: ChromeExtensionInfo; error?: string }> {
    const extId = parseChromeExtensionId(urlOrId);
    if (!extId) {
      return {
        ok: false,
        error: '請貼上正確的 Chrome 線上應用程式商店網址，或 32 碼英文字母插件 ID。',
      };
    }

    const chromeVer = process.versions.chrome || '130.0.6723.191';
    const downloadUrl = `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${encodeURIComponent(
      chromeVer
    )}&acceptformat=crx2,crx3&x=id%3D${extId}%26installsource%3Dondemand%26uc`;

    try {
      const res = await fetch(downloadUrl, {
        redirect: 'follow',
        headers: {
          'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVer} Safari/537.36`,
        },
      });
      if (!res.ok) {
        return {
          ok: false,
          error: `無法從 Chrome 商店下載此插件（HTTP ${res.status}），請確認插件 ID 正確或改用本地 .crx/.zip 安裝。`,
        };
      }
      const crxBuffer = Buffer.from(await res.arrayBuffer());
      const zipBuffer = stripCrxHeader(crxBuffer);

      const targetDir = path.join(this.extBaseDir, extId);
      if (fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
      extractZipBufferToDir(zipBuffer, targetDir);
      const manifestRoot = findManifestRootDir(targetDir);
      const meta = readExtensionMetadata(manifestRoot);

      const existingIdx = this.registry.extensions.findIndex((e) => e.id === extId);
      if (existingIdx >= 0) {
        this.unloadFromSessions(this.registry.extensions[existingIdx], sessions);
      }

      const info: ChromeExtensionInfo = {
        id: extId,
        runtimeId: extId,
        name: meta.name,
        version: meta.version,
        description: meta.description,
        dirPath: manifestRoot,
        enabled: true,
        iconDataUrl: meta.iconDataUrl,
        popupPage: meta.popupPage,
        optionsPage: meta.optionsPage,
        source: 'webstore',
        storeUrl: `https://chromewebstore.google.com/detail/${extId}`,
        installedAt: Date.now(),
      };

      await this.loadSingleIntoSessions(info, sessions);
      if (existingIdx >= 0) {
        this.registry.extensions[existingIdx] = info;
      } else {
        this.registry.extensions.unshift(info);
      }
      this.saveRegistry();
      return { ok: true, extension: { ...info } };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '安裝 Chrome 插件失敗。',
      };
    }
  }

  async installFromArchiveFile(
    filePath: string,
    sessions: Session[]
  ): Promise<{ ok: boolean; extension?: ChromeExtensionInfo; error?: string }> {
    try {
      const rawBuf = fs.readFileSync(filePath);
      const zipBuf = stripCrxHeader(rawBuf);
      const extId = `crx-${crypto.randomUUID().slice(0, 12)}`;
      const targetDir = path.join(this.extBaseDir, extId);
      extractZipBufferToDir(zipBuf, targetDir);
      const manifestRoot = findManifestRootDir(targetDir);
      const meta = readExtensionMetadata(manifestRoot);

      const info: ChromeExtensionInfo = {
        id: extId,
        runtimeId: extId,
        name: meta.name,
        version: meta.version,
        description: meta.description,
        dirPath: manifestRoot,
        enabled: true,
        iconDataUrl: meta.iconDataUrl,
        popupPage: meta.popupPage,
        optionsPage: meta.optionsPage,
        source: 'crx',
        installedAt: Date.now(),
      };

      await this.loadSingleIntoSessions(info, sessions);
      this.registry.extensions.unshift(info);
      this.saveRegistry();
      return { ok: true, extension: { ...info } };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '解析 .crx / .zip 檔案失敗。',
      };
    }
  }

  async installFromFolder(
    folderPath: string,
    sessions: Session[]
  ): Promise<{ ok: boolean; extension?: ChromeExtensionInfo; error?: string }> {
    try {
      const manifestRoot = findManifestRootDir(folderPath);
      const meta = readExtensionMetadata(manifestRoot);

      const existingIdx = this.registry.extensions.findIndex((e) => e.dirPath === manifestRoot);
      if (existingIdx >= 0) {
        this.unloadFromSessions(this.registry.extensions[existingIdx], sessions);
      }

      const extId =
        existingIdx >= 0
          ? this.registry.extensions[existingIdx].id
          : `local-${crypto.randomUUID().slice(0, 12)}`;

      const info: ChromeExtensionInfo = {
        id: extId,
        runtimeId: extId,
        name: meta.name,
        version: meta.version,
        description: meta.description,
        dirPath: manifestRoot,
        enabled: true,
        iconDataUrl: meta.iconDataUrl,
        popupPage: meta.popupPage,
        optionsPage: meta.optionsPage,
        source: 'local',
        installedAt: Date.now(),
      };

      await this.loadSingleIntoSessions(info, sessions);
      if (existingIdx >= 0) {
        this.registry.extensions[existingIdx] = info;
      } else {
        this.registry.extensions.unshift(info);
      }
      this.saveRegistry();
      return { ok: true, extension: { ...info } };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '載入插件資料夾失敗。',
      };
    }
  }

  async toggleEnabled(
    id: string,
    enabled: boolean,
    sessions: Session[]
  ): Promise<{ ok: boolean; extensions: ChromeExtensionInfo[]; error?: string }> {
    const ext = this.registry.extensions.find((e) => e.id === id);
    if (!ext) return { ok: false, extensions: this.listExtensions(), error: '找不到此插件。' };

    ext.enabled = enabled;
    if (enabled) {
      await this.loadSingleIntoSessions(ext, sessions);
    } else {
      this.unloadFromSessions(ext, sessions);
      ext.loadError = undefined;
    }
    this.saveRegistry();
    return { ok: true, extensions: this.listExtensions(), error: ext.loadError };
  }

  removeExtension(id: string, sessions: Session[]): { ok: boolean; extensions: ChromeExtensionInfo[] } {
    const idx = this.registry.extensions.findIndex((e) => e.id === id);
    if (idx < 0) return { ok: false, extensions: this.listExtensions() };

    const [removed] = this.registry.extensions.splice(idx, 1);
    this.unloadFromSessions(removed, sessions);

    // Delete managed unpacked folder inside our extensions directory (never delete user's external local folder)
    if (
      removed.source !== 'local' &&
      removed.dirPath.startsWith(this.extBaseDir) &&
      fs.existsSync(removed.dirPath)
    ) {
      try {
        const managedRoot = path.join(this.extBaseDir, removed.id);
        fs.rmSync(fs.existsSync(managedRoot) ? managedRoot : removed.dirPath, {
          recursive: true,
          force: true,
        });
      } catch {
        // ignore
      }
    }
    this.saveRegistry();
    return { ok: true, extensions: this.listExtensions() };
  }

  openPopup(
    id: string,
    parentWin: BrowserWindow,
    targetSession: Session,
    onOpenInTab: (url: string) => void
  ): { ok: boolean; error?: string } {
    const ext = this.registry.extensions.find((e) => e.id === id);
    if (!ext || !ext.enabled) {
      return { ok: false, error: '請先啟用此插件。' };
    }
    if (!ext.popupPage) {
      if (ext.optionsPage) {
        onOpenInTab(`chrome-extension://${ext.runtimeId}/${ext.optionsPage}`);
        return { ok: true };
      }
      return { ok: false, error: '此插件沒有獨立彈窗介面（它在背景／網頁中自動運作）。' };
    }

    const existing = this.popupWindows.get(ext.id);
    if (existing && !existing.isDestroyed()) {
      existing.focus();
      return { ok: true };
    }

    const parentBounds = parentWin.getBounds();
    const width = 420;
    const height = 580;
    const x = Math.max(parentBounds.x + 20, parentBounds.x + parentBounds.width - width - 24);
    const y = parentBounds.y + 96;

    const popup = new BrowserWindow({
      width,
      height,
      x,
      y,
      parent: parentWin,
      title: `${ext.name} — YiDai Browser 插件`,
      autoHideMenuBar: true,
      resizable: true,
      backgroundColor: '#0f172a',
      webPreferences: {
        session: targetSession,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    this.popupWindows.set(ext.id, popup);
    popup.on('closed', () => {
      this.popupWindows.delete(ext.id);
    });
    void popup.loadURL(`chrome-extension://${ext.runtimeId}/${ext.popupPage}`);
    return { ok: true };
  }

  getOptionsUrl(id: string): { ok: boolean; url?: string; error?: string } {
    const ext = this.registry.extensions.find((e) => e.id === id);
    if (!ext || !ext.enabled) return { ok: false, error: '請先啟用此插件。' };
    const page = ext.optionsPage || ext.popupPage;
    if (!page) return { ok: false, error: '此插件未提供設定頁面。' };
    return { ok: true, url: `chrome-extension://${ext.runtimeId}/${page}` };
  }
}
