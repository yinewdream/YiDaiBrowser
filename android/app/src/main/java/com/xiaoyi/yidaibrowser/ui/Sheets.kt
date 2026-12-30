package com.xiaoyi.yidaibrowser.ui

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.DesktopWindows
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xiaoyi.yidaibrowser.R
import com.xiaoyi.yidaibrowser.data.BrowserStore
import com.xiaoyi.yidaibrowser.model.AccountProvider
import com.xiaoyi.yidaibrowser.model.ActiveSheet
import com.xiaoyi.yidaibrowser.model.DISCORD_REDIRECT_URI
import com.xiaoyi.yidaibrowser.model.ImageSearchEngine
import com.xiaoyi.yidaibrowser.model.SearchEngine
import com.xiaoyi.yidaibrowser.model.ThemeMode
import com.xiaoyi.yidaibrowser.service.OAuthService
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun YiDaiModalSheets(
    activeSheet: ActiveSheet,
    store: BrowserStore,
    onDismiss: () -> Unit,
    onOpenSheet: (ActiveSheet) -> Unit,
    onNavigate: (String) -> Unit,
    onOpenTab: (Boolean) -> Unit,
    onCloseTab: (String) -> Unit,
    onPickBgImage: () -> Unit,
    onPickLocalAudio: () -> Unit,
    onToast: (String) -> Unit
) {
    if (activeSheet == ActiveSheet.NONE) return
    val isLight = store.settings.theme == ThemeMode.LIGHT && !store.activeTab.isNinja
    val sheetBg = if (isLight) Color(0xFFFFFFFF) else Color(0xFF0E1526)
    val textColor = if (isLight) Color(0xFF0F172A) else Color(0xFFF1F5F9)
    val subColor = if (isLight) Color(0xFF64748B) else Color(0xFF94A3B8)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = sheetBg,
        contentColor = textColor
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(max = 620.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 6.dp)
        ) {
            when (activeSheet) {
                ActiveSheet.TABS -> TabsSheetContent(store, textColor, subColor, onDismiss, onOpenTab, onCloseTab)
                ActiveSheet.MENU -> MenuSheetContent(store, textColor, onDismiss, onOpenSheet, onOpenTab, onToast)
                ActiveSheet.LISTS -> ListsSheetContent(store, textColor, subColor, onNavigate, onDismiss)
                ActiveSheet.HISTORY -> HistorySheetContent(store, textColor, subColor, onNavigate, onDismiss, onToast)
                ActiveSheet.ACCOUNTS -> AccountsSheetContent(store, textColor, subColor, onToast)
                ActiveSheet.HOME_SETTINGS -> HomeSettingsSheetContent(store, textColor, subColor, onPickBgImage, onPickLocalAudio, onToast)
                ActiveSheet.IMAGE_SEARCH -> ImageSearchSheetContent(store, textColor, subColor, onNavigate, onDismiss)
                ActiveSheet.DOWNLOADS -> DownloadsSheetContent(store, textColor, subColor, onToast)
                ActiveSheet.SETTINGS -> SettingsSheetContent(store, textColor, subColor, onOpenSheet, onToast)
                ActiveSheet.ABOUT -> AboutSheetContent(store, textColor, subColor, onNavigate, onToast)
                ActiveSheet.ONBOARDING -> OnboardingSheetContent(store, textColor, subColor, onDismiss)
                ActiveSheet.NONE -> {}
            }
            Spacer(Modifier.height(28.dp))
        }
    }
}

