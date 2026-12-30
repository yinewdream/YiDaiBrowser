import Foundation

enum ThemeMode: String, Codable, CaseIterable {
    case dark
    case light
}

enum SearchEngine: String, Codable, CaseIterable, Identifiable {
    case google
    case bing
    case duckduckgo
    case yahoo

    var id: String { rawValue }

    var label: String {
        switch self {
        case .google: return "Google"
        case .bing: return "Bing"
        case .duckduckgo: return "DuckDuckGo"
        case .yahoo: return "Yahoo 奇摩"
        }
    }

    func searchURL(for query: String) -> String {
        let encoded = query.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? query
        switch self {
        case .google: return "https://www.google.com/search?q=\(encoded)"
        case .bing: return "https://www.bing.com/search?q=\(encoded)"
        case .duckduckgo: return "https://duckduckgo.com/?q=\(encoded)"
        case .yahoo: return "https://tw.search.yahoo.com/search?p=\(encoded)"
        }
    }
}

enum ImageSearchEngine: String, Codable, CaseIterable, Identifiable {
    case googleLens = "google_lens"
    case bingVisual = "bing_visual"
    case yandex

    var id: String { rawValue }

    var label: String {
        switch self {
        case .googleLens: return "Google Lens"
        case .bingVisual: return "Bing 視覺搜尋"
        case .yandex: return "Yandex 圖片"
        }
    }

    var landingURL: String {
        switch self {
        case .googleLens: return "https://lens.google.com/"
        case .bingVisual: return "https://www.bing.com/visualsearch"
        case .yandex: return "https://yandex.com/images/"
        }
    }

    func uploadByURL(_ imageURL: String) -> String {
        let encoded = imageURL.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? imageURL
        switch self {
        case .googleLens:
            return "https://lens.google.com/uploadbyurl?url=\(encoded)"
        case .bingVisual:
            return "https://www.bing.com/images/search?view=detailv2&iss=sbi&form=SBIIRP&sbisrc=UrlPaste&q=imgurl:\(encoded)"
        case .yandex:
            return "https://yandex.com/images/search?rpt=imageview&url=\(encoded)"
        }
    }
}

enum AccountProvider: String, Codable {
    case guest
    case local
    case discord
    case google
}

struct UserAccount: Codable, Identifiable, Equatable {
    var id: String
    var provider: AccountProvider
    var username: String
    var displayName: String
    var avatarURL: String?
    var avatarColorHex: String
    var providerID: String?
    var passwordHash: String?
    var passwordSalt: String?
    var createdAt: Date
    var lastLoginAt: Date

    static let guestID = "guest"

    static func makeGuest() -> UserAccount {
        let now = Date()
        return UserAccount(
            id: guestID,
            provider: .guest,
            username: "guest",
            displayName: "訪客模式",
            avatarURL: nil,
            avatarColorHex: "#38BDF8",
            providerID: nil,
            passwordHash: nil,
            passwordSalt: nil,
            createdAt: now,
            lastLoginAt: now
        )
    }
}

struct OAuthConfig: Codable {
    static let defaultDiscordClientID = "1587454982855335968"
    var discordClientID: String = OAuthConfig.defaultDiscordClientID
    var discordClientSecret: String = ""
    var googleClientID: String = ""
    var googleClientSecret: String = ""

    static let discordRedirectURI = "yidaibrowser://auth/discord/callback"
    static let googleRedirectURI = "yidaibrowser://auth/google/callback"
}

struct BrowserSettings: Codable {
    var theme: ThemeMode = .dark
    var searchEngine: SearchEngine = .google
    var imageSearchEngine: ImageSearchEngine = .googleLens
    var adBlockEnabled: Bool = true
    var autoHideTopBar: Bool = true
    var downloadDockVisible: Bool = true
}

struct HistoryItem: Codable, Identifiable {
    var id: UUID = UUID()
    var url: String
    var title: String
    var host: String
    var visitedAt: Date
}

struct TopSiteItem: Codable, Identifiable {
    var id: String { origin }
    var url: String
    var origin: String
    var host: String
    var title: String
    var visitCount: Int
    var lastVisitedAt: Date
    var pinned: Bool = false

    var faviconURL: URL? {
        URL(string: "https://www.google.com/s2/favicons?domain=\(host)&sz=64")
    }
}

struct BookmarkItem: Codable, Identifiable {
    var id: UUID = UUID()
    var url: String
    var title: String
    var host: String
    var createdAt: Date
}

enum DownloadStatus: String, Codable {
    case downloading
    case completed
    case failed
}

struct DownloadRecord: Codable, Identifiable {
    var id: UUID = UUID()
    var filename: String
    var sourceURL: String
    var localFilename: String
    var status: DownloadStatus
    var progress: Double
    var fileSizeBytes: Int64
    var createdAt: Date
}

struct ToastBanner: Identifiable, Equatable {
    let id = UUID()
    let title: String
    let subtitle: String?
    let isError: Bool
}
