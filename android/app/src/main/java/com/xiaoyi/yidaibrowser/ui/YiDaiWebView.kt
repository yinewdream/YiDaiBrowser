package com.xiaoyi.yidaibrowser.ui

import android.annotation.SuppressLint
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.xiaoyi.yidaibrowser.data.BrowserStore
import com.xiaoyi.yidaibrowser.model.BrowserTab
import com.xiaoyi.yidaibrowser.model.DownloadRecord
import com.xiaoyi.yidaibrowser.service.AdBlocker

class WebViewPool(
    private val context: Context,
    private val store: BrowserStore,
    private val onScrollHudVisibility: (Boolean) -> Unit,
    private val onToast: (String) -> Unit,
    private val onFileChooser: (ValueCallback<Array<Uri>>) -> Unit
) {
    private val views = mutableMapOf<String, WebView>()
    private val lastLoadedUrl = mutableMapOf<String, String>()

    @SuppressLint("SetJavaScriptEnabled")
    fun getOrCreate(tab: BrowserTab): WebView {
        val existing = views[tab.id]
        if (existing != null) {
            applySettings(existing, tab.isNinja)
            val target = tab.url
            if (!tab.isHome && target.startsWith("http") && lastLoadedUrl[tab.id] != target && existing.url != target) {
                lastLoadedUrl[tab.id] = target
                existing.loadUrl(target)
            }
            return existing
        }

        val wv = object : WebView(context) {
            private var accumulatedDy = 0
            override fun onScrollChanged(l: Int, t: Int, oldl: Int, oldt: Int) {
                super.onScrollChanged(l, t, oldl, oldt)
                if (!store.settings.autoHideHud) return
                val dy = t - oldt
                if (t <= 16) {
                    accumulatedDy = 0
                    onScrollHudVisibility(true)
                    return
                }
                if ((dy > 0 && accumulatedDy < 0) || (dy < 0 && accumulatedDy > 0)) {
                    accumulatedDy = 0
                }
                accumulatedDy += dy
                if (accumulatedDy > 36) {
                    accumulatedDy = 0
                    onScrollHudVisibility(false)
                } else if (accumulatedDy < -28) {
                    accumulatedDy = 0
                    onScrollHudVisibility(true)
                }
            }
        }

        wv.layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        )
        applySettings(wv, tab.isNinja)

        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val reqUrl = request?.url?.toString()
                if (store.settings.adBlockEnabled && request?.isForMainFrame == false && AdBlocker.shouldBlock(reqUrl)) {
                    wv.post { store.incrementBlockedAd(tab.id) }
                    return AdBlocker.emptyResponse()
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                if (scheme == "http" || scheme == "https") {
                    return false
                }
                return try {
                    val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                    true
                } catch (_: Exception) {
                    true
                }
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                if (!url.isNullOrBlank()) {
                    lastLoadedUrl[tab.id] = url
                    store.updateTabNavigation(
                        tabId = tab.id,
                        url = url,
                        isLoading = true,
                        progress = 15,
                        canGoBack = view?.canGoBack() ?: false,
                        canGoForward = view?.canGoForward() ?: false
                    )
                }
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                if (store.settings.adBlockEnabled) {
                    view?.evaluateJavascript(AdBlocker.COSMETIC_HIDING_JS, null)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                if (!url.isNullOrBlank()) {
                    lastLoadedUrl[tab.id] = url
                }
                if (store.settings.adBlockEnabled) {
                    view?.evaluateJavascript(AdBlocker.COSMETIC_HIDING_JS, null)
                }
                store.updateTabNavigation(
                    tabId = tab.id,
                    url = url,
                    title = view?.title,
                    isLoading = false,
                    progress = 100,
                    canGoBack = view?.canGoBack() ?: false,
                    canGoForward = view?.canGoForward() ?: false
                )
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                store.updateTabNavigation(
                    tabId = tab.id,
                    progress = newProgress,
                    isLoading = newProgress in 1..99,
                    canGoBack = view?.canGoBack() ?: false,
                    canGoForward = view?.canGoForward() ?: false
                )
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                if (!title.isNullOrBlank()) {
                    store.updateTabNavigation(tabId = tab.id, title = title)
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (filePathCallback != null) {
                    onFileChooser(filePathCallback)
                    return true
                }
                return false
            }
        }

        wv.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                val filename = URLUtil.guessFileName(url, contentDisposition, mimetype)
                val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setMimeType(mimetype)
                    addRequestHeader("User-Agent", userAgent)
                    val cookies = CookieManager.getInstance().getCookie(url)
                    if (!cookies.isNullOrBlank()) addRequestHeader("Cookie", cookies)
                    setTitle(filename)
                    setDescription("YiDai Browser 揖代虛界下載中")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                }
                val id = dm.enqueue(req)
                store.addDownload(
                    DownloadRecord(
                        filename = filename,
                        url = url,
                        mimeType = mimetype ?: "application/octet-stream",
                        downloadManagerId = id
                    )
                )
                onToast("開始下載：$filename")
            } catch (e: Exception) {
                onToast("下載失敗：${e.message ?: "請檢查連結"}")
            }
        }

        views[tab.id] = wv
        if (!tab.isHome && tab.url.startsWith("http")) {
            lastLoadedUrl[tab.id] = tab.url
            wv.loadUrl(tab.url)
        }
        return wv
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun applySettings(wv: WebView, isNinja: Boolean) {
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = !isNinja
            databaseEnabled = !isNinja
            loadWithOverviewMode = true
            useWideViewPort = true
            builtInZoomControls = true
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            cacheMode = if (isNinja) WebSettings.LOAD_NO_CACHE else WebSettings.LOAD_DEFAULT
            userAgentString = if (store.settings.desktopMode) {
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            } else {
                WebSettings.getDefaultUserAgent(context).replace("; wv", "")
            }
        }
    }

    fun goBack(tabId: String): Boolean {
        val wv = views[tabId] ?: return false
        return if (wv.canGoBack()) {
            wv.goBack()
            true
        } else {
            false
        }
    }

    fun goForward(tabId: String) {
        views[tabId]?.let { if (it.canGoForward()) it.goForward() }
    }

    fun reload(tabId: String) {
        views[tabId]?.reload()
    }

    fun stop(tabId: String) {
        views[tabId]?.stopLoading()
    }

    fun loadUrl(tabId: String, url: String) {
        lastLoadedUrl[tabId] = url
        views[tabId]?.loadUrl(url)
    }

    fun destroyTab(tabId: String) {
        val wv = views.remove(tabId)
        lastLoadedUrl.remove(tabId)
        if (wv != null) {
            (wv.parent as? ViewGroup)?.removeView(wv)
            wv.stopLoading()
            wv.clearHistory()
            wv.destroy()
        }
    }

    fun destroyAll() {
        views.keys.toList().forEach { destroyTab(it) }
    }
}

@Composable
fun YiDaiWebViewContainer(
    tab: BrowserTab,
    pool: WebViewPool,
    modifier: Modifier = Modifier
) {
    AndroidView(
        modifier = modifier,
        factory = {
            pool.getOrCreate(tab).also { wv ->
                (wv.parent as? ViewGroup)?.removeView(wv)
            }
        },
        update = { containerView ->
            val target = pool.getOrCreate(tab)
            if (containerView !== target) {
                // Tab switched: caller keys AndroidView by tab.id so factory runs cleanly
            }
        }
    )
}
