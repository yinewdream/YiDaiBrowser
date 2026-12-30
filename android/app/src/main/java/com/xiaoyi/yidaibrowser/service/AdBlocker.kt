package com.xiaoyi.yidaibrowser.service

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

/**
 * Fast host & pattern ad/tracker blocker operating inside WebView.shouldInterceptRequest.
 */
object AdBlocker {
    private val blockedHosts = setOf(
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "google-analytics.com",
        "googletagmanager.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "tpc.googlesyndication.com",
        "adnxs.com",
        "adsrvr.org",
        "adroll.com",
        "amazon-adsystem.com",
        "criteo.com",
        "criteo.net",
        "outbrain.com",
        "taboola.com",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "pubmatic.com",
        "rubiconproject.com",
        "openx.net",
        "casalemedia.com",
        "moatads.com",
        "scorecardresearch.com",
        "quantserve.com",
        "hotjar.com",
        "mixpanel.com",
        "segment.io",
        "amplitude.com",
        "branch.io",
        "appsflyer.com",
        "adjust.com",
        "flurry.com",
        "zedo.com",
        "mgid.com",
        "revcontent.com",
        "exoclick.com",
        "juicyads.com",
        "trafficjunky.net",
        "unityads.unity3d.com",
        "applovin.com",
        "vungle.com",
        "inmobi.com",
        "smartadserver.com",
        "yieldmo.com",
        "3lift.com",
        "sharethrough.com",
        "media.net",
        "bidswitch.net"
    )

    private val blockedPathTokens = listOf(
        "/pagead/",
        "/adserver/",
        "/ads/banner",
        "/advertisements/",
        "doubleclick.net/gampad"
    )

    fun shouldBlock(urlString: String?): Boolean {
        if (urlString.isNullOrBlank()) return false
        val uri = try {
            Uri.parse(urlString)
        } catch (_: Exception) {
            return false
        }
        val host = uri.host?.lowercase() ?: return false
        for (blocked in blockedHosts) {
            if (host == blocked || host.endsWith(".$blocked")) {
                return true
            }
        }
        val lower = urlString.lowercase()
        for (token in blockedPathTokens) {
            if (lower.contains(token)) return true
        }
        return false
    }

    fun emptyResponse(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
}
