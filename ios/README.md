# YiDai Browser iOS（揖代虛界 iPhone 外部安裝版）

由 **小揖資訊服務** 打造的 iPhone 原生 SwiftUI + WKWebView 瀏覽器，支援**不經過 App Store 外部側載安裝（`.ipa`）**。

---

## ✨ 功能特色（與 Windows 版一致）

- **雙款專屬 Logo 與雙主題**：明亮主題用黑色款 Logo、黑暗主題與忍者模式用白色款 Logo（含專屬 AppIcon）。
- **沉浸潔淨介面**：往下滑動網頁自動隱藏上方網址列與底部工具列，頂部僅留細長霓虹感應條，點一下或上滑即浮現。
- **忍者模式（無痕模式）**：獨立 `WKWebsiteDataStore.nonPersistent()`，不寫入歷史與首頁常用網頁，關閉分頁立即銷毀所有資料。
- **原生 Safari 等級廣告過濾**：使用 Apple 原生 `WKContentRuleListStore` 硬體加速攔截廣告與追蹤器，支援即時開關。
- **一鍵刪除瀏覽紀錄**：右上角一鍵清空歷史（歷史頁提供連同 Cookie / 快取深層清除）。
- **智慧首頁與圖片搜尋**：自動統計「忍者模式以外」常用網頁；支援從 iPhone 相簿選圖或貼網址以圖搜圖（Google Lens / Bing / Yandex）。
- **常駐可拖拉下載列**：底部常駐下載停駐列，支援 iOS 原生 **長按拖拉檔案（Drag & Drop）** 與一鍵分享／存入「檔案」App。
- **多帳號系統**：支援 **免 Email 自創本機帳號**、**Discord OAuth2 登入**、**Google 登入**。

---

## 📦 免 Mac！用 GitHub Actions 免費產出 `.ipa`

因為編譯 iOS `.ipa` 需要 macOS Xcode，專案已經幫你內建好 `.github/workflows/build-ios-ipa.yml`：

1. 在 GitHub 建立一個新倉庫，把 `/home/antigravity/yidai-browser-ios` 全部上傳上去。
2. 到倉庫的 **Actions** 分頁 → 點 **Build iOS Unsigned IPA (Sideload)** → 按 **Run workflow**。
3. 等待約 2～3 分鐘，即可在該次執行的 **Artifacts** 下載 `YiDaiBrowser-iOS-Unsigned.ipa`！

> 若你有 Mac，也可以直接在本機執行：
> ```bash
> brew install xcodegen
> xcodegen generate
> open YiDaiBrowser.xcodeproj
> ```

---

## 📱 不經過 App Store 安裝到 iPhone（三種常見方式）

### 方式 1：Sideloadly（Windows 電腦最簡單，免付費 Apple 帳號）
1. 在 Windows 安裝 [Sideloadly](https://sideloadly.io/)（與 Apple iTunes / iCloud 非 Microsoft Store 版）。
2. iPhone 插線連上 Windows，把 `YiDaiBrowser-iOS-Unsigned.ipa` 拖進 Sideloadly。
3. 輸入你的免費 Apple ID → 按 **Start**。
4. 安裝完成後，在 iPhone 到 **設定 → 一般 → VPN 與裝置管理** 信任你的開發者憑證（iOS 16+ 需於「隱私權與安全性」開啟「開發者模式」）。
   - *免費 Apple ID 每 7 天需透過 Wi-Fi 自動或手動續簽一次。*

### 方式 2：AltStore / SideStore（支援自動續簽）
1. 在 iPhone 安裝 **AltStore** 或 **SideStore**。
2. 把 `YiDaiBrowser-iOS-Unsigned.ipa` 傳到 iPhone 的「檔案」App，在 AltStore / SideStore 點 `+` 選擇此 `.ipa` 即可安裝。

### 方式 3：TrollStore（支援機種可永久安裝、免 7 天重簽）
- 直接在 iPhone 用 TrollStore 打開 `YiDaiBrowser-iOS-Unsigned.ipa` 即可永久安裝。

---

## 🔑 iPhone 版 Discord OAuth2 設定

要在 iPhone 上使用 Discord 登入，請到 **Discord Developer Portal → 你的應用程式 → OAuth2 → Redirects**，**再新增一行** iOS 專用回呼網址（原本給 Windows 的 `http://127.0.0.1:43821/...` 保留不用刪！）：

```text
yidaibrowser://auth/discord/callback
```

接著打開 iPhone 上的 **YiDai Browser** → 右上角帳號頭像 → **OAuth2 設定** → 填入你的 Discord Client ID 與 Client Secret 即可一鍵登入！

---

© 2026 小揖資訊服務
