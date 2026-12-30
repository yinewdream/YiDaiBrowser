import crypto from 'crypto';
import http from 'http';
import { BrowserWindow, shell } from 'electron';
import { DataStore } from './store';
import { UserAccount } from '../shared/types';

function base64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function renderCallbackPage(success: boolean, title: string, message: string): string {
  const accent = success ? '#38bdf8' : '#f43f5e';
  const badge = success ? '✓' : '✕';
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <title>${title} — YiDai Browser 揖代虛界</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at top, #131b2e 0%, #07090f 70%);
      color: #f1f5f9;
      font-family: "Noto Sans TC", "Segoe UI", system-ui, sans-serif;
    }
    .card {
      width: min(440px, 90vw);
      padding: 36px 32px;
      border-radius: 24px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid rgba(148, 163, 184, 0.2);
      backdrop-filter: blur(20px);
      text-align: center;
      box-shadow: 0 24px 60px rgba(0,0,0,0.55);
    }
    .icon {
      width: 64px;
      height: 64px;
      margin: 0 auto 20px;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 30px;
      font-weight: 700;
      color: ${accent};
      background: rgba(56, 189, 248, 0.12);
      border: 1px solid ${accent};
    }
    h1 { font-size: 22px; margin-bottom: 10px; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.65; }
    .brand { margin-top: 24px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">${badge}</div>
    <h1>${title}</h1>
    <p>${message}</p>
    <div class="brand">YiDai Browser 揖代虛界 ・ 小揖資訊服務</div>
  </div>
  <script>setTimeout(() => window.close(), 1800);</script>
</body>
</html>`;
}

/**
 * Bridge HTML page for zero-secret Discord Implicit Grant (response_type=token).
 * Reads #access_token & #state from window.location.hash and posts them back to 127.0.0.1.
 */
function renderDiscordTokenBridgePage(): string {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <title>正在完成 Discord 登入 — YiDai Browser</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: radial-gradient(circle at top, #131b2e 0%, #07090f 70%);
      color: #f1f5f9;
      font-family: "Noto Sans TC", "Segoe UI", system-ui, sans-serif;
    }
    .card {
      width: min(420px, 90vw);
      padding: 32px;
      border-radius: 24px;
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(148, 163, 184, 0.2);
      text-align: center;
    }
    h1 { font-size: 20px; margin-bottom: 8px; }
    p { font-size: 13px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">正在驗證 Discord 帳號...</h1>
    <p id="msg">請稍候片刻，即將自動返回 YiDai Browser（揖代虛界）。</p>
  </div>
  <script>
    (async () => {
      const hash = window.location.hash.replace(/^#/, '');
      const params = new URLSearchParams(hash);
      const payload = {
        access_token: params.get('access_token') || '',
        state: params.get('state') || '',
        error: params.get('error') || ''
      };
      try {
        const res = await fetch('/auth/discord/token-finish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        document.getElementById('title').textContent = data.ok ? ('歡迎回來，' + data.displayName + '！') : '登入失敗';
        document.getElementById('msg').textContent = data.ok
          ? '已成功登入 YiDai Browser（揖代虛界），此視窗將自動關閉。'
          : (data.error || '授權未完成，請關閉視窗重試。');
      } catch (e) {
        document.getElementById('title').textContent = '連線失敗';
        document.getElementById('msg').textContent = '無法傳回授權資訊至本機瀏覽器。';
      }
      setTimeout(() => window.close(), 1400);
    })();
  </script>
</body>
</html>`;
}

export class OAuthManager {
  private activeServer: http.Server | null = null;
  private activePopup: BrowserWindow | null = null;

  constructor(private readonly store: DataStore) {}

  private cleanup(): void {
    if (this.activeServer) {
      try {
        this.activeServer.close();
      } catch {
        // ignore
      }
      this.activeServer = null;
    }
    if (this.activePopup && !this.activePopup.isDestroyed()) {
      try {
        this.activePopup.close();
      } catch {
        // ignore
      }
    }
    this.activePopup = null;
  }

