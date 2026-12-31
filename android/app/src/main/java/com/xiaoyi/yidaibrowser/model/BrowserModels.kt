package com.xiaoyi.yidaibrowser.model

import java.util.UUID

const val YIDAI_HOME_URL = "yidai://home"
const val YIDAI_NINJA_HOME_URL = "yidai://ninja"
const val DEFAULT_DISCORD_CLIENT_ID = "1587454982855335968"
const val DISCORD_REDIRECT_URI = "yidaibrowser://auth/discord/callback"
const val GOOGLE_REDIRECT_URI = "yidaibrowser://auth/google/callback"

enum class ThemeMode { DARK, LIGHT }

enum class SearchEngine(val label: String) {
    GOOGLE("Google"),
    BING("Bing"),
    DUCKDUCKGO("DuckDuckGo"),
    YAHOO("Yahoo 奇摩");

    fun searchUrl(query: String): String {
        val q = java.net.URLEncoder.encode(query, "UTF-8")
        return when (this) {
            GOOGLE -> "https://www.google.com/search?q=$q"
            BING -> "https://www.bing.com/search?q=$q"
            DUCKDUCKGO -> "https://duckduckgo.com/?q=$q"
            YAHOO -> "https://tw.search.yahoo.com/search?p=$q"
        }
    }
}

enum class ImageSearchEngine(val label: String, val landingUrl: String) {
    GOOGLE_LENS("Google Lens", "https://lens.google.com/"),
    BING_VISUAL("Bing 以圖搜圖", "https://www.bing.com/visualsearch"),
    YANDEX("Yandex 圖片搜尋", "https://yandex.com/images/");

    fun searchByUrl(imageUrl: String): String {
        val enc = java.net.URLEncoder.encode(imageUrl.trim(), "UTF-8")
        return when (this) {
            GOOGLE_LENS -> "https://lens.google.com/uploadbyurl?url=$enc"
            BING_VISUAL -> "https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIIRP&sbisrc=UrlPaste&q=imgurl:$enc"
            YANDEX -> "https://yandex.com/images/search?rpt=imageview&url=$enc"
        }
    }
}

enum class AccountProvider { GUEST, LOCAL, DISCORD, GOOGLE }

data class UserAccount(
    val id: String = UUID.randomUUID().toString(),
    val provider: AccountProvider = AccountProvider.GUEST,
    val username: String = "guest",
    val displayName: String = "訪客模式",
    val avatarUrl: String? = null,
    val avatarColor: String = "#38BDF8",
    val providerId: String? = null,
    val passwordHash: String? = null,
    val passwordSalt: String? = null
)

data class OAuthConfig(
    val discordClientId: String = DEFAULT_DISCORD_CLIENT_ID,
    val discordClientSecret: String = "",
    val googleClientId: String = "",
    val googleClientSecret: String = ""
)

data class BrowserSettings(
    val theme: ThemeMode = ThemeMode.DARK,
    val searchEngine: SearchEngine = SearchEngine.GOOGLE,
    val imageSearchEngine: ImageSearchEngine = ImageSearchEngine.GOOGLE_LENS,
    val adBlockEnabled: Boolean = true,
    val autoHideHud: Boolean = true,
    val desktopMode: Boolean = false,
    val hasCompletedOnboarding: Boolean = false
)

data class ManualShortcut(
    val id: String = UUID.randomUUID().toString(),
    val side: String = "left", // "left" or "right"
    val title: String,
    val url: String
)

data class WorkspaceProfile(
    val id: String,
    val name: String,
    val iconKey: String,
    val colorHex: String,
    val isBuiltin: Boolean = false,
    val leftShortcuts: List<ManualShortcut> = emptyList(),
    val rightShortcuts: List<ManualShortcut> = emptyList()
)

data class HomeCustomization(
    val customBackgroundEnabled: Boolean = false,
    val backgroundImageUri: String = "",
    val backgroundDim: Float = 0.45f,
    val homeMusicEnabled: Boolean = false,
    val musicSourceType: String = "youtube", // "local" | "youtube" | "spotify"
    val musicTitle: String = "",
    val musicUrlOrUri: String = ""
)

data class SavedLinkItem(
    val id: String = UUID.randomUUID().toString(),
    val url: String,
    val title: String,
    val createdAt: Long = System.currentTimeMillis()
)

data class HistoryItem(
    val id: String = UUID.randomUUID().toString(),
    val url: String,
    val title: String,
    val visitedAt: Long = System.currentTimeMillis()
)

data class TopSiteItem(
    val origin: String,
    val url: String,
    val hostname: String,
    val title: String,
    val visitCount: Int = 1,
    val lastVisitedAt: Long = System.currentTimeMillis()
)

data class DownloadRecord(
    val id: String = UUID.randomUUID().toString(),
    val filename: String,
    val url: String,
    val mimeType: String,
    val timestamp: Long = System.currentTimeMillis(),
    val downloadManagerId: Long = -1L
)

data class BrowserTab(
    val id: String = UUID.randomUUID().toString(),
    val isNinja: Boolean = false,
    val url: String = if (isNinja) YIDAI_NINJA_HOME_URL else YIDAI_HOME_URL,
    val title: String = if (isNinja) "忍者模式・新分頁" else "揖代虛界・首頁",
    val isLoading: Boolean = false,
    val progress: Int = 0,
    val canGoBack: Boolean = false,
    val canGoForward: Boolean = false,
    val blockedAds: Int = 0
) {
    val isHome: Boolean
        get() = url == YIDAI_HOME_URL || url == YIDAI_NINJA_HOME_URL
}

data class UpdateInfo(
    val checking: Boolean = false,
    val currentVersion: String = "1.4.0",
    val latestVersion: String? = null,
    val hasUpdate: Boolean = false,
    val releaseNotes: String = "",
    val apkDownloadUrl: String? = null,
    val releasePageUrl: String = "https://github.com/yinewdream/YiDaiBrowser/releases",
    val error: String? = null
)

enum class ActiveSheet {
    NONE,
    TABS,
    MENU,
    LISTS,
    HISTORY,
    ACCOUNTS,
    HOME_SETTINGS,
    IMAGE_SEARCH,
    DOWNLOADS,
    SETTINGS,
    ABOUT,
    ONBOARDING
}
