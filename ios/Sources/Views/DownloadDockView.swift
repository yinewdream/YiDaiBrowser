import SwiftUI

/// Persistent bottom download dock supporting native iOS Drag & Drop (.draggable URL) + ShareLink!
struct DownloadDockView: View {
    @ObservedObject var engine: BrowserEngine

    private var isLight: Bool { engine.isLightTheme }

    var body: some View {
        HStack(spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: "arrow.down.circle.fill")
                    .foregroundColor(.cyan)
                Text("下載")
                    .font(.caption2.bold())
            }
            .padding(.leading, 10)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    if engine.downloads.isEmpty {
                        Text("常駐下載列已就緒 — 完成後可按住拖拉檔案或點擊分享")
                            .font(.caption2)
                            .opacity(0.55)
                    } else {
                        ForEach(engine.downloads) { record in
                            let fileURL = engine.store.localFileURL(for: record)
                            downloadChip(record: record, fileURL: fileURL)
                        }
                    }
                }
                .padding(.vertical, 6)
            }

            if !engine.downloads.isEmpty {
                Button {
                    engine.store.clearCompletedDownloads()
                    engine.downloads = engine.store.downloads()
                } label: {
                    Image(systemName: "trash")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .padding(6)
                }
            }
        }
        .frame(height: 44)
        .background(isLight ? Color.white.opacity(0.96) : Color(hex: "#0D1322").opacity(0.96))
        .overlay(Divider(), alignment: .top)
    }

    @ViewBuilder
    private func downloadChip(record: DownloadRecord, fileURL: URL) -> some View {
        let chipContent = HStack(spacing: 6) {
            Image(systemName: record.status == .completed ? "doc.fill" : "arrow.down.doc")
                .font(.caption)
                .foregroundColor(record.status == .completed ? .green : .cyan)
            Text(record.filename)
                .font(.caption2.bold())
                .lineLimit(1)
                .frame(maxWidth: 130, alignment: .leading)
            if record.status == .completed {
                Image(systemName: "line.3.horizontal")
                    .font(.caption2)
                    .opacity(0.45)
            }
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(isLight ? Color.black.opacity(0.06) : Color.white.opacity(0.1))
        .clipShape(Capsule())

        if record.status == .completed && FileManager.default.fileExists(atPath: fileURL.path) {
            ShareLink(item: fileURL) {
                chipContent
            }
            .draggable(fileURL)
        } else {
            chipContent
        }
    }
}
