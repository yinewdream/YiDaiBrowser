import Foundation
import SwiftUI
import UIKit
import WebKit

@MainActor
final class BrowserTab: ObservableObject, Identifiable {
    let id = UUID()
    let isNinja: Bool
    let webView: WKWebView

    @Published var title: String
    @Published var urlString: String = ""
    @Published var isHome: Bool = true
    @Published var isLoading: Bool = false
    @Published var estimatedProgress: Double = 0
    @Published var canGoBack: Bool = false
    @Published var canGoForward: Bool = false

    var onUpdate: (() -> Void)?
    private var observations: [NSKeyValueObservation] = []

    init(isNinja: Bool, adBlockRuleList: WKContentRuleList?) {
        self.isNinja = isNinja
        self.title = isNinja ? "忍者模式・新分頁" : "揖代虛界・首頁"

        let config = WKWebViewConfiguration()
        config.websiteDataStore = isNinja ? .nonPersistent() : .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        if let ruleList = adBlockRuleList {
            config.userContentController.add(ruleList)
        }

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.allowsBackForwardNavigationGestures = true
        wv.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1"
        self.webView = wv

        setupObservers()
    }

    private func setupObservers() {
        observations = [
            webView.observe(\.title, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    guard let self, !self.isHome else { return }
                    let t = wv.title?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                    self.title = t.isEmpty ? (wv.url?.host ?? "載入中...") : t
                    self.onUpdate?()
                }
            },
            webView.observe(\.url, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    guard let self, !self.isHome else { return }
                    self.urlString = wv.url?.absoluteString ?? ""
                    self.onUpdate?()
                }
            },
            webView.observe(\.isLoading, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    self?.isLoading = wv.isLoading
                    self?.onUpdate?()
                }
            },
            webView.observe(\.estimatedProgress, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    self?.estimatedProgress = wv.estimatedProgress
                    self?.onUpdate?()
                }
            },
            webView.observe(\.canGoBack, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    self?.canGoBack = wv.canGoBack
                    self?.onUpdate?()
                }
            },
            webView.observe(\.canGoForward, options: .new) { [weak self] wv, _ in
                Task { @MainActor in
                    self?.canGoForward = wv.canGoForward
                    self?.onUpdate?()
                }
            }
        ]
    }
}

@MainActor
final class BrowserEngine: NSObject, ObservableObject {
    let store = BrowserStore()
    let oauthService = OAuthService()

    @Published var tabs: [BrowserTab] = []
    @Published var activeTabID: UUID?
    @Published var settings: BrowserSettings
    @Published var activeAccount: UserAccount
    @Published var allAccounts: [UserAccount]
    @Published var topSites: [TopSiteItem] = []
    @Published var bookmarks: [BookmarkItem] = []
    @Published var downloads: [DownloadRecord] = []
    @Published var oauthConfig: OAuthConfig
    @Published var topBarVisible: Bool = true
    @Published var toast: ToastBanner?

    private var lastScrollOffsetY: CGFloat = 0
    private var activeDownloads: [ObjectIdentifier: DownloadRecord] = [:]
    private var toastTask: Task<Void, Never>?

    var activeTab: BrowserTab? {
        tabs.first(where: { $0.id == activeTabID }) ?? tabs.first
    }

    var isNinjaActive: Bool {
        activeTab?.isNinja ?? false
    }

    var isLightTheme: Bool {
        !isNinjaActive && settings.theme == .light
    }

    override init() {
        self.settings = store.currentSettings()
        self.activeAccount = store.activeAccount
        self.allAccounts = store.allAccounts
        self.oauthConfig = store.oauthConfig
        super.init()

        refreshProfileData()
        createTab(isNinja: false, activate: true)

        Task {
            let ruleList = await AdBlockEngine.shared.prepareIfNeeded()
            if settings.adBlockEnabled, let ruleList {
                applyRuleList(ruleList, enabled: true)
            }
        }
    }

    func refreshProfileData() {
        settings = store.currentSettings()
        activeAccount = store.activeAccount
        allAccounts = store.allAccounts
        topSites = store.topSites()
        bookmarks = store.bookmarks()
        downloads = store.downloads()
        oauthConfig = store.oauthConfig
    }

    func showToast(_ title: String, subtitle: String? = nil, isError: Bool = false) {
        toastTask?.cancel()
        toast = ToastBanner(title: title, subtitle: subtitle, isError: isError)
        toastTask = Task {
            try? await Task.sleep(nanoseconds: 3_000_000_000)
            if !Task.isCancelled {
                self.toast = nil
            }
        }
    }

    // MARK: - Tabs & Navigation

