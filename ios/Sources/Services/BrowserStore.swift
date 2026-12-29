import CryptoKit
import Foundation

struct ProfilePayload: Codable {
    var settings: BrowserSettings = BrowserSettings()
    var history: [HistoryItem] = []
    var siteVisits: [String: TopSiteItem] = [:]
    var hiddenOrigins: [String] = []
    var bookmarks: [BookmarkItem] = []
    var downloads: [DownloadRecord] = []
}

struct AccountsPayload: Codable {
    var activeAccountID: String = UserAccount.guestID
    var accounts: [UserAccount] = [UserAccount.makeGuest()]
}

final class BrowserStore {
    private let fm = FileManager.default
    private let baseDir: URL
    private let profilesDir: URL
    private let downloadsDir: URL
    private let accountsFile: URL
    private let oauthFile: URL

    private(set) var accountsState: AccountsPayload
    private(set) var oauthConfig: OAuthConfig
    private var profileCache: [String: ProfilePayload] = [:]

    static let starterSites: [TopSiteItem] = [
        TopSiteItem(url: "https://www.google.com", origin: "https://www.google.com", host: "www.google.com", title: "Google", visitCount: 0, lastVisitedAt: .distantPast),
        TopSiteItem(url: "https://www.youtube.com", origin: "https://www.youtube.com", host: "www.youtube.com", title: "YouTube", visitCount: 0, lastVisitedAt: .distantPast),
        TopSiteItem(url: "https://discord.com/app", origin: "https://discord.com", host: "discord.com", title: "Discord", visitCount: 0, lastVisitedAt: .distantPast),
        TopSiteItem(url: "https://github.com", origin: "https://github.com", host: "github.com", title: "GitHub", visitCount: 0, lastVisitedAt: .distantPast),
        TopSiteItem(url: "https://zh.wikipedia.org", origin: "https://zh.wikipedia.org", host: "zh.wikipedia.org", title: "維基百科", visitCount: 0, lastVisitedAt: .distantPast),
        TopSiteItem(url: "https://www.gamer.com.tw", origin: "https://www.gamer.com.tw", host: "www.gamer.com.tw", title: "巴哈姆特", visitCount: 0, lastVisitedAt: .distantPast)
    ]

    init() {
        let docs = fm.urls(for: .documentDirectory, in: .userDomainMask).first!
        self.baseDir = docs.appendingPathComponent("YiDaiData", isDirectory: true)
        self.profilesDir = baseDir.appendingPathComponent("profiles", isDirectory: true)
        self.downloadsDir = docs.appendingPathComponent("Downloads", isDirectory: true)
        self.accountsFile = baseDir.appendingPathComponent("accounts.json")
        self.oauthFile = baseDir.appendingPathComponent("oauth.json")

        try? fm.createDirectory(at: profilesDir, withIntermediateDirectories: true)
        try? fm.createDirectory(at: downloadsDir, withIntermediateDirectories: true)

        self.accountsState = Self.readJSON(accountsFile, fallback: AccountsPayload())
        if !accountsState.accounts.contains(where: { $0.id == UserAccount.guestID }) {
            accountsState.accounts.insert(UserAccount.makeGuest(), at: 0)
        }
        if !accountsState.accounts.contains(where: { $0.id == accountsState.activeAccountID }) {
            accountsState.activeAccountID = UserAccount.guestID
        }
        self.oauthConfig = Self.readJSON(oauthFile, fallback: OAuthConfig())
    }

    var downloadsDirectoryURL: URL { downloadsDir }

    func localFileURL(for record: DownloadRecord) -> URL {
        downloadsDir.appendingPathComponent(record.localFilename)
    }

    private static func readJSON<T: Decodable>(_ url: URL, fallback: T) -> T {
        guard let data = try? Data(contentsOf: url),
              let decoded = try? JSONDecoder().decode(T.self, from: data) else {
            return fallback
        }
        return decoded
    }

