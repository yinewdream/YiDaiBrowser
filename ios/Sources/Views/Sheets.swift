import SwiftUI
import UIKit

enum ActiveSheet: Identifiable {
    case tabs
    case accounts
    case history
    case bookmarks
    case settings

    var id: Int { hashValue }
}

// MARK: - Tab Switcher Sheet (Normal + Ninja Mode)

struct TabsSheetView: View {
    @ObservedObject var engine: BrowserEngine
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("分頁列表（\(engine.tabs.count)）") {
                    ForEach(engine.tabs) { tab in
                        HStack {
                            Image(systemName: tab.isNinja ? "eye.slash.fill" : "globe")
                                .foregroundColor(tab.isNinja ? .purple : .cyan)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(tab.title)
                                    .font(.subheadline.bold())
                                    .lineLimit(1)
                                Text(tab.isHome ? (tab.isNinja ? "忍者模式首頁" : "揖代虛界首頁") : tab.urlString)
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                                    .lineLimit(1)
                            }
                            Spacer()
                            if tab.id == engine.activeTabID {
                                Image(systemName: "checkmark.circle.fill")
                                    .foregroundColor(.cyan)
                            }
                        }
                        .contentShape(Rectangle())
                        .onTapGesture {
                            engine.activateTab(id: tab.id)
                            dismiss()
                        }
                    }
                    .onDelete { offsets in
                        for idx in offsets {
                            engine.closeTab(id: engine.tabs[idx].id)
                        }
                    }
                }
            }
            .navigationTitle("分頁管理")
            .toolbar {
                ToolbarItemGroup(placement: .bottomBar) {
                    Button {
                        engine.createTab(isNinja: false, activate: true)
                        dismiss()
                    } label: {
                        Label("新分頁", systemImage: "plus.square")
                    }
                    Spacer()
                    Button {
                        engine.createTab(isNinja: true, activate: true)
                        dismiss()
                    } label: {
                        Label("開忍者模式", systemImage: "eye.slash.fill")
                            .foregroundColor(.purple)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("完成") { dismiss() }
                }
            }
        }
    }
}

// MARK: - Account & OAuth2 Sheet

struct AccountSheetView: View {
    @ObservedObject var engine: BrowserEngine
    @Environment(\.dismiss) private var dismiss

    @State private var selectedSection = 0
    @State private var username = ""
    @State private var displayName = ""
    @State private var password = ""
    @State private var errorText = ""

    @State private var dcID = ""
    @State private var dcSecret = ""
    @State private var gID = ""
    @State private var gSecret = ""

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("模式", selection: $selectedSection) {
                    Text("帳號/第三方").tag(0)
                    Text("免Email創帳").tag(1)
                    Text("OAuth2設定").tag(2)
                }
                .pickerStyle(.segmented)
                .padding()

                if !errorText.isEmpty {
                    Text(errorText)
                        .font(.caption)
                        .foregroundColor(.red)
                        .padding(.horizontal)
                }