@Composable
private fun TabsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onDismiss: () -> Unit,
    onOpenTab: (Boolean) -> Unit,
    onCloseTab: (String) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("分頁管理（${store.tabs.size}）", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { onOpenTab(true); onDismiss() }) {
                Icon(Icons.Default.VisibilityOff, null, modifier = Modifier.size(16.dp), tint = Color(0xFFC084FC))
                Spacer(Modifier.width(4.dp))
                Text("忍者分頁")
            }
            Button(onClick = { onOpenTab(false); onDismiss() }) {
                Icon(Icons.Default.Add, null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("新分頁")
            }
        }
    }
    Spacer(Modifier.height(12.dp))
    store.tabs.forEach { tab ->
        val isActive = tab.id == store.activeTabId
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = when {
                tab.isNinja -> Color(0x33A855F7)
                isActive -> Color(0x2838BDF8)
                else -> Color(0x14888888)
            },
            border = BorderStroke(
                1.dp,
                if (isActive) Color(0xFF38BDF8) else Color(0x22888888)
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 4.dp)
                .clickable {
                    store.selectTab(tab.id)
                    onDismiss()
                }
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (tab.isNinja) {
                    Icon(Icons.Default.VisibilityOff, null, tint = Color(0xFFC084FC), modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(tab.title, color = textColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(if (tab.isHome) "主頁" else tab.url, color = subColor, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = { onCloseTab(tab.id) }) {
                    Icon(Icons.Default.Close, "關閉", tint = subColor, modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@Composable
private fun MenuSheetContent(
    store: BrowserStore,
    textColor: Color,
    onDismiss: () -> Unit,
    onOpenSheet: (ActiveSheet) -> Unit,
    onOpenTab: (Boolean) -> Unit,
    onToast: (String) -> Unit
) {
    val tab = store.activeTab
    Text("YiDai 快捷選單", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(12.dp))

    if (!tab.isHome) {
        val inTools = store.toolsList.any { it.url == tab.url }
        val inLater = store.readLaterList.any { it.url == tab.url }
        val inBookmark = store.bookmarks.any { it.url == tab.url }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = {
                    val saved = store.toggleTool(tab.url, tab.title)
                    onToast(if (saved) "已加入「工具清單」" else "已從工具清單移除")
                },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.Build, null, modifier = Modifier.size(16.dp), tint = if (inTools) Color(0xFF38BDF8) else textColor)
                Spacer(Modifier.width(4.dp))
                Text(if (inTools) "已在工具" else "加工具", fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = {
                    val saved = store.toggleReadLater(tab.url, tab.title)
                    onToast(if (saved) "已加入「稍後瀏覽」" else "已從稍後瀏覽移除")
                },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.Schedule, null, modifier = Modifier.size(16.dp), tint = if (inLater) Color(0xFFF59E0B) else textColor)
                Spacer(Modifier.width(4.dp))
                Text(if (inLater) "已稍後" else "稍後瀏覽", fontSize = 12.sp)
            }
            OutlinedButton(
                onClick = {
                    val saved = store.toggleBookmark(tab.url, tab.title)
                    onToast(if (saved) "已加入書籤" else "已移除書籤")
                },
                modifier = Modifier.weight(1f)
            ) {
                Icon(Icons.Default.Bookmark, null, modifier = Modifier.size(16.dp), tint = if (inBookmark) Color(0xFFEC4899) else textColor)
                Spacer(Modifier.width(4.dp))
                Text(if (inBookmark) "已收藏" else "書籤", fontSize = 12.sp)
            }
        }
        Spacer(Modifier.height(10.dp))
    }

    val menuItems = listOf(
        Triple("一鍵刪除全部瀏覽紀錄", Icons.Default.DeleteSweep) {
            val count = store.clearAllHistory(false)
            onToast("已清除 $count 筆瀏覽紀錄")
            onDismiss()
        },
        Triple("開啟忍者模式（無痕隱身）", Icons.Default.VisibilityOff) { onOpenTab(true); onDismiss() },
        Triple("工具清單 / 稍後瀏覽 / 書籤", Icons.Default.Bookmark) { onOpenSheet(ActiveSheet.LISTS) },
        Triple("瀏覽紀錄", Icons.Default.History) { onOpenSheet(ActiveSheet.HISTORY) },
        Triple("以圖搜圖", Icons.Default.CameraAlt) { onOpenSheet(ActiveSheet.IMAGE_SEARCH) },
        Triple("下載管理與檔案分享", Icons.Default.Download) { onOpenSheet(ActiveSheet.DOWNLOADS) },
        Triple("帳號與 Discord 登入（${store.activeAccount.displayName}）", Icons.Default.Person) { onOpenSheet(ActiveSheet.ACCOUNTS) },
        Triple("設定檔與主頁個人化", Icons.Default.Settings) { onOpenSheet(ActiveSheet.HOME_SETTINGS) },
        Triple("切換${if (store.settings.theme == ThemeMode.DARK) "明亮主題（黑Logo）" else "黑暗主題（白Logo）"}", if (store.settings.theme == ThemeMode.DARK) Icons.Default.LightMode else Icons.Default.DarkMode) {
            store.updateSettings {
                it.copy(theme = if (it.theme == ThemeMode.DARK) ThemeMode.LIGHT else ThemeMode.DARK)
            }
            onDismiss()
        },
        Triple("電腦版網頁：${if (store.settings.desktopMode) "已開啟" else "已關閉"}", Icons.Default.DesktopWindows) {
            store.updateSettings { it.copy(desktopMode = !it.desktopMode) }
            onToast(if (store.settings.desktopMode) "已切換為電腦版網頁（重新整理生效）" else "已恢復手機版網頁")
            onDismiss()
        },
        Triple("廣告過濾：${if (store.settings.adBlockEnabled) "開啟（已擋 ${store.totalBlockedAds}）" else "關閉"}", Icons.Default.Shield) {
            store.updateSettings { it.copy(adBlockEnabled = !it.adBlockEnabled) }
            onToast(if (store.settings.adBlockEnabled) "廣告過濾已開啟" else "廣告過濾已關閉")
            onDismiss()
        },
        Triple("瀏覽器設定 / 檢查更新 / 關於小揖資訊服務", Icons.Default.Info) { onOpenSheet(ActiveSheet.SETTINGS) }
    )

    menuItems.forEach { (label, icon, action) ->
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(12.dp))
                .clickable(onClick = action)
                .padding(horizontal = 10.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(icon, null, tint = Color(0xFF38BDF8), modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(12.dp))
            Text(label, color = textColor, fontSize = 14.sp, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun ListsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onNavigate: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var selectedTab by remember { mutableIntStateOf(0) }
    val titles = listOf(
        "工具 (${store.toolsList.size})",
        "稍後瀏覽 (${store.readLaterList.size})",
        "書籤 (${store.bookmarks.size})"
    )
    TabRow(selectedTabIndex = selectedTab, containerColor = Color.Transparent) {
        titles.forEachIndexed { i, title ->
            Tab(selected = selectedTab == i, onClick = { selectedTab = i }, text = { Text(title, fontSize = 12.sp) })
        }
    }
    Spacer(Modifier.height(10.dp))
    val list = when (selectedTab) {
        0 -> store.toolsList
        1 -> store.readLaterList
        else -> store.bookmarks
    }
    if (list.isEmpty()) {
        Text("目前還沒有儲存任何項目，瀏覽網頁時可從選單一鍵加入！", color = subColor, fontSize = 13.sp, modifier = Modifier.padding(vertical = 24.dp))
    } else {
        list.forEach { item ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onNavigate(item.url)
                        onDismiss()
                    }
                    .padding(vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(item.title, color = textColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(item.url, color = subColor, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = {
                    when (selectedTab) {
                        0 -> store.removeTool(item.id)
                        1 -> store.removeReadLater(item.id)
                        else -> store.removeBookmark(item.id)
                    }
                }) {
                    Icon(Icons.Default.Delete, "刪除", tint = Color(0xFFF43F5E), modifier = Modifier.size(18.dp))
                }
            }
            HorizontalDivider(color = Color(0x18888888))
        }
    }
}

@Composable
private fun HistorySheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onNavigate: (String) -> Unit,
    onDismiss: () -> Unit,
    onToast: (String) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("瀏覽紀錄（${store.history.size}）", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
        Button(
            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE11D48)),
            onClick = {
                val n = store.clearAllHistory(true)
                onToast("已深層清除 $n 筆紀錄與 Cookie")
            }
        ) {
            Text("一鍵全部刪除", fontSize = 12.sp)
        }
    }
    Spacer(Modifier.height(10.dp))
    if (store.history.isEmpty()) {
        Text("目前沒有任何瀏覽紀錄（忍者模式永遠不會留存紀錄）。", color = subColor, fontSize = 13.sp, modifier = Modifier.padding(vertical = 24.dp))
    } else {
        store.history.take(80).forEach { h ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        onNavigate(h.url)
                        onDismiss()
                    }
                    .padding(vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(h.title, color = textColor, fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(h.url, color = subColor, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = { store.deleteHistoryItem(h.id) }) {
                    Icon(Icons.Default.Close, "刪除", tint = subColor, modifier = Modifier.size(16.dp))
                }
            }
            HorizontalDivider(color = Color(0x18888888))
        }
    }
}

@Composable
private fun AccountsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onToast: (String) -> Unit
) {
    val context = LocalContext.current
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var isRegister by remember { mutableStateOf(false) }
    var showOAuthBox by remember { mutableStateOf(false) }
    var googleIdInput by remember { mutableStateOf(store.oauthConfig.googleClientId) }

    Text("帳號中心", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(6.dp))
    Text("目前登入：${store.activeAccount.displayName}（${store.activeAccount.provider.name}）", color = subColor, fontSize = 12.sp)
    Spacer(Modifier.height(14.dp))

    // Instant Zero-Secret 1-Click Discord Login!
    Button(
        onClick = { OAuthService.launchDiscordLogin(context, store.oauthConfig) },
        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF5865F2)),
        modifier = Modifier.fillMaxWidth().height(46.dp),
        shape = RoundedCornerShape(14.dp)
    ) {
        Text("使用 Discord 一鍵登入（免填金鑰）", fontWeight = FontWeight.Bold)
    }

    Spacer(Modifier.height(8.dp))
    OutlinedButton(
        onClick = {
            val err = OAuthService.launchGoogleLogin(context, store.oauthConfig)
            if (err != null) {
                showOAuthBox = true
                onToast(err)
            }
        },
        modifier = Modifier.fillMaxWidth().height(44.dp),
        shape = RoundedCornerShape(14.dp)
    ) {
        Text("使用 Google 登入")
    }

    Spacer(Modifier.height(16.dp))
    Text("免電子郵件本地帳號", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(6.dp))
    OutlinedTextField(
        value = username,
        onValueChange = { username = it },
        label = { Text("帳號名稱（免填 Email）") },
        singleLine = true,
        modifier = Modifier.fillMaxWidth()
    )
    if (isRegister) {
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = displayName,
            onValueChange = { displayName = it },
            label = { Text("顯示暱稱（選填）") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
    }
    Spacer(Modifier.height(6.dp))
    OutlinedTextField(
        value = password,
        onValueChange = { password = it },
        label = { Text("密碼（至少 4 碼）") },
        singleLine = true,
        visualTransformation = PasswordVisualTransformation(),
        modifier = Modifier.fillMaxWidth()
    )
    Spacer(Modifier.height(8.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(
            onClick = {
                val res = if (isRegister) store.registerLocalAccount(username, password, displayName)
                else store.loginLocalAccount(username, password)
                res.onSuccess {
                    username = ""; password = ""; displayName = ""
                    onToast("歡迎回來，${it.displayName}！")
                }.onFailure { onToast(it.message ?: "操作失敗") }
            },
            modifier = Modifier.weight(1f)
        ) {
            Text(if (isRegister) "建立本地帳號" else "登入本地帳號")
        }
        TextButton(onClick = { isRegister = !isRegister }) {
            Text(if (isRegister) "改為登入" else "建立新帳號")
        }
    }

    if (store.accounts.size > 1) {
        Spacer(Modifier.height(14.dp))
        Text("快速切換帳號", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = subColor)
        store.accounts.forEach { acc ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        store.switchAccount(acc.id)
                        onToast("已切換至 ${acc.displayName}")
                    }
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("${acc.displayName} (@${acc.username})", color = textColor, fontSize = 13.sp)
                if (acc.id == store.activeAccountId) {
                    Text("使用中", color = Color(0xFF10B981), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }

    if (store.activeAccount.provider != AccountProvider.GUEST) {
        Spacer(Modifier.height(8.dp))
        TextButton(onClick = { store.logoutToGuest(); onToast("已切回訪客模式") }) {
            Text("登出並回到訪客模式", color = Color(0xFFF43F5E))
        }
    }

    Spacer(Modifier.height(10.dp))
    TextButton(onClick = { showOAuthBox = !showOAuthBox }) {
        Text(if (showOAuthBox) "收合 OAuth2 進階設定" else "展開 OAuth2 進階設定（Google Client ID）")
    }
    if (showOAuthBox) {
        Text("Discord 已內建公開 ID，Redirect URI：$DISCORD_REDIRECT_URI", color = subColor, fontSize = 11.sp)
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(
            value = googleIdInput,
            onValueChange = { googleIdInput = it },
            label = { Text("Google OAuth2 Client ID（選填）") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(6.dp))
        Button(onClick = {
            store.updateOAuthConfig(store.oauthConfig.copy(googleClientId = googleIdInput.trim()))
            onToast("已儲存 OAuth2 設定")
        }) { Text("儲存設定") }
    }
}

@Composable
private fun HomeSettingsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onPickBgImage: () -> Unit,
    onPickLocalAudio: () -> Unit,
    onToast: (String) -> Unit
) {
    var newWsName by remember { mutableStateOf("") }
    var musicUrlInput by remember { mutableStateOf(store.homeCustomization.musicUrlOrUri) }

    Text("設定檔與主頁個人化", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(10.dp))
    Text("情境設定檔（切換後左右捷徑獨立儲存）", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = subColor)
    Spacer(Modifier.height(8.dp))

    store.workspaces.forEach { ws ->
        val selected = ws.id == store.activeWorkspaceId
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = if (selected) Color(0x2838BDF8) else Color(0x14888888),
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 3.dp)
                .clickable { store.selectWorkspace(ws.id) }
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "${ws.name}（左 ${ws.leftShortcuts.size} / 右 ${ws.rightShortcuts.size}）",
                    color = textColor,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal,
                    fontSize = 14.sp
                )
                if (!ws.isBuiltin) {
                    IconButton(onClick = { store.deleteWorkspace(ws.id) }) {
                        Icon(Icons.Default.Delete, "刪除", tint = Color(0xFFF43F5E), modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }

    Spacer(Modifier.height(8.dp))
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = newWsName,
            onValueChange = { newWsName = it },
            label = { Text("新增自訂設定檔名稱") },
            singleLine = true,
            modifier = Modifier.weight(1f)
        )
        Button(onClick = {
            if (newWsName.isNotBlank()) {
                store.createWorkspace(newWsName, "sparkles", "#38BDF8")
                newWsName = ""
                onToast("已建立設定檔")
            }
        }) { Text("新增") }
    }

    Spacer(Modifier.height(18.dp))
    HorizontalDivider(color = Color(0x22888888))
    Spacer(Modifier.height(12.dp))
    Text("Discord 專屬主頁功能（預設關閉，需登入 Discord）", fontSize = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFF818CF8))
    if (!store.isDiscordLoggedIn) {
        Spacer(Modifier.height(6.dp))
        Text("請先至「帳號中心」點選 Discord 一鍵登入，即可解鎖自訂圖片背景與主頁音樂播放器！", color = subColor, fontSize = 12.sp)
    } else {
        val hc = store.homeCustomization
        Spacer(Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("開啟自訂圖片背景", color = textColor, fontSize = 14.sp)
            Switch(
                checked = hc.customBackgroundEnabled,
                onCheckedChange = { checked -> store.updateHomeCustomization { it.copy(customBackgroundEnabled = checked) } }
            )
        }
        if (hc.customBackgroundEnabled) {
            OutlinedButton(onClick = onPickBgImage, modifier = Modifier.fillMaxWidth()) {
                Text("從相簿選擇背景圖片")
            }
        }
        Spacer(Modifier.height(8.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("開啟主頁音樂播放器", color = textColor, fontSize = 14.sp)
            Switch(
                checked = hc.homeMusicEnabled,
                onCheckedChange = { checked -> store.updateHomeCustomization { it.copy(homeMusicEnabled = checked) } }
            )
        }
        if (hc.homeMusicEnabled) {
            Spacer(Modifier.height(6.dp))
            OutlinedButton(onClick = onPickLocalAudio, modifier = Modifier.fillMaxWidth()) {
                Text("從手機匯入本機 MP3 音樂")
            }
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = musicUrlInput,
                onValueChange = { musicUrlInput = it },
                label = { Text("或貼上 YouTube / Spotify 播放清單連結") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            Button(onClick = {
                val url = musicUrlInput.trim()
                val src = if (url.contains("spotify", true)) "spotify" else "youtube"
                store.updateHomeCustomization {
                    it.copy(musicSourceType = src, musicTitle = if (src == "spotify") "Spotify 播放清單" else "YouTube 音樂清單", musicUrlOrUri = url)
                }
                onToast("已儲存主頁音樂連結")
            }) { Text("套用播放清單") }
        }
    }
}

@Composable
private fun ImageSearchSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onNavigate: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var imgUrl by remember { mutableStateOf("") }
    Text("以圖搜圖", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(8.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        ImageSearchEngine.entries.forEach { eng ->
            val sel = store.settings.imageSearchEngine == eng
            Surface(
                shape = RoundedCornerShape(50),
                color = if (sel) Color(0xFF38BDF8) else Color(0x18888888),
                modifier = Modifier.clickable { store.updateSettings { it.copy(imageSearchEngine = eng) } }
            ) {
                Text(eng.label, color = if (sel) Color.White else textColor, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp))
            }
        }
    }
    Spacer(Modifier.height(12.dp))
    OutlinedTextField(
        value = imgUrl,
        onValueChange = { imgUrl = it },
        label = { Text("貼上圖片網址（https://...）") },
        singleLine = true,
        modifier = Modifier.fillMaxWidth()
    )
    Spacer(Modifier.height(10.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        Button(
            onClick = {
                val target = if (imgUrl.isNotBlank()) store.settings.imageSearchEngine.searchByUrl(imgUrl)
                else store.settings.imageSearchEngine.landingUrl
                onNavigate(target)
                onDismiss()
            },
            modifier = Modifier.weight(1f)
        ) { Text("立即以圖搜圖") }
        OutlinedButton(
            onClick = {
                onNavigate(store.settings.imageSearchEngine.landingUrl)
                onDismiss()
            },
            modifier = Modifier.weight(1f)
        ) { Text("開啟上傳頁") }
    }
    Spacer(Modifier.height(6.dp))
    Text("提示：點「開啟上傳頁」即可直接從 Android 相簿挑選照片進行辨識搜尋。", color = subColor, fontSize = 11.sp)
}

@Composable
private fun DownloadsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onToast: (String) -> Unit
) {
    val context = LocalContext.current
    Text("下載管理（${store.downloads.size}）", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(8.dp))
    if (store.downloads.isEmpty()) {
        Text("目前還沒有下載項目；下載檔案後可直接一鍵開啟或分享給 Discord / LINE 等 App！", color = subColor, fontSize = 13.sp, modifier = Modifier.padding(vertical = 20.dp))
    } else {
        store.downloads.forEach { dl ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(dl.filename, color = textColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(dl.url, color = subColor, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                IconButton(onClick = {
                    val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                    val uri: Uri? = if (dl.downloadManagerId > 0) dm.getUriForDownloadedFile(dl.downloadManagerId) else null
                    if (uri != null) {
                        val share = Intent(Intent.ACTION_SEND).apply {
                            type = dl.mimeType
                            putExtra(Intent.EXTRA_STREAM, uri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        }
                        context.startActivity(Intent.createChooser(share, "分享檔案"))
                    } else {
                        onToast("請至系統「下載」資料夾查看檔案")
                    }
                }) {
                    Icon(Icons.Default.Share, "分享", tint = Color(0xFF38BDF8))
                }
                IconButton(onClick = { store.removeDownload(dl.id) }) {
                    Icon(Icons.Default.Close, "移除", tint = subColor, modifier = Modifier.size(18.dp))
                }
            }
            HorizontalDivider(color = Color(0x18888888))
        }
    }
}

@Composable
private fun SettingsSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onOpenSheet: (ActiveSheet) -> Unit,
    onToast: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    Text("瀏覽器設定", fontSize = 18.sp, fontWeight = FontWeight.Bold, color = textColor)
    Spacer(Modifier.height(10.dp))

    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Column {
            Text("滑動自動隱藏上方／底部工具列", color = textColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text("往下滑網頁時隱藏工具列，畫面超乾淨不遮擋", color = subColor, fontSize = 11.sp)
        }
        Switch(
            checked = store.settings.autoHideHud,
            onCheckedChange = { v -> store.updateSettings { it.copy(autoHideHud = v) } }
        )
    }
    Spacer(Modifier.height(8.dp))
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Column {
            Text("即時廣告與追蹤器過濾", color = textColor, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            Text("已累計攔截 ${store.totalBlockedAds} 次廣告請求", color = subColor, fontSize = 11.sp)
        }
        Switch(
            checked = store.settings.adBlockEnabled,
            onCheckedChange = { v -> store.updateSettings { it.copy(adBlockEnabled = v) } }
        )
    }

    Spacer(Modifier.height(12.dp))
    Text("預設搜尋引擎", color = subColor, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    Spacer(Modifier.height(6.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        SearchEngine.entries.forEach { eng ->
            val sel = store.settings.searchEngine == eng
            Surface(
                shape = RoundedCornerShape(50),
                color = if (sel) Color(0xFF38BDF8) else Color(0x18888888),
                modifier = Modifier.clickable { store.updateSettings { it.copy(searchEngine = eng) } }
            ) {
                Text(eng.label, color = if (sel) Color.White else textColor, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp))
            }
        }
    }

    Spacer(Modifier.height(16.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
        Button(
            onClick = {
                scope.launch {
                    store.checkForUpdates()
                    onOpenSheet(ActiveSheet.ABOUT)
                }
            },
            modifier = Modifier.weight(1f)
        ) {
            Icon(Icons.Default.SystemUpdate, null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("檢查新版本 / 關於")
        }
        OutlinedButton(
            onClick = { onOpenSheet(ActiveSheet.ONBOARDING) },
            modifier = Modifier.weight(1f)
        ) { Text("重看新手教學") }
    }
}

@Composable
private fun AboutSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onNavigate: (String) -> Unit,
    onToast: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val upd = store.updateInfo
    LaunchedEffect(Unit) {
        if (upd.latestVersion == null && !upd.checking) {
            store.checkForUpdates()
        }
    }

    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Image(
            painter = painterResource(id = if (store.settings.theme == ThemeMode.LIGHT) R.drawable.logo_light else R.drawable.logo_dark),
            contentDescription = null,
            modifier = Modifier.size(80.dp)
        )
        Spacer(Modifier.height(8.dp))
        Text("YiDai Browser 揖代虛界", fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, color = textColor)
        Text("Android 原生版 v${upd.currentVersion} ・ 小揖資訊服務", fontSize = 12.sp, color = Color(0xFF38BDF8))
        Spacer(Modifier.height(14.dp))

        when {
            upd.checking -> Text("正在檢查 GitHub 最新版本...", color = subColor, fontSize = 13.sp)
            upd.hasUpdate -> {
                Text("🎉 發現新版本 v${upd.latestVersion}！", color = Color(0xFF10B981), fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                Button(onClick = {
                    onNavigate(upd.apkDownloadUrl ?: upd.releasePageUrl)
                    onToast("正在開啟新版 APK 下載頁")
                }) { Text("下載最新 Android APK") }
            }
            upd.error != null -> {
                Text(upd.error, color = subColor, fontSize = 12.sp)
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = { onNavigate(upd.releasePageUrl) }) { Text("前往 GitHub Releases") }
            }
            else -> Text("目前已是最新版本！", color = Color(0xFF10B981), fontSize = 13.sp)
        }

        Spacer(Modifier.height(12.dp))
        OutlinedButton(onClick = { scope.launch { store.checkForUpdates() } }) {
            Text("重新檢查更新")
        }
        Spacer(Modifier.height(10.dp))
        Text("Copyright © 2026 小揖資訊服務", color = subColor, fontSize = 11.sp)
    }
}

@Composable
private fun OnboardingSheetContent(
    store: BrowserStore,
    textColor: Color,
    subColor: Color,
    onDismiss: () -> Unit
) {
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
        Image(
            painter = painterResource(id = if (store.settings.theme == ThemeMode.LIGHT) R.drawable.logo_light else R.drawable.logo_dark),
            contentDescription = null,
            modifier = Modifier.size(86.dp)
        )
        Spacer(Modifier.height(10.dp))
        Text("歡迎來到 YiDai Browser（揖代虛界）", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = textColor)
        Spacer(Modifier.height(6.dp))
        Text(
            "小揖資訊服務打造的 Android 沉浸式瀏覽器：往下滑自動隱藏工具列不擋網頁、內建即時廣告過濾、忍者模式、免填金鑰 Discord 登入與對稱快捷設定檔！",
            color = subColor,
            fontSize = 12.sp
        )
        Spacer(Modifier.height(14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xFF0A0F1D),
                border = BorderStroke(2.dp, if (store.settings.theme == ThemeMode.DARK) Color(0xFF38BDF8) else Color(0x33FFFFFF)),
                modifier = Modifier.weight(1f).clickable { store.updateSettings { it.copy(theme = ThemeMode.DARK) } }
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(14.dp)) {
                    Image(painterResource(R.drawable.logo_dark), null, modifier = Modifier.size(44.dp))
                    Spacer(Modifier.height(6.dp))
                    Text("黑暗主題", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("白色青暈 Logo", color = Color(0xFF94A3B8), fontSize = 11.sp)
                }
            }
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xFFF8FAFC),
                border = BorderStroke(2.dp, if (store.settings.theme == ThemeMode.LIGHT) Color(0xFF8B5CF6) else Color(0x33000000)),
                modifier = Modifier.weight(1f).clickable { store.updateSettings { it.copy(theme = ThemeMode.LIGHT) } }
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(14.dp)) {
                    Image(painterResource(R.drawable.logo_light), null, modifier = Modifier.size(44.dp))
                    Spacer(Modifier.height(6.dp))
                    Text("明亮主題", color = Color(0xFF0F172A), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text("黑色紫暈 Logo", color = Color(0xFF64748B), fontSize = 11.sp)
                }
            }
        }
        Spacer(Modifier.height(16.dp))
        Button(
            onClick = {
                store.updateSettings { it.copy(hasCompletedOnboarding = true) }
                onDismiss()
            },
            modifier = Modifier.fillMaxWidth().height(46.dp),
            shape = RoundedCornerShape(14.dp)
        ) {
            Text("開始探索揖代虛界！", fontWeight = FontWeight.Bold)
        }
    }
}