    private func writeJSON<T: Encodable>(_ value: T, to url: URL) {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted]
        if let data = try? encoder.encode(value) {
            try? data.write(to: url, options: .atomic)
        }
    }

    private func profileURL(for accountID: String) -> URL {
        let safe = accountID.replacingOccurrences(of: "[^a-zA-Z0-9_-]", with: "_", options: .regularExpression)
        return profilesDir.appendingPathComponent("\(safe).json")
    }

    private func profile(for accountID: String) -> ProfilePayload {
        if let cached = profileCache[accountID] { return cached }
        let loaded = Self.readJSON(profileURL(for: accountID), fallback: ProfilePayload())
        profileCache[accountID] = loaded
        return loaded
    }

    private func saveProfile(_ payload: ProfilePayload, for accountID: String) {
        profileCache[accountID] = payload
        writeJSON(payload, to: profileURL(for: accountID))
    }

    private func saveAccounts() {
        writeJSON(accountsState, to: accountsFile)
    }

    // MARK: - Accounts (No-Email Local + Discord + Google)

    var activeAccount: UserAccount {
        accountsState.accounts.first(where: { $0.id == accountsState.activeAccountID }) ?? UserAccount.makeGuest()
    }

    var allAccounts: [UserAccount] { accountsState.accounts }

    private static func hashPassword(_ password: String, salt: String) -> String {
        let combined = Data((salt + "::" + password).utf8)
        let digest = SHA256.hash(data: combined)
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    func registerLocal(username: String, displayName: String, password: String, colorHex: String) -> Result<UserAccount, Error> {
        let trimmed = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 2 && trimmed.count <= 32 else {
            return .failure(NSError(domain: "YiDai", code: 1, userInfo: [NSLocalizedDescriptionKey: "帳號名稱長度需介於 2 到 32 個字元。"]))
        }
        guard password.count >= 4 else {
            return .failure(NSError(domain: "YiDai", code: 2, userInfo: [NSLocalizedDescriptionKey: "密碼至少需要 4 個字元。"]))
        }
        if accountsState.accounts.contains(where: { $0.provider == .local && $0.username.lowercased() == trimmed.lowercased() }) {
            return .failure(NSError(domain: "YiDai", code: 3, userInfo: [NSLocalizedDescriptionKey: "此帳號名稱已被註冊。"]))
        }

        let salt = UUID().uuidString.replacingOccurrences(of: "-", with: "")
        let hash = Self.hashPassword(password, salt: salt)
        let now = Date()
        let acc = UserAccount(
            id: "local-\(UUID().uuidString)",
            provider: .local,
            username: trimmed,
            displayName: displayName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? trimmed : displayName.trimmingCharacters(in: .whitespacesAndNewlines),
            avatarURL: nil,
            avatarColorHex: colorHex,
            providerID: nil,
            passwordHash: hash,
            passwordSalt: salt,
            createdAt: now,
            lastLoginAt: now
        )
        accountsState.accounts.append(acc)
        accountsState.activeAccountID = acc.id
        saveAccounts()
        return .success(acc)
    }

    func loginLocal(username: String, password: String) -> Result<UserAccount, Error> {
        let trimmed = username.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let idx = accountsState.accounts.firstIndex(where: {
            $0.provider == .local && $0.username.lowercased() == trimmed.lowercased()
        }) else {
            return .failure(NSError(domain: "YiDai", code: 4, userInfo: [NSLocalizedDescriptionKey: "找不到此帳號或密碼錯誤。"]))
        }
        let target = accountsState.accounts[idx]
        guard let salt = target.passwordSalt, let expected = target.passwordHash,
              Self.hashPassword(password, salt: salt) == expected else {
            return .failure(NSError(domain: "YiDai", code: 5, userInfo: [NSLocalizedDescriptionKey: "帳號或密碼錯誤。"]))
        }
        accountsState.accounts[idx].lastLoginAt = Date()
        accountsState.activeAccountID = target.id
        saveAccounts()
        return .success(accountsState.accounts[idx])
    }

    func upsertOAuthAccount(provider: AccountProvider, providerID: String, username: String, displayName: String, avatarURL: String?) -> UserAccount {
        let now = Date()
        if let idx = accountsState.accounts.firstIndex(where: { $0.provider == provider && $0.providerID == providerID }) {
            accountsState.accounts[idx].username = username
            accountsState.accounts[idx].displayName = displayName.isEmpty ? username : displayName
            accountsState.accounts[idx].avatarURL = avatarURL
            accountsState.accounts[idx].lastLoginAt = now
            accountsState.activeAccountID = accountsState.accounts[idx].id
            saveAccounts()
            return accountsState.accounts[idx]
        }

        let acc = UserAccount(
            id: "\(provider.rawValue)-\(UUID().uuidString)",
            provider: provider,
            username: username,
            displayName: displayName.isEmpty ? username : displayName,
            avatarURL: avatarURL,
            avatarColorHex: provider == .discord ? "#5865F2" : "#4285F4",
            providerID: providerID,
            passwordHash: nil,
            passwordSalt: nil,
            createdAt: now,
            lastLoginAt: now
        )
        accountsState.accounts.append(acc)
        accountsState.activeAccountID = acc.id
        saveAccounts()
        return acc
    }

    func switchAccount(id: String) {
        guard let idx = accountsState.accounts.firstIndex(where: { $0.id == id }) else { return }
        accountsState.accounts[idx].lastLoginAt = Date()
        accountsState.activeAccountID = id
        saveAccounts()
    }

    func logoutToGuest() {
        accountsState.activeAccountID = UserAccount.guestID
        saveAccounts()
    }

    func deleteAccount(id: String) {
        guard id != UserAccount.guestID else { return }
        accountsState.accounts.removeAll { $0.id == id }
        if accountsState.activeAccountID == id {
            accountsState.activeAccountID = UserAccount.guestID
        }
        saveAccounts()
        profileCache.removeValue(forKey: id)
        try? fm.removeItem(at: profileURL(for: id))
    }

    func saveOAuthConfig(_ cfg: OAuthConfig) {
        oauthConfig = cfg
        writeJSON(cfg, to: oauthFile)
    }

    // MARK: - Settings

    func currentSettings() -> BrowserSettings {
        profile(for: activeAccount.id).settings
    }

    func updateSettings(_ mutate: (inout BrowserSettings) -> Void) -> BrowserSettings {
        var p = profile(for: activeAccount.id)
        mutate(&p.settings)
        saveProfile(p, for: activeAccount.id)
        return p.settings
    }

    // MARK: - History & Auto Top Sites (Strictly Non-Ninja!)

    func recordVisit(url: String, title: String) {
        guard let parsed = URL(string: url),
              let scheme = parsed.scheme?.lowercased(),
              scheme == "http" || scheme == "https",
              let host = parsed.host else { return }

        let accountID = activeAccount.id
        var p = profile(for: accountID)
        let now = Date()
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? host : title

        if let first = p.history.first, first.url == url, now.timeIntervalSince(first.visitedAt) < 10 {
            p.history[0].title = cleanTitle
            p.history[0].visitedAt = now
        } else {
            p.history.insert(HistoryItem(url: url, title: cleanTitle, host: host, visitedAt: now), at: 0)
            if p.history.count > 2000 {
                p.history = Array(p.history.prefix(2000))
            }
        }

        let origin = "\(scheme)://\(host)"
        if var existing = p.siteVisits[origin] {
            existing.visitCount += 1
            existing.lastVisitedAt = now
            if parsed.path.isEmpty || parsed.path == "/" {
                existing.title = cleanTitle
            }
            p.siteVisits[origin] = existing
        } else {
            p.siteVisits[origin] = TopSiteItem(
                url: "\(origin)/",
                origin: origin,
                host: host,
                title: cleanTitle,
                visitCount: 1,
                lastVisitedAt: now,
                pinned: false
            )
        }
        saveProfile(p, for: accountID)
    }

    func historyList(query: String = "") -> [HistoryItem] {
        let items = profile(for: activeAccount.id).history
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return items }
        return items.filter { $0.title.lowercased().contains(q) || $0.url.lowercased().contains(q) }
    }

    func deleteHistoryItem(id: UUID) {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        p.history.removeAll { $0.id == id }
        saveProfile(p, for: accountID)
    }

    @discardableResult
    func clearHistory() -> Int {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        let count = p.history.count
        p.history.removeAll()
        p.siteVisits = p.siteVisits.filter { $0.value.pinned }
        saveProfile(p, for: accountID)
        return count
    }

    func topSites(limit: Int = 8) -> [TopSiteItem] {
        let p = profile(for: activeAccount.id)
        let hidden = Set(p.hiddenOrigins)
        var result: [TopSiteItem] = []
        var seen = Set<String>()

        let sorted = p.siteVisits.values
            .filter { !hidden.contains($0.origin) }
            .sorted { lhs, rhs in
                if lhs.pinned != rhs.pinned { return lhs.pinned }
                if lhs.visitCount != rhs.visitCount { return lhs.visitCount > rhs.visitCount }
                return lhs.lastVisitedAt > rhs.lastVisitedAt
            }

        for item in sorted {
            guard result.count < limit else { break }
            seen.insert(item.origin)
            result.append(item)
        }

        if result.count < 6 {
            for starter in Self.starterSites {
                guard result.count < 6 else { break }
                if hidden.contains(starter.origin) || seen.contains(starter.origin) { continue }
                seen.insert(starter.origin)
                result.append(starter)
            }
        }
        return result
    }

    func hideTopSite(origin: String) {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        if !p.hiddenOrigins.contains(origin) {
            p.hiddenOrigins.append(origin)
        }
        p.siteVisits.removeValue(forKey: origin)
        saveProfile(p, for: accountID)
    }

    // MARK: - Bookmarks

    func bookmarks() -> [BookmarkItem] {
        profile(for: activeAccount.id).bookmarks
    }

    func toggleBookmark(url: String, title: String) -> Bool {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        if let idx = p.bookmarks.firstIndex(where: { $0.url == url }) {
            p.bookmarks.remove(at: idx)
            saveProfile(p, for: accountID)
            return false
        }
        let host = URL(string: url)?.host ?? url
        p.bookmarks.insert(
            BookmarkItem(url: url, title: title.isEmpty ? host : title, host: host, createdAt: Date()),
            at: 0
        )
        saveProfile(p, for: accountID)
        return true
    }

    func removeBookmark(id: UUID) {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        p.bookmarks.removeAll { $0.id == id }
        saveProfile(p, for: accountID)
    }

    // MARK: - Downloads

    func downloads() -> [DownloadRecord] {
        profile(for: activeAccount.id).downloads
    }

    func upsertDownload(_ record: DownloadRecord) {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        if let idx = p.downloads.firstIndex(where: { $0.id == record.id }) {
            p.downloads[idx] = record
        } else {
            p.downloads.insert(record, at: 0)
            if p.downloads.count > 40 {
                p.downloads = Array(p.downloads.prefix(40))
            }
        }
        saveProfile(p, for: accountID)
    }

    func removeDownload(id: UUID) {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        p.downloads.removeAll { $0.id == id }
        saveProfile(p, for: accountID)
    }

    func clearCompletedDownloads() {
        let accountID = activeAccount.id
        var p = profile(for: accountID)
        p.downloads.removeAll { $0.status != .downloading }
        saveProfile(p, for: accountID)
    }
}
