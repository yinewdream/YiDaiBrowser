import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { app, shell } from 'electron';
import { UpdateStatus } from '../shared/types';

const GITHUB_OWNER = 'yinewdream';
const GITHUB_REPO = 'YiDaiBrowser';
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
/** Built-in zero-rate-limit CDN manifest published with every official release */
const BUILTIN_UPDATE_MANIFEST_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/latest.json`;
/** Built-in GitHub Releases REST API fallback */
const BUILTIN_GITHUB_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
/** Built-in zero-rate-limit web redirect fallback */
const BUILTIN_LATEST_WEB_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

interface GitHubAsset {
  id?: number;
  name: string;
  size: number;
  url?: string;
  browser_download_url: string;
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  prerelease?: boolean;
  draft?: boolean;
  assets: GitHubAsset[];
}

interface ManifestRelease {
  version: string;
  tag?: string;
  title?: string;
  notes?: string;
  releaseUrl?: string;
  assets?: Array<{
    name: string;
    size?: number;
    url: string;
  }>;
}

export function compareSemver(a: string, b: string): number {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = clean(a);
  const pb = clean(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] || 0;
    const vb = pb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

/**
 * In-app updater with built-in 3-tier official Update API (zero tokens, zero config):
 * 1. Direct GitHub Release CDN `latest.json` (zero API rate limit!)
 * 2. Official GitHub Releases REST API (`api.github.com/repos/yinewdream/YiDaiBrowser/releases/latest`)
 * 3. Direct GitHub Release web redirect fallback (survives shared-IP API rate limits)
 */
export class AppUpdater {
  private status: UpdateStatus;
  private abortController: AbortController | null = null;
  private latestAssetApiUrl = '';
  private onChange?: (status: UpdateStatus) => void;

  constructor(private readonly getToken: () => string) {
    this.status = {
      phase: 'idle',
      currentVersion: app.getVersion() || '1.5.0',
      releaseUrl: RELEASES_PAGE_URL,
    };
  }

  setListener(cb: (status: UpdateStatus) => void): void {
    this.onChange = cb;
  }

  getStatus(): UpdateStatus {
    return { ...this.status };
  }

  private emit(next: Partial<UpdateStatus>): UpdateStatus {
    this.status = { ...this.status, ...next };
    if (this.onChange) this.onChange({ ...this.status });
    return this.getStatus();
  }

  private buildHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': `YiDaiBrowser/${this.status.currentVersion}`,
      Accept: 'application/vnd.github+json',
      ...extra,
    };
    const token = this.getToken().trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  private buildDeterministicAssets(tag: string): GitHubAsset[] {
    const ver = tag.replace(/^v/i, '');
    const base = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/${encodeURIComponent(tag)}`;
    const names = [
      `YiDai-Browser-${ver}-x64-Setup.exe`,
      `YiDai-Browser-${ver}-x64-Portable.exe`,
      `YiDai-Browser-${ver}-mac-arm64.dmg`,
      `YiDai-Browser-${ver}-mac-x64.dmg`,
      `YiDai-Browser-${ver}-linux-x86_64.AppImage`,
      `YiDai-Browser-${ver}-linux-amd64.deb`,
    ];
    return names.map((name) => ({
      name,
      size: 0,
      browser_download_url: `${base}/${encodeURIComponent(name)}`,
    }));
  }

  private async fetchLatestRelease(): Promise<{
    release: GitHubRelease;
    source: 'cdn-manifest' | 'github-api' | 'github-web';
  }> {
    // Tier 1: Built-in zero-rate-limit CDN latest.json manifest
    try {
      const cdnRes = await fetch(BUILTIN_UPDATE_MANIFEST_URL, {
        headers: {
          'User-Agent': `YiDaiBrowser/${this.status.currentVersion}`,
          Accept: 'application/json',
        },
        redirect: 'follow',
      });
      if (cdnRes.ok) {
        const manifest = (await cdnRes.json()) as ManifestRelease;
        if (manifest && manifest.version) {
          const tag = manifest.tag || `v${manifest.version.replace(/^v/i, '')}`;
          const assets: GitHubAsset[] =
            manifest.assets && manifest.assets.length > 0
              ? manifest.assets.map((a) => ({
                  name: a.name,
                  size: a.size || 0,
                  browser_download_url: a.url,
                }))
              : this.buildDeterministicAssets(tag);
          return {
            source: 'cdn-manifest',
            release: {
              tag_name: tag,
              name: manifest.title || `YiDai Browser ${tag}`,
              body: manifest.notes || '包含功能更新與效能改進。',
              html_url: manifest.releaseUrl || `${RELEASES_PAGE_URL}/tag/${tag}`,
              assets,
            },
          };
        }
      }
    } catch {
      // Fall through to Tier 2
    }

    // Tier 2: Built-in GitHub Releases REST API
    try {
      const apiRes = await fetch(BUILTIN_GITHUB_API_URL, { headers: this.buildHeaders() });
      if (apiRes.ok) {
        const rel = (await apiRes.json()) as GitHubRelease;
        if (rel && rel.tag_name) {
          return { source: 'github-api', release: rel };
        }
      }
    } catch {
      // Fall through to Tier 3
    }

    // Tier 3: Zero-rate-limit GitHub Releases web redirect fallback
    const webRes = await fetch(BUILTIN_LATEST_WEB_URL, {
      headers: {
        'User-Agent': `YiDaiBrowser/${this.status.currentVersion}`,
        Accept: 'application/json',
      },
      redirect: 'follow',
    });

    if (webRes.ok) {
      let tag = '';
      try {
        const ct = webRes.headers.get('content-type') || '';
        if (ct.includes('json')) {
          const data = (await webRes.json()) as { tag_name?: string };
          if (data.tag_name) tag = data.tag_name;
        }
      } catch {
        // parse tag from final redirected URL instead
      }
      if (!tag) {
        const match = webRes.url.match(/\/releases\/tag\/([^/?#]+)/i);
        if (match) tag = decodeURIComponent(match[1]);
      }
      if (tag) {
        return {
          source: 'github-web',
          release: {
            tag_name: tag,
            name: `YiDai Browser ${tag}`,
            body: '已偵測到最新官方正式版本，可直接於應用內下載安裝。',
            html_url: `${RELEASES_PAGE_URL}/tag/${tag}`,
            assets: this.buildDeterministicAssets(tag),
          },
        };
      }
    }

    throw new Error('無法連線至官方更新伺服器，請檢查網路狀態或稍後再試。');
  }

  async checkForUpdates(silent = false): Promise<UpdateStatus> {
    if (this.status.phase === 'downloading') return this.getStatus();

    this.emit({
      phase: 'checking',
      error: undefined,
      requiresAuth: false,
      checkedAt: Date.now(),
    });

    try {
      const { release: rel, source } = await this.fetchLatestRelease();
      const latestVersion = rel.tag_name.replace(/^v/i, '');
      const isNewer = compareSemver(latestVersion, this.status.currentVersion) > 0;

      if (!isNewer) {
        return this.emit({
          phase: 'up-to-date',
          latestVersion,
          releaseTitle: rel.name || rel.tag_name,
          releaseNotes: rel.body || '',
          releaseUrl: rel.html_url || RELEASES_PAGE_URL,
          apiSource: source,
          error: undefined,
        });
      }

      // Select release asset matching the current OS and CPU architecture
      const preferredAsset = this.selectPlatformAsset(rel.assets);

      this.latestAssetApiUrl = preferredAsset?.url || '';

      return this.emit({
        phase: 'available',
        latestVersion,
        releaseTitle: rel.name || `YiDai Browser ${rel.tag_name}`,
        releaseNotes: rel.body || '包含功能更新與效能改進。',
        releaseUrl: rel.html_url || RELEASES_PAGE_URL,
        downloadUrl: preferredAsset?.browser_download_url,
        assetName: preferredAsset?.name,
        assetSize: preferredAsset?.size,
        downloadedBytes: 0,
        totalBytes: preferredAsset?.size || 0,
        percent: 0,
        apiSource: source,
        error: undefined,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '網路連線異常，無法檢查更新。';
      return this.emit({
        phase: silent ? 'idle' : 'error',
        error: silent ? undefined : msg,
      });
    }
  }

  private selectPlatformAsset(assets: GitHubAsset[]): GitHubAsset | undefined {
    const plat = process.platform;
    const arch = process.arch;

    if (plat === 'win32') {
      const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);
      return (
        assets.find((a) =>
          isPortable ? /portable\.exe$/i.test(a.name) : /setup\.exe$/i.test(a.name)
        ) || assets.find((a) => /\.exe$/i.test(a.name))
      );
    }

    if (plat === 'darwin') {
      const archPattern = arch === 'arm64' ? /arm64/i : /x64|intel/i;
      return (
        assets.find((a) => /\.dmg$/i.test(a.name) && archPattern.test(a.name)) ||
        assets.find((a) => /\.dmg$/i.test(a.name)) ||
        assets.find((a) => /mac.*\.zip$/i.test(a.name))
      );
    }

    if (plat === 'linux') {
      const archPattern = arch === 'arm64' ? /arm64|aarch64/i : /x64|amd64|x86_64/i;
      if (process.env.APPIMAGE) {
        return (
          assets.find((a) => /\.AppImage$/i.test(a.name) && archPattern.test(a.name)) ||
          assets.find((a) => /\.AppImage$/i.test(a.name))
        );
      }
      return (
        assets.find((a) => /\.AppImage$/i.test(a.name) && archPattern.test(a.name)) ||
        assets.find((a) => /\.deb$/i.test(a.name) && archPattern.test(a.name)) ||
        assets.find((a) => /\.(AppImage|deb)$/i.test(a.name))
      );
    }

    return undefined;
  }

  async downloadUpdate(): Promise<UpdateStatus> {
    if (this.status.phase !== 'available' && this.status.phase !== 'error') {
      return this.getStatus();
    }

    const token = this.getToken().trim();
    const targetUrl =
      token && this.latestAssetApiUrl ? this.latestAssetApiUrl : this.status.downloadUrl;
    if (!targetUrl) {
      const platLabel =
        process.platform === 'darwin'
          ? 'macOS'
          : process.platform === 'linux'
            ? 'Linux'
            : 'Windows';
      return this.emit({
        phase: 'error',
        error: `此版本尚未附上 ${platLabel} 安裝檔，請改前往 GitHub 頁面手動下載。`,
      });
    }

    this.abortController = new AbortController();
    const updateDir = path.join(app.getPath('temp'), 'yidai-browser-updates');
    fs.mkdirSync(updateDir, { recursive: true });
    const defaultExt =
      process.platform === 'darwin' ? 'dmg' : process.platform === 'linux' ? 'AppImage' : 'exe';
    const fileName = this.status.assetName || `YiDai-Browser-Update-${Date.now()}.${defaultExt}`;
    const destPath = path.join(updateDir, fileName);

    this.emit({
      phase: 'downloading',
      downloadedBytes: 0,
      percent: 0,
      speedBytesPerSec: 0,
      error: undefined,
    });

    try {
      const headers = this.buildHeaders(
        token && this.latestAssetApiUrl
          ? { Accept: 'application/octet-stream' }
          : { Accept: '*/*' }
      );
      const res = await fetch(targetUrl, {
        headers,
        redirect: 'follow',
        signal: this.abortController.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`下載更新失敗（HTTP ${res.status}）`);
      }

      const totalBytes =
        Number(res.headers.get('content-length')) || this.status.assetSize || 0;
      const writer = fs.createWriteStream(destPath);
      const reader = res.body.getReader();

      let downloadedBytes = 0;
      let lastTick = Date.now();
      let lastBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          writer.write(Buffer.from(value));
          downloadedBytes += value.byteLength;
          const now = Date.now();
          if (now - lastTick >= 200) {
            const dt = Math.max(0.1, (now - lastTick) / 1000);
            const speed = Math.round((downloadedBytes - lastBytes) / dt);
            lastTick = now;
            lastBytes = downloadedBytes;
            const percent =
              totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
            this.emit({
              phase: 'downloading',
              downloadedBytes,
              totalBytes,
              percent,
              speedBytesPerSec: speed,
            });
          }
        }
      }

      await new Promise<void>((resolve, reject) => {
        writer.end(() => resolve());
        writer.on('error', reject);
      });

      this.abortController = null;
      return this.emit({
        phase: 'downloaded',
        downloadedBytes,
        totalBytes: totalBytes || downloadedBytes,
        percent: 100,
        speedBytesPerSec: 0,
        downloadedFilePath: destPath,
      });
    } catch (err) {
      this.abortController = null;
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {
        // ignore
      }
      if (err instanceof Error && err.name === 'AbortError') {
        return this.emit({ phase: 'available', percent: 0, downloadedBytes: 0 });
      }
      return this.emit({
        phase: 'error',
        error: err instanceof Error ? err.message : '下載更新時發生錯誤。',
      });
    }
  }

  cancelDownload(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
  }

  async installAndRestart(): Promise<{ ok: boolean; error?: string }> {
    const filePath = this.status.downloadedFilePath;
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false, error: '找不到已下載的更新檔案，請重新下載。' };
    }

    try {
      if (process.platform === 'win32') {
        // Launch Windows installer detached and quit current browser cleanly
        const child = spawn(filePath, [], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        setTimeout(() => app.quit(), 400);
      } else if (process.platform === 'linux' && /\.AppImage$/i.test(filePath)) {
        fs.chmodSync(filePath, 0o755);
        const child = spawn(filePath, [], {
          detached: true,
          stdio: 'ignore',
        });
        child.unref();
        setTimeout(() => app.quit(), 400);
      } else {
        // macOS .dmg (mounts in Finder) or Linux .deb (opens package installer)
        await shell.openPath(filePath);
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '無法啟動更新安裝程式。',
      };
    }
  }

  async openReleasePage(): Promise<void> {
    await shell.openExternal(this.status.releaseUrl || RELEASES_PAGE_URL);
  }
}
