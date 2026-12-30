import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { app, shell } from 'electron';
import { UpdateStatus } from '../shared/types';

const GITHUB_OWNER = 'yinewdream';
const GITHUB_REPO = 'YiDaiBrowser';
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;

interface GitHubAsset {
  id: number;
  name: string;
  size: number;
  url: string; // API asset URL (supports private repo downloads with Accept: application/octet-stream)
  browser_download_url: string;
}

interface GitHubRelease {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  prerelease: boolean;
  draft: boolean;
  assets: GitHubAsset[];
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
 * In-app updater powered by GitHub Releases.
 * Supports both public releases (zero config) and private releases (optional Read-Only PAT),
 * real-time progress streaming, cancellation, and one-click Windows installer relaunch.
 */
export class AppUpdater {
  private status: UpdateStatus;
  private abortController: AbortController | null = null;
  private latestAssetApiUrl = '';
  private onChange?: (status: UpdateStatus) => void;

  constructor(private readonly getToken: () => string) {
    this.status = {
      phase: 'idle',
      currentVersion: app.getVersion() || '1.2.0',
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

  async checkForUpdates(silent = false): Promise<UpdateStatus> {
    if (this.status.phase === 'downloading') return this.getStatus();

    this.emit({
      phase: 'checking',
      error: undefined,
      requiresAuth: false,
      checkedAt: Date.now(),
    });

    try {
      const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
      const res = await fetch(apiUrl, { headers: this.buildHeaders() });

      if (res.status === 404 || res.status === 401 || res.status === 403) {
        const hasToken = Boolean(this.getToken().trim());
        const msg = hasToken
          ? `無法讀取 GitHub Release（HTTP ${res.status}），請確認 Token 權限包含 Contents: Read。`
          : '目前的 GitHub 倉庫為私人狀態，請在下方貼上唯讀 GitHub Token，或直接點選前往 GitHub 頁面查看更新。';
        return this.emit({
          phase: silent ? 'idle' : 'error',
          error: silent ? undefined : msg,
          requiresAuth: true,
          releaseUrl: RELEASES_PAGE_URL,
        });
      }

      if (!res.ok) {
        throw new Error(`檢查更新失敗（HTTP ${res.status}）`);
      }

      const rel = (await res.json()) as GitHubRelease;
      const latestVersion = rel.tag_name.replace(/^v/i, '');
      const isNewer = compareSemver(latestVersion, this.status.currentVersion) > 0;

      if (!isNewer) {
        return this.emit({
          phase: 'up-to-date',
          latestVersion,
          releaseTitle: rel.name || rel.tag_name,
          releaseNotes: rel.body || '',
          releaseUrl: rel.html_url || RELEASES_PAGE_URL,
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
        token && this.latestAssetApiUrl ? { Accept: 'application/octet-stream' } : {}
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
