import crypto from 'crypto';
import net from 'net';
import os from 'os';
import path from 'path';
import { DiscordRpcConfig, DiscordRpcStatus } from '../shared/types';

const OP_HANDSHAKE = 0;
const OP_FRAME = 1;
const OP_CLOSE = 2;
const OP_PING = 3;
const OP_PONG = 4;

function encodeFrame(op: number, payload: unknown): Buffer {
  const json = Buffer.from(JSON.stringify(payload), 'utf8');
  const header = Buffer.alloc(8);
  header.writeInt32LE(op, 0);
  header.writeInt32LE(json.length, 4);
  return Buffer.concat([header, json]);
}

function getCandidateIpcPaths(): string[] {
  const paths: string[] = [];
  if (process.platform === 'win32') {
    for (let i = 0; i < 10; i++) {
      paths.push(`\\\\?\\pipe\\discord-ipc-${i}`);
    }
  } else {
    const baseDirs = [
      process.env.XDG_RUNTIME_DIR,
      process.env.TMPDIR,
      process.env.TMP,
      process.env.TEMP,
      os.tmpdir(),
    ].filter((d): d is string => Boolean(d));
    const uniqueDirs = Array.from(new Set(baseDirs));
    for (const dir of uniqueDirs) {
      for (let i = 0; i < 10; i++) {
        paths.push(path.join(dir, `discord-ipc-${i}`));
        paths.push(path.join(dir, 'app', 'com.discordapp.Discord', `discord-ipc-${i}`));
        paths.push(path.join(dir, 'app', 'com.discordapp.DiscordCanary', `discord-ipc-${i}`));
        paths.push(path.join(dir, 'app', 'com.discordapp.DiscordPTB', `discord-ipc-${i}`));
        paths.push(path.join(dir, 'snap.discord', `discord-ipc-${i}`));
      }
    }
  }
  return paths;
}

/**
 * Pure Node.js Discord Local IPC Rich Presence client (zero native addons).
 * Connects directly to the user's running Discord desktop client via named pipe / unix socket.
 */
export class DiscordRpcManager {
  private socket: net.Socket | null = null;
  private connectedClientId = '';
  private recvBuffer = Buffer.alloc(0);
  private status: DiscordRpcStatus = { connected: false, active: false };
  private onStatusChange?: (status: DiscordRpcStatus) => void;

  setStatusListener(listener: (status: DiscordRpcStatus) => void): void {
    this.onStatusChange = listener;
  }

  getStatus(): DiscordRpcStatus {
    return { ...this.status };
  }

  private emitStatus(next: DiscordRpcStatus): void {
    this.status = next;
    if (this.onStatusChange) {
      this.onStatusChange({ ...next });
    }
  }

