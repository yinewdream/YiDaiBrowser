package com.xiaoyi.yidaibrowser

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import com.xiaoyi.yidaibrowser.data.BrowserStore
import com.xiaoyi.yidaibrowser.model.ActiveSheet
import com.xiaoyi.yidaibrowser.model.ThemeMode
import com.xiaoyi.yidaibrowser.service.OAuthService
import com.xiaoyi.yidaibrowser.ui.HomeScreen
import com.xiaoyi.yidaibrowser.ui.WebViewPool
import com.xiaoyi.yidaibrowser.ui.YiDaiModalSheets
import com.xiaoyi.yidaibrowser.ui.YiDaiWebViewContainer
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var store: BrowserStore
    private lateinit var webViewPool: WebViewPool

    private val hudVisibleState = mutableStateOf(true)
    private val activeSheetState = mutableStateOf(ActiveSheet.NONE)
    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null

    private val bgImagePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            runCatching {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            store.updateHomeCustomization {
                it.copy(customBackgroundEnabled = true, backgroundImageUri = uri.toString())
            }
            showToast("已套用自訂主頁背景圖片！")
        }
    }

    private val localAudioPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            runCatching {
                contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val name = uri.lastPathSegment?.substringAfterLast('/') ?: "本機音樂"
            store.updateHomeCustomization {
                it.copy(
                    homeMusicEnabled = true,
                    musicSourceType = "local",
                    musicTitle = name,
                    musicUrlOrUri = uri.toString()
                )
            }
            showToast("已匯入主頁音樂：$name")
        }
    }

    private val webFileChooserLauncher = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        pendingFileCallback?.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
        pendingFileCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = BrowserStore(applicationContext)
        webViewPool = WebViewPool(
            context = this,
            store = store,
            onScrollHudVisibility = { visible -> hudVisibleState.value = visible },
            onToast = { msg -> showToast(msg) },
            onFileChooser = { cb ->
                pendingFileCallback?.onReceiveValue(null)
                pendingFileCallback = cb
                webFileChooserLauncher.launch(arrayOf("*/*"))
            }
        )

        if (!store.settings.hasCompletedOnboarding) {
            activeSheetState.value = ActiveSheet.ONBOARDING
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (activeSheetState.value != ActiveSheet.NONE) {
                    activeSheetState.value = ActiveSheet.NONE
                    return
                }
                val tab = store.activeTab
                if (!tab.isHome) {
                    if (!webViewPool.goBack(tab.id)) {
                        store.goHomeActiveTab()
                        hudVisibleState.value = true
                    }
                    return
                }
                isEnabled = false
                onBackPressedDispatcher.onBackPressed()
                isEnabled = true
            }
        })

        handleIncomingIntent(intent)

        setContent {
            YiDaiAppRoot(
                store = store,
                webViewPool = webViewPool,
                hudVisible = hudVisibleState.value,
                activeSheet = activeSheetState.value,
                onSetHudVisible = { hudVisibleState.value = it },
                onSetActiveSheet = { activeSheetState.value = it },
                onPickBgImage = { bgImagePicker.launch(arrayOf("image/*")) },
                onPickLocalAudio = { localAudioPicker.launch(arrayOf("audio/*")) },
                onToast = { showToast(it) }
            )
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onDestroy() {
        webViewPool.destroyAll()
        super.onDestroy()
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val data = intent?.data ?: return
        val scheme = data.scheme?.lowercase() ?: return
        if (scheme == "yidaibrowser") {
            lifecycleScope.launch {
                val res = OAuthService.handleCallbackUri(data, store.oauthConfig)
                res.onSuccess { (provider, profile) ->
                    val acc = store.upsertOAuthAccount(provider, profile)
                    showToast("登入成功！歡迎 ${acc.displayName}")
                    activeSheetState.value = ActiveSheet.NONE
                }.onFailure { err ->
                    showToast(err.message ?: "授權登入失敗")
                }
            }
        } else if (scheme == "http" || scheme == "https") {
            val tab = store.createTab(isNinja = false, initialUrl = data.toString())
            webViewPool.loadUrl(tab.id, tab.url)
        }
    }

    private fun showToast(message: String) {
        runOnUiThread {
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        }
    }
}

