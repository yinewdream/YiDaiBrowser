import SwiftUI

struct ContentView: View {
    @StateObject private var engine = BrowserEngine()
    @State private var urlDraft = ""
    @State private var activeSheet: ActiveSheet?
    @FocusState private var urlFocused: Bool

    var body: some View {
        ZStack(alignment: .bottom) {
            VStack(spacing: 0) {
                // Top Auto-Hide Immersive URL Bar OR 6pt Luminous Edge Handle
                if engine.topBarVisible || engine.activeTab?.isHome == true || !engine.settings.autoHideTopBar {
                    topControlBar
                        .transition(.move(edge: .top).combined(with: .opacity))
                } else {
                    Button {
                        withAnimation(.spring(response: 0.28)) {
                            engine.topBarVisible = true
                        }
                    } label: {
                        HStack {
                            Capsule()
                                .fill(
                                    LinearGradient(
                                        colors: engine.isNinjaActive ? [.purple, .pink] : [.orange, .green, .cyan, .purple],
                                        startPoint: .leading,
                                        endPoint: .trailing
                                    )
                                )
                                .frame(width: 56, height: 4)
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 12)
                        .background(engine.isLightTheme ? Color(hex: "#EEF1F8") : Color(hex: "#07090F"))
                    }
                }

                // Active Webpage or HomePage
                if let tab = engine.activeTab {
                    if tab.isHome {
                        HomeView(engine: engine)
                    } else {
                        ZStack(alignment: .top) {
                            WebViewContainer(webView: tab.webView)
                                .ignoresSafeArea(edges: .horizontal)

                            if tab.isLoading {
                                ProgressView(value: tab.estimatedProgress)
                                    .progressViewStyle(.linear)
                                    .tint(engine.isNinjaActive ? .purple : .cyan)
                            }
                        }
                    }
                }

                // Persistent Draggable Bottom Download Dock
                if engine.settings.downloadDockVisible {
                    DownloadDockView(engine: engine)
                }

                // Compact Bottom Navigation Bar (only shown when top bar visible or on home)
                if engine.topBarVisible || engine.activeTab?.isHome == true || !engine.settings.autoHideTopBar {
                    bottomNavBar
                }
            }

            // Toast Notification
            if let toast = engine.toast {
                VStack(alignment: .leading, spacing: 2) {
                    Text(toast.title).font(.caption.bold())
                    if let sub = toast.subtitle {
                        Text(sub).font(.caption2).opacity(0.85)
                    }
                }
                .foregroundColor(.white)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(toast.isError ? Color.red.opacity(0.92) : Color(hex: "#0F172A").opacity(0.94))
                .clipShape(RoundedRectangle(cornerRadius: 14))
                .shadow(radius: 12)
                .padding(.bottom, 64)
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .preferredColorScheme(engine.isLightTheme ? .light : .dark)
        .sheet(item: $activeSheet) { sheet in
            switch sheet {
            case .tabs:
                TabsSheetView(engine: engine)
            case .accounts:
                AccountSheetView(engine: engine)
            case .history:
                HistorySheetView(engine: engine)
            case .bookmarks:
                BookmarksSheetView(engine: engine)
            case .settings:
                SettingsSheetView(engine: engine)
            }
        }
    }

    private var topControlBar: some View {
        HStack(spacing: 8) {
            Button {
                engine.goHome()
            } label: {
                Image(engine.isLightTheme ? "LogoLight" : "LogoDark")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 24, height: 24)
            }

            HStack(spacing: 6) {
                Image(systemName: engine.isNinjaActive ? "eye.slash.fill" : "lock.fill")
                    .font(.caption2)
                    .foregroundColor(engine.isNinjaActive ? .purple : .green)

                TextField("輸入網址或搜尋...", text: $urlDraft)
                    .font(.footnote)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
                    .submitLabel(.go)
                    .focused($urlFocused)
                    .onSubmit {
                        engine.navigate(urlDraft)
                        urlFocused = false
                    }
                    .onAppear {
                        urlDraft = engine.activeTab?.urlString ?? ""
                    }
                    .onChange(of: engine.activeTab?.urlString ?? "") { newVal in
                        if !urlFocused { urlDraft = newVal }
                    }

                if engine.activeTab?.isHome == false {
                    Button {
                        engine.toggleCurrentBookmark()
                    } label: {
                        Image(systemName: engine.isCurrentBookmarked() ? "star.fill" : "star")
                            .font(.caption)
                            .foregroundColor(engine.isCurrentBookmarked() ? .yellow : .secondary)
                    }
                }

                Button {
                    engine.updateSettings { $0.adBlockEnabled.toggle() }
                    engine.showToast(engine.settings.adBlockEnabled ? "廣告過濾已開啟" : "廣告過濾已關閉")
                } label: {
                    Image(systemName: engine.settings.adBlockEnabled ? "shield.checkered" : "shield.slash")
                        .font(.caption)
                        .foregroundColor(engine.settings.adBlockEnabled ? .green : .secondary)
                }
            }
            .padding(.horizontal, 10)
            .padding(.vertical, 8)
            .background(engine.isLightTheme ? Color.black.opacity(0.06) : Color.white.opacity(0.09))
            .clipShape(RoundedRectangle(cornerRadius: 12))

            Button {
                engine.clearAllHistory(includeWebData: false)
            } label: {
                Image(systemName: "trash.fill")
                    .font(.caption)
                    .foregroundColor(.red)
                    .padding(8)
                    .background(Color.red.opacity(0.14))
                    .clipShape(Circle())
            }
            .accessibilityLabel("一鍵刪除瀏覽紀錄")

            Button {
                activeSheet = .accounts
            } label: {
                Circle()
                    .fill(Color(hex: engine.activeAccount.avatarColorHex))
                    .frame(width: 28, height: 28)
                    .overlay(
                        Text(String(engine.activeAccount.displayName.prefix(1)).uppercased())
                            .font(.caption2.bold())
                            .foregroundColor(.white)
                    )
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(engine.isNinjaActive ? Color(hex: "#120920") : (engine.isLightTheme ? Color.white : Color(hex: "#0B101B")))
        .overlay(Divider(), alignment: .bottom)
    }

    private var bottomNavBar: some View {
        HStack {
            Button { engine.activeTab?.webView.goBack() } label: {
                Image(systemName: "chevron.left")
            }
            .disabled(engine.activeTab?.canGoBack != true)

            Spacer()

            Button { engine.activeTab?.webView.goForward() } label: {
                Image(systemName: "chevron.right")
            }
            .disabled(engine.activeTab?.canGoForward != true)

            Spacer()

            Button {
                if engine.activeTab?.isLoading == true {
                    engine.activeTab?.webView.stopLoading()
                } else {
                    engine.activeTab?.webView.reload()
                }
            } label: {
                Image(systemName: engine.activeTab?.isLoading == true ? "xmark" : "arrow.clockwise")
            }

            Spacer()

            Button { activeSheet = .tabs } label: {
                Text("\(engine.tabs.count)")
                    .font(.caption.bold())
                    .frame(width: 22, height: 22)
                    .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.primary, lineWidth: 1.5))
            }

            Spacer()

            Button { activeSheet = .bookmarks } label: {
                Image(systemName: "bookmark")
            }

            Spacer()

            Button { activeSheet = .history } label: {
                Image(systemName: "clock.arrow.circlepath")
            }

            Spacer()

            Button { activeSheet = .settings } label: {
                Image(systemName: "gearshape")
            }
        }
        .font(.system(size: 17, weight: .medium))
        .foregroundColor(.primary)
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(engine.isNinjaActive ? Color(hex: "#120920") : (engine.isLightTheme ? Color.white : Color(hex: "#0B101B")))
        .overlay(Divider(), alignment: .top)
    }
}
