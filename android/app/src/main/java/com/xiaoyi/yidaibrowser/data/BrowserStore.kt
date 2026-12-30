package com.xiaoyi.yidaibrowser.data

import android.content.Context
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.xiaoyi.yidaibrowser.model.AccountProvider
import com.xiaoyi.yidaibrowser.model.BrowserSettings
import com.xiaoyi.yidaibrowser.model.BrowserTab
import com.xiaoyi.yidaibrowser.model.DEFAULT_DISCORD_CLIENT_ID
import com.xiaoyi.yidaibrowser.model.DownloadRecord
import com.xiaoyi.yidaibrowser.model.HistoryItem
import com.xiaoyi.yidaibrowser.model.HomeCustomization
import com.xiaoyi.yidaibrowser.model.ImageSearchEngine
import com.xiaoyi.yidaibrowser.model.ManualShortcut
import com.xiaoyi.yidaibrowser.model.OAuthConfig
import com.xiaoyi.yidaibrowser.model.SavedLinkItem
import com.xiaoyi.yidaibrowser.model.SearchEngine
import com.xiaoyi.yidaibrowser.model.ThemeMode
import com.xiaoyi.yidaibrowser.model.TopSiteItem
import com.xiaoyi.yidaibrowser.model.UpdateInfo
import com.xiaoyi.yidaibrowser.model.UserAccount
import com.xiaoyi.yidaibrowser.model.WorkspaceProfile
import com.xiaoyi.yidaibrowser.model.YIDAI_HOME_URL
import com.xiaoyi.yidaibrowser.model.YIDAI_NINJA_HOME_URL
import com.xiaoyi.yidaibrowser.service.OAuthUserProfile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID

class BrowserStore(private val context: Context) {
    private val stateFile = File(context.filesDir, "yidai_android_state.json")

    val tabs = mutableStateListOf<BrowserTab>()
    var activeTabId by mutableStateOf("")
    var totalBlockedAds by mutableIntStateOf(0)

    var settings by mutableStateOf(BrowserSettings())
    var oauthConfig by mutableStateOf(OAuthConfig())
    var homeCustomization by mutableStateOf(HomeCustomization())
    var updateInfo by mutableStateOf(UpdateInfo())

    val accounts = mutableStateListOf<UserAccount>()
    var activeAccountId by mutableStateOf("guest")

    val workspaces = mutableStateListOf<WorkspaceProfile>()
    var activeWorkspaceId by mutableStateOf("default")

    val history = mutableStateListOf<HistoryItem>()
    val topSites = mutableStateListOf<TopSiteItem>()
    val bookmarks = mutableStateListOf<SavedLinkItem>()
    val toolsList = mutableStateListOf<SavedLinkItem>()
    val readLaterList = mutableStateListOf<SavedLinkItem>()
    val downloads = mutableStateListOf<DownloadRecord>()

    val activeTab: BrowserTab
        get() = tabs.firstOrNull { it.id == activeTabId } ?: tabs.first()

    val activeAccount: UserAccount
        get() = accounts.firstOrNull { it.id == activeAccountId } ?: accounts.first()

    val activeWorkspace: WorkspaceProfile
        get() = workspaces.firstOrNull { it.id == activeWorkspaceId } ?: workspaces.first()

    val isDiscordLoggedIn: Boolean
        get() = activeAccount.provider == AccountProvider.DISCORD

    init {
        loadFromDisk()
        if (accounts.isEmpty()) {
            accounts.add(
                UserAccount(
                    id = "guest",
                    provider = AccountProvider.GUEST,
                    username = "guest",
                    displayName = "訪客模式",
                    avatarColor = "#38BDF8"
                )
            )
            activeAccountId = "guest"
        }
        if (workspaces.isEmpty()) {
            workspaces.addAll(defaultWorkspaces())
            activeWorkspaceId = "default"
        }
        if (tabs.isEmpty()) {
            val homeTab = BrowserTab(isNinja = false)
            tabs.add(homeTab)
            activeTabId = homeTab.id
        }
    }