    @discardableResult
    func createTab(isNinja: Bool = false, url: String? = nil, activate: Bool = true) -> BrowserTab {
        let ruleList = settings.adBlockEnabled ? AdBlockEngine.shared.compiledRuleList : nil
        let tab = BrowserTab(isNinja: isNinja, adBlockRuleList: ruleList)
        tab.onUpdate = { [weak self] in
            self?.objectWillChange.send()
        }
        tab.webView.navigationDelegate = self
        tab.webView.uiDelegate = self
        tab.webView.scrollView.delegate = self

        tabs.append(tab)
        if activate {
            activeTabID = tab.id
            topBarVisible = true
        }
        if let url, !url.isEmpty {
            navigate(tab: tab, rawInput: url)
        }
        return tab
    }

    func closeTab(id: UUID) {
        guard let idx = tabs.firstIndex(where: { $0.id == id }) else { return }
        let removed = tabs.remove(at: idx)
        if removed.isNinja {
            removed.webView.configuration.websiteDataStore.removeData(
                ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
                modifiedSince: .distantPast
            ) {}
        }
        if tabs.isEmpty {
            createTab(isNinja: false, activate: true)
        } else if activeTabID == id {
            let nextIdx = min(idx, tabs.count - 1)
            activeTabID = tabs[nextIdx].id
        }
    }

    func activateTab(id: UUID) {
        activeTabID = id
        if activeTab?.isHome == true {
            topBarVisible = true
        }
    }

    func goHome() {
        guard let tab = activeTab else { return }
        tab.isHome = true
        tab.urlString = ""
        tab.title = tab.isNinja ? "忍者模式・新分頁" : "揖代虛界・首頁"
        topBarVisible = true
        refreshProfileData()
    }

    func navigate(_ rawInput: String) {
        guard let tab = activeTab else { return }
        navigate(tab: tab, rawInput: rawInput)
    }

    func navigate(tab: BrowserTab, rawInput: String) {
        let trimmed = rawInput.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        let targetString = resolveURL(trimmed)
        guard let url = URL(string: targetString) else { return }

        tab.isHome = false
        tab.urlString = targetString
        tab.webView.load(URLRequest(url: url))
        if settings.autoHideTopBar {
            topBarVisible = false
        }
    }

    private func resolveURL(_ input: String) -> String {
        if input.lowercased().hasPrefix("http://") || input.lowercased().hasPrefix("https://") {
            return input
        }
        let noSpace = !input.contains(" ")
        let hasDot = input.contains(".") && !input.hasPrefix(".") && !input.hasSuffix(".")
        if noSpace && hasDot {
            return "https://\(input)"
        }
        return settings.searchEngine.searchURL(for: input)
    }

    // MARK: - Settings, AdBlock, Clear History

    func updateSettings(_ mutate: (inout BrowserSettings) -> Void) {
        settings = store.updateSettings(mutate)
        if !settings.autoHideTopBar {
            topBarVisible = true
        }
        Task {
            let list = await AdBlockEngine.shared.prepareIfNeeded()
            applyRuleList(list, enabled: settings.adBlockEnabled)
        }
    }

    private func applyRuleList(_ ruleList: WKContentRuleList?, enabled: Bool) {
        for tab in tabs {
            tab.webView.configuration.userContentController.removeAllContentRuleLists()
            if enabled, let ruleList {
                tab.webView.configuration.userContentController.add(ruleList)
            }
        }
    }

    func clearAllHistory(includeWebData: Bool) {
        let count = store.clearHistory()
        if includeWebData {
            WKWebsiteDataStore.default().removeData(
                ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(),
                modifiedSince: .distantPast
            ) {}
        }
        refreshProfileData()
        showToast(
            includeWebData ? "已完成深層清除" : "已一鍵刪除瀏覽紀錄",
            subtitle: "共清除 \(count) 筆紀錄\(includeWebData ? "與網站快取 / Cookie" : "")"
        )
    }

    func toggleCurrentBookmark() {
        guard let tab = activeTab, !tab.isHome, !tab.urlString.isEmpty else { return }
        let added = store.toggleBookmark(url: tab.urlString, title: tab.title)
        bookmarks = store.bookmarks()
        showToast(added ? "已加入書籤" : "已移除書籤", subtitle: tab.title)
    }

    func isCurrentBookmarked() -> Bool {
        guard let tab = activeTab, !tab.isHome else { return false }
        return bookmarks.contains(where: { $0.url == tab.urlString })
    }

    // MARK: - Image Search

    func searchImageByURL(_ imageURL: String) {
        let target = settings.imageSearchEngine.uploadByURL(imageURL)
        navigate(target)
    }

