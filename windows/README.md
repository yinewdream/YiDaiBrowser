# YiDai Browser（揖代虛界）

由 **小揖資訊服務** 打造的 Windows 次世代沉浸式桌面瀏覽器，基於 Electron + Chromium 核心，支援幾乎所有現代網站與完整 Chrome 基礎操作。

---

## ✨ 核心特色

- **沉浸式無干擾介面**：瀏覽網頁時上方網址列自動收合為頂部 6px 感應光條，滑鼠移到頂端或按 `Ctrl+L` 即平滑滑出（亦可一鍵釘選）。
- **黑暗／明亮雙主題與專屬雙 Logo**：
  - 黑暗主題搭配 **白色款青暈 Logo**
  - 明亮主題搭配 **黑色款紫暈 Logo**
- **忍者模式（無痕模式，`Ctrl+Shift+N`）**：獨立記憶體 Session，不寫入歷史紀錄與首頁常用網頁，關閉視窗即徹底銷毀 Cookie 與快取。
- **廣告過濾開關**：內建 Chromium 請求層廣告與追蹤器攔截器，支援即時開關、即時攔截計數與自訂封鎖網域。
- **一鍵刪除瀏覽紀錄**：工具列與歷史頁面皆支援一鍵清除全部瀏覽紀錄（另提供連同快取/Cookie 的深層清除）。
- **智慧首頁與圖片搜尋**：
  - 自動整理「忍者模式以外」的常用網頁（支援釘選、隱藏與手動新增捷徑）。
  - 搜尋列內建 **以圖搜圖**（支援拖放本機圖片、選圖或貼上圖片網址，可選 Google Lens / Bing 視覺搜尋 / Yandex）。
- **常駐可拖拉下載列（`Ctrl+J`）**：底部常駐輕量化下載停駐列，已完成下載的檔案可直接滑鼠拖曳至 Windows 桌面、資料夾、Discord 或其他網頁。
- **多帳號系統（Google、Discord、免 Email 本機帳號）**：
  - 自創本機帳號**不需電子郵件**，僅需帳號名稱與密碼（使用 `scrypt` 加鹽雜湊儲存在本機）。
  - 支援 **Google OAuth2** 與 **Discord OAuth2** 本機回呼登入，各帳號獨立隔離書籤、紀錄與設定。

---

## 🚀 在 Windows 電腦上啟動與打包 `.exe`

### 1. 環境需求
- [Node.js 20+](https://nodejs.org/)（建議 LTS 版本）

### 2. 安裝相依套件
```powershell
npm install
```

### 3. 直接執行（開發或預覽）
```powershell
# 開發模式（含即時熱更新）
npm run dev

# 或建置後正式啟動
npm start
```

### 4. 打包成 Windows `.exe` 安裝檔與免安裝檔
```powershell
npm run dist:win
```
打包完成後，會在 `release/` 資料夾產出：
- `YiDai-Browser-1.0.0-x64-nsis.exe`（Windows 安裝程式，含桌面捷徑與開始功能表）
- `YiDai-Browser-1.0.0-x64-portable.exe`（免安裝單檔版）

---

## 🔑 Google / Discord OAuth2 設定方式

你可以複製 `.env.example` 為 `.env` 填入，或啟動瀏覽器後點右上角頭像 → **OAuth2 設定** 直接輸入（將自動使用系統安全加密儲存）：

### Discord Developer Portal
1. 前往 https://discord.com/developers/applications 建立應用程式。
2. 進入 **OAuth2 → Redirects**，新增：
   ```text
   http://127.0.0.1:43821/auth/discord/callback
   ```
3. 複製 **Client ID** 與 **Client Secret** 填入瀏覽器的 OAuth2 設定。

### Google Cloud Console
1. 前往 https://console.cloud.google.com/ → **APIs & Services → OAuth consent screen**（設定 External 並加入測試帳號）。
2. 進入 **Credentials → Create Credentials → OAuth client ID** → 選擇 **Desktop app**。
3. 複製 **Client ID** 與 **Client Secret** 填入瀏覽器的 OAuth2 設定（Desktop app 類型自動支援 `http://127.0.0.1:43821/auth/google/callback`）。

---

© 2026 小揖資訊服務
