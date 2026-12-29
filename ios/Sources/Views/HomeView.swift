import PhotosUI
import SwiftUI
import UIKit

struct HomeView: View {
    @ObservedObject var engine: BrowserEngine
    @State private var query = ""
    @State private var showImagePanel = false
    @State private var imageURLInput = ""
    @State private var selectedPhoto: PhotosPickerItem?

    private var isNinja: Bool { engine.isNinjaActive }
    private var isLight: Bool { engine.isLightTheme }

    private var bgGradient: LinearGradient {
        if isNinja {
            return LinearGradient(colors: [Color(hex: "#080510"), Color(hex: "#140A24")], startPoint: .top, endPoint: .bottom)
        } else if isLight {
            return LinearGradient(colors: [Color(hex: "#F5F7FD"), Color(hex: "#ECEFF9")], startPoint: .top, endPoint: .bottom)
        } else {
            return LinearGradient(colors: [Color(hex: "#07090F"), Color(hex: "#0D1322")], startPoint: .top, endPoint: .bottom)
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 22) {
                // Logo & Brand
                VStack(spacing: 8) {
                    ZStack(alignment: .bottomTrailing) {
                        Image(isLight ? "LogoLight" : "LogoDark")
                            .resizable()
                            .scaledToFit()
                            .frame(width: 96, height: 96)
                            .shadow(color: isNinja ? .purple.opacity(0.45) : .cyan.opacity(0.28), radius: 16)

                        if isNinja {
                            Label("忍者模式", systemImage: "eye.slash.fill")
                                .font(.caption2.bold())
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(LinearGradient(colors: [.purple, .pink], startPoint: .leading, endPoint: .trailing))
                                .foregroundColor(.white)
                                .clipShape(Capsule())
                                .offset(x: 12, y: 4)
                        }
                    }

                    HStack(spacing: 6) {
                        Text("YiDai Browser")
                            .font(.title2.bold())
                        Text("揖代虛界")
                            .font(.headline)
                            .opacity(0.75)
                    }
                    Text("小揖資訊服務 ・ 潔淨沉浸行動瀏覽器")
                        .font(.caption)
                        .opacity(0.55)
                }
                .padding(.top, 18)

                // Prismatic Search Bar + Image Search Button
                VStack(spacing: 10) {
                    HStack(spacing: 10) {
                        Image(systemName: "magnifyingglass")
                            .foregroundColor(.secondary)

                        TextField(
                            isNinja ? "忍者模式無痕搜尋或網址..." : "搜尋網頁或輸入網址...",
                            text: $query
                        )
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.go)
                        .onSubmit {
                            engine.navigate(query)
                            query = ""
                        }

                        Button {
                            withAnimation(.spring(response: 0.3)) {
                                showImagePanel.toggle()
                            }
                        } label: {
                            Image(systemName: "camera.viewfinder")
                                .font(.system(size: 18, weight: .semibold))
                                .foregroundColor(showImagePanel ? .white : .cyan)
                                .padding(8)
                                .background(showImagePanel ? Color.cyan : Color.cyan.opacity(0.15))
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                        }
                        .accessibilityLabel("以圖搜圖")
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(isLight ? Color.white : Color.white.opacity(0.08))
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .overlay(
                        RoundedRectangle(cornerRadius: 16)
                            .stroke(
                                LinearGradient(
                                    colors: isNinja ? [.purple, .pink] : [.orange, .green, .cyan, .purple],
                                    startPoint: .leading,
                                    endPoint: .trailing
                                ),
                                lineWidth: 1.2
                            )
                    )

                    if showImagePanel {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack {
                                Label("以圖搜圖", systemImage: "photo.on.rectangle.angled")
                                    .font(.subheadline.bold())
                                Spacer()
                                Picker("圖片引擎", selection: Binding(
                                    get: { engine.settings.imageSearchEngine },
                                    set: { newVal in engine.updateSettings { $0.imageSearchEngine = newVal } }
                                )) {
                                    ForEach(ImageSearchEngine.allCases) { eng in
                                        Text(eng.label).tag(eng)
                                    }
                                }
                                .pickerStyle(.menu)
                            }

                            PhotosPicker(selection: $selectedPhoto, matching: .images) {
                                Label("從 iPhone 相簿選擇圖片搜尋", systemImage: "photo.fill")
                                    .font(.subheadline.bold())
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 10)
                                    .background(Color.cyan.opacity(0.18))
                                    .foregroundColor(isLight ? .blue : .cyan)
                                    .clipShape(RoundedRectangle(cornerRadius: 12))
                            }
                            .onChange(of: selectedPhoto) { item in
                                guard let item else { return }
                                Task {
                                    if let data = try? await item.loadTransferable(type: Data.self),
                                       let uiImage = UIImage(data: data) {
                                        engine.searchImageByUIImage(uiImage)
                                        showImagePanel = false
                                    }
                                }
                            }

                            HStack(spacing: 8) {
                                TextField("或貼上圖片網址 https://...", text: $imageURLInput)
                                    .font(.caption)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled()
                                    .padding(9)
                                    .background(Color.primary.opacity(0.06))
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                                Button("搜圖") {
                                    guard !imageURLInput.trimmingCharacters(in: .whitespaces).isEmpty else { return }
                                    engine.searchImageByURL(imageURLInput)
                                    imageURLInput = ""
                                    showImagePanel = false
                                }
                                .font(.caption.bold())
                                .padding(.horizontal, 12)
                                .padding(.vertical, 9)
                                .background(Color.purple)
                                .foregroundColor(.white)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                            }
                        }
                        .padding(14)
                        .background(isLight ? Color.white : Color.white.opacity(0.06))
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                    }
                }