    func searchImageByUIImage(_ image: UIImage) {
        UIPasteboard.general.image = image
        navigate(settings.imageSearchEngine.landingURL)
        showToast("圖片已複製到剪貼簿", subtitle: "點擊搜尋框貼上即可立即以圖搜圖")
    }

    // MARK: - Accounts & OAuth

    func loginWithOAuth(provider: AccountProvider) async {
        do {
            if provider == .discord {
                let res = try await oauthService.loginDiscord(config: oauthConfig)
                let acc = store.upsertOAuthAccount(
                    provider: .discord,
                    providerID: res.providerID,
                    username: res.username,
                    displayName: res.displayName,
                    avatarURL: res.avatarURL
                )
                refreshProfileData()
                showToast("Discord 登入成功", subtitle: "歡迎回來，\(acc.displayName)")
            } else if provider == .google {
                let res = try await oauthService.loginGoogle(config: oauthConfig)
                let acc = store.upsertOAuthAccount(
                    provider: .google,
                    providerID: res.providerID,
                    username: res.username,
                    displayName: res.displayName,
                    avatarURL: res.avatarURL
                )
                refreshProfileData()
                showToast("Google 登入成功", subtitle: "歡迎回來，\(acc.displayName)")
            }
        } catch {
            showToast("登入未完成", subtitle: error.localizedDescription, isError: true)
        }
    }
}

// MARK: - WKNavigationDelegate & WKUIDelegate

extension BrowserEngine: WKNavigationDelegate, WKUIDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let tab = tabs.first(where: { $0.webView === webView }), !tab.isHome else { return }
        if let url = webView.url?.absoluteString {
            tab.urlString = url
            // Strictly skip Ninja Mode so history & top sites never leak!
            if !tab.isNinja {
                store.recordVisit(url: url, title: webView.title ?? url)
                topSites = store.topSites()
            }
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, let url = navigationAction.request.url {
            let sourceNinja = tabs.first(where: { $0.webView === webView })?.isNinja ?? false
            createTab(isNinja: sourceNinja, url: url.absoluteString, activate: true)
        }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }
}

// MARK: - WKDownloadDelegate (Persistent Draggable Downloads)

extension BrowserEngine: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let cleanName = suggestedFilename.isEmpty ? "download.bin" : suggestedFilename
        let uniqueName = "\(Int(Date().timeIntervalSince1970))_\(cleanName)"
        let dest = store.downloadsDirectoryURL.appendingPathComponent(uniqueName)

        let record = DownloadRecord(
            filename: cleanName,
            sourceURL: response.url?.absoluteString ?? "",
            localFilename: uniqueName,
            status: .downloading,
            progress: 0.15,
            fileSizeBytes: max(0, response.expectedContentLength),
            createdAt: Date()
        )
        activeDownloads[ObjectIdentifier(download)] = record
        store.upsertDownload(record)
        downloads = store.downloads()
        if !settings.downloadDockVisible {
            updateSettings { $0.downloadDockVisible = true }
        }
        showToast("開始下載檔案", subtitle: cleanName)
        completionHandler(dest)
    }

    func downloadDidFinish(_ download: WKDownload) {
        let key = ObjectIdentifier(download)
        guard var record = activeDownloads.removeValue(forKey: key) else { return }
        let fileURL = store.localFileURL(for: record)
        if let attrs = try? FileManager.default.attributesOfItem(atPath: fileURL.path),
           let size = attrs[.size] as? Int64 {
            record.fileSizeBytes = size
        }
        record.status = .completed
        record.progress = 1.0
        store.upsertDownload(record)
        downloads = store.downloads()
        showToast("下載完成，可從底部拖拉或分享", subtitle: record.filename)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let key = ObjectIdentifier(download)
        guard var record = activeDownloads.removeValue(forKey: key) else { return }
        record.status = .failed
        store.upsertDownload(record)
        downloads = store.downloads()
        showToast("下載失敗", subtitle: error.localizedDescription, isError: true)
    }
}

// MARK: - UIScrollViewDelegate (Immersive Auto-Hide Top Bar)

extension BrowserEngine: UIScrollViewDelegate {
    func scrollViewDidScroll(_ scrollView: UIScrollView) {
        guard settings.autoHideTopBar, activeTab?.isHome == false else { return }
        let currentY = scrollView.contentOffset.y
        let delta = currentY - lastScrollOffsetY
        if currentY > 40 && delta > 14 {
            if topBarVisible {
                withAnimation(.easeOut(duration: 0.2)) { topBarVisible = false }
            }
        } else if delta < -18 || currentY <= 0 {
            if !topBarVisible {
                withAnimation(.easeOut(duration: 0.2)) { topBarVisible = true }
            }
        }
        lastScrollOffsetY = currentY
    }
}
