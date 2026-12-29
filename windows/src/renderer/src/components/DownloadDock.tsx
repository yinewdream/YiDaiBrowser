import React from 'react';
import {
  CheckCircle2,
  Download,
  File,
  FileArchive,
  FileImage,
  FileText,
  FileVideo,
  FolderOpen,
  GripVertical,
  Pause,
  Play,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { DownloadItemInfo, ToastMessage } from '@shared/types';

interface DownloadDockProps {
  downloads: DownloadItemInfo[];
  isLight: boolean;
  isNinja: boolean;
  latestToast?: ToastMessage | null;
  memoryStats?: {
    totalMB: number;
    liveViews: number;
    hibernatedTabs: number;
  };
  onReclaimMemory?: () => void;
  onHide: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function getFileIcon(filename: string, mime: string) {
  const lower = filename.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpg|jpeg|gif|webp|svg|ico)$/.test(lower)) {
    return <FileImage className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
  }
  if (mime.startsWith('video/') || /\.(mp4|mkv|mov|webm)$/.test(lower)) {
    return <FileVideo className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
  }
  if (/\.(zip|rar|7z|tar|gz)$/.test(lower)) {
    return <FileArchive className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
  }
  if (/\.(pdf|txt|md|doc|docx|xls|xlsx|ppt|pptx)$/.test(lower)) {
    return <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  }
  return <File className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
}