    private fun defaultWorkspaces(): List<WorkspaceProfile> = listOf(
        WorkspaceProfile("default", "預設", "sparkles", "#38BDF8", isBuiltin = true),
        WorkspaceProfile("work", "工作", "briefcase", "#6366F1", isBuiltin = true),
        WorkspaceProfile("leisure", "休閒", "gamepad", "#EC4899", isBuiltin = true),
        WorkspaceProfile("dev", "開發", "code", "#10B981", isBuiltin = true),
        WorkspaceProfile("study", "學習", "book", "#F59E0B", isBuiltin = true)
    )

    // ===== URL Resolution =====

    fun resolveInputToUrl(rawInput: String): String {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty() || trimmed == YIDAI_HOME_URL || trimmed == YIDAI_NINJA_HOME_URL) {
            return trimmed.ifEmpty { if (activeTab.isNinja) YIDAI_NINJA_HOME_URL else YIDAI_HOME_URL }
        }
        if (Regex("^(https?://|about:|file://|yidai://)", RegexOption.IGNORE_CASE).containsMatchIn(trimmed)) {
            return trimmed
        }
        val hasSpace = trimmed.any { it.isWhitespace() }
        val isIp = Regex("^\\d{1,3}(\\.\\d{1,3}){3}(:\\d+)?(/.*)?$").matches(trimmed)
        val isDomain = !hasSpace && Regex("^([a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}(:\\d+)?(/.*)?$").matches(trimmed)
        return when {
            isIp -> "http://$trimmed"
            isDomain -> "https://$trimmed"
            else -> settings.searchEngine.searchUrl(trimmed)
        }
    }

    // ===== Tabs =====

    fun createTab(isNinja: Boolean = false, initialUrl: String? = null): BrowserTab {
        val resolved = initialUrl?.let { resolveInputToUrl(it) }
            ?: if (isNinja) YIDAI_NINJA_HOME_URL else YIDAI_HOME_URL
        val isHome = resolved == YIDAI_HOME_URL || resolved == YIDAI_NINJA_HOME_URL
        val tab = BrowserTab(
            isNinja = isNinja,
            url = resolved,
            title = if (isHome) (if (isNinja) "忍者模式・新分頁" else "揖代虛界・首頁") else resolved,
            isLoading = !isHome
        )
        tabs.add(tab)
        activeTabId = tab.id
        return tab
    }

    fun selectTab(tabId: String) {
        if (tabs.any { it.id == tabId }) {
            activeTabId = tabId
        }
    }

    fun closeTab(tabId: String) {
        val idx = tabs.indexOfFirst { it.id == tabId }
        if (idx < 0) return
        val removed = tabs.removeAt(idx)
        if (removed.isNinja && tabs.none { it.isNinja }) {
            shredNinjaData()
        }
        if (tabs.isEmpty()) {
            val fresh = BrowserTab(isNinja = false)
            tabs.add(fresh)
            activeTabId = fresh.id
        } else if (activeTabId == tabId) {
            activeTabId = tabs[idx.coerceAtMost(tabs.lastIndex)].id
        }
    }

    fun navigateActiveTab(rawInput: String) {
        val url = resolveInputToUrl(rawInput)
        val idx = tabs.indexOfFirst { it.id == activeTabId }
        if (idx < 0) return
        val cur = tabs[idx]
        val isHome = url == YIDAI_HOME_URL || url == YIDAI_NINJA_HOME_URL
        tabs[idx] = cur.copy(
            url = url,
            title = if (isHome) (if (cur.isNinja) "忍者模式・新分頁" else "揖代虛界・首頁") else url,
            isLoading = !isHome,
            progress = if (isHome) 0 else 10,
            blockedAds = if (isHome) 0 else cur.blockedAds
        )
    }

    fun goHomeActiveTab() {
        val idx = tabs.indexOfFirst { it.id == activeTabId }
        if (idx < 0) return
        val cur = tabs[idx]
        tabs[idx] = cur.copy(
            url = if (cur.isNinja) YIDAI_NINJA_HOME_URL else YIDAI_HOME_URL,
            title = if (cur.isNinja) "忍者模式・新分頁" else "揖代虛界・首頁",
            isLoading = false,
            progress = 0
        )
    }

    fun updateTabNavigation(
        tabId: String,
        url: String? = null,
        title: String? = null,
        isLoading: Boolean? = null,
        progress: Int? = null,
        canGoBack: Boolean? = null,
        canGoForward: Boolean? = null
    ) {
        val idx = tabs.indexOfFirst { it.id == tabId }
        if (idx < 0) return
        val cur = tabs[idx]
        val updated = cur.copy(
            url = url ?: cur.url,
            title = title?.takeIf { it.isNotBlank() } ?: cur.title,
            isLoading = isLoading ?: cur.isLoading,
            progress = progress ?: cur.progress,
            canGoBack = canGoBack ?: cur.canGoBack,
            canGoForward = canGoForward ?: cur.canGoForward
        )
        tabs[idx] = updated
        if (!updated.isNinja && !updated.isHome && updated.url.startsWith("http") && url != null) {
            recordVisit(updated.url, updated.title)
        }
    }

    fun incrementBlockedAd(tabId: String) {
        totalBlockedAds += 1
        val idx = tabs.indexOfFirst { it.id == tabId }
        if (idx >= 0) {
            tabs[idx] = tabs[idx].copy(blockedAds = tabs[idx].blockedAds + 1)
        }
    }

    private fun shredNinjaData() {
        try {
            CookieManager.getInstance().removeSessionCookies(null)
            CookieManager.getInstance().flush()
        } catch (_: Exception) {
        }
    }

    // ===== History & Top Sites (Strictly Non-Ninja Only) =====

    fun recordVisit(url: String, title: String) {
        if (!url.startsWith("http")) return
        val cleanTitle = title.ifBlank { url }
        history.removeAll { it.url == url && (System.currentTimeMillis() - it.visitedAt) < 15_000 }
        history.add(0, HistoryItem(url = url, title = cleanTitle))
        if (history.size > 500) {
            history.subList(500, history.size).clear()
        }

        val uri = try { Uri.parse(url) } catch (_: Exception) { null }
        val host = uri?.host?.lowercase() ?: return
        val scheme = uri.scheme ?: "https"
        val origin = "$scheme://$host"
        val existingIdx = topSites.indexOfFirst { it.origin == origin }
        if (existingIdx >= 0) {
            val prev = topSites[existingIdx]
            topSites[existingIdx] = prev.copy(
                url = origin,
                title = host.removePrefix("www."),
                visitCount = prev.visitCount + 1,
                lastVisitedAt = System.currentTimeMillis()
            )
        } else {
            topSites.add(
                TopSiteItem(
                    origin = origin,
                    url = origin,
                    hostname = host,
                    title = host.removePrefix("www."),
                    visitCount = 1
                )
            )
        }
        topSites.sortByDescending { it.visitCount }
        if (topSites.size > 16) {
            topSites.subList(16, topSites.size).clear()
        }
        saveToDisk()
    }

    fun clearAllHistory(deepClearSiteData: Boolean = false): Int {
        val count = history.size
        history.clear()
        topSites.clear()
        if (deepClearSiteData) {
            try {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
                WebStorage.getInstance().deleteAllData()
            } catch (_: Exception) {
            }
        }
        saveToDisk()
        return count
    }

    fun deleteHistoryItem(id: String) {
        history.removeAll { it.id == id }
        saveToDisk()
    }

    // ===== Bookmarks, Tools List & Read Later List =====

    fun toggleBookmark(url: String, title: String): Boolean {
        val existing = bookmarks.indexOfFirst { it.url == url }
        return if (existing >= 0) {
            bookmarks.removeAt(existing)
            saveToDisk()
            false
        } else {
            bookmarks.add(0, SavedLinkItem(url = url, title = title.ifBlank { url }))
            saveToDisk()
            true
        }
    }

    fun toggleTool(url: String, title: String): Boolean {
        val existing = toolsList.indexOfFirst { it.url == url }
        return if (existing >= 0) {
            toolsList.removeAt(existing)
            saveToDisk()
            false
        } else {
            toolsList.add(0, SavedLinkItem(url = url, title = title.ifBlank { url }))
            saveToDisk()
            true
        }
    }

    fun toggleReadLater(url: String, title: String): Boolean {
        val existing = readLaterList.indexOfFirst { it.url == url }
        return if (existing >= 0) {
            readLaterList.removeAt(existing)
            saveToDisk()
            false
        } else {
            readLaterList.add(0, SavedLinkItem(url = url, title = title.ifBlank { url }))
            saveToDisk()
            true
        }
    }

    fun removeBookmark(id: String) {
        bookmarks.removeAll { it.id == id }
        saveToDisk()
    }

    fun removeTool(id: String) {
        toolsList.removeAll { it.id == id }
        saveToDisk()
    }

    fun removeReadLater(id: String) {
        readLaterList.removeAll { it.id == id }
        saveToDisk()
    }

    // ===== Workspaces & Symmetrical Shortcuts =====

    fun selectWorkspace(id: String) {
        if (workspaces.any { it.id == id }) {
            activeWorkspaceId = id
            saveToDisk()
        }
    }

    fun createWorkspace(name: String, iconKey: String, colorHex: String) {
        val clean = name.trim().ifEmpty { "自訂設定檔" }
        val ws = WorkspaceProfile(
            id = "ws-${UUID.randomUUID().toString().take(8)}",
            name = clean,
            iconKey = iconKey,
            colorHex = colorHex,
            isBuiltin = false
        )
        workspaces.add(ws)
        activeWorkspaceId = ws.id
        saveToDisk()
    }

    fun deleteWorkspace(id: String) {
        val ws = workspaces.firstOrNull { it.id == id } ?: return
        if (ws.isBuiltin || workspaces.size <= 1) return
        workspaces.removeAll { it.id == id }
        if (activeWorkspaceId == id) {
            activeWorkspaceId = workspaces.first().id
        }
        saveToDisk()
    }

    fun addManualShortcut(side: String, title: String, rawUrl: String) {
        val idx = workspaces.indexOfFirst { it.id == activeWorkspaceId }
        if (idx < 0) return
        val ws = workspaces[idx]
        val finalUrl = resolveInputToUrl(rawUrl)
        val shortcut = ManualShortcut(
            side = side,
            title = title.trim().ifEmpty { finalUrl.removePrefix("https://").removePrefix("http://").take(14) },
            url = finalUrl
        )
        workspaces[idx] = if (side == "left") {
            ws.copy(leftShortcuts = ws.leftShortcuts + shortcut)
        } else {
            ws.copy(rightShortcuts = ws.rightShortcuts + shortcut)
        }
        saveToDisk()
    }

    fun removeManualShortcut(side: String, shortcutId: String) {
        val idx = workspaces.indexOfFirst { it.id == activeWorkspaceId }
        if (idx < 0) return
        val ws = workspaces[idx]
        workspaces[idx] = if (side == "left") {
            ws.copy(leftShortcuts = ws.leftShortcuts.filterNot { it.id == shortcutId })
        } else {
            ws.copy(rightShortcuts = ws.rightShortcuts.filterNot { it.id == shortcutId })
        }
        saveToDisk()
    }

    // ===== Settings, Home Customization & OAuth =====

    fun updateSettings(transform: (BrowserSettings) -> BrowserSettings) {
        settings = transform(settings)
        saveToDisk()
    }

    fun updateHomeCustomization(transform: (HomeCustomization) -> HomeCustomization) {
        homeCustomization = transform(homeCustomization)
        saveToDisk()
    }

    fun updateOAuthConfig(next: OAuthConfig) {
        oauthConfig = next.copy(
            discordClientId = next.discordClientId.trim().ifEmpty { DEFAULT_DISCORD_CLIENT_ID }
        )
        saveToDisk()
    }

    fun addDownload(record: DownloadRecord) {
        downloads.add(0, record)
        if (downloads.size > 60) {
            downloads.subList(60, downloads.size).clear()
        }
        saveToDisk()
    }

    fun removeDownload(id: String) {
        downloads.removeAll { it.id == id }
        saveToDisk()
    }

    // ===== Accounts (No-Email Local + Discord + Google) =====

    private fun hashPassword(password: String, salt: String): String {
        val md = MessageDigest.getInstance("SHA-256")
        val bytes = md.digest("$salt:$password".toByteArray(Charsets.UTF_8))
        return bytes.joinToString("") { "%02x".format(it) }
    }

    fun registerLocalAccount(username: String, password: String, displayName: String): Result<UserAccount> {
        val cleanUser = username.trim().lowercase()
        if (cleanUser.length < 2) return Result.failure(Exception("帳號名稱至少需要 2 個字元。"))
        if (password.length < 4) return Result.failure(Exception("密碼至少需要 4 個字元。"))
        if (accounts.any { it.provider == AccountProvider.LOCAL && it.username.equals(cleanUser, true) }) {
            return Result.failure(Exception("此帳號名稱已存在，請直接登入或換一個名稱。"))
        }
        val saltBytes = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val salt = saltBytes.joinToString("") { "%02x".format(it) }
        val acc = UserAccount(
            provider = AccountProvider.LOCAL,
            username = cleanUser,
            displayName = displayName.trim().ifEmpty { username.trim() },
            avatarColor = "#8B5CF6",
            passwordSalt = salt,
            passwordHash = hashPassword(password, salt)
        )
        accounts.add(acc)
        activeAccountId = acc.id
        saveToDisk()
        return Result.success(acc)
    }

    fun loginLocalAccount(username: String, password: String): Result<UserAccount> {
        val cleanUser = username.trim().lowercase()
        val acc = accounts.firstOrNull {
            it.provider == AccountProvider.LOCAL && it.username.equals(cleanUser, true)
        } ?: return Result.failure(Exception("找不到此本地帳號，請先建立帳號。"))
        val salt = acc.passwordSalt ?: ""
        if (hashPassword(password, salt) != acc.passwordHash) {
            return Result.failure(Exception("密碼錯誤，請重新確認。"))
        }
        activeAccountId = acc.id
        saveToDisk()
        return Result.success(acc)
    }

    fun upsertOAuthAccount(providerStr: String, profile: OAuthUserProfile): UserAccount {
        val provider = if (providerStr == "discord") AccountProvider.DISCORD else AccountProvider.GOOGLE
        val idx = accounts.indexOfFirst { it.provider == provider && it.providerId == profile.providerId }
        val account = if (idx >= 0) {
            accounts[idx].copy(
                username = profile.username,
                displayName = profile.displayName,
                avatarUrl = profile.avatarUrl
            ).also { accounts[idx] = it }
        } else {
            UserAccount(
                provider = provider,
                username = profile.username,
                displayName = profile.displayName,
                avatarUrl = profile.avatarUrl,
                avatarColor = if (provider == AccountProvider.DISCORD) "#5865F2" else "#EA4335",
                providerId = profile.providerId
            ).also { accounts.add(it) }
        }
        activeAccountId = account.id
        saveToDisk()
        return account
    }

    fun switchAccount(accountId: String) {
        if (accounts.any { it.id == accountId }) {
            activeAccountId = accountId
            saveToDisk()
        }
    }

    fun logoutToGuest() {
        activeAccountId = "guest"
        saveToDisk()
    }

    // ===== In-App GitHub Release Update Check =====

    suspend fun checkForUpdates() {
        updateInfo = updateInfo.copy(checking = true, error = null)
        val result = withContext(Dispatchers.IO) {
            try {
                val conn = (URL("https://api.github.com/repos/yinewdream/YiDaiBrowser/releases/latest")
                    .openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10000
                    readTimeout = 10000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "YiDaiBrowser-Android/1.3.1")
                }
                if (conn.responseCode !in 200..299) {
                    return@withContext updateInfo.copy(
                        checking = false,
                        error = "目前無法存取 Release（HTTP ${conn.responseCode}），可點下方前往 GitHub 查看。"
                    )
                }
                val json = JSONObject(conn.inputStream.bufferedReader().readText())
                val tag = json.optString("tag_name").removePrefix("v").removePrefix("V")
                val notes = json.optString("body", "")
                val htmlUrl = json.optString("html_url", updateInfo.releasePageUrl)
                val assets = json.optJSONArray("assets") ?: JSONArray()
                var apkUrl: String? = null
                for (i in 0 until assets.length()) {
                    val a = assets.getJSONObject(i)
                    if (a.optString("name").endsWith(".apk", ignoreCase = true)) {
                        apkUrl = a.optString("browser_download_url")
                        break
                    }
                }
                val isNewer = compareSemver(tag, updateInfo.currentVersion) > 0
                updateInfo.copy(
                    checking = false,
                    latestVersion = tag,
                    hasUpdate = isNewer,
                    releaseNotes = notes,
                    apkDownloadUrl = apkUrl,
                    releasePageUrl = htmlUrl,
                    error = null
                )
            } catch (e: Exception) {
                updateInfo.copy(checking = false, error = e.message ?: "檢查更新失敗")
            }
        }
        updateInfo = result
    }

    private fun compareSemver(a: String, b: String): Int {
        val pa = a.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val pb = b.split("-")[0].split(".").map { it.toIntOrNull() ?: 0 }
        val maxLen = maxOf(pa.size, pb.size, 3)
        for (i in 0 until maxLen) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    // ===== JSON Persistence =====

    private fun saveToDisk() {
        try {
            val root = JSONObject().apply {
                put("activeAccountId", activeAccountId)
                put("activeWorkspaceId", activeWorkspaceId)
                put("settings", JSONObject().apply {
                    put("theme", settings.theme.name)
                    put("searchEngine", settings.searchEngine.name)
                    put("imageSearchEngine", settings.imageSearchEngine.name)
                    put("adBlockEnabled", settings.adBlockEnabled)
                    put("autoHideHud", settings.autoHideHud)
                    put("desktopMode", settings.desktopMode)
                    put("hasCompletedOnboarding", settings.hasCompletedOnboarding)
                })
                put("oauthConfig", JSONObject().apply {
                    put("discordClientId", oauthConfig.discordClientId)
                    put("discordClientSecret", oauthConfig.discordClientSecret)
                    put("googleClientId", oauthConfig.googleClientId)
                    put("googleClientSecret", oauthConfig.googleClientSecret)
                })
                put("homeCustomization", JSONObject().apply {
                    put("customBackgroundEnabled", homeCustomization.customBackgroundEnabled)
                    put("backgroundImageUri", homeCustomization.backgroundImageUri)
                    put("backgroundDim", homeCustomization.backgroundDim.toDouble())
                    put("homeMusicEnabled", homeCustomization.homeMusicEnabled)
                    put("musicSourceType", homeCustomization.musicSourceType)
                    put("musicTitle", homeCustomization.musicTitle)
                    put("musicUrlOrUri", homeCustomization.musicUrlOrUri)
                })
                put("accounts", JSONArray().apply {
                    accounts.forEach { a ->
                        put(JSONObject().apply {
                            put("id", a.id)
                            put("provider", a.provider.name)
                            put("username", a.username)
                            put("displayName", a.displayName)
                            put("avatarUrl", a.avatarUrl ?: "")
                            put("avatarColor", a.avatarColor)
                            put("providerId", a.providerId ?: "")
                            put("passwordHash", a.passwordHash ?: "")
                            put("passwordSalt", a.passwordSalt ?: "")
                        })
                    }
                })
                put("workspaces", JSONArray().apply {
                    workspaces.forEach { w ->
                        put(JSONObject().apply {
                            put("id", w.id)
                            put("name", w.name)
                            put("iconKey", w.iconKey)
                            put("colorHex", w.colorHex)
                            put("isBuiltin", w.isBuiltin)
                            put("leftShortcuts", serializeShortcuts(w.leftShortcuts))
                            put("rightShortcuts", serializeShortcuts(w.rightShortcuts))
                        })
                    }
                })
                put("history", JSONArray().apply {
                    history.take(250).forEach { h ->
                        put(JSONObject().apply {
                            put("id", h.id)
                            put("url", h.url)
                            put("title", h.title)
                            put("visitedAt", h.visitedAt)
                        })
                    }
                })
                put("topSites", JSONArray().apply {
                    topSites.forEach { t ->
                        put(JSONObject().apply {
                            put("origin", t.origin)
                            put("url", t.url)
                            put("hostname", t.hostname)
                            put("title", t.title)
                            put("visitCount", t.visitCount)
                            put("lastVisitedAt", t.lastVisitedAt)
                        })
                    }
                })
                put("bookmarks", serializeLinks(bookmarks))
                put("toolsList", serializeLinks(toolsList))
                put("readLaterList", serializeLinks(readLaterList))
                put("downloads", JSONArray().apply {
                    downloads.forEach { d ->
                        put(JSONObject().apply {
                            put("id", d.id)
                            put("filename", d.filename)
                            put("url", d.url)
                            put("mimeType", d.mimeType)
                            put("timestamp", d.timestamp)
                            put("downloadManagerId", d.downloadManagerId)
                        })
                    }
                })
            }
            stateFile.writeText(root.toString())
        } catch (_: Exception) {
        }
    }

    private fun serializeShortcuts(list: List<ManualShortcut>): JSONArray = JSONArray().apply {
        list.forEach { s ->
            put(JSONObject().apply {
                put("id", s.id)
                put("side", s.side)
                put("title", s.title)
                put("url", s.url)
            })
        }
    }

    private fun deserializeShortcuts(arr: JSONArray?): List<ManualShortcut> {
        if (arr == null) return emptyList()
        val out = mutableListOf<ManualShortcut>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                ManualShortcut(
                    id = o.optString("id", UUID.randomUUID().toString()),
                    side = o.optString("side", "left"),
                    title = o.optString("title", ""),
                    url = o.optString("url", "")
                )
            )
        }
        return out
    }

    private fun serializeLinks(list: List<SavedLinkItem>): JSONArray = JSONArray().apply {
        list.forEach { l ->
            put(JSONObject().apply {
                put("id", l.id)
                put("url", l.url)
                put("title", l.title)
                put("createdAt", l.createdAt)
            })
        }
    }

    private fun deserializeLinks(arr: JSONArray?): List<SavedLinkItem> {
        if (arr == null) return emptyList()
        val out = mutableListOf<SavedLinkItem>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                SavedLinkItem(
                    id = o.optString("id", UUID.randomUUID().toString()),
                    url = o.optString("url", ""),
                    title = o.optString("title", ""),
                    createdAt = o.optLong("createdAt", System.currentTimeMillis())
                )
            )
        }
        return out
    }

    private fun loadFromDisk() {
        if (!stateFile.exists()) return
        try {
            val root = JSONObject(stateFile.readText())
            activeAccountId = root.optString("activeAccountId", "guest")
            activeWorkspaceId = root.optString("activeWorkspaceId", "default")

            root.optJSONObject("settings")?.let { s ->
                settings = BrowserSettings(
                    theme = runCatching { ThemeMode.valueOf(s.optString("theme", "DARK")) }.getOrDefault(ThemeMode.DARK),
                    searchEngine = runCatching { SearchEngine.valueOf(s.optString("searchEngine", "GOOGLE")) }.getOrDefault(SearchEngine.GOOGLE),
                    imageSearchEngine = runCatching { ImageSearchEngine.valueOf(s.optString("imageSearchEngine", "GOOGLE_LENS")) }.getOrDefault(ImageSearchEngine.GOOGLE_LENS),
                    adBlockEnabled = s.optBoolean("adBlockEnabled", true),
                    autoHideHud = s.optBoolean("autoHideHud", true),
                    desktopMode = s.optBoolean("desktopMode", false),
                    hasCompletedOnboarding = s.optBoolean("hasCompletedOnboarding", false)
                )
            }

            root.optJSONObject("oauthConfig")?.let { c ->
                oauthConfig = OAuthConfig(
                    discordClientId = c.optString("discordClientId", DEFAULT_DISCORD_CLIENT_ID).ifBlank { DEFAULT_DISCORD_CLIENT_ID },
                    discordClientSecret = c.optString("discordClientSecret", ""),
                    googleClientId = c.optString("googleClientId", ""),
                    googleClientSecret = c.optString("googleClientSecret", "")
                )
            }

            root.optJSONObject("homeCustomization")?.let { h ->
                homeCustomization = HomeCustomization(
                    customBackgroundEnabled = h.optBoolean("customBackgroundEnabled", false),
                    backgroundImageUri = h.optString("backgroundImageUri", ""),
                    backgroundDim = h.optDouble("backgroundDim", 0.45).toFloat(),
                    homeMusicEnabled = h.optBoolean("homeMusicEnabled", false),
                    musicSourceType = h.optString("musicSourceType", "youtube"),
                    musicTitle = h.optString("musicTitle", ""),
                    musicUrlOrUri = h.optString("musicUrlOrUri", "")
                )
            }

            root.optJSONArray("accounts")?.let { arr ->
                accounts.clear()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    accounts.add(
                        UserAccount(
                            id = o.optString("id"),
                            provider = runCatching { AccountProvider.valueOf(o.optString("provider", "GUEST")) }.getOrDefault(AccountProvider.GUEST),
                            username = o.optString("username", "guest"),
                            displayName = o.optString("displayName", "訪客模式"),
                            avatarUrl = o.optString("avatarUrl").takeIf { it.isNotBlank() },
                            avatarColor = o.optString("avatarColor", "#38BDF8"),
                            providerId = o.optString("providerId").takeIf { it.isNotBlank() },
                            passwordHash = o.optString("passwordHash").takeIf { it.isNotBlank() },
                            passwordSalt = o.optString("passwordSalt").takeIf { it.isNotBlank() }
                        )
                    )
                }
            }

            root.optJSONArray("workspaces")?.let { arr ->
                workspaces.clear()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    workspaces.add(
                        WorkspaceProfile(
                            id = o.optString("id"),
                            name = o.optString("name"),
                            iconKey = o.optString("iconKey", "sparkles"),
                            colorHex = o.optString("colorHex", "#38BDF8"),
                            isBuiltin = o.optBoolean("isBuiltin", false),
                            leftShortcuts = deserializeShortcuts(o.optJSONArray("leftShortcuts")),
                            rightShortcuts = deserializeShortcuts(o.optJSONArray("rightShortcuts"))
                        )
                    )
                }
            }

            root.optJSONArray("history")?.let { arr ->
                history.clear()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    history.add(
                        HistoryItem(
                            id = o.optString("id"),
                            url = o.optString("url"),
                            title = o.optString("title"),
                            visitedAt = o.optLong("visitedAt")
                        )
                    )
                }
            }

            root.optJSONArray("topSites")?.let { arr ->
                topSites.clear()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    topSites.add(
                        TopSiteItem(
                            origin = o.optString("origin"),
                            url = o.optString("url"),
                            hostname = o.optString("hostname"),
                            title = o.optString("title"),
                            visitCount = o.optInt("visitCount", 1),
                            lastVisitedAt = o.optLong("lastVisitedAt")
                        )
                    )
                }
            }

            bookmarks.clear()
            bookmarks.addAll(deserializeLinks(root.optJSONArray("bookmarks")))
            toolsList.clear()
            toolsList.addAll(deserializeLinks(root.optJSONArray("toolsList")))
            readLaterList.clear()
            readLaterList.addAll(deserializeLinks(root.optJSONArray("readLaterList")))

            root.optJSONArray("downloads")?.let { arr ->
                downloads.clear()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    downloads.add(
                        DownloadRecord(
                            id = o.optString("id"),
                            filename = o.optString("filename"),
                            url = o.optString("url"),
                            mimeType = o.optString("mimeType", "application/octet-stream"),
                            timestamp = o.optLong("timestamp"),
                            downloadManagerId = o.optLong("downloadManagerId", -1L)
                        )
                    )
                }
            }
        } catch (_: Exception) {
        }
    }
}
