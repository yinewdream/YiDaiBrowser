import React, { useEffect, useState } from 'react';
import {
  Camera,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Pin,
  Plus,
  Search,
  Shield,
  Sparkles,
  Upload,
  X,
  Link as LinkIcon,
  Eraser,
} from 'lucide-react';
import {
  ImageSearchEngine,
  SearchEngine,
  TopSiteEntry,
  WindowSnapshot,
} from '@shared/types';

interface HomePageProps {
  snapshot: WindowSnapshot;
  isLight: boolean;
  onNavigate: (input: string) => void;
  onOpenNinja: () => void;
  onQuickClearHistory: () => void;
  onChangeSearchEngine: (engine: SearchEngine) => void;
  onChangeImageSearchEngine: (engine: ImageSearchEngine) => void;
}

const SEARCH_ENGINES: Array<{ id: SearchEngine; label: string }> = [
  { id: 'google', label: 'Google' },
  { id: 'bing', label: 'Bing' },
  { id: 'duckduckgo', label: 'DuckDuckGo' },
  { id: 'yahoo', label: 'Yahoo 奇摩' },
];

const IMAGE_ENGINES: Array<{ id: ImageSearchEngine; label: string }> = [
  { id: 'google_lens', label: 'Google Lens' },
  { id: 'bing_visual', label: 'Bing 視覺搜尋' },
  { id: 'yandex', label: 'Yandex 圖片' },
];