export const DownloadDock: React.FC<DownloadDockProps> = React.memo(({
  downloads,
  isLight,
  isNinja,
  latestToast,
  memoryStats,
  onReclaimMemory,
  onHide,
}) => {
  const dockBg = isNinja
    ? 'bg-[#0b0714]/95 border-purple-500/25 text-slate-200'
    : isLight
      ? 'bg-white/95 border-slate-200 text-slate-700'
      : 'bg-[#0b101b]/95 border-slate-700/60 text-slate-200';

  const chipBg = isNinja
    ? 'bg-purple-950/50 border-purple-500/30 hover:border-purple-400/60'
    : isLight
      ? 'bg-slate-100/90 border-slate-200 hover:border-violet-400/70 hover:bg-white'
      : 'bg-slate-800/80 border-slate-700/70 hover:border-sky-400/60 hover:bg-slate-800';

  const hasCompleted = downloads.some(
    (d) => d.state === 'completed' || d.state === 'cancelled' || d.state === 'interrupted'
  );

  return (
    <footer
      className={`h-[46px] w-full flex items-center gap-2 px-3 border-t backdrop-blur-xl z-30 shrink-0 ${dockBg}`}
    >
      {/* Left Dock Label */}
      <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r border-current/10">
        <div
          className={`w-6 h-6 rounded-lg flex items-center justify-center ${
            isNinja
              ? 'bg-purple-500/20 text-purple-300'
              : isLight
                ? 'bg-violet-100 text-violet-600'
                : 'bg-sky-500/20 text-sky-400'
          }`}
        >
          <Download className="w-3.5 h-3.5" />
        </div>
        <div className="leading-tight">
          <div className="text-[11px] font-bold">下載停駐列</div>
          <div className="text-[10px] opacity-60 hidden sm:block">可直接拖拉檔案</div>
        </div>
      </div>

      {/* Draggable Download Chips */}
      <div className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {downloads.length === 0 ? (
          <div className="text-xs opacity-55 flex items-center gap-2">
            <span>尚無下載項目 — 下載完成後可直接把檔案卡片拖拉到桌面、資料夾、Discord 或網頁！</span>
          </div>
        ) : (
          downloads.map((item) => {
            const pct =
              item.totalBytes > 0
                ? Math.min(100, Math.round((item.receivedBytes / item.totalBytes) * 100))
                : item.state === 'completed'
                  ? 100
                  : 0;
            const isDraggable = item.state === 'completed' && item.exists !== false;

            return (
              <div
                key={item.id}
                draggable={isDraggable}
                onDragStart={(e) => {
                  if (!isDraggable) {
                    e.preventDefault();
                    return;
                  }
                  e.preventDefault();
                  window.yidai.downloads.startDrag(item.id);
                }}
                onClick={() => {
                  if (item.state === 'completed') {
                    void window.yidai.downloads.open(item.id);
                  }
                }}
                title={
                  isDraggable
                    ? `${item.filename}（按住拖拉可拉出檔案，點擊直接開啟）`
                    : item.filename
                }
                className={`relative overflow-hidden flex items-center gap-1.5 h-[32px] pl-1.5 pr-2 rounded-lg border transition shrink-0 max-w-[260px] ${
                  isDraggable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
                } ${chipBg}`}
              >
                {/* Live Progress Bar Overlay */}
                {(item.state === 'progressing' || item.state === 'paused') && (
                  <div
                    className="absolute bottom-0 left-0 h-[2.5px] bg-gradient-to-r from-sky-400 to-violet-500 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                )}

                {isDraggable && (
                  <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                )}

                {getFileIcon(item.filename, item.mimeType)}

                <div className="min-w-0 flex-1 leading-tight">
                  <div className="text-[11px] font-medium truncate">{item.filename}</div>
                  <div className="text-[10px] opacity-60 flex items-center gap-1">
                    {item.state === 'progressing' && (
                      <>
                        <span>{pct}%</span>
                        <span>·</span>
                        <span>{formatBytes(item.speedBytesPerSec)}/s</span>
                      </>
                    )}
                    {item.state === 'paused' && <span className="text-amber-400">已暫停 {pct}%</span>}
                    {item.state === 'completed' && (
                      <span className="text-emerald-400 inline-flex items-center gap-0.5">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        {formatBytes(item.totalBytes || item.receivedBytes)}
                      </span>
                    )}
                    {(item.state === 'cancelled' || item.state === 'interrupted') && (
                      <span className="text-rose-400 inline-flex items-center gap-0.5">
                        <AlertCircle className="w-2.5 h-2.5" />
                        {item.state === 'cancelled' ? '已取消' : '中斷'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Per-item action buttons */}
                <div
                  className="flex items-center gap-0.5 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {item.state === 'progressing' && (
                    <>
                      <button
                        onClick={() => void window.yidai.downloads.pause(item.id)}
                        className="p-1 rounded hover:bg-white/15"
                        title="暫停"
                      >
                        <Pause className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => void window.yidai.downloads.cancel(item.id)}
                        className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400"
                        title="取消"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  )}
                  {item.state === 'paused' && (
                    <>
                      <button
                        onClick={() => void window.yidai.downloads.resume(item.id)}
                        className="p-1 rounded hover:bg-emerald-500/20 hover:text-emerald-400"
                        title="繼續"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => void window.yidai.downloads.cancel(item.id)}
                        className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400"
                        title="取消"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  )}
                  {item.state === 'completed' && (
                    <button
                      onClick={() => void window.yidai.downloads.showInFolder(item.id)}
                      className="p-1 rounded hover:bg-white/15"
                      title="在資料夾中顯示"
                    >
                      <FolderOpen className="w-3 h-3" />
                    </button>
                  )}
                  {item.state !== 'progressing' && item.state !== 'paused' && (
                    <button
                      onClick={() => void window.yidai.downloads.remove(item.id)}
                      className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400"
                      title="從列中移除"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Right controls + live RAM indicator + inline toast */}
      <div className="flex items-center gap-1.5 shrink-0">
        {latestToast && (
          <div
            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold max-w-[240px] truncate ${
              latestToast.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-400'
                : latestToast.type === 'error'
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-400'
                  : 'bg-sky-500/15 border-sky-400/35 text-sky-400'
            }`}
            title={latestToast.description || latestToast.title}
          >
            {latestToast.title}
          </div>
        )}
        {memoryStats && onReclaimMemory && (
          <button
            onClick={onReclaimMemory}
            className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border transition ${
              isLight
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300 hover:bg-emerald-500/20'
            }`}
            title={`目前記憶體約 ${memoryStats.totalMB} MB（活躍視圖 ${memoryStats.liveViews}・已休眠分頁 ${memoryStats.hibernatedTabs}）點擊立即釋放閒置分頁記憶體`}
          >
            RAM {memoryStats.totalMB}M{memoryStats.hibernatedTabs > 0 ? ` · 💤${memoryStats.hibernatedTabs}` : ''}
          </button>
        )}
        {hasCompleted && (
          <button
            onClick={() => void window.yidai.downloads.clearCompleted()}
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] opacity-70 hover:opacity-100 hover:bg-white/10 transition"
            title="清除已完成紀錄（不會刪除硬碟上的檔案）"
          >
            <Trash2 className="w-3 h-3" />
            <span className="hidden md:inline">清空清單</span>
          </button>
        )}
        <button
          onClick={onHide}
          className="p-1 rounded-lg opacity-60 hover:opacity-100 hover:bg-white/10 transition"
          title="暫時收合下載列 (Ctrl+J 可隨時重新展開)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </footer>
  );
});
