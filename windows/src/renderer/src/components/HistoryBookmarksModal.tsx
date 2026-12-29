import React, { useEffect, useState } from 'react';
import { Bookmark, Clock, Eraser, Globe, Search, Trash2, X } from 'lucide-react';
import { BookmarkEntry, HistoryEntry } from '@shared/types';

interface HistoryBookmarksModalProps {
  mode: 'history' | 'bookmarks';
  isLight: boolean;
  onClose: () => void;
  onOpenUrl: (url: string) => void;
  onClearHistory: (includeSiteData: boolean) => Promise<void>;
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('zh-TW', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const HistoryBookmarksModal: React.FC<HistoryBookmarksModalProps> = ({
  mode,
  isLight,
  onClose,
  onOpenUrl,
  onClearHistory,
}) => {
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([]);

  const loadData = async (q = '') => {
    if (mode === 'history') {
      setHistory(await window.yidai.history.list(q));
    } else {
      const all = await window.yidai.bookmarks.list();
      const lower = q.trim().toLowerCase();
      setBookmarks(
        lower
          ? all.filter(
              (b) =>
                b.title.toLowerCase().includes(lower) || b.url.toLowerCase().includes(lower)
            )
          : all
      );
    }
  };

  useEffect(() => {
    void loadData(query);
  }, [mode, query]);

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[680px] max-h-[82vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {mode === 'history' ? (
              <Clock className="w-5 h-5 text-sky-400" />
            ) : (
              <Bookmark className="w-5 h-5 text-amber-400" />
            )}
            <div>
              <h2 className="text-base font-bold">
                {mode === 'history' ? '瀏覽紀錄（不含忍者模式）' : '書籤管理'}
              </h2>
              <p className="text-xs opacity-60">
                {mode === 'history'
                  ? `共 ${history.length} 筆紀錄`
                  : `共 ${bookmarks.length} 個書籤`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'history' && (
              <>
                <button
                  onClick={async () => {
                    await onClearHistory(false);
                    setHistory([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold transition"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  一鍵刪除紀錄
                </button>
                <button
                  onClick={async () => {
                    await onClearHistory(true);
                    setHistory([]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold transition"
                  title="同時清除瀏覽紀錄、快取與 Cookie"
                >
                  深層清除
                </button>
              </>
            )}
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="px-6 py-3 border-b border-current/10">
          <div
            className={`flex items-center gap-2 px-3 h-9 rounded-xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}
          >
            <Search className="w-4 h-4 opacity-55" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={mode === 'history' ? '搜尋瀏覽紀錄...' : '搜尋書籤...'}
              className="flex-1 bg-transparent outline-none text-xs"
              autoFocus
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {mode === 'history' ? (
            history.length === 0 ? (
              <div className="py-16 text-center text-xs opacity-55">目前沒有任何瀏覽紀錄</div>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    onOpenUrl(item.url);
                    onClose();
                  }}
                  className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition ${
                    isLight ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  {item.favicon ? (
                    <img src={item.favicon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
                  ) : (
                    <Globe className="w-4 h-4 opacity-50 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">{item.title}</div>
                    <div className="text-[11px] opacity-50 truncate">{item.url}</div>
                  </div>
                  <span className="text-[11px] opacity-45 shrink-0">{formatTime(item.visitedAt)}</span>
                  <button
                    onClick={async (e) => {
                      e.stopPropagation();
                      await window.yidai.history.deleteItem(item.id);
                      setHistory((prev) => prev.filter((h) => h.id !== item.id));
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-400 transition"
                    title="刪除此筆"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )
          ) : bookmarks.length === 0 ? (
            <div className="py-16 text-center text-xs opacity-55">
              尚無書籤，瀏覽網頁時按 Ctrl+D 或點網址列星星即可收藏！
            </div>
          ) : (
            bookmarks.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  onOpenUrl(item.url);
                  onClose();
                }}
                className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition ${
                  isLight ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                }`}
              >
                {item.favicon ? (
                  <img src={item.favicon} alt="" className="w-4 h-4 rounded-sm shrink-0" />
                ) : (
                  <Bookmark className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{item.title}</div>
                  <div className="text-[11px] opacity-50 truncate">{item.url}</div>
                </div>
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    const updated = await window.yidai.bookmarks.remove(item.id);
                    setBookmarks(updated);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-400 transition"
                  title="移除書籤"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
