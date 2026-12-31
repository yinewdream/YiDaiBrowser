import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Camera,
  ChevronDown,
  Eraser,
  ExternalLink,
  EyeOff,
  Globe,
  Image as ImageIcon,
  Layers,
  Link as LinkIcon,
  Music,
  Pause,
  Pin,
  Play,
  Plus,
  Search,
  Shield,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AudioVisualizerStyle,
  ImageSearchEngine,
  ManualShortcut,
  ModalKind,
  SearchEngine,
  SystemMediaState,
  TopSiteEntry,
  WindowSnapshot,
} from '@shared/types';
import { AudioVisualizerBg, VisualizerAudioSource } from './AudioVisualizerBg';
import { NewYearCountdown } from './NewYearCountdown';
import { WorkspaceIcon } from './WorkspaceIcons';

interface HomePageProps {
  snapshot: WindowSnapshot;
  isLight: boolean;
  onNavigate: (input: string) => void;
  onOpenNinja: () => void;
  onQuickClearHistory: () => void;
  onChangeSearchEngine: (engine: SearchEngine) => void;
  onChangeImageSearchEngine: (engine: ImageSearchEngine) => void;
  onOpenModal: (modal: ModalKind) => void;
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

function parseMusicEmbedUrl(rawUrl: string, type: 'youtube' | 'spotify'): string | null {
  const input = rawUrl.trim();
  if (!input) return null;
  try {
    const u = new URL(input);
    if (type === 'youtube') {
      const listId = u.searchParams.get('list');
      const videoId =
        u.hostname.includes('youtu.be')
          ? u.pathname.replace('/', '')
          : u.searchParams.get('v') ||
            (u.pathname.startsWith('/embed/') ? u.pathname.replace('/embed/', '') : '');
      if (listId && videoId) {
        return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?list=${encodeURIComponent(listId)}`;
      }
      if (listId) {
        return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}`;
      }
      if (videoId) {
        return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
      }
    } else if (type === 'spotify') {
      // e.g. https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M -> https://open.spotify.com/embed/playlist/...
      const match = u.pathname.match(/\/(track|playlist|album|episode|show)\/([a-zA-Z0-9]+)/);
      if (match) {
        return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export const HomePage: React.FC<HomePageProps> = ({
  snapshot,
  isLight,
  onNavigate,
  onOpenNinja,
  onQuickClearHistory,
  onChangeSearchEngine,
  onChangeImageSearchEngine,
  onOpenModal,
}) => {
  const [query, setQuery] = useState('');
  const [topSites, setTopSites] = useState<TopSiteEntry[]>([]);
  const [showImagePanel, setShowImagePanel] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);

  // Local Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [musicMinimized, setMusicMinimized] = useState(false);

  const logoSrc = isLight ? './assets/logo-light.png' : './assets/logo-dark.png';
  const isDiscordLoggedIn = snapshot.activeAccount.provider === 'discord';
  const homeCfg = snapshot.homeCustomization;

  const activeWorkspace = useMemo(
    () =>
      snapshot.workspaces.find((w) => w.id === snapshot.activeWorkspaceId) ||
      snapshot.workspaces[0],
    [snapshot.workspaces, snapshot.activeWorkspaceId]
  );

  const localTracks = homeCfg.localTracks || [];
  const currentTrack = localTracks[trackIndex] || localTracks[0];

  const embedUrl = useMemo(() => {
    if (homeCfg.musicSourceType === 'youtube' || homeCfg.musicSourceType === 'spotify') {
      return parseMusicEmbedUrl(homeCfg.musicEmbedUrl, homeCfg.musicSourceType);
    }
    return null;
  }, [homeCfg.musicSourceType, homeCfg.musicEmbedUrl]);

  useEffect(() => {
    if (trackIndex >= localTracks.length && localTracks.length > 0) {
      setTrackIndex(0);
    }
  }, [localTracks.length, trackIndex]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = homeCfg.musicVolume ?? 0.65;
    }
  }, [homeCfg.musicVolume]);

  useEffect(() => {
    if (snapshot.isNinja) return;
    void window.yidai.history.getTopSites().then(setTopSites);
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
    if (!file || !file.type.startsWith('image/')) return;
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

  const togglePlayLocal = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      void audio.play();
      setIsPlaying(true);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const cycleTrack = (delta: number) => {
    if (localTracks.length === 0) return;
    const next = (trackIndex + delta + localTracks.length) % localTracks.length;
    setTrackIndex(next);
    setTimeout(() => {
      if (audioRef.current && isPlaying) {
        void audioRef.current.play();
      }
    }, 60);
  };

  const showCustomBg =
    !snapshot.isNinja &&
    isDiscordLoggedIn &&
    homeCfg.customBackgroundEnabled &&
    Boolean(homeCfg.backgroundImageUrl);

  const showHomeMusic =
    !snapshot.isNinja && isDiscordLoggedIn && homeCfg.homeMusicEnabled;

  const showDiscordRpcWidget =
    !snapshot.isNinja && isDiscordLoggedIn && homeCfg.discordRpcWidgetEnabled;

  const [embedVisualizerOn, setEmbedVisualizerOn] = useState(true);
  const [vizSourceMode, setVizSourceMode] = useState<VisualizerAudioSource>('loopback');
  const [systemMedia, setSystemMedia] = useState<SystemMediaState>({
    available: false,
    title: '',
    artist: '',
    album: '',
    appName: '',
    isPlaying: false,
    updatedAt: 0,
  });

  const visualizerStyle: AudioVisualizerStyle = homeCfg.musicVisualizerStyle || 'prism';
  const VISUALIZER_ORDER: AudioVisualizerStyle[] = ['prism', 'radial', 'aurora', 'off'];
  const VISUALIZER_LABELS: Record<AudioVisualizerStyle, string> = {
    prism: '霓虹頻譜',
    radial: '虛界光環',
    aurora: '極光音律',
    off: '關閉視覺化',
  };

  const cycleVisualizerStyle = () => {
    const idx = VISUALIZER_ORDER.indexOf(visualizerStyle);
    const next = VISUALIZER_ORDER[(idx + 1) % VISUALIZER_ORDER.length];
    void window.yidai.home.updateCustomization({ musicVisualizerStyle: next });
  };

  const isLocalMusicMode = homeCfg.musicSourceType === 'local';
  const isSpotifySyncMode = homeCfg.musicSourceType === 'spotify';

  // Poll OS Now Playing (Windows SMTC / macOS Spotify / Linux MPRIS) while Home Music is active
  useEffect(() => {
    if (!showHomeMusic || isLocalMusicMode) return;
    let alive = true;
    const poll = async () => {
      try {
        const next = await window.yidai.media.getState();
        if (alive && next) setSystemMedia(next);
      } catch {
        // ignore
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 1600);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [showHomeMusic, isLocalMusicMode]);

  const handleSystemMediaControl = async (action: 'toggle' | 'next' | 'prev') => {
    try {
      const next = await window.yidai.media.control(action);
      if (next) setSystemMedia(next);
    } catch {
      // ignore
    }
  };

  // For Spotify/System & YouTube, keep loopback analyser armed whenever visualizer is enabled:
  // real WASAPI loopback automatically goes silent when music pauses and jumps immediately on real beats!
  const isVisualizerActive =
    showHomeMusic &&
    visualizerStyle !== 'off' &&
    (isLocalMusicMode
      ? isPlaying && Boolean(currentTrack)
      : isSpotifySyncMode
        ? embedVisualizerOn && (vizSourceMode === 'loopback' || systemMedia.isPlaying)
        : Boolean(embedUrl) && embedVisualizerOn);

  const bgClass = snapshot.isNinja
    ? 'bg-[#07050c] text-slate-100'
    : showCustomBg
      ? 'bg-[#07090f] text-slate-100'
      : isLight
        ? 'bg-[#f4f6fc] text-slate-900'
        : 'bg-[#07090f] text-slate-100';

  const effectiveLight = isLight && !showCustomBg;

  const cardSurface = snapshot.isNinja
    ? 'bg-purple-950/35 border-purple-500/25 hover:border-purple-400/50 hover:bg-purple-900/35'
    : effectiveLight
      ? 'bg-white/80 border-slate-200/90 hover:border-violet-400/60 hover:bg-white shadow-sm'
      : 'bg-slate-900/65 border-white/15 hover:border-sky-400/50 hover:bg-slate-800/80 backdrop-blur-xl';

  const renderWing = (shortcuts: ManualShortcut[], side: 'left' | 'right') => {
    // Strictly blank when empty as requested ("無捷徑就空白")
    if (!shortcuts || shortcuts.length === 0) {
      return <div className="hidden lg:block w-[164px] shrink-0" />;
    }

    return (
      <aside className="hidden lg:flex flex-col gap-2.5 w-[164px] shrink-0 pt-6">
        {shortcuts.map((sc) => (
          <div
            key={sc.id}
            onClick={() => onNavigate(sc.url)}
            className={`group relative flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border cursor-pointer transition-all hover:-translate-y-0.5 ${cardSurface}`}
            title={`${sc.title}\n${sc.url}`}
          >
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${
                effectiveLight ? 'bg-slate-100' : 'bg-white/10'
              }`}
            >
              {sc.favicon ? (
                <img
                  src={sc.favicon}
                  alt={sc.title}
                  className="w-5 h-5 object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              ) : (
                <Globe className="w-4 h-4 opacity-60" />
              )}
            </div>
            <span className="text-xs font-semibold truncate flex-1">{sc.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (!activeWorkspace) return;
                void window.yidai.workspaces.removeShortcut({
                  workspaceId: activeWorkspace.id,
                  side,
                  shortcutId: sc.id,
                });
              }}
              className="opacity-0 group-hover:opacity-100 p-1 rounded-md hover:bg-rose-500/20 hover:text-rose-400 transition shrink-0"
              title="移除此捷徑"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </aside>
    );
  };

  return (
    <main
      onClick={() => {
        if (showWorkspaceMenu) setShowWorkspaceMenu(false);
      }}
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
      className={`relative flex-1 w-full overflow-y-auto flex flex-col px-6 py-5 transition-colors ${bgClass}`}
    >
      {/* Discord-Unlocked Custom Image Background OR Default Ambient Glows */}
      {showCustomBg ? (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          <img
            src={homeCfg.backgroundImageUrl}
            alt="自訂首頁背景"
            className="w-full h-full object-cover scale-105"
            style={{ filter: `blur(${homeCfg.backgroundBlur}px)` }}
          />
          <div
            className="absolute inset-0 bg-black"
            style={{ opacity: Math.min(0.85, Math.max(0.05, homeCfg.backgroundDim / 100)) }}
          />
        </div>
      ) : (
        <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
          {snapshot.isNinja ? (
            <>
              <div className="absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full bg-purple-700/20 blur-[130px] animate-pulse-slow" />
              <div className="absolute bottom-0 right-1/4 w-[440px] h-[440px] rounded-full bg-rose-600/15 blur-[130px]" />
            </>
          ) : effectiveLight ? (
            <>
              <div
                className="absolute -top-24 left-1/4 w-[520px] h-[520px] rounded-full blur-[130px] opacity-30"
                style={{ backgroundColor: activeWorkspace?.color || '#8b5cf6' }}
              />
              <div className="absolute top-1/3 right-1/4 w-[420px] h-[420px] rounded-full bg-sky-200/40 blur-[120px]" />
            </>
          ) : (
            <>
              <div
                className="absolute -top-32 left-1/4 w-[540px] h-[540px] rounded-full blur-[140px] opacity-20 animate-pulse-slow"
                style={{ backgroundColor: activeWorkspace?.color || '#38bdf8' }}
              />
              <div className="absolute bottom-0 right-1/4 w-[460px] h-[460px] rounded-full bg-violet-600/15 blur-[135px]" />
            </>
          )}
        </div>
      )}

      {/* 60fps Audio-Reactive Background Visualizer (real Web Audio FFT for MP3 + real WASAPI Loopback FFT for Spotify/YouTube!) */}
      {showHomeMusic && (
        <AudioVisualizerBg
          audioRef={audioRef}
          isActive={isVisualizerActive}
          captureMode={isLocalMusicMode ? 'local' : 'loopback'}
          styleMode={visualizerStyle}
          isLight={effectiveLight}
          accentColor={activeWorkspace?.color || '#38bdf8'}
          onSourceModeChange={setVizSourceMode}
        />
      )}

      {/* Top Home Bar: Left Workspace Profile Switcher & Right Home Settings + Optional Discord Widget */}
      {!snapshot.isNinja && (
        <div className="relative z-20 w-full max-w-[1220px] mx-auto flex items-center justify-between mb-2">
          {/* Left: Workspace Profile Selector Dropdown */}
          <div className="relative" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setShowWorkspaceMenu((v) => !v)}
              className={`inline-flex items-center gap-2 px-3.5 h-9 rounded-2xl border text-xs font-bold backdrop-blur-xl transition ${cardSurface}`}
            >
              <WorkspaceIcon
                name={activeWorkspace?.icon || 'sparkles'}
                className="w-4 h-4"
                color={activeWorkspace?.color}
              />
              <span>{activeWorkspace?.name || '預設'}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>

            {showWorkspaceMenu && (
              <div
                className={`absolute left-0 mt-2 w-[230px] p-2 rounded-2xl border shadow-2xl backdrop-blur-2xl z-40 ${
                  effectiveLight
                    ? 'bg-white/95 border-slate-200 text-slate-900'
                    : 'bg-[#0e1526]/95 border-white/15 text-slate-100'
                }`}
              >
                <div className="px-2.5 py-1.5 text-[11px] font-bold opacity-55">切換主頁設定檔</div>
                <div className="space-y-1">
                  {snapshot.workspaces.map((ws) => {
                    const isActive = ws.id === snapshot.activeWorkspaceId;
                    const count = ws.leftShortcuts.length + ws.rightShortcuts.length;
                    return (
                      <button
                        key={ws.id}
                        onClick={() => {
                          void window.yidai.workspaces.select(ws.id);
                          setShowWorkspaceMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition ${
                          isActive
                            ? 'bg-sky-500/20 text-sky-400'
                            : effectiveLight
                              ? 'hover:bg-slate-100'
                              : 'hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <WorkspaceIcon name={ws.icon} className="w-4 h-4" color={ws.color} />
                          <span>{ws.name}</span>
                        </span>
                        <span className="text-[10px] opacity-55">
                          {count > 0 ? `${count} 捷徑` : '空白'}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 pt-2 border-t border-current/10">
                  <button
                    onClick={() => {
                      setShowWorkspaceMenu(false);
                      onOpenModal('home-settings');
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 text-xs font-semibold transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    新增 / 自訂設定檔
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Right: Quick Lists + Optional Discord RPC Widget Button + Top-Right Home Settings Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => onOpenModal('lists')}
              className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-2xl border text-xs font-semibold backdrop-blur-xl transition ${cardSurface}`}
              title="查看工具清單與稍後瀏覽清單"
            >
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">清單</span>
              <span className="text-[11px] opacity-65">
                {snapshot.toolsList.length + snapshot.readLaterList.length}
              </span>
            </button>

            {showDiscordRpcWidget && (
              <button
                onClick={() => onOpenModal('discord-rpc')}
                className="inline-flex items-center gap-2 px-3.5 h-9 rounded-2xl bg-[#5865F2]/90 hover:bg-[#5865F2] text-white text-xs font-bold shadow-lg shadow-indigo-500/25 transition"
                title="開啟 Discord 小工具與 RPC 設定器"
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      snapshot.discordRpcStatus.active
                        ? 'bg-emerald-300 animate-ping'
                        : 'bg-white/60'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      snapshot.discordRpcStatus.active ? 'bg-emerald-400' : 'bg-white/70'
                    }`}
                  />
                </span>
                <span>DC 小工具 / RPC</span>
              </button>
            )}

            <button
              onClick={() => onOpenModal('home-settings')}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-2xl border text-xs font-bold backdrop-blur-xl transition ${cardSurface}`}
              title="主頁設定（左右捷徑、設定檔、背景圖片、音樂、DC 小工具開關）"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
              <span>主頁設定</span>
            </button>
          </div>
        </div>
      )}

      {/* Drag-and-drop Image Search Overlay */}
      {isDraggingImage && (
        <div className="fixed inset-6 z-50 rounded-3xl border-2 border-dashed border-sky-400 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-3 text-white pointer-events-none">
          <ImageIcon className="w-14 h-14 text-sky-400 animate-bounce" />
          <div className="text-xl font-bold">放開滑鼠，立即以圖搜圖！</div>
          <div className="text-sm text-slate-300">
            將使用 {IMAGE_ENGINES.find((e) => e.id === snapshot.settings.imageSearchEngine)?.label} 進行視覺搜尋
          </div>
        </div>
      )}

      {/* Symmetrical 3-Column Body: Left Wing | Center Core | Right Wing */}
      <div className="relative z-10 w-full max-w-[1220px] mx-auto flex-1 flex items-start justify-center gap-6 pt-2">
        {/* Left Manual Shortcuts Wing (blank when empty) */}
        {!snapshot.isNinja && renderWing(activeWorkspace?.leftShortcuts || [], 'left')}

        {/* Center Hero Core */}
        <div className="flex-1 max-w-[740px] flex flex-col items-center">
          <div className="relative mb-3 animate-float">
            <img
              src={showCustomBg ? './assets/logo-dark.png' : logoSrc}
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
                  : effectiveLight
                    ? 'bg-gradient-to-r from-slate-900 via-violet-800 to-slate-900 bg-clip-text text-transparent'
                    : 'bg-gradient-to-r from-white via-sky-200 to-violet-200 bg-clip-text text-transparent'
              }
            >
              YiDai Browser
            </span>
            <span className="text-xl md:text-2xl font-bold opacity-80">揖代虛界</span>
          </h1>
          <p className="text-xs opacity-65 mt-1 tracking-widest">
            小揖資訊服務 ・ {snapshot.isNinja ? '忍者無痕空間' : `${activeWorkspace?.name || '預設'}設定檔`}
          </p>

          {/* Prismatic Search Box + Image Search */}
          <div className="w-full mt-6">
            <form
              onSubmit={handleSearchSubmit}
              className={`yidai-prism-border w-full h-[54px] rounded-2xl flex items-center px-4 gap-3 backdrop-blur-xl shadow-xl transition ${
                snapshot.isNinja
                  ? 'bg-[#150d24]/90'
                  : effectiveLight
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
                    : '搜尋任何內容、輸入網址，或拖曳圖片到此以圖搜圖...'
                }
                className="flex-1 bg-transparent outline-none text-[15px] placeholder:opacity-55"
                autoFocus
              />

              <select
                value={snapshot.settings.searchEngine}
                onChange={(e) => onChangeSearchEngine(e.target.value as SearchEngine)}
                className={`text-xs px-2.5 py-1.5 rounded-xl border outline-none cursor-pointer transition ${
                  effectiveLight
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

              <button
                type="button"
                onClick={() => setShowImagePanel((v) => !v)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  showImagePanel
                    ? 'bg-sky-500 text-white shadow-md shadow-sky-500/30'
                    : effectiveLight
                      ? 'bg-violet-100 text-violet-700 hover:bg-violet-200'
                      : 'bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 border border-sky-400/25'
                }`}
                title="以圖搜圖"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">圖片搜尋</span>
              </button>
            </form>

            {showImagePanel && (
              <div
                className={`mt-3 p-4 rounded-2xl border backdrop-blur-xl shadow-xl transition-all ${
                  snapshot.isNinja
                    ? 'bg-[#170e29]/95 border-purple-500/35'
                    : effectiveLight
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
                  <button
                    type="button"
                    onClick={() =>
                      void window.yidai.imageSearch.pickFileAndSearch(
                        snapshot.settings.imageSearchEngine
                      )
                    }
                    className={`flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-dashed transition cursor-pointer ${
                      effectiveLight
                        ? 'border-violet-300 bg-violet-50/50 hover:bg-violet-50 text-violet-700'
                        : 'border-sky-400/40 bg-sky-500/5 hover:bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    <Upload className="w-6 h-6" />
                    <span className="text-xs font-semibold">選擇電腦圖片，或直接拖放圖片到此畫面</span>
                    <span className="text-[11px] opacity-65">支援 PNG / JPG / WebP / GIF</span>
                  </button>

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
                          effectiveLight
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
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border backdrop-blur-md ${
                snapshot.settings.adBlockEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  : 'bg-slate-500/15 border-slate-500/20 opacity-70'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              廣告過濾{snapshot.settings.adBlockEnabled ? `已啟動（已攔截 ${snapshot.totalBlockedAds}）` : '已關閉'}
            </span>

            {!snapshot.isNinja && (
              <>
                <button
                  onClick={onOpenNinja}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border backdrop-blur-md transition ${
                    effectiveLight
                      ? 'bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100'
                      : 'bg-purple-500/15 border-purple-500/30 text-purple-200 hover:bg-purple-500/25'
                  }`}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  忍者模式 (Ctrl+Shift+N)
                </button>
                <button
                  onClick={onQuickClearHistory}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border backdrop-blur-md transition ${
                    effectiveLight
                      ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-200 hover:bg-rose-500/25'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  一鍵刪除瀏覽紀錄
                </button>
              </>
            )}
          </div>

          {/* New Year Countdown & 60fps Fireworks */}
          {snapshot.settings.showNewYearCountdown !== false && (
            <NewYearCountdown
              isLight={effectiveLight}
              isNinja={snapshot.isNinja}
              timeZoneLabel={snapshot.system?.detectedTimeZone}
            />
          )}

          {/* Ninja Briefing OR Auto-Ranked Frequent Sites */}
          {snapshot.isNinja ? (
            <div className="w-full mt-9 p-6 rounded-3xl border border-purple-500/30 bg-purple-950/30 backdrop-blur-xl">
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
            <section className="w-full mt-9">
              <div className="flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-400" />
                  <h2 className="text-sm font-bold">常用網頁</h2>
                  <span className="text-[11px] opacity-60">（自動統計，不含忍者模式紀錄）</span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {topSites.map((site) => (
                  <div
                    key={site.origin}
                    onClick={() => onNavigate(site.url)}
                    className={`group relative flex flex-col items-center justify-center gap-2 p-3.5 rounded-2xl border backdrop-blur-md cursor-pointer transition-all hover:-translate-y-0.5 ${cardSurface}`}
                  >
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
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center overflow-hidden ${
                        effectiveLight ? 'bg-slate-100' : 'bg-white/[0.08]'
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
                      <div className="text-[10px] opacity-55 truncate mt-0.5">
                        {site.visitCount > 0 ? `造訪 ${site.visitCount} 次` : site.hostname}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Footer Tips */}
          <div className="mt-8 pb-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] opacity-55">
            <span>拖曳上方空白處可移動視窗</span>
            <span>•</span>
            <span>Ctrl+L 叫出網址列</span>
            <span>•</span>
            <span>Ctrl+Shift+N 忍者模式</span>
            <span>•</span>
            <span>© 2026 小揖資訊服務</span>
          </div>
        </div>

        {/* Right Manual Shortcuts Wing (symmetrical mirror; blank when empty) */}
        {!snapshot.isNinja && renderWing(activeWorkspace?.rightShortcuts || [], 'right')}
      </div>

      {/* Discord-Unlocked Floating Home Music Player (ONLY shown when toggled ON in Home Settings!) */}
      {showHomeMusic && (
        <div
          className={`fixed bottom-16 right-5 z-30 rounded-2xl border backdrop-blur-2xl shadow-2xl overflow-hidden transition-all ${
            musicMinimized ? 'w-[285px]' : 'w-[356px]'
          } ${
            effectiveLight
              ? 'bg-white/92 border-slate-200 text-slate-900'
              : 'bg-[#0e1526]/92 border-white/15 text-slate-100'
          }`}
        >
          {/* Keep local <audio> mounted even when widget is minimized so music & visualizer never stop! */}
          {homeCfg.musicSourceType === 'local' && currentTrack && (
            <audio
              ref={audioRef}
              src={currentTrack.mediaUrl}
              crossOrigin="anonymous"
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={(e) => setAudioProgress(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
              onEnded={() => cycleTrack(1)}
            />
          )}

          <div className="flex items-center justify-between px-3 py-2 border-b border-current/10 gap-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold truncate min-w-0">
              <Music
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSpotifySyncMode
                    ? systemMedia.isPlaying
                      ? 'text-[#1DB954] animate-pulse'
                      : 'text-[#1DB954]/80'
                    : isVisualizerActive
                      ? 'text-sky-400 animate-pulse'
                      : 'text-sky-400/70'
                }`}
              />
              <span className="truncate">
                {homeCfg.musicSourceType === 'local'
                  ? currentTrack?.name || '本機音樂播放器'
                  : isSpotifySyncMode
                    ? systemMedia.available
                      ? systemMedia.appName || 'Spotify'
                      : 'Spotify 音樂控制'
                    : 'YouTube 播放清單'}
              </span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              {/* 1-Click Live Audio Visualizer Style Switcher */}
              <button
                onClick={cycleVisualizerStyle}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg text-[10px] font-semibold transition ${
                  visualizerStyle !== 'off'
                    ? 'bg-sky-500/15 text-sky-400 hover:bg-sky-500/25'
                    : 'opacity-55 hover:opacity-100 hover:bg-white/10'
                }`}
                title={`背景音訊視覺化：${VISUALIZER_LABELS[visualizerStyle]}（點擊切換風格）`}
              >
                <AudioWaveform className="w-3 h-3" />
                <span>{VISUALIZER_LABELS[visualizerStyle]}</span>
              </button>
              {!isLocalMusicMode && visualizerStyle !== 'off' && (
                <button
                  onClick={() => setEmbedVisualizerOn((v) => !v)}
                  className={`px-1.5 py-0.5 rounded-lg text-[10px] font-semibold transition ${
                    embedVisualizerOn
                      ? 'bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                      : 'opacity-55 hover:opacity-100 hover:bg-white/10'
                  }`}
                  title={
                    vizSourceMode === 'loopback'
                      ? '正透過系統音訊迴路追蹤真實節拍（點擊暫停／開啟）'
                      : '切換背景視覺化開關'
                  }
                >
                  {embedVisualizerOn
                    ? vizSourceMode === 'loopback'
                      ? '真實節拍'
                      : '律動中'
                    : '靜止'}
                </button>
              )}
              <button
                onClick={() => onOpenModal('home-settings')}
                className="p-1 rounded-lg opacity-65 hover:opacity-100 hover:bg-white/10"
                title="管理音樂來源與風格"
              >
                <SlidersHorizontal className="w-3 h-3" />
              </button>
              <button
                onClick={() => setMusicMinimized((v) => !v)}
                className="p-1 rounded-lg opacity-65 hover:opacity-100 hover:bg-white/10"
                title={musicMinimized ? '展開播放器' : '收合播放器'}
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${musicMinimized ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Minimized Mini-Bar: still lets you see song & hit Prev / Play-Pause / Next! */}
          {musicMinimized && isSpotifySyncMode && systemMedia.available && (
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold truncate">{systemMedia.title}</div>
                {systemMedia.artist && (
                  <div className="text-[10px] opacity-60 truncate">{systemMedia.artist}</div>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  onClick={() => void handleSystemMediaControl('prev')}
                  className="p-1.5 rounded-lg hover:bg-white/10"
                  title="上一首"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => void handleSystemMediaControl('toggle')}
                  className="p-1.5 rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-black transition"
                  title={systemMedia.isPlaying ? '暫停' : '播放'}
                >
                  {systemMedia.isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
                  )}
                </button>
                <button
                  onClick={() => void handleSystemMediaControl('next')}
                  className="p-1.5 rounded-lg hover:bg-white/10"
                  title="下一首"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {!musicMinimized && (
            <div className="p-3">
              {homeCfg.musicSourceType === 'local' ? (
                localTracks.length === 0 ? (
                  <div className="text-center py-3 space-y-2">
                    <p className="text-xs opacity-65">尚未匯入本機 MP3 音樂</p>
                    <button
                      onClick={() => void window.yidai.home.pickLocalAudioFiles()}
                      className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-semibold hover:bg-sky-400 transition"
                    >
                      匯入 MP3 檔案
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, audioDuration)}
                      value={audioProgress}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAudioProgress(val);
                        if (audioRef.current) audioRef.current.currentTime = val;
                      }}
                      className="w-full h-1 accent-sky-400 cursor-pointer"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => cycleTrack(-1)}
                          className="p-1.5 rounded-xl hover:bg-white/10"
                          title="上一首"
                        >
                          <SkipBack className="w-4 h-4" />
                        </button>
                        <button
                          onClick={togglePlayLocal}
                          className="p-2 rounded-full bg-sky-500 hover:bg-sky-400 text-white transition"
                          title={isPlaying ? '暫停' : '播放'}
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>
                        <button
                          onClick={() => cycleTrack(1)}
                          className="p-1.5 rounded-xl hover:bg-white/10"
                          title="下一首"
                        >
                          <SkipForward className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5 flex-1 max-w-[120px]">
                        <Volume2 className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={homeCfg.musicVolume}
                          onChange={(e) =>
                            void window.yidai.home.updateCustomization({
                              musicVolume: Number(e.target.value),
                            })
                          }
                          className="w-full h-1 accent-sky-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )
              ) : isSpotifySyncMode ? (
                /* Clean Minimal Spotify / System Now Playing Controller (ZERO signup popup / ZERO 30s preview wall!) */
                systemMedia.available ? (
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center ${
                        systemMedia.isPlaying
                          ? 'border-[#1DB954]/60 shadow-[0_0_16px_rgba(29,185,84,0.28)]'
                          : 'border-white/10'
                      } ${effectiveLight ? 'bg-slate-100' : 'bg-white/5'}`}
                    >
                      {systemMedia.thumbnailDataUrl ? (
                        <img
                          src={systemMedia.thumbnailDataUrl}
                          alt={systemMedia.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music className="w-5 h-5 text-[#1DB954]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate" title={systemMedia.title}>
                        {systemMedia.title}
                      </div>
                      <div className="text-[11px] opacity-65 truncate mt-0.5">
                        {systemMedia.artist || systemMedia.album || systemMedia.appName}
                      </div>
                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => void handleSystemMediaControl('prev')}
                            className="p-1.5 rounded-xl hover:bg-white/10 transition"
                            title="上一首"
                          >
                            <SkipBack className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => void handleSystemMediaControl('toggle')}
                            className="p-2 rounded-full bg-[#1DB954] hover:bg-[#1ed760] text-black shadow-md shadow-emerald-500/25 transition"
                            title={systemMedia.isPlaying ? '暫停' : '播放'}
                          >
                            {systemMedia.isPlaying ? (
                              <Pause className="w-4 h-4 fill-current" />
                            ) : (
                              <Play className="w-4 h-4 ml-0.5 fill-current" />
                            )}
                          </button>
                          <button
                            onClick={() => void handleSystemMediaControl('next')}
                            className="p-1.5 rounded-xl hover:bg-white/10 transition"
                            title="下一首"
                          >
                            <SkipForward className="w-4 h-4" />
                          </button>
                        </div>

                        <button
                          onClick={() =>
                            void window.yidai.tabs.create(
                              homeCfg.musicEmbedUrl.trim() || 'https://open.spotify.com/',
                              true
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-[10px] opacity-75 hover:opacity-100 transition"
                          title="在新分頁開啟完整 Spotify 網頁版"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Spotify</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-2 space-y-2.5 text-center">
                    <div className="text-xs font-semibold">尚未偵測到正在播放的音樂</div>
                    <p className="text-[11px] opacity-65 leading-relaxed">
                      開啟 <strong>Spotify 電腦版</strong>，或點擊下方在瀏覽器開啟完整版 Spotify 播放後，這裡會自動顯示目前歌曲與「上一首／暫停／下一首」，背景並隨真實節拍律動！
                    </p>
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      <button
                        onClick={() =>
                          void window.yidai.tabs.create(
                            homeCfg.musicEmbedUrl.trim() || 'https://open.spotify.com/',
                            true
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1DB954] hover:bg-[#1ed760] text-black text-xs font-bold transition"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        開啟完整版 Spotify
                      </button>
                      <button
                        onClick={() => void handleSystemMediaControl('toggle')}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition"
                        title="嘗試喚醒播放最後播放的音樂"
                      >
                        繼續播放
                      </button>
                    </div>
                  </div>
                )
              ) : embedUrl ? (
                <iframe
                  src={embedUrl}
                  title="主頁音樂嵌入播放器"
                  className="w-full h-[156px] rounded-xl border-0"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                />
              ) : (
                <div className="text-center py-3 space-y-2">
                  <p className="text-xs opacity-65">尚未設定有效的 YouTube 影片／播放清單連結</p>
                  <button
                    onClick={() => onOpenModal('home-settings')}
                    className="px-3 py-1.5 rounded-xl bg-sky-500 text-white text-xs font-semibold"
                  >
                    前往貼上連結
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
};