@Composable
private fun YiDaiAppRoot(
    store: BrowserStore,
    webViewPool: WebViewPool,
    hudVisible: Boolean,
    activeSheet: ActiveSheet,
    onSetHudVisible: (Boolean) -> Unit,
    onSetActiveSheet: (ActiveSheet) -> Unit,
    onPickBgImage: () -> Unit,
    onPickLocalAudio: () -> Unit,
    onToast: (String) -> Unit
) {
    val activeTab = store.activeTab
    val isNinja = activeTab.isNinja
    val isLight = !isNinja && store.settings.theme == ThemeMode.LIGHT

    val colorScheme = if (isLight) {
        lightColorScheme(primary = Color(0xFF0284C7), secondary = Color(0xFF7C3AED))
    } else {
        darkColorScheme(primary = Color(0xFF38BDF8), secondary = Color(0xFFA855F7))
    }

    val hudBg = when {
        isNinja -> Color(0xF0110722)
        isLight -> Color(0xF5FFFFFF)
        else -> Color(0xF00B1120)
    }
    val textColor = if (isLight) Color(0xFF0F172A) else Color(0xFFF1F5F9)
    val subColor = if (isLight) Color(0xFF64748B) else Color(0xFF94A3B8)

    var urlText by remember(activeTab.id, activeTab.url) {
        mutableStateOf(if (activeTab.isHome) "" else activeTab.url)
    }

    LaunchedEffect(activeTab.id, activeTab.isHome) {
        if (activeTab.isHome) onSetHudVisible(true)
    }

    val navigate: (String) -> Unit = { raw ->
        store.navigateActiveTab(raw)
        val updated = store.activeTab
        if (!updated.isHome) {
            webViewPool.loadUrl(updated.id, updated.url)
        }
    }

    MaterialTheme(colorScheme = colorScheme) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(if (isNinja) Color(0xFF07050C) else if (isLight) Color(0xFFF4F6FC) else Color(0xFF07090F))
                .statusBarsPadding()
                .navigationBarsPadding()
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                // Auto-hiding Top URL Bar (ONLY visible on webpages when HUD is revealed)
                AnimatedVisibility(
                    visible = !activeTab.isHome && (hudVisible || !store.settings.autoHideHud),
                    enter = slideInVertically { -it } + fadeIn(),
                    exit = slideOutVertically { -it } + fadeOut()
                ) {
                    Column(modifier = Modifier.fillMaxWidth().background(hudBg)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = if (isLight) Color(0xFFF1F5F9) else Color(0xFF161F33),
                                border = BorderStroke(
                                    1.dp,
                                    if (isNinja) Color(0x66A855F7) else Color(0x4438BDF8)
                                ),
                                modifier = Modifier.weight(1f)
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        if (isNinja) Icons.Default.VisibilityOff else Icons.Default.Lock,
                                        null,
                                        tint = if (isNinja) Color(0xFFC084FC) else Color(0xFF10B981),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    BasicTextField(
                                        value = urlText,
                                        onValueChange = { urlText = it },
                                        singleLine = true,
                                        textStyle = TextStyle(color = textColor, fontSize = 14.sp),
                                        cursorBrush = SolidColor(Color(0xFF38BDF8)),
                                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                                        keyboardActions = KeyboardActions(onGo = {
                                            if (urlText.isNotBlank()) navigate(urlText)
                                        }),
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                            Spacer(Modifier.width(4.dp))
                            IconButton(
                                onClick = {
                                    if (activeTab.isLoading) webViewPool.stop(activeTab.id)
                                    else webViewPool.reload(activeTab.id)
                                },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    if (activeTab.isLoading) Icons.Default.Close else Icons.Default.Refresh,
                                    "重新整理",
                                    tint = textColor,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                        if (activeTab.isLoading && activeTab.progress in 1..99) {
                            LinearProgressIndicator(
                                progress = { activeTab.progress / 100f },
                                modifier = Modifier.fillMaxWidth().height(2.dp),
                                color = if (isNinja) Color(0xFFC084FC) else Color(0xFF38BDF8),
                                trackColor = Color.Transparent
                            )
                        }
                    }
                }

                // Main Content Area (Home Screen OR Live WebView)
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    if (activeTab.isHome) {
                        HomeScreen(
                            store = store,
                            isNinja = isNinja,
                            onNavigate = navigate,
                            onOpenSheet = onSetActiveSheet,
                            onOpenNinjaTab = { store.createTab(isNinja = true) },
                            onQuickClearHistory = {
                                val count = store.clearAllHistory(false)
                                onToast("已一鍵刪除 $count 筆瀏覽紀錄")
                            }
                        )
                    } else {
                        key(activeTab.id) {
                            YiDaiWebViewContainer(
                                tab = activeTab,
                                pool = webViewPool,
                                modifier = Modifier.fillMaxSize()
                            )
                        }
                    }

                    // Sleek 1-tap Luminous Prism Reveal Pill when HUD is hidden on a webpage
                    if (!activeTab.isHome && !hudVisible && store.settings.autoHideHud) {
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopCenter)
                                .padding(top = 6.dp)
                                .clip(RoundedCornerShape(50))
                                .background(
                                    Brush.horizontalGradient(
                                        if (isNinja) listOf(Color(0xFFA855F7), Color(0xFFEC4899))
                                        else listOf(Color(0xFF38BDF8), Color(0xFF8B5CF6), Color(0xFFEC4899))
                                    )
                                )
                                .clickable { onSetHudVisible(true) }
                                .padding(horizontal = 24.dp, vertical = 3.dp)
                        ) {
                            Spacer(Modifier.size(width = 36.dp, height = 2.dp))
                        }
                    }
                }

                // Auto-hiding Bottom Navigation Dock
                AnimatedVisibility(
                    visible = activeTab.isHome || hudVisible || !store.settings.autoHideHud,
                    enter = slideInVertically { it } + fadeIn(),
                    exit = slideOutVertically { it } + fadeOut()
                ) {
                    Surface(
                        color = hudBg,
                        border = BorderStroke(0.5.dp, Color(0x22888888)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.SpaceAround,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            IconButton(
                                onClick = {
                                    if (!activeTab.isHome && !webViewPool.goBack(activeTab.id)) {
                                        store.goHomeActiveTab()
                                    }
                                },
                                enabled = !activeTab.isHome
                            ) {
                                Icon(Icons.Default.ArrowBack, "上一頁", tint = if (!activeTab.isHome) textColor else subColor.copy(alpha = 0.35f))
                            }
                            IconButton(
                                onClick = { webViewPool.goForward(activeTab.id) },
                                enabled = activeTab.canGoForward
                            ) {
                                Icon(Icons.Default.ArrowForward, "下一頁", tint = if (activeTab.canGoForward) textColor else subColor.copy(alpha = 0.35f))
                            }
                            IconButton(onClick = { store.goHomeActiveTab() }) {
                                Icon(Icons.Default.Home, "首頁", tint = Color(0xFF38BDF8))
                            }
                            // Tabs Counter Pill
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = Color.Transparent,
                                border = BorderStroke(1.5.dp, if (isNinja) Color(0xFFC084FC) else textColor),
                                modifier = Modifier
                                    .size(28.dp)
                                    .clickable { onSetActiveSheet(ActiveSheet.TABS) }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(
                                        text = "${store.tabs.size}",
                                        color = if (isNinja) Color(0xFFC084FC) else textColor,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            IconButton(onClick = { onSetActiveSheet(ActiveSheet.MENU) }) {
                                Icon(Icons.Default.MoreVert, "選單", tint = textColor)
                            }
                        }
                    }
                }
            }

            YiDaiModalSheets(
                activeSheet = activeSheet,
                store = store,
                onDismiss = { onSetActiveSheet(ActiveSheet.NONE) },
                onOpenSheet = onSetActiveSheet,
                onNavigate = navigate,
                onOpenTab = { ninja -> store.createTab(isNinja = ninja) },
                onCloseTab = { id ->
                    webViewPool.destroyTab(id)
                    store.closeTab(id)
                },
                onPickBgImage = onPickBgImage,
                onPickLocalAudio = onPickLocalAudio,
                onToast = onToast
            )
        }
    }
}
