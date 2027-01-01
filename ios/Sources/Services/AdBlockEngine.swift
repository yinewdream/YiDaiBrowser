import Foundation
import WebKit

/// Compiles native Safari-grade WKContentRuleList rules (v2) for hardware-accelerated
/// ad, tracker, error-telemetry, social-pixel, OEM-telemetry, ad-script, and cosmetic CSS blocking on iOS.
@MainActor
final class AdBlockEngine {
    static let shared = AdBlockEngine()
    private let identifier = "com.xiaoyi.yidaibrowser.adblock.v2"
    private(set) var compiledRuleList: WKContentRuleList?

    private static let blockedDomains: [String] = [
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
    ]

    /// Pure WebKit Content Blocker DFA regex patterns (no `|` alternation!) for ad scripts & widgets.
    private static let blockedScriptUrlFilters: [String] = [
        "^https?://.*/pagead\\.js",
        "^https?://.*/pagead/js/",
        "^https?://.*/pagead/ads",
        "^https?://.*/widget/ads\\.",
        "^https?://.*/ads\\.js",
        "^https?://.*/ads/banner",
        "^https?://.*/ads/popup",
        "^https?://.*/ads/popunder",
        "^https?://.*/adserver/",
        "^https?://.*/advertisements/",
        "^https?://.*/prebid\\.js",
        "^https?://.*/prebid\\.min\\.js",
        "^https?://.*/gpt\\.js",
        "^https?://.*/popunder\\.js"
    ]

    private static let cosmeticHideSelector =
        ".textads, .adsbox, .ad-banner, .ad-banner-wrap, .ad-slot, .ad-container, .ad-placeholder, .sponsored-ad, .google-auto-placed, ins.adsbygoogle, [id^=\"google_ads_iframe\"], [id^=\"div-gpt-ad\"], [data-ad-slot], [data-google-query-id], .taboola-container, #taboola-below-article-thumbnails, .OUTBRAIN, .dable-widget, .onead-container"

    private func buildRuleListJSON() -> String {
        var rules: [[String: Any]] = []

        // 1. Third-party domain block rules (valid WebKit DFA regex without alternation)
        for domain in Self.blockedDomains {
            let escaped = domain.replacingOccurrences(of: ".", with: "\\.")
            rules.append([
                "trigger": [
                    "url-filter": "^https?://([^:/]+\\.)?\(escaped)[/:]",
                    "load-type": ["third-party"]
                ],
                "action": [
                    "type": "block"
                ]
            ])
        }

        // 2. Ad script & widget URL path blocking (also catches first-party /pagead.js & /widget/ads.*)
        for filter in Self.blockedScriptUrlFilters {
            rules.append([
                "trigger": [
                    "url-filter": filter,
                    "resource-type": ["script", "raw", "image", "style-sheet"]
                ],
                "action": [
                    "type": "block"
                ]
            ])
        }

        // 3. Hardware-accelerated Safari cosmetic CSS element hiding
        rules.append([
            "trigger": [
                "url-filter": ".*"
            ],
            "action": [
                "type": "css-display-none",
                "selector": Self.cosmeticHideSelector
            ]
        ])

        guard let data = try? JSONSerialization.data(withJSONObject: rules),
              let json = String(data: data, encoding: .utf8) else {
            return "[]"
        }
        return json
    }

    func prepareIfNeeded() async -> WKContentRuleList? {
        if let existing = compiledRuleList { return existing }
        let json = buildRuleListJSON()
        return await withCheckedContinuation { continuation in
            WKContentRuleListStore.default().compileContentRuleList(
                forIdentifier: identifier,
                encodedContentRuleList: json
            ) { list, _ in
                Task { @MainActor in
                    self.compiledRuleList = list
                    continuation.resume(returning: list)
                }
            }
        }
    }
}