                if selectedSection == 0 {
                    List {
                        Section("第三方快速登入") {
                            Button {
                                Task { await engine.loginWithOAuth(provider: .discord) }
                            } label: {
                                Label("使用 Discord 帳號登入", systemImage: "bubble.left.and.bubble.right.fill")
                                    .foregroundColor(Color(hex: "#5865F2"))
                                    .fontWeight(.semibold)
                            }
                            Button {
                                Task { await engine.loginWithOAuth(provider: .google) }
                            } label: {
                                Label("使用 Google 帳號登入", systemImage: "globe")
                                    .fontWeight(.semibold)
                            }
                        }

                        Section("本機設定檔（目前：\(engine.activeAccount.displayName)）") {
                            ForEach(engine.allAccounts) { acc in
                                HStack {
                                    Circle()
                                        .fill(Color(hex: acc.avatarColorHex))
                                        .frame(width: 32, height: 32)
                                        .overlay(Text(String(acc.displayName.prefix(1))).foregroundColor(.white).font(.caption.bold()))
                                    VStack(alignment: .leading) {
                                        Text(acc.displayName).font(.subheadline.bold())
                                        Text("@\(acc.username) ・ \(acc.provider.rawValue)")
                                            .font(.caption2)
                                            .foregroundColor(.secondary)
                                    }
                                    Spacer()
                                    if acc.id == engine.activeAccount.id {
                                        Text("使用中").font(.caption2.bold()).foregroundColor(.green)
                                    } else {
                                        Button("切換") {
                                            engine.store.switchAccount(id: acc.id)
                                            engine.refreshProfileData()
                                        }
                                        .font(.caption.bold())
                                    }
                                }
                            }
                            if engine.activeAccount.provider != .guest {
                                Button(role: .destructive) {
                                    engine.store.logoutToGuest()
                                    engine.refreshProfileData()
                                } label: {
                                    Text("登出回訪客模式")
                                }
                            }
                        }
                    }
                } else if selectedSection == 1 {
                    Form {
                        Section(footer: Text("不需填寫電子郵件，密碼採用本機加鹽 SHA-256 加密儲存。")) {
                            TextField("帳號名稱（免 Email）", text: $username)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                            TextField("顯示暱稱（選填）", text: $displayName)
                            SecureField("密碼（至少 4 碼）", text: $password)
                        }
                        Section {
                            Button("建立新帳號並登入") {
                                errorText = ""
                                switch engine.store.registerLocal(username: username, displayName: displayName, password: password, colorHex: "#38BDF8") {
                                case .success(let acc):
                                    engine.refreshProfileData()
                                    engine.showToast("帳號建立成功", subtitle: "歡迎，\(acc.displayName)")
                                    username = ""; displayName = ""; password = ""
                                    selectedSection = 0
                                case .failure(let err):
                                    errorText = err.localizedDescription
                                }
                            }
                            Button("以既有本機帳密登入") {
                                errorText = ""
                                switch engine.store.loginLocal(username: username, password: password) {
                                case .success(let acc):
                                    engine.refreshProfileData()
                                    engine.showToast("歡迎回來", subtitle: acc.displayName)
                                    username = ""; password = ""
                                    selectedSection = 0
                                case .failure(let err):
                                    errorText = err.localizedDescription
                                }
                            }
                        }
                    }
                } else {
                    Form {
                        Section(header: Text("Discord OAuth2（iOS 專用回呼）"), footer: Text("請在 Discord Developer Portal → OAuth2 → Redirects 新增：\n\(OAuthConfig.discordRedirectURI)")) {
                            TextField("Discord Client ID", text: $dcID)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                            SecureField("Discord Client Secret", text: $dcSecret)
                            Button("複製 Discord iOS Redirect URI") {
                                UIPasteboard.general.string = OAuthConfig.discordRedirectURI
                                engine.showToast("已複製 Redirect URI")
                            }
                        }

                        Section(header: Text("Google OAuth2（選填，之後再補即可）")) {
                            TextField("Google Client ID", text: $gID)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                            SecureField("Google Client Secret", text: $gSecret)
                        }

                        Section {
                            Button("儲存 OAuth2 設定") {
                                let cfg = OAuthConfig(
                                    discordClientID: dcID,
                                    discordClientSecret: dcSecret,
                                    googleClientID: gID,
                                    googleClientSecret: gSecret
                                )
                                engine.store.saveOAuthConfig(cfg)
                                engine.refreshProfileData()
                                engine.showToast("OAuth2 設定已儲存")
                                selectedSection = 0
                            }
                            .fontWeight(.bold)
                        }
                    }
                }
            }
            .navigationTitle("帳號中心")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("完成") { dismiss() } }
            }
            .onAppear {
                dcID = engine.oauthConfig.discordClientID
                dcSecret = engine.oauthConfig.discordClientSecret
                gID = engine.oauthConfig.googleClientID
                gSecret = engine.oauthConfig.googleClientSecret
            }
        }
    }
}

