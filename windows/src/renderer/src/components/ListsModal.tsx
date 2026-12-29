import React, { useState } from 'react';
import { Clock, ExternalLink, Globe, Plus, Search, Trash2, Wrench, X } from 'lucide-react';
import { SavedLinkEntry, TabInfo } from '@shared/types';

interface ListsModalProps {
  toolsList: SavedLinkEntry[];
  readLaterList: SavedLinkEntry[];
  activeTab?: TabInfo;
  isLight: boolean;
  onClose: () => void;
  onOpenUrl: (url: string) => void;
  onToggleTool: (tab: TabInfo) => void;
  onToggleReadLater: (tab: TabInfo) => void;
}

export const ListsModal: React.FC<ListsModalProps> = ({
  toolsList,
  readLaterList,
  activeTab,
  isLight,
  onClose,
  onOpenUrl,
  onToggleTool,
  onToggleReadLater,
}) => {
  const [tab, setTab] = useState<'tools' | 'readlater'>('tools');
  const [query, setQuery] = useState('');

  const rawList = tab === 'tools' ? toolsList : readLaterList;
  const filtered = query.trim()
    ? rawList.filter(
        (i) =>
          i.title.toLowerCase().includes(query.trim().toLowerCase()) ||
          i.url.toLowerCase().includes(query.trim().toLowerCase())
      )
    : rawList;

  const modalBg = isLight
    ? 'bg-white text-slate-900 border-slate-200'
    : 'bg-[#0e1526] text-slate-100 border-slate-700/70';

  const canSaveActive = Boolean(activeTab && !activeTab.isHome && activeTab.url.startsWith('http'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[660px] max-h-[82vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${modalBg}`}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-current/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('tools')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                tab === 'tools'
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/25'
                  : 'opacity-70 hover:opacity-100 hover:bg-white/10'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              工具清單（{toolsList.length}）
            </button>
            <button
              onClick={() => setTab('readlater')}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                tab === 'readlater'
                  ? 'bg-violet-500 text-white shadow-md shadow-violet-500/25'
                  : 'opacity-70 hover:opacity-100 hover:bg-white/10'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              稍後瀏覽清單（{readLaterList.length}）
            </button>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Quick Add Current Page */}
        <div className="px-6 py-3 border-b border-current/10 flex items-center gap-2">
          <div
            className={`flex-1 flex items-center gap-2 px-3 h-9 rounded-xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}
          >
            <Search className="w-4 h-4 opacity-55" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'tools' ? '搜尋工具清單...' : '搜尋稍後瀏覽清單...'}
              className="flex-1 bg-transparent outline-none text-xs"
            />
          </div>

          {canSaveActive && activeTab && (
            <button
              onClick={() =>
                tab === 'tools' ? onToggleTool(activeTab) : onToggleReadLater(activeTab)
              }
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-xl text-xs font-semibold text-white transition shrink-0 ${
                tab === 'tools'
                  ? 'bg-sky-500 hover:bg-sky-400'
                  : 'bg-violet-500 hover:bg-violet-400'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              加入目前分頁
            </button>
          )}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-16 text-center text-xs opacity-55 space-y-1">
              <div>
                {tab === 'tools' ? '工具清單目前是空的' : '稍後瀏覽清單目前是空的'}
              </div>
              <div className="text-[11px] opacity-80">
                瀏覽任何網站時，點網址列右側的「扳手」或「時鐘」圖示就能一鍵加入！
              </div>
            </div>
          ) : (
            filtered.map((item) => (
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
                  <Globe className="w-4 h-4 opacity-55 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{item.title}</div>
                  <div className="text-[11px] opacity-50 truncate">{item.url}</div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 opacity-0 group-hover:opacity-60 transition shrink-0" />
                <button
                  onClick={async (e) => {
                    e.stopPropagation();
                    if (tab === 'tools') await window.yidai.lists.removeTool(item.id);
                    else await window.yidai.lists.removeReadLater(item.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/20 hover:text-rose-400 transition shrink-0"
                  title="從清單移除"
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