export const HomePage: React.FC<HomePageProps> = ({
  snapshot,
  isLight,
  onNavigate,
  onOpenNinja,
  onQuickClearHistory,
  onChangeSearchEngine,
  onChangeImageSearchEngine,
}) => {
  const [query, setQuery] = useState('');
  const [topSites, setTopSites] = useState<TopSiteEntry[]>([]);
  const [showImagePanel, setShowImagePanel] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showAddShortcut, setShowAddShortcut] = useState(false);
  const [newShortcutTitle, setNewShortcutTitle] = useState('');
  const [newShortcutUrl, setNewShortcutUrl] = useState('');

  const logoSrc = isLight ? './assets/logo-light.png' : './assets/logo-dark.png';

  const refreshTopSites = () => {
    if (snapshot.isNinja) return;
    void window.yidai.history.getTopSites().then(setTopSites);
  };

  useEffect(() => {
    refreshTopSites();
  }, [snapshot.activeAccount.id, snapshot.isNinja, snapshot.tabs.length]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onNavigate(query.trim());
    setQuery('');
  };

  const handleImageUrlSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!imageUrlInput.trim()) return;
    void window.yidai.imageSearch.searchByUrl(
      imageUrlInput.trim(),
      snapshot.settings.imageSearchEngine
    );
    setImageUrlInput('');
    setShowImagePanel(false);
  };

  const handleDropImage = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingImage(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void window.yidai.imageSearch.searchByDataUrl(
          reader.result,
          snapshot.settings.imageSearchEngine
        );
        setShowImagePanel(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddShortcut = async (e: React.FormEvent) => {
    e.preventDefault();
    let url = newShortcutUrl.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    const updated = await window.yidai.history.pinTopSite({
      url,
      title: newShortcutTitle.trim() || url,
    });
    setTopSites(updated);
    setNewShortcutTitle('');
    setNewShortcutUrl('');
    setShowAddShortcut(false);
  };

  const bgClass = snapshot.isNinja
    ? 'bg-[#07050c] text-slate-100'
    : isLight
      ? 'bg-[#f4f6fc] text-slate-900'
      : 'bg-[#07090f] text-slate-100';

  const cardSurface = snapshot.isNinja
    ? 'bg-purple-950/35 border-purple-500/25 hover:border-purple-400/50 hover:bg-purple-900/35'
    : isLight
      ? 'bg-white/80 border-slate-200/90 hover:border-violet-400/60 hover:bg-white shadow-sm'
      : 'bg-slate-900/65 border-white/10 hover:border-sky-400/50 hover:bg-slate-800/80';

  return (
    <main
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingImage(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingImage(false);
      }}
      onDrop={handleDropImage}
      className={`relative flex-1 w-full overflow-y-auto flex flex-col items-center px-6 py-10 transition-colors ${bgClass}`}
    >
      {/* Ambient Background Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        {snapshot.isNinja ? (
          <>
            <div className="absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full bg-purple-700/20 blur-[130px] animate-pulse-slow" />
            <div className="absolute bottom-0 right-1/4 w-[440px] h-[440px] rounded-full bg-rose-600/15 blur-[130px]" />
          </>
        ) : isLight ? (
          <>
            <div className="absolute -top-24 left-1/4 w-[520px] h-[520px] rounded-full bg-violet-300/35 blur-[130px]" />
            <div className="absolute top-1/3 right-1/4 w-[420px] h-[420px] rounded-full bg-sky-200/40 blur-[120px]" />
          </>
        ) : (
          <>
            <div className="absolute -top-32 left-1/4 w-[540px] h-[540px] rounded-full bg-sky-500/14 blur-[135px] animate-pulse-slow" />
            <div className="absolute bottom-0 right-1/4 w-[460px] h-[460px] rounded-full bg-violet-600/15 blur-[135px]" />
          </>
        )}
      </div>

      {/* Drag-and-drop Image Search Overlay */}
      {isDraggingImage && (
        <div className="fixed inset-6 z-50 rounded-3xl border-2 border-dashed border-sky-400 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
          <ImageIcon className="w-14 h-14 text-sky-400 animate-bounce" />
          <div className="text-xl font-bold">放開滑鼠，立即以圖搜圖！</div>
          <div className="text-sm text-slate-300">將使用 {IMAGE_ENGINES.find((e) => e.id === snapshot.settings.imageSearchEngine)?.label} 進行視覺搜尋</div>
        </div>
      )}

      {/* Hero Section with Animated Theme-Aware Logo */}
      <div className="relative z-10 w-full max-w-[780px] flex flex-col items-center mt-2">
        <div className="relative mb-4 animate-float">
          <img
            src={logoSrc}
            alt="YiDai Browser 揖代虛界"
            className="w-24 h-24 md:w-28 md:h-28 object-contain drop-shadow-[0_12px_30px_rgba(56,189,248,0.28)]"
          />
          {snapshot.isNinja && (
            <span className="absolute -bottom-1 -right-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-purple-600 to-rose-500 text-white shadow-lg">
              <EyeOff className="w-3 h-3" />
              忍者模式
            </span>
          )}
        </div>

        <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight flex items-center gap-2.5">
          <span
            className={
              snapshot.isNinja
                ? 'bg-gradient-to-r from-purple-300 via-fuchsia-200 to-rose-300 bg-clip-text text-transparent'
                : isLight
                  ? 'bg-gradient-to-r from-slate-900 via-violet-800 to-slate-900 bg-clip-text text-transparent'
                  : 'bg-gradient-to-r from-white via-sky-200 to-violet-200 bg-clip-text text-transparent'
            }
          >
            YiDai Browser
          </span>
          <span className="text-xl md:text-2xl font-bold opacity-75">揖代虛界</span>
        </h1>
        <p className="text-xs opacity-60 mt-1.5 tracking-widest">
          小揖資訊服務 ・ 沉浸式極速無干擾瀏覽體驗
        </p>

        {/* Prismatic Search Box + Image Search Trigger */}
        <div className="w-full mt-7">
          <form
            onSubmit={handleSearchSubmit}
            className={`yidai-prism-border w-full h-[54px] rounded-2xl flex items-center px-4 gap-3 backdrop-blur-xl shadow-xl transition ${
              snapshot.isNinja
                ? 'bg-[#150d24]/90'
                : isLight
                  ? 'bg-white/95 shadow-violet-200/40'
                  : 'bg-[#0f172a]/85 shadow-black/40'
            }`}
          >
            <Search className="w-5 h-5 opacity-55 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                snapshot.isNinja
                  ? '在忍者模式中無痕搜尋或輸入網址...'
                  : '搜尋任何內容、輸入網址，或直接把圖片拖曳到這裡以圖搜圖...'
              }
              className="flex-1 bg-transparent outline-none text-[15px] placeholder:opacity-50"
              autoFocus
            />

            {/* Engine Selector */}
            <select
              value={snapshot.settings.searchEngine}
              onChange={(e) => onChangeSearchEngine(e.target.value as SearchEngine)}
              className={`text-xs px-2.5 py-1.5 rounded-xl border outline-none cursor-pointer transition ${
                isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-white/5 border-white/10 text-slate-200'
              }`}
              title="切換搜尋引擎"
            >
              {SEARCH_ENGINES.map((eng) => (
                <option key={eng.id} value={eng.id} className="text-slate-900">
                  {eng.label}
                </option>
              ))}
            </select>

            {/* Image Search Button */}
            <button
              type="button"
              onClick={() => setShowImagePanel((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                showImagePanel
                  ? 'bg-sky-500 text-white shadow-md shadow-sky-500/30'
                  : isLight
                    ? 'bg-violet-100 text-violet-700 hover:bg-violet-200'
                    : 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border border-sky-400/25'
              }`}
              title="以圖搜圖（支援本機圖片、拖放或貼上圖片網址）"
            >
              <Camera className="w-4 h-4" />
              <span className="hidden sm:inline">圖片搜尋</span>
            </button>
          </form>

          {/* Expandable Image Search Drawer */}
          {showImagePanel && (
            <div
              className={`mt-3 p-4 rounded-2xl border backdrop-blur-xl shadow-xl transition-all ${
                snapshot.isNinja
                  ? 'bg-[#170e29]/95 border-purple-500/35'
                  : isLight
                    ? 'bg-white/95 border-violet-200'
                    : 'bg-[#0f172a]/95 border-sky-500/30'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <ImageIcon className="w-4 h-4 text-sky-400" />
                  <span>以圖搜圖（視覺搜尋）</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xs">
                    {IMAGE_ENGINES.map((eng) => (
                      <button
                        key={eng.id}
                        type="button"
                        onClick={() => onChangeImageSearchEngine(eng.id)}
                        className={`px-2.5 py-1 rounded-lg transition ${
                          snapshot.settings.imageSearchEngine === eng.id
                            ? 'bg-sky-500 text-white font-semibold'
                            : 'opacity-65 hover:opacity-100 hover:bg-white/10'
                        }`}
                      >
                        {eng.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => setShowImagePanel(false)}
                    className="p-1 rounded-lg opacity-60 hover:opacity-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Pick / Drop Local Image */}
                <button
                  type="button"
                  onClick={() =>
                    void window.yidai.imageSearch.pickFileAndSearch(
                      snapshot.settings.imageSearchEngine
                    )
                  }
                  className={`flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed transition cursor-pointer ${
                    isLight
                      ? 'border-violet-300 bg-violet-50/50 hover:bg-violet-50 text-violet-700'
                      : 'border-sky-400/40 bg-sky-500/5 hover:bg-sky-500/15 text-sky-200'
                  }`}
                >
                  <Upload className="w-6 h-6" />
                  <span className="text-xs font-semibold">選擇電腦圖片，或直接拖放圖片到此畫面</span>
                  <span className="text-[11px] opacity-65">支援 PNG / JPG / WebP / GIF</span>
                </button>

                {/* Paste Image URL */}
                <form onSubmit={handleImageUrlSearch} className="flex flex-col justify-between gap-2">
                  <div className="text-xs opacity-70 flex items-center gap-1.5">
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>或貼上圖片網址直接搜尋</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="https://example.com/photo.jpg"
                      className={`flex-1 h-9 px-3 rounded-xl border text-xs outline-none ${
                        isLight
                          ? 'bg-slate-100 border-slate-200'
                          : 'bg-white/5 border-white/10'
                      }`}
                    />
                    <button
                      type="submit"
                      className="h-9 px-4 rounded-xl bg-gradient-to-r from-sky-500 to-violet-500 text-white text-xs font-semibold hover:opacity-90 transition shrink-0"
                    >
                      搜尋圖片
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Status Quick Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 mt-4 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border ${
              snapshot.settings.adBlockEnabled
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                : 'bg-slate-500/10 border-slate-500/20 opacity-65'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            廣告過濾{snapshot.settings.adBlockEnabled ? `已啟動（已攔截 ${snapshot.totalBlockedAds}）` : '已關閉'}
          </span>

          {!snapshot.isNinja && (
            <>
              <button
                onClick={onOpenNinja}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition ${
                  isLight
                    ? 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'
                    : 'bg-purple-500/10 border-purple-500/25 text-purple-300 hover:bg-purple-500/20'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" />
                開啟忍者模式 (Ctrl+Shift+N)
              </button>
              <button
                onClick={onQuickClearHistory}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition ${
                  isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-300 hover:bg-rose-500/20'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                一鍵刪除瀏覽紀錄
              </button>
            </>
          )}
        </div>

        {/* Ninja Mode Briefing OR Auto-Ranked Frequent Websites (Excluding Ninja Mode) */}
        {snapshot.isNinja ? (
          <div className="w-full mt-10 p-6 rounded-3xl border border-purple-500/30 bg-purple-950/30 backdrop-blur-xl">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-purple-600 to-rose-500 flex items-center justify-center text-white shadow-lg">
                <EyeOff className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-purple-100">已進入「忍者模式」</h2>
                <p className="text-xs text-purple-300/80">
                  隱身於獨立記憶體空間，關閉視窗後所有痕跡自動銷毀
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-purple-400/20">
                <div className="font-bold text-purple-200 mb-1">零紀錄留存</div>
                <p className="opacity-70 leading-relaxed">
                  絕不寫入瀏覽歷史，也絕不會出現在一般模式的首頁常用網頁清單中。
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-purple-400/20">
                <div className="font-bold text-purple-200 mb-1">獨立 Cookie 與快取</div>
                <p className="opacity-70 leading-relaxed">
                  與你平常登入的帳號完全隔離，關閉此視窗立即清除所有快取與網站資料。
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-purple-400/20">
                <div className="font-bold text-purple-200 mb-1">廣告過濾同步守護</div>
                <p className="opacity-70 leading-relaxed">
                  同樣享有內建廣告與追蹤器攔截，以及滑鼠移到頂部才浮現的潔淨介面。
                </p>
              </div>
            </div>
          </div>
        ) : (
          <section className="w-full mt-10">
            <div className="flex items-center justify-between mb-3.5 px-1">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400" />
                <h2 className="text-sm font-bold">常用網頁</h2>
                <span className="text-[11px] opacity-55">（自動統計，不含忍者模式紀錄）</span>
              </div>
              <button
                onClick={() => setShowAddShortcut((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-medium transition ${
                  isLight
                    ? 'bg-slate-200/70 hover:bg-slate-200 text-slate-700'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-300'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                新增捷徑
              </button>
            </div>

            {showAddShortcut && (
              <form
                onSubmit={handleAddShortcut}
                className={`mb-4 p-3 rounded-2xl border flex flex-wrap items-center gap-2 ${cardSurface}`}
              >
                <input
                  type="text"
                  value={newShortcutTitle}
                  onChange={(e) => setNewShortcutTitle(e.target.value)}
                  placeholder="網站名稱（選填）"
                  className={`h-8 px-3 rounded-xl border text-xs outline-none flex-1 min-w-[140px] ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
                  }`}
                />
                <input
                  type="text"
                  value={newShortcutUrl}
                  onChange={(e) => setNewShortcutUrl(e.target.value)}
                  placeholder="網址，例如 youtube.com"
                  required
                  className={`h-8 px-3 rounded-xl border text-xs outline-none flex-[2] min-w-[200px] ${
                    isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
                  }`}
                />
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-xl bg-sky-500 text-white text-xs font-semibold hover:bg-sky-400 transition"
                >
                  加入
                </button>
              </form>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {topSites.map((site) => (
                <div
                  key={site.origin}
                  onClick={() => onNavigate(site.url)}
                  className={`group relative flex flex-col items-center justify-center gap-2.5 p-4 rounded-2xl border backdrop-blur-md cursor-pointer transition-all hover:-translate-y-0.5 ${cardSurface}`}
                >
                  {/* Pin & Remove actions on hover */}
                  <div
                    className="absolute top-1.5 right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={async () => {
                        const updated = await window.yidai.history.pinTopSite({
                          url: site.url,
                          title: site.title,
                          favicon: site.favicon,
                        });
                        setTopSites(updated);
                      }}
                      className={`p-1 rounded-md hover:bg-white/15 ${
                        site.pinned ? 'text-sky-400' : 'opacity-65'
                      }`}
                      title={site.pinned ? '取消釘選' : '釘選在最前面'}
                    >
                      <Pin className="w-3 h-3" />
                    </button>
                    <button
                      onClick={async () => {
                        const updated = await window.yidai.history.hideTopSite(site.origin);
                        setTopSites(updated);
                      }}
                      className="p-1 rounded-md opacity-65 hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-400"
                      title="從首頁移除"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center overflow-hidden ${
                      isLight ? 'bg-slate-100' : 'bg-white/[0.07]'
                    }`}
                  >
                    {site.favicon ? (
                      <img
                        src={site.favicon}
                        alt={site.title}
                        className="w-6 h-6 object-contain"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <Globe className="w-5 h-5 opacity-60" />
                    )}
                  </div>

                  <div className="w-full text-center">
                    <div className="text-xs font-semibold truncate">{site.title}</div>
                    <div className="text-[10px] opacity-50 truncate mt-0.5">
                      {site.visitCount > 0 ? `造訪 ${site.visitCount} 次` : site.hostname}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Footer Tips */}
        <div className="mt-10 pb-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] opacity-45">
          <span>滑鼠移至頂部或按 Ctrl+L 叫出網址列</span>
          <span>•</span>
          <span>Ctrl+Shift+N 忍者模式</span>
          <span>•</span>
          <span>Ctrl+J 常駐下載拖拉列</span>
          <span>•</span>
          <span>© 2026 小揖資訊服務</span>
        </div>
      </div>
    </main>
  );
};