// MARK: - History & Bookmarks Sheets

struct HistorySheetView: View {
    @ObservedObject var engine: BrowserEngine
    @Environment(\.dismiss) private var dismiss
    @State private var query = ""

    var body: some View {
        NavigationStack {
            List {
                ForEach(engine.store.historyList(query: query)) { item in
                    Button {
                        engine.navigate(item.url)
                        dismiss()
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).font(.subheadline.bold()).foregroundColor(.primary).lineLimit(1)
                            Text(item.url).font(.caption2).foregroundColor(.secondary).lineLimit(1)
                        }
                    }
                }
            }
            .searchable(text: $query, prompt: "搜尋瀏覽紀錄")
            .navigationTitle("瀏覽紀錄（不含忍者模式）")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(role: .destructive) {
                        engine.clearAllHistory(includeWebData: true)
                    } label: {
                        Label("一鍵全清", systemImage: "trash")
                            .foregroundColor(.red)
                    }
                }
                ToolbarItem(placement: .topBarTrailing) { Button("完成") { dismiss() } }
            }
        }
    }
}

struct BookmarksSheetView: View {
    @ObservedObject var engine: BrowserEngine
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                ForEach(engine.bookmarks) { bm in
                    Button {
                        engine.navigate(bm.url)
                        dismiss()
                    } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(bm.title).font(.subheadline.bold()).foregroundColor(.primary).lineLimit(1)
                            Text(bm.url).font(.caption2).foregroundColor(.secondary).lineLimit(1)
                        }
                    }
                }
                .onDelete { offsets in
                    for idx in offsets {
                        engine.store.removeBookmark(id: engine.bookmarks[idx].id)
                    }
                    engine.bookmarks = engine.store.bookmarks()
                }
            }
            .navigationTitle("書籤")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("完成") { dismiss() } }
            }
        }
    }
}

// MARK: - Settings & About Sheet

struct SettingsSheetView: View {
    @ObservedObject var engine: BrowserEngine
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("外觀主題（雙款專屬 Logo）") {
                    Picker("主題風格", selection: Binding(
                        get: { engine.settings.theme },
                        set: { val in engine.updateSettings { $0.theme = val } }
                    )) {
                        Text("黑暗主題（白色款 Logo）").tag(ThemeMode.dark)
                        Text("明亮主題（黑色款 Logo）").tag(ThemeMode.light)
                    }
                }

                Section("瀏覽與介面") {
                    Toggle("自動隱藏上方網址列（潔淨沉浸）", isOn: Binding(
                        get: { engine.settings.autoHideTopBar },
                        set: { val in engine.updateSettings { $0.autoHideTopBar = val } }
                    ))
                    Toggle("常駐底部可拖拉下載列", isOn: Binding(
                        get: { engine.settings.downloadDockVisible },
                        set: { val in engine.updateSettings { $0.downloadDockVisible = val } }
                    ))
                    Toggle("廣告與追蹤器過濾", isOn: Binding(
                        get: { engine.settings.adBlockEnabled },
                        set: { val in engine.updateSettings { $0.adBlockEnabled = val } }
                    ))
                    Picker("預設搜尋引擎", selection: Binding(
                        get: { engine.settings.searchEngine },
                        set: { val in engine.updateSettings { $0.searchEngine = val } }
                    )) {
                        ForEach(SearchEngine.allCases) { eng in
                            Text(eng.label).tag(eng)
                        }
                    }
                }

                Section("關於 YiDai Browser") {
                    HStack(spacing: 14) {
                        Image(engine.isLightTheme ? "LogoLight" : "LogoDark")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 52, height: 52)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("YiDai Browser 揖代虛界").font(.headline)
                            Text("版本 v1.0.0 ・ iOS 外部安裝版").font(.caption).foregroundColor(.secondary)
                            Text("開發商：小揖資訊服務").font(.caption).foregroundColor(.secondary)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
            .navigationTitle("設定與關於")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("完成") { dismiss() } }
            }
        }
    }
}