  async login(
    provider: 'google' | 'discord',
    parentWindow?: BrowserWindow
  ): Promise<{ ok: boolean; error?: string; account?: UserAccount }> {
    this.cleanup();

    const secrets = this.store.getOAuthSecrets();
    const port = secrets.port || 43821;

    if (provider === 'discord') {
      if (!secrets.discordClientId) {
        return {
          ok: false,
          error: '尚未設定 Discord OAuth2 Client ID。請至「OAuth2 設定」填入。',
        };
      }
    } else {
      if (!secrets.googleClientId) {
        return {
          ok: false,
          error:
            '尚未設定 Google OAuth2 Client ID。請先點下方「OAuth2 設定」填入，或設定專案根目錄的 .env 檔案。',
        };
      }
    }

    // Use zero-secret Implicit Grant for Discord whenever no client secret is stored
    const useDiscordImplicit = provider === 'discord' && !secrets.discordClientSecret;

    const state = base64Url(crypto.randomBytes(24));
    const codeVerifier = base64Url(crypto.randomBytes(32));
    const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());

    const callbackPath =
      provider === 'discord' ? '/auth/discord/callback' : '/auth/google/callback';
    const redirectUri = `http://127.0.0.1:${port}${callbackPath}`;

    let authUrl = '';
    if (provider === 'discord') {
      const params = new URLSearchParams({
        client_id: secrets.discordClientId,
        redirect_uri: redirectUri,
        response_type: useDiscordImplicit ? 'token' : 'code',
        scope: 'identify',
        state,
        prompt: 'consent',
      });
      authUrl = `https://discord.com/oauth2/authorize?${params.toString()}`;
    } else {
      const params = new URLSearchParams({
        client_id: secrets.googleClientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        access_type: 'offline',
        prompt: 'select_account',
      });
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: { ok: boolean; error?: string; account?: UserAccount }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        setTimeout(() => this.cleanup(), 500);
        if (parentWindow && !parentWindow.isDestroyed()) {
          parentWindow.focus();
        }
        resolve(result);
      };

      const timeout = setTimeout(() => {
        finish({ ok: false, error: '登入逾時（3 分鐘內未完成授權），請再試一次。' });
      }, 180_000);

