package com.xiaoyi.yidaibrowser.service

import android.net.Uri
import android.webkit.WebResourceResponse
import java.io.IOException
import java.io.InputStream

/**
 * High-precision O(k) host suffix & ad-script blocker + cosmetic CSS hiding for Android WebView.
 */
object AdBlocker {
    private val neverBlockHosts = setOf(
        "127.0.0.1",
        "localhost",
        "accounts.google.com",
        "oauth2.googleapis.com",
        "www.googleapis.com",
        "discord.com",
        "cdn.discordapp.com",
        "github.com",
        "api.github.com",
        "open.spotify.com",
        "accounts.spotify.com"
    )

    private val blockedHosts = setOf(
        // Google / DoubleClick Ads & Analytics
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "adservice.google.com.tw",
        "pagead2.googlesyndication.com",
        "pagead2.googleadservices.com",
        "afs.googlesyndication.com",
        "tpc.googlesyndication.com",
        "fundingchoicesmessages.google.com",
        "google-analytics.com",
        "ssl.google-analytics.com",
        "analytics.google.com",
        "click.googleanalytics.com",
        // Amazon Ads & S3 Analytics
        "amazon-adsystem.com",
        "adtago.s3.amazonaws.com",
        "analyticsengine.s3.amazonaws.com",
        "analytics.s3.amazonaws.com",
        "advice-ads.s3.amazonaws.com",
        // Programmatic & Mobile Ad Networks
        "adnxs.com",
        "adsrvr.org",
        "advertising.com",
        "adform.net",
        "adroll.com",
        "adcolony.com",
        "adblade.com",
        "adition.com",
        "admixer.net",
        "admob.com",
        "adsafeprotected.com",
        "adskeeper.co.uk",
        "adsterra.com",
        "adtechus.com",
        "applovin.com",
        "bidswitch.net",
        "casalemedia.com",
        "criteo.com",
        "criteo.net",
        "crwdcntrl.net",
        "demdex.net",
        "exelator.com",
        "exoclick.com",
        "flashtalking.com",
        "indexww.com",
        "inmobi.com",
        "juicyads.com",
        "krxd.net",
        "lijit.com",
        "media.net",
        "mgid.com",
        "moatads.com",
        "openx.net",
        "outbrain.com",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "pubmatic.com",
        "revcontent.com",
        "rlcdn.com",
        "rubiconproject.com",
        "sharethrough.com",
        "smartadserver.com",
        "sonobi.com",
        "spotxchange.com",
        "taboola.com",
        "tapad.com",
        "teads.tv",
        "tidaltv.com",
        "trafficjunky.net",
        "tremorhub.com",
        "tribalfusion.com",
        "turn.com",
        "undertone.com",
        "unityads.unity3d.com",
        "vungle.com",
        "yieldmo.com",
        "zedo.com",
        "3lift.com",
        // Taiwan / Japan / Asia Ad Networks
        "dable.io",
        "tenmax.io",
        "popin.cc",
        "innity.com",
        "bridgewell.com",
        "scupio.com",
        "onead.com.tw",
        "guoshipartners.com",
        "microad.jp",
        "microad.net",
        "genieesspv.jp",
        "i-mobile.co.jp",
        "nend.net",
        "im-apps.net",
        "ladsp.com",
        // Analytics, Session Replay & Error Trackers
        "hotjar.com",
        "mouseflow.com",
        "freshmarketer.com",
        "luckyorange.com",
        "luckyorange.net",
        "stats.wp.com",
        "scorecardresearch.com",
        "quantserve.com",
        "fullstory.com",
        "crazyegg.com",
        "mixpanel.com",
        "chartbeat.com",
        "chartbeat.net",
        "omtrdc.net",
        "2o7.net",
        "newrelic.com",
        "nr-data.net",
        "bugsnag.com",
        "browser.sentry-cdn.com",
        "app.getsentry.com",
        "branch.io",
        "appsflyer.com",
        "adjust.com",
        "amplitude.com",
        "segment.io",
        "flurry.com",
        "clarity.ms",
        "bat.bing.com",
        // Social Trackers & Ad Pixels
        "pixel.facebook.com",
        "an.facebook.com",
        "ads-twitter.com",
        "ads-api.twitter.com",
        "ads.twitter.com",
        "analytics.twitter.com",
        "ads.linkedin.com",
        "px.ads.linkedin.com",
        "analytics.pointdrive.linkedin.com",
        "ads.pinterest.com",
        "log.pinterest.com",
        "trk.pinterest.com",
        "events.reddit.com",
        "events.redditmedia.com",
        "ads.youtube.com",
        "ads.tiktok.com",
        "ads-api.tiktok.com",
        "analytics.tiktok.com",
        "ads-sg.tiktok.com",
        "analytics-sg.tiktok.com",
        "business-api.tiktok.com",
        "log.byteoversea.com",
        "tr.snapchat.com",
        // Yahoo & Yandex
        "ads.yahoo.com",
        "analytics.yahoo.com",
        "geo.yahoo.com",
        "udcm.yahoo.com",
        "analytics.query.yahoo.com",
        "partnerads.ysm.yahoo.com",
        "log.fc.yahoo.com",
        "gemini.yahoo.com",
        "adtech.yahooinc.com",
        "extmaps-api.yandex.net",
        "appmetrica.yandex.ru",
        "adfstat.yandex.ru",
        "metrika.yandex.ru",
        "offerwall.yandex.net",
        "adfox.yandex.ru",
        // OEM Telemetry (Realme, Xiaomi, Oppo, Huawei, OnePlus, Samsung, Apple)
        "iot-eu-logser.realme.com",
        "iot-logser.realme.com",
        "bdapi-ads.realmemobile.com",
        "bdapi-in-ads.realmemobile.com",
        "api.ad.xiaomi.com",
        "data.mistat.xiaomi.com",
        "data.mistat.india.xiaomi.com",
        "data.mistat.rus.xiaomi.com",
        "sdkconfig.ad.xiaomi.com",
        "sdkconfig.ad.intl.xiaomi.com",
        "tracking.rus.miui.com",
        "adsfs.oppomobile.com",
        "adx.ads.oppomobile.com",
        "ck.ads.oppomobile.com",
        "data.ads.oppomobile.com",
        "metrics.data.hicloud.com",
        "metrics2.data.hicloud.com",
        "grs.hicloud.com",
        "logservice.hicloud.com",
        "logservice1.hicloud.com",
        "logbak.hicloud.com",
        "click.oneplus.cn",
        "open.oneplus.net",
        "samsungads.com",
        "smetrics.samsung.com",
        "nmetrics.samsung.com",
        "analytics-api.samsunghealthcn.com",
        "iadsdk.apple.com",
        "metrics.icloud.com",
        "metrics.mzstatic.com",
        "api-adservices.apple.com",
        "books-analytics-events.apple.com",
        "weather-analytics-events.apple.com",
        "notes-analytics-events.apple.com"
    )