                // Quick Actions Row
                HStack(spacing: 10) {
                    Button {
                        engine.updateSettings { $0.adBlockEnabled.toggle() }
                    } label: {
                        Label(
                            engine.settings.adBlockEnabled ? "廣告過濾：開" : "廣告過濾：關",
                            systemImage: engine.settings.adBlockEnabled ? "shield.checkered" : "shield.slash"
                        )
                        .font(.caption.bold())
                        .padding(.horizontal, 12)
                        .padding(.vertical, 8)
                        .background(engine.settings.adBlockEnabled ? Color.green.opacity(0.16) : Color.gray.opacity(0.16))
                        .foregroundColor(engine.settings.adBlockEnabled ? .green : .secondary)
                        .clipShape(Capsule())
                    }

                    if !isNinja {
                        Button {
                            engine.createTab(isNinja: true, activate: true)
                        } label: {
                            Label("忍者模式", systemImage: "eye.slash.fill")
                                .font(.caption.bold())
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(Color.purple.opacity(0.18))
                                .foregroundColor(.purple)
                                .clipShape(Capsule())
                        }

                        Button {
                            engine.clearAllHistory(includeWebData: false)
                        } label: {
                            Label("一鍵清紀錄", systemImage: "trash")
                                .font(.caption.bold())
                                .padding(.horizontal, 12)
                                .padding(.vertical, 8)
                                .background(Color.red.opacity(0.16))
                                .foregroundColor(.red)
                                .clipShape(Capsule())
                        }
                    }
                }

                // Ninja Briefing OR Auto-Ranked Top Sites (Excludes Ninja Mode!)
                if isNinja {
                    VStack(alignment: .leading, spacing: 10) {
                        Label("忍者模式・隱身保護中", systemImage: "eye.slash.circle.fill")
                            .font(.headline)
                            .foregroundColor(.purple)
                        Text("此分頁使用獨立記憶體空間（Non-Persistent DataStore），不會寫入瀏覽紀錄，也絕不會出現在一般模式首頁的常用網頁中；關閉分頁後自動銷毀所有 Cookie 與快取。")
                            .font(.caption)
                            .opacity(0.8)
                            .lineSpacing(4)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(Color.purple.opacity(0.14))
                    .overlay(RoundedRectangle(cornerRadius: 18).stroke(Color.purple.opacity(0.35), lineWidth: 1))
                    .clipShape(RoundedRectangle(cornerRadius: 18))
                } else {
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Label("常用網頁", systemImage: "sparkles")
                                .font(.subheadline.bold())
                            Text("（自動整理，不含忍者模式）")
                                .font(.caption2)
                                .opacity(0.55)
                            Spacer()
                        }

                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 84), spacing: 12)], spacing: 12) {
                            ForEach(engine.topSites) { site in
                                Button {
                                    engine.navigate(site.url)
                                } label: {
                                    VStack(spacing: 8) {
                                        AsyncImage(url: site.faviconURL) { phase in
                                            if let img = phase.image {
                                                img.resizable().scaledToFit()
                                            } else {
                                                Image(systemName: "globe")
                                                    .foregroundColor(.secondary)
                                            }
                                        }
                                        .frame(width: 28, height: 28)
                                        .padding(10)
                                        .background(Color.primary.opacity(0.06))
                                        .clipShape(RoundedRectangle(cornerRadius: 14))

                                        Text(site.title)
                                            .font(.caption2.bold())
                                            .lineLimit(1)
                                            .foregroundColor(.primary)
                                    }
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 10)
                                    .background(isLight ? Color.white : Color.white.opacity(0.05))
                                    .clipShape(RoundedRectangle(cornerRadius: 16))
                                }
                                .contextMenu {
                                    Button(role: .destructive) {
                                        engine.store.hideTopSite(origin: site.origin)
                                        engine.topSites = engine.store.topSites()
                                    } label: {
                                        Label("從首頁移除", systemImage: "trash")
                                    }
                                }
                            }
                        }
                    }
                }

                Text("© 2026 小揖資訊服務 ・ YiDai Browser 揖代虛界")
                    .font(.caption2)
                    .opacity(0.4)
                    .padding(.top, 12)
            }
            .padding(.horizontal, 18)
            .padding(.bottom, 28)
        }
        .background(bgGradient.ignoresSafeArea())
    }
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&int)
        let r = Double((int >> 16) & 0xFF) / 255.0
        let g = Double((int >> 8) & 0xFF) / 255.0
        let b = Double(int & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}
