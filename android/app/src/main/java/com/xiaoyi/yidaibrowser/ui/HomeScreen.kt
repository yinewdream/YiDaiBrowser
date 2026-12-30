package com.xiaoyi.yidaibrowser.ui

import android.graphics.BitmapFactory
import android.media.MediaPlayer
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Bookmarks
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.xiaoyi.yidaibrowser.R
import com.xiaoyi.yidaibrowser.data.BrowserStore
import com.xiaoyi.yidaibrowser.model.ActiveSheet
import com.xiaoyi.yidaibrowser.model.ManualShortcut
import com.xiaoyi.yidaibrowser.model.ThemeMode

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(
    store: BrowserStore,
    isNinja: Boolean,
    onNavigate: (String) -> Unit,
    onOpenSheet: (ActiveSheet) -> Unit,
    onOpenNinjaTab: () -> Unit,
    onQuickClearHistory: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val isLight = !isNinja && store.settings.theme == ThemeMode.LIGHT
    val textPrimary = if (isLight) Color(0xFF0F172A) else Color(0xFFF1F5F9)
    val textSecondary = if (isLight) Color(0xFF64748B) else Color(0xFF94A3B8)
    val cardBg = when {
        isNinja -> Color(0xCC160C28)
        isLight -> Color(0xE6FFFFFF)
        else -> Color(0xCC111827)
    }
    val cardBorder = when {
        isNinja -> Color(0x55A855F7)
        isLight -> Color(0xFFDDE3F0)
        else -> Color(0x33FFFFFF)
    }

    var searchQuery by remember { mutableStateOf("") }
    var addingSide by remember { mutableStateOf<String?>(null) }
    var newShortcutTitle by remember { mutableStateOf("") }
    var newShortcutUrl by remember { mutableStateOf("") }

    // Optional Discord-unlocked background image bitmap
    val customBg = store.homeCustomization
    val showCustomBg = !isNinja && store.isDiscordLoggedIn && customBg.customBackgroundEnabled && customBg.backgroundImageUri.isNotBlank()
    val bgBitmap = remember(customBg.backgroundImageUri, showCustomBg) {
        if (!showCustomBg) null
        else runCatching {
            context.contentResolver.openInputStream(Uri.parse(customBg.backgroundImageUri))?.use {
                BitmapFactory.decodeStream(it)?.asImageBitmap()
            }
        }.getOrNull()
    }

    // Optional Discord-unlocked local MP3 playback
    var isMusicPlaying by remember { mutableStateOf(false) }
    val mediaPlayer = remember { MediaPlayer() }
    DisposableEffect(Unit) {
        onDispose {
            runCatching { mediaPlayer.release() }
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                if (isNinja) {
                    Brush.verticalGradient(listOf(Color(0xFF0B0617), Color(0xFF150A28), Color(0xFF07040D)))
                } else if (isLight) {
                    Brush.verticalGradient(listOf(Color(0xFFF5F7FC), Color(0xFFECEFF8)))
                } else {
                    Brush.verticalGradient(listOf(Color(0xFF070B14), Color(0xFF0D1426), Color(0xFF060912)))
                }
            )
    ) {
        if (bgBitmap != null) {
            Image(
                bitmap = bgBitmap,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = customBg.backgroundDim.coerceIn(0.15f, 0.85f)))
            )
        }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 18.dp, vertical = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Top bar: Workspace Profile selector (left) + Account & Home Settings (right)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (!isNinja) {
                    val ws = store.activeWorkspace
                    val wsColor = runCatching { Color(android.graphics.Color.parseColor(ws.colorHex)) }
                        .getOrDefault(Color(0xFF38BDF8))
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = cardBg,
                        border = BorderStroke(1.dp, wsColor.copy(alpha = 0.5f)),
                        modifier = Modifier.clickable { onOpenSheet(ActiveSheet.HOME_SETTINGS) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(wsColor)
                            )
                            Spacer(Modifier.width(7.dp))
                            Text(
                                text = "設定檔：${ws.name}",
                                color = textPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                } else {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = Color(0x44A855F7),
                        border = BorderStroke(1.dp, Color(0x88C084FC))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.VisibilityOff, null, tint = Color(0xFFE9D5FF), modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("忍者模式・無痕隱身", color = Color(0xFFE9D5FF), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = cardBg,
                        border = BorderStroke(1.dp, cardBorder),
                        modifier = Modifier.clickable { onOpenSheet(ActiveSheet.ACCOUNTS) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Default.Person, null, tint = Color(0xFF38BDF8), modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = store.activeAccount.displayName,
                                color = textPrimary,
                                fontSize = 12.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    if (!isNinja) {
                        Surface(
                            shape = CircleShape,
                            color = cardBg,
                            border = BorderStroke(1.dp, cardBorder),
                            modifier = Modifier
                                .size(34.dp)
                                .clickable { onOpenSheet(ActiveSheet.HOME_SETTINGS) }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.Tune, "主頁設定", tint = textPrimary, modifier = Modifier.size(18.dp))
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(22.dp))

            // Brand Logo (Black Logo on Light Theme, White Logo on Dark Theme & Ninja Mode)
            Image(
                painter = painterResource(id = if (isLight) R.drawable.logo_light else R.drawable.logo_dark),
                contentDescription = "YiDai Browser Logo",
                modifier = Modifier.size(92.dp)
            )
            Spacer(Modifier.height(8.dp))
            Text(
                text = if (isNinja) "忍者模式・無痕虛界" else "YiDai Browser 揖代虛界",
                color = textPrimary,
                fontSize = 21.sp,
                fontWeight = FontWeight.ExtraBold
            )
            Text(
                text = if (isNinja) "此分頁關閉後不保留瀏覽紀錄、常用網頁與暫存" else "小揖資訊服務 ・ 沉浸式全能瀏覽器",
                color = textSecondary,
                fontSize = 12.sp
            )

            Spacer(Modifier.height(18.dp))

            // Prismatic Search / URL Box
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = cardBg,
                border = BorderStroke(
                    1.5.dp,
                    Brush.horizontalGradient(
                        if (isNinja) listOf(Color(0xFFA855F7), Color(0xFFEC4899))
                        else listOf(Color(0xFF38BDF8), Color(0xFF8B5CF6), Color(0xFFEC4899))
                    )
                ),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Default.Search, null, tint = Color(0xFF38BDF8), modifier = Modifier.size(20.dp))
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = {
                            Text(
                                "搜尋 ${store.settings.searchEngine.label} 或輸入網址...",
                                color = textSecondary,
                                fontSize = 14.sp
                            )
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Go),
                        keyboardActions = KeyboardActions(onGo = {
                            if (searchQuery.isNotBlank()) {
                                onNavigate(searchQuery)
                                searchQuery = ""
                            }
                        }),
                        colors = androidx.compose.material3.OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = Color.Transparent,
                            unfocusedBorderColor = Color.Transparent,
                            focusedTextColor = textPrimary,
                            unfocusedTextColor = textPrimary,
                            cursorColor = Color(0xFF38BDF8)
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = { onOpenSheet(ActiveSheet.IMAGE_SEARCH) }) {
                        Icon(Icons.Default.CameraAlt, "以圖搜圖", tint = Color(0xFFA78BFA))
                    }
                }
            }

            Spacer(Modifier.height(14.dp))

            // Quick Action Chips
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                HomeQuickChip(
                    label = if (store.settings.adBlockEnabled) "廣告過濾：開 (${store.totalBlockedAds})" else "廣告過濾：關",
                    icon = Icons.Default.Shield,
                    tint = if (store.settings.adBlockEnabled) Color(0xFF10B981) else Color(0xFF94A3B8),
                    bg = cardBg,
                    border = cardBorder,
                    textColor = textPrimary
                ) {
                    store.updateSettings { it.copy(adBlockEnabled = !it.adBlockEnabled) }
                }
                HomeQuickChip("忍者模式", Icons.Default.VisibilityOff, Color(0xFFC084FC), cardBg, cardBorder, textPrimary) {
                    onOpenNinjaTab()
                }
                HomeQuickChip("一鍵刪紀錄", Icons.Default.DeleteSweep, Color(0xFFF43F5E), cardBg, cardBorder, textPrimary) {
                    onQuickClearHistory()
                }
                HomeQuickChip("清單/書籤", Icons.Default.Bookmarks, Color(0xFF38BDF8), cardBg, cardBorder, textPrimary) {
                    onOpenSheet(ActiveSheet.LISTS)
                }
                HomeQuickChip("下載管理", Icons.Default.Download, Color(0xFFF59E0B), cardBg, cardBorder, textPrimary) {
                    onOpenSheet(ActiveSheet.DOWNLOADS)
                }
            }

            // Optional Discord-unlocked Home Music Bar (OFF by default)
            if (!isNinja && store.isDiscordLoggedIn && customBg.homeMusicEnabled) {
                Spacer(Modifier.height(14.dp))
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = cardBg,
                    border = BorderStroke(1.dp, Color(0x665865F2)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.MusicNote, null, tint = Color(0xFF818CF8))
                        Spacer(Modifier.width(10.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = customBg.musicTitle.ifBlank { "主頁音樂播放器" },
                                color = textPrimary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = if (customBg.musicUrlOrUri.isBlank()) "點右側齒輪匯入 MP3 或貼上 YT / Spotify 連結" else customBg.musicSourceType.uppercase(),
                                color = textSecondary,
                                fontSize = 11.sp
                            )
                        }
                        if (customBg.musicUrlOrUri.isNotBlank()) {
                            IconButton(onClick = {
                                if (customBg.musicSourceType == "local") {
                                    if (isMusicPlaying) {
                                        runCatching { mediaPlayer.pause() }
                                        isMusicPlaying = false
                                    } else {
                                        runCatching {
                                            mediaPlayer.reset()
                                            mediaPlayer.setDataSource(context, Uri.parse(customBg.musicUrlOrUri))
                                            mediaPlayer.isLooping = true
                                            mediaPlayer.prepare()
                                            mediaPlayer.start()
                                            isMusicPlaying = true
                                        }
                                    }
                                } else {
                                    onNavigate(customBg.musicUrlOrUri)
                                }
                            }) {
                                Icon(
                                    if (isMusicPlaying) Icons.Default.Pause else Icons.Default.PlayArrow,
                                    "播放音樂",
                                    tint = Color(0xFF38BDF8)
                                )
                            }
                        }
                    }
                }
            }

            // Symmetrical Left & Right Manual Shortcuts (Clean/Blank when empty!)
            if (!isNinja) {
                val ws = store.activeWorkspace
                Spacer(Modifier.height(18.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    ShortcutWingColumn(
                        title = "左側捷徑",
                        items = ws.leftShortcuts,
                        cardBg = cardBg,
                        cardBorder = cardBorder,
                        textPrimary = textPrimary,
                        textSecondary = textSecondary,
                        onOpen = onNavigate,
                        onAdd = { addingSide = "left" },
                        onDelete = { store.removeManualShortcut("left", it) },
                        modifier = Modifier.weight(1f)
                    )
                    ShortcutWingColumn(
                        title = "右側捷徑",
                        items = ws.rightShortcuts,
                        cardBg = cardBg,
                        cardBorder = cardBorder,
                        textPrimary = textPrimary,
                        textSecondary = textSecondary,
                        onOpen = onNavigate,
                        onAdd = { addingSide = "right" },
                        onDelete = { store.removeManualShortcut("right", it) },
                        modifier = Modifier.weight(1f)
                    )
                }

                // Auto Top Sites (Strictly Non-Ninja visits)
                if (store.topSites.isNotEmpty()) {
                    Spacer(Modifier.height(18.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Default.AutoAwesome, null, tint = Color(0xFF38BDF8), modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("常用網頁（自動排除忍者模式）", color = textSecondary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                    Spacer(Modifier.height(8.dp))
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        store.topSites.take(8).forEach { site ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = cardBg,
                                border = BorderStroke(1.dp, cardBorder),
                                modifier = Modifier.clickable { onNavigate(site.url) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(22.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFF38BDF8).copy(alpha = 0.2f)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(
                                            text = site.title.take(1).uppercase(),
                                            color = Color(0xFF38BDF8),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = site.title,
                                        color = textPrimary,
                                        fontSize = 12.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(32.dp))
        }
    }

    if (addingSide != null) {
        AlertDialog(
            onDismissRequest = { addingSide = null },
            title = { Text(if (addingSide == "left") "新增左側捷徑" else "新增右側捷徑") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = newShortcutTitle,
                        onValueChange = { newShortcutTitle = it },
                        label = { Text("名稱（例如 GitHub、YouTube）") },
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = newShortcutUrl,
                        onValueChange = { newShortcutUrl = it },
                        label = { Text("網址（例如 https://github.com）") },
                        singleLine = true
                    )
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (newShortcutUrl.isNotBlank()) {
                        store.addManualShortcut(addingSide!!, newShortcutTitle, newShortcutUrl)
                        newShortcutTitle = ""
                        newShortcutUrl = ""
                        addingSide = null
                    }
                }) { Text("加入") }
            },
            dismissButton = {
                TextButton(onClick = { addingSide = null }) { Text("取消") }
            }
        )
    }
}

@Composable
private fun HomeQuickChip(
    label: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    tint: Color,
    bg: Color,
    border: Color,
    textColor: Color,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(50),
        color = bg,
        border = BorderStroke(1.dp, border),
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(14.dp))
            Spacer(Modifier.width(5.dp))
            Text(label, color = textColor, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
private fun ShortcutWingColumn(
    title: String,
    items: List<ManualShortcut>,
    cardBg: Color,
    cardBorder: Color,
    textPrimary: Color,
    textSecondary: Color,
    onOpen: (String) -> Unit,
    onAdd: () -> Unit,
    onDelete: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(title, color = textSecondary, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
            Box(
                modifier = Modifier
                    .size(24.dp)
                    .clip(CircleShape)
                    .background(cardBg)
                    .border(1.dp, cardBorder, CircleShape)
                    .clickable(onClick = onAdd),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Default.Add, "新增捷徑", tint = Color(0xFF38BDF8), modifier = Modifier.size(14.dp))
            }
        }

        // Clean blank space when no shortcuts exist!
        items.forEach { item ->
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = cardBg,
                border = BorderStroke(1.dp, cardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onOpen(item.url) }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = item.title,
                        color = textPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Icon(
                        Icons.Default.Close,
                        "移除",
                        tint = textSecondary,
                        modifier = Modifier
                            .size(15.dp)
                            .clickable { onDelete(item.id) }
                    )
                }
            }
        }
    }
}