  private async connectSocket(clientId: string): Promise<void> {
    if (this.socket && !this.socket.destroyed && this.connectedClientId === clientId) {
      return;
    }
    this.closeSocketOnly();

    const candidates = getCandidateIpcPaths();
    let lastError = '找不到執行中的本機 Discord 桌面應用程式';

    for (const ipcPath of candidates) {
      try {
        const sock = await new Promise<net.Socket>((resolve, reject) => {
          const s = net.createConnection(ipcPath);
          const timer = setTimeout(() => {
            s.destroy();
            reject(new Error('連線逾時'));
          }, 1200);

          s.once('connect', () => {
            clearTimeout(timer);
            resolve(s);
          });
          s.once('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
        });

        // Perform Discord IPC v1 Handshake and wait for READY frame
        await new Promise<void>((resolve, reject) => {
          let buf = Buffer.alloc(0);
          const timer = setTimeout(() => {
            sock.destroy();
            reject(new Error('Discord IPC 握手逾時'));
          }, 3000);

          const onData = (chunk: Buffer) => {
            buf = Buffer.concat([buf, chunk]);
            while (buf.length >= 8) {
              const op = buf.readInt32LE(0);
              const len = buf.readInt32LE(4);
              if (buf.length < 8 + len) break;
              const body = buf.subarray(8, 8 + len).toString('utf8');
              buf = buf.subarray(8 + len);

              if (op === OP_CLOSE) {
                clearTimeout(timer);
                sock.removeListener('data', onData);
                sock.destroy();
                reject(new Error(`Discord 拒絕連線：${body}`));
                return;
              }
              if (op === OP_FRAME) {
                clearTimeout(timer);
                sock.removeListener('data', onData);
                resolve();
                return;
              }
            }
          };

          sock.on('data', onData);
          sock.once('error', (err) => {
            clearTimeout(timer);
            reject(err);
          });
          sock.write(encodeFrame(OP_HANDSHAKE, { v: 1, client_id: clientId }));
        });

        this.socket = sock;
        this.connectedClientId = clientId;
        this.recvBuffer = Buffer.alloc(0);

        sock.on('data', (chunk) => this.handleIncoming(chunk));
        sock.on('close', () => {
          this.socket = null;
          this.connectedClientId = '';
          this.emitStatus({
            connected: false,
            active: false,
            error: '與本機 Discord 的連線已中斷',
          });
        });
        sock.on('error', () => {
          // handled by close
        });
        return;
      } catch (err) {
        if (err instanceof Error && !err.message.includes('ENOENT')) {
          lastError = err.message;
        }
      }
    }

    throw new Error(
      `${lastError}（請確認電腦版 Discord 已開啟並登入，且 Discord 設定 → 活動隱私權已開啟顯示目前活動）。`
    );
  }

  private handleIncoming(chunk: Buffer): void {
    this.recvBuffer = Buffer.concat([this.recvBuffer, chunk]);
    while (this.recvBuffer.length >= 8) {
      const op = this.recvBuffer.readInt32LE(0);
      const len = this.recvBuffer.readInt32LE(4);
      if (this.recvBuffer.length < 8 + len) break;
      const bodyBuf = this.recvBuffer.subarray(8, 8 + len);
      this.recvBuffer = this.recvBuffer.subarray(8 + len);

      if (op === OP_PING && this.socket && !this.socket.destroyed) {
        try {
          const payload = JSON.parse(bodyBuf.toString('utf8'));
          this.socket.write(encodeFrame(OP_PONG, payload));
        } catch {
          // ignore
        }
      }
    }
  }

  async applyActivity(config: DiscordRpcConfig, activeTabTitle?: string): Promise<DiscordRpcStatus> {
    const clientId = (config.clientId || '').trim();
    if (!clientId) {
      const st: DiscordRpcStatus = {
        connected: false,
        active: false,
        error: '請先填寫 Discord Application Client ID（已設定 Discord OAuth2 時會自動帶入）。',
      };
      this.emitStatus(st);
      return st;
    }

    try {
      await this.connectSocket(clientId);
      if (!this.socket || this.socket.destroyed) {
        throw new Error('無法建立 Discord IPC 連線。');
      }

      const nowSec = Math.floor(Date.now() / 1000);
      let timestamps: { start?: number; end?: number } | undefined;
      let startedAtMs: number | undefined;
      let endsAtMs: number | undefined;

      if (config.timestampMode === 'elapsed') {
        timestamps = { start: nowSec };
        startedAtMs = nowSec * 1000;
      } else if (config.timestampMode === 'custom_start') {
        const offsetMin = Math.max(0, Number(config.customStartOffsetMinutes) || 0);
        const startSec = nowSec - Math.floor(offsetMin * 60);
        timestamps = { start: startSec };
        startedAtMs = startSec * 1000;
      } else if (config.timestampMode === 'countdown') {
        const mins = Math.max(1, Number(config.countdownMinutes) || 25);
        const endSec = nowSec + Math.floor(mins * 60);
        timestamps = { start: nowSec, end: endSec };
        startedAtMs = nowSec * 1000;
        endsAtMs = endSec * 1000;
      }

      const assets: Record<string, string> = {};
      if (config.largeImageUrl.trim()) {
        assets.large_image = config.largeImageUrl.trim();
        if (config.largeImageText.trim()) assets.large_text = config.largeImageText.trim();
      }
      if (config.smallImageUrl.trim()) {
        assets.small_image = config.smallImageUrl.trim();
        if (config.smallImageText.trim()) assets.small_text = config.smallImageText.trim();
      }

      const buttons: Array<{ label: string; url: string }> = [];
      if (config.button1Label.trim() && /^https?:\/\//i.test(config.button1Url.trim())) {
        buttons.push({
          label: config.button1Label.trim().slice(0, 32),
          url: config.button1Url.trim(),
        });
      }
      if (config.button2Label.trim() && /^https?:\/\//i.test(config.button2Url.trim())) {
        buttons.push({
          label: config.button2Label.trim().slice(0, 32),
          url: config.button2Url.trim(),
        });
      }

      const detailsText =
        config.syncActiveTabTitle && activeTabTitle
          ? activeTabTitle.slice(0, 128)
          : config.details.trim().slice(0, 128);
      const stateText = config.state.trim().slice(0, 128);

      const activity: Record<string, unknown> = {
        type: 0,
      };
      if (detailsText) activity.details = detailsText;
      if (stateText) activity.state = stateText;
      if (timestamps) activity.timestamps = timestamps;
      if (Object.keys(assets).length > 0) activity.assets = assets;
      if (buttons.length > 0) activity.buttons = buttons;

      const frame = encodeFrame(OP_FRAME, {
        cmd: 'SET_ACTIVITY',
        args: {
          pid: process.pid,
          activity,
        },
        nonce: crypto.randomUUID(),
      });

      this.socket.write(frame);

      const st: DiscordRpcStatus = {
        connected: true,
        active: true,
        startedAt: startedAtMs,
        endsAt: endsAtMs,
      };
      this.emitStatus(st);
      return st;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Discord RPC 連線失敗';
      const st: DiscordRpcStatus = {
        connected: false,
        active: false,
        error: msg,
      };
      this.emitStatus(st);
      return st;
    }
  }

  async clearAndDisconnect(): Promise<DiscordRpcStatus> {
    if (this.socket && !this.socket.destroyed) {
      try {
        const clearFrame = encodeFrame(OP_FRAME, {
          cmd: 'SET_ACTIVITY',
          args: { pid: process.pid },
          nonce: crypto.randomUUID(),
        });
        this.socket.write(clearFrame);
      } catch {
        // ignore
      }
    }
    this.closeSocketOnly();
    const st: DiscordRpcStatus = { connected: false, active: false };
    this.emitStatus(st);
    return st;
  }

  private closeSocketOnly(): void {
    if (this.socket) {
      try {
        this.socket.destroy();
      } catch {
        // ignore
      }
      this.socket = null;
      this.connectedClientId = '';
    }
  }
}