      const server = http.createServer(async (req, res) => {
        try {
          const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);

          // Zero-secret Discord Implicit Grant token completion endpoint
          if (req.method === 'POST' && reqUrl.pathname === '/auth/discord/token-finish') {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              access_token?: string;
              state?: string;
              error?: string;
            };

            if (body.error) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: `授權已取消：${body.error}` }));
              finish({ ok: false, error: `Discord 授權已取消或失敗：${body.error}` });
              return;
            }
            if (!body.access_token || body.state !== state) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: 'State 安全驗證不符，請重試。' }));
              finish({ ok: false, error: 'OAuth2 安全驗證失敗（state 不符）。' });
              return;
            }

            const account = await this.fetchDiscordUser(body.access_token);
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, displayName: account.displayName }));
            finish({ ok: true, account });
            return;
          }

          if (reqUrl.pathname !== callbackPath) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }

          const errParam = reqUrl.searchParams.get('error');
          const code = reqUrl.searchParams.get('code');
          const returnedState = reqUrl.searchParams.get('state');

          if (errParam) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(renderCallbackPage(false, '授權已取消', `授權端回傳錯誤：${errParam}`));
            finish({ ok: false, error: `授權已取消或失敗：${errParam}` });
            return;
          }

          // Serve hash-fragment bridge page for zero-secret Discord Implicit Grant
          if (provider === 'discord' && useDiscordImplicit && !code) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(renderDiscordTokenBridgePage());
            return;
          }

          if (!code || returnedState !== state) {
            res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(renderCallbackPage(false, '安全驗證失敗', 'State 驗證不相符，請重新登入。'));
            finish({ ok: false, error: 'OAuth2 安全驗證失敗（state 不符）。' });
            return;
          }

          const account =
            provider === 'discord'
              ? await this.exchangeDiscord(
                  code,
                  redirectUri,
                  secrets.discordClientId,
                  secrets.discordClientSecret
                )
              : await this.exchangeGoogle(
                  code,
                  redirectUri,
                  secrets.googleClientId,
                  secrets.googleClientSecret,
                  codeVerifier
                );

          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderCallbackPage(
              true,
              `歡迎回來，${account.displayName}！`,
              '已成功登入 YiDai Browser（揖代虛界），此視窗將自動關閉。'
            )
          );
          finish({ ok: true, account });
        } catch (err) {
          const msg = err instanceof Error ? err.message : '未知錯誤';
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(renderCallbackPage(false, '登入失敗', msg));
          finish({ ok: false, error: msg });
        }
      });

      this.activeServer = server;

      server.on('error', (err: NodeJS.ErrnoException) => {
        const msg =
          err.code === 'EADDRINUSE'
            ? `本機回呼連接埠 ${port} 已被佔用，請至 OAuth2 設定更換連接埠。`
            : `無法啟動 OAuth2 本機回呼伺服器：${err.message}`;
        finish({ ok: false, error: msg });
      });

      server.listen(port, '127.0.0.1', () => {
        if (provider === 'google') {
          shell.openExternal(authUrl).catch((err) => {
            finish({ ok: false, error: `無法開啟系統瀏覽器進行 Google 授權：${err.message}` });
          });
        } else {
          const popup = new BrowserWindow({
            width: 520,
            height: 740,
            title: 'Discord 登入 — YiDai Browser',
            parent: parentWindow,
            autoHideMenuBar: true,
            backgroundColor: '#1e1f22',
            webPreferences: {
              nodeIntegration: false,
              contextIsolation: true,
              partition: 'persist:yidai-oauth-discord',
            },
          });
          const cleanUA = popup.webContents
            .getUserAgent()
            .replace(/Electron\/[^\s]+\s*/g, '')
            .replace(/yidai-browser\/[^\s]+\s*/gi, '');
          popup.webContents.setUserAgent(cleanUA);
          popup.loadURL(authUrl);
          popup.on('closed', () => {
            if (!settled) {
              finish({ ok: false, error: '已關閉 Discord 登入視窗。' });
            }
          });
          this.activePopup = popup;
        }
      });
    });
  }

  private async fetchDiscordUser(accessToken: string): Promise<UserAccount> {
    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userRes.ok) {
      throw new Error(`無法取得 Discord 使用者資料 (${userRes.status})。`);
    }
    const userJson = (await userRes.json()) as {
      id: string;
      username: string;
      global_name?: string;
      avatar?: string;
    };

    const avatarUrl = userJson.avatar
      ? `https://cdn.discordapp.com/avatars/${userJson.id}/${userJson.avatar}.png?size=128`
      : undefined;

    return this.store.upsertOAuthAccount({
      provider: 'discord',
      providerId: userJson.id,
      username: userJson.username,
      displayName: userJson.global_name || userJson.username,
      avatarUrl,
    });
  }

  private async exchangeDiscord(
    code: string,
    redirectUri: string,
    clientId: string,
    clientSecret: string
  ): Promise<UserAccount> {
    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });

    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      throw new Error(`Discord Token 交換失敗 (${tokenRes.status}): ${txt.slice(0, 180)}`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error('Discord 未回傳有效的 Access Token。');
    }

    return this.fetchDiscordUser(tokenJson.access_token);
  }

  private async exchangeGoogle(
    code: string,
    redirectUri: string,
    clientId: string,
    clientSecret: string,
    codeVerifier: string
  ): Promise<UserAccount> {
    const body = new URLSearchParams({
      client_id: clientId,
      code,
      code_verifier: codeVerifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
    });
    if (clientSecret) {
      body.set('client_secret', clientSecret);
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      throw new Error(`Google Token 交換失敗 (${tokenRes.status}): ${txt.slice(0, 180)}`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new Error('Google 未回傳有效的 Access Token。');
    }

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userRes.ok) {
      throw new Error(`無法取得 Google 使用者資料 (${userRes.status})。`);
    }
    const userJson = (await userRes.json()) as {
      sub: string;
      name?: string;
      given_name?: string;
      picture?: string;
    };

    return this.store.upsertOAuthAccount({
      provider: 'google',
      providerId: userJson.sub,
      username: userJson.given_name || userJson.name || 'Google User',
      displayName: userJson.name || 'Google 使用者',
      avatarUrl: userJson.picture,
    });
  }
}
