import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { app, shell } from 'electron';

export interface SystemIntegrationStatus {
  openAtLogin: boolean;
  isDefaultBrowser: boolean;
  launchCount: number;
  shouldShowTenthLaunchPrompt: boolean;
  detectedTimeZone: string;
  detectedLanguageLabel: string;
  detectedAcceptLanguage: string;
}

function getLinuxAutostartFile(): string {
  const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(configHome, 'autostart', 'yidai-browser.desktop');
}

export function getOpenAtLoginStatus(): boolean {
  try {
    if (process.platform === 'linux') {
      return fs.existsSync(getLinuxAutostartFile());
    }
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch {
    return false;
  }
}

export function setOpenAtLoginEnabled(enabled: boolean): { ok: boolean; enabled: boolean; error?: string } {
  try {
    if (process.platform === 'linux') {
      const desktopFile = getLinuxAutostartFile();
      if (enabled) {
        fs.mkdirSync(path.dirname(desktopFile), { recursive: true });
        const execPath = process.env.APPIMAGE || app.getPath('exe');
        const content = [
          '[Desktop Entry]',
          'Type=Application',
          'Name=YiDai Browser (揖代虛界)',
          'Comment=YiDai Browser by 小揖資訊服務',
          `Exec="${execPath}"`,
          'Terminal=false',
          'X-GNOME-Autostart-enabled=true',
          '',
        ].join('\n');
        fs.writeFileSync(desktopFile, content, 'utf-8');
      } else if (fs.existsSync(desktopFile)) {
        fs.unlinkSync(desktopFile);
      }
      return { ok: true, enabled: getOpenAtLoginStatus() };
    }

    // Windows & macOS native login item API
    if (process.platform === 'win32') {
      const exePath = process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe');
      app.setLoginItemSettings({
        openAtLogin: enabled,
        path: exePath,
      });
    } else {
      app.setLoginItemSettings({
        openAtLogin: enabled,
      });
    }
    return { ok: true, enabled: getOpenAtLoginStatus() };
  } catch (err) {
    return {
      ok: false,
      enabled: getOpenAtLoginStatus(),
      error: err instanceof Error ? err.message : '無法變更開機自動啟動設定',
    };
  }
}

export function isDefaultBrowserStatus(): boolean {
  try {
    return (
      app.isDefaultProtocolClient('http') || app.isDefaultProtocolClient('https')
    );
  } catch {
    return false;
  }
}

export async function requestSetAsDefaultBrowser(): Promise<{
  ok: boolean;
  isDefault: boolean;
  openedSystemSettings?: boolean;
  message?: string;
}> {
  try {
    const httpOk = app.setAsDefaultProtocolClient('http');
    const httpsOk = app.setAsDefaultProtocolClient('https');
    const alreadyDefault = isDefaultBrowserStatus();

    if (process.platform === 'win32' && !alreadyDefault) {
      // Windows 10/11 protects default browser assignment via Settings -> Default Apps
      try {
        await shell.openExternal('ms-settings:defaultapps');
        return {
          ok: true,
          isDefault: isDefaultBrowserStatus(),
          openedSystemSettings: true,
          message: '已開啟 Windows「預設應用程式」設定，請點選 YiDai Browser 並設為預設瀏覽器。',
        };
      } catch {
        // ignore
      }
    }

    if (process.platform === 'linux' && !alreadyDefault) {
      execFile('xdg-settings', ['set', 'default-web-browser', 'yidai-browser.desktop'], () => {
        // best effort on Linux
      });
    }

    return {
      ok: httpOk || httpsOk || alreadyDefault,
      isDefault: isDefaultBrowserStatus(),
      message: alreadyDefault
        ? '已將 YiDai Browser（揖代虛界）設為預設瀏覽器！'
        : '已向作業系統提出設為預設瀏覽器的請求，如系統跳出確認視窗請點選「設為預設」。',
    };
  } catch (err) {
    return {
      ok: false,
      isDefault: isDefaultBrowserStatus(),
      message: err instanceof Error ? err.message : '無法設定為預設瀏覽器',
    };
  }
}