    private val blockedPathRegexes = listOf(
        Regex("/pagead\\.js(\\?|$)", RegexOption.IGNORE_CASE),
        Regex("/pagead/(js|ads|aclk|conversion)", RegexOption.IGNORE_CASE),
        Regex("/widget/ads\\.", RegexOption.IGNORE_CASE),
        Regex("/ads\\.js(\\?|$)", RegexOption.IGNORE_CASE),
        Regex("/ads/(banner|popup|popunder|track|pixel)", RegexOption.IGNORE_CASE),
        Regex("/adserver/", RegexOption.IGNORE_CASE),
        Regex("/advertisements/", RegexOption.IGNORE_CASE),
        Regex("/doubleclick/", RegexOption.IGNORE_CASE),
        Regex("/prebid(\\.min)?\\.js(\\?|$)", RegexOption.IGNORE_CASE),
        Regex("/gpt\\.js(\\?|$)", RegexOption.IGNORE_CASE),
        Regex("/popunder\\.js(\\?|$)", RegexOption.IGNORE_CASE)
    )

    /** Lightweight JS snippet that injects cosmetic CSS ad-hiding rules into the page head. */
    const val COSMETIC_HIDING_JS: String = """
        (function(){
          if (document.getElementById('yidai-cosmetic-adblock')) return;
          var style = document.createElement('style');
          style.id = 'yidai-cosmetic-adblock';
          style.textContent = '.textads,.adsbox,.ad-banner,.ad-banner-wrap,.ad-slot,.ad-container,.ad-placeholder,.sponsored-ad,.google-auto-placed,ins.adsbygoogle,[id^="google_ads_iframe"],[id^="div-gpt-ad"],[data-ad-slot],[data-google-query-id],.taboola-container,#taboola-below-article-thumbnails,.OUTBRAIN,.dable-widget,.onead-container{display:none!important;visibility:hidden!important;height:0!important;min-height:0!important;max-height:0!important;overflow:hidden!important;pointer-events:none!important;}';
          (document.head || document.documentElement).appendChild(style);
        })();
    """

    fun shouldBlock(urlString: String?): Boolean {
        if (urlString.isNullOrBlank()) return false
        val uri = try {
            Uri.parse(urlString)
        } catch (_: Exception) {
            return false
        }
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme != "http" && scheme != "https") return false

        val host = uri.host?.lowercase() ?: return false
        if (host in neverBlockHosts) return false

        // Fast O(k) domain suffix lookup
        val parts = host.split('.')
        for (i in 0 until parts.size - 1) {
            val candidate = parts.subList(i, parts.size).joinToString(".")
            if (candidate in blockedHosts) return true
        }

        val pathAndQuery = (uri.encodedPath ?: "") + (uri.encodedQuery?.let { "?$it" } ?: "")
        for (regex in blockedPathRegexes) {
            if (regex.containsMatchIn(pathAndQuery)) return true
        }
        return false
    }

    /**
     * Aborts blocked requests cleanly (net::ERR_FAILED) so fetch/script/img callers treat them as blocked
     * rather than an HTTP 200 empty response.
     */
    fun emptyResponse(): WebResourceResponse =
        WebResourceResponse(
            "text/plain",
            "utf-8",
            403,
            "Blocked",
            mapOf("Cache-Control" to "no-store"),
            object : InputStream() {
                override fun read(): Int {
                    throw IOException("Blocked by YiDai AdBlocker")
                }
            }
        )
}
