import Foundation
import WebKit

/// Compiles native Safari-grade WKContentRuleList rules for hardware-accelerated ad & tracker blocking on iOS.
@MainActor
final class AdBlockEngine {
    static let shared = AdBlockEngine()
    private let identifier = "com.xiaoyi.yidaibrowser.adblock.v1"
    private(set) var compiledRuleList: WKContentRuleList?

    private static let blockedDomains: [String] = [
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "google-analytics.com",
        "adnxs.com",
        "adsrvr.org",
        "advertising.com",
        "adform.net",
        "adroll.com",
        "adsterra.com",
        "amazon-adsystem.com",
        "criteo.com",
        "criteo.net",
        "exoclick.com",
        "mgid.com",
        "openx.net",
        "outbrain.com",
        "popads.net",
        "popcash.net",
        "propellerads.com",
        "pubmatic.com",
        "revcontent.com",
        "rubiconproject.com",
        "taboola.com",
        "teads.tv",
        "dable.io",
        "tenmax.io",
        "popin.cc",
        "innity.com",
        "scupio.com",
        "onead.com.tw",
        "hotjar.com",
        "scorecardresearch.com",
        "quantserve.com",
        "clarity.ms",
        "pixel.facebook.com",
        "ads.tiktok.com",
        "ads.twitter.com"
    ]

    private func buildRuleListJSON() -> String {
        let rules: [[String: Any]] = Self.blockedDomains.map { domain in
            let escaped = domain.replacingOccurrences(of: ".", with: "\\.")
            return [
                "trigger": [
                    "url-filter": "^https?://([a-z0-9-]+\\.)*\(escaped)/",
                    "load-type": ["third-party"]
                ],
                "action": [
                    "type": "block"
                ]
            ]
        }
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
