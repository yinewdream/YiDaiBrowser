import { contextBridge, ipcRenderer } from 'electron';
import {
  BrowserSettings,
  DiscordRpcConfig,
  HomeCustomization,
  ImageSearchEngine,
  LayoutStatePayload,
  OAuthConfigUpdate,
  UIEventPayload,
  WindowSnapshot,
  YidaiAPI,
} from '../shared/types';

const yidaiApi: YidaiAPI = {
  window: {
    getSnapshot: () => ipcRenderer.invoke('window:get-snapshot'),
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    openNormalWindow: (url?: string) => ipcRenderer.invoke('window:open-normal', url),
    openNinjaWindow: (url?: string) => ipcRenderer.invoke('window:open-ninja', url),
    setLayout: (layout: LayoutStatePayload) => ipcRenderer.invoke('window:set-layout', layout),
  },
  tabs: {
    create: (url?: string, activate = true) => ipcRenderer.invoke('tabs:create', url, activate),
    close: (tabId: string) => ipcRenderer.invoke('tabs:close', tabId),
    reopenClosed: () => ipcRenderer.invoke('tabs:reopen-closed'),
    activate: (tabId: string) => ipcRenderer.invoke('tabs:activate', tabId),
    navigate: (tabId: string, input: string) => ipcRenderer.invoke('tabs:navigate', tabId, input),
    goBack: (tabId: string) => ipcRenderer.invoke('tabs:go-back', tabId),
    goForward: (tabId: string) => ipcRenderer.invoke('tabs:go-forward', tabId),
    reload: (tabId: string, hard = false) => ipcRenderer.invoke('tabs:reload', tabId, hard),
    stop: (tabId: string) => ipcRenderer.invoke('tabs:stop', tabId),
    goHome: (tabId: string) => ipcRenderer.invoke('tabs:go-home', tabId),
    toggleMute: (tabId: string) => ipcRenderer.invoke('tabs:toggle-mute', tabId),
    togglePin: (tabId: string) => ipcRenderer.invoke('tabs:toggle-pin', tabId),
    duplicate: (tabId: string) => ipcRenderer.invoke('tabs:duplicate', tabId),
    openDevTools: (tabId: string) => ipcRenderer.invoke('tabs:open-devtools', tabId),
    zoom: (tabId: string, action: 'in' | 'out' | 'reset') =>
      ipcRenderer.invoke('tabs:zoom', tabId, action),
  },
  find: {
    query: (text: string, forward = true, findNext = false) =>
      ipcRenderer.invoke('find:query', text, forward, findNext),
    stop: () => ipcRenderer.invoke('find:stop'),
  },
  history: {
    list: (query?: string) => ipcRenderer.invoke('history:list', query),
    deleteItem: (id: string) => ipcRenderer.invoke('history:delete-item', id),
    clearAll: (includeSiteData = false) =>
      ipcRenderer.invoke('history:clear-all', includeSiteData),
    getTopSites: () => ipcRenderer.invoke('history:top-sites'),
    pinTopSite: (site) => ipcRenderer.invoke('history:pin-top-site', site),
    hideTopSite: (origin: string) => ipcRenderer.invoke('history:hide-top-site', origin),
  },
  bookmarks: {
    list: () => ipcRenderer.invoke('bookmarks:list'),
    toggle: (item) => ipcRenderer.invoke('bookmarks:toggle', item),
    remove: (id: string) => ipcRenderer.invoke('bookmarks:remove', id),
  },
  lists: {
    toggleTool: (item) => ipcRenderer.invoke('lists:toggle-tool', item),
    removeTool: (id: string) => ipcRenderer.invoke('lists:remove-tool', id),
    toggleReadLater: (item) => ipcRenderer.invoke('lists:toggle-read-later', item),
    removeReadLater: (id: string) => ipcRenderer.invoke('lists:remove-read-later', id),
  },
  workspaces: {
    select: (workspaceId: string) => ipcRenderer.invoke('workspaces:select', workspaceId),
    create: (payload) => ipcRenderer.invoke('workspaces:create', payload),
    update: (payload) => ipcRenderer.invoke('workspaces:update', payload),
    delete: (workspaceId: string) => ipcRenderer.invoke('workspaces:delete', workspaceId),
    addShortcut: (payload) => ipcRenderer.invoke('workspaces:add-shortcut', payload),
    removeShortcut: (payload) => ipcRenderer.invoke('workspaces:remove-shortcut', payload),
  },
  home: {
    updateCustomization: (partial: Partial<HomeCustomization>) =>
      ipcRenderer.invoke('home:update-customization', partial),
    pickBackgroundImage: () => ipcRenderer.invoke('home:pick-bg-image'),
    pickLocalAudioFiles: () => ipcRenderer.invoke('home:pick-audio-files'),
    removeLocalTrack: (trackId: string) => ipcRenderer.invoke('home:remove-local-track', trackId),
  },
  media: {
    getState: () => ipcRenderer.invoke('media:get-state'),
    control: (action: 'toggle' | 'next' | 'prev') => ipcRenderer.invoke('media:control', action),
  },
  discordRpc: {
    updateConfig: (partial: Partial<DiscordRpcConfig>) =>
      ipcRenderer.invoke('discord-rpc:update-config', partial),
    apply: (config?: Partial<DiscordRpcConfig>) => ipcRenderer.invoke('discord-rpc:apply', config),
    disconnect: () => ipcRenderer.invoke('discord-rpc:disconnect'),
    pickPreviewImage: () => ipcRenderer.invoke('discord-rpc:pick-preview-image'),
  },
  downloads: {
    list: () => ipcRenderer.invoke('downloads:list'),
    open: (id: string) => ipcRenderer.invoke('downloads:open', id),
    showInFolder: (id: string) => ipcRenderer.invoke('downloads:show-in-folder', id),
    pause: (id: string) => ipcRenderer.invoke('downloads:pause', id),
    resume: (id: string) => ipcRenderer.invoke('downloads:resume', id),
    cancel: (id: string) => ipcRenderer.invoke('downloads:cancel', id),
    remove: (id: string) => ipcRenderer.invoke('downloads:remove', id),
    clearCompleted: () => ipcRenderer.invoke('downloads:clear-completed'),
    startDrag: (id: string) => ipcRenderer.send('downloads:start-drag', id),
  },
  settings: {
    update: (partial: Partial<BrowserSettings>) => ipcRenderer.invoke('settings:update', partial),
  },
  system: {
    getStatus: () => ipcRenderer.invoke('system:get-status'),
    setOpenAtLogin: (enabled: boolean) => ipcRenderer.invoke('system:set-open-at-login', enabled),
    setDefaultBrowser: () => ipcRenderer.invoke('system:set-default-browser'),
    dismissTenthLaunchPrompt: (neverAskAgain = true) =>
      ipcRenderer.invoke('system:dismiss-tenth-prompt', neverAskAgain),
  },
  updater: {
    getStatus: () => ipcRenderer.invoke('updater:get-status'),
    check: (silent = false) => ipcRenderer.invoke('updater:check', silent),
    download: () => ipcRenderer.invoke('updater:download'),
    cancelDownload: () => ipcRenderer.invoke('updater:cancel'),
    installAndRestart: () => ipcRenderer.invoke('updater:install'),
    openReleasePage: () => ipcRenderer.invoke('updater:open-page'),
  },
  passwords: {
    list: (query?: string) => ipcRenderer.invoke('passwords:list', query),
    reveal: (id: string) => ipcRenderer.invoke('passwords:reveal', id),
    save: (payload) => ipcRenderer.invoke('passwords:save', payload),
    remove: (id: string) => ipcRenderer.invoke('passwords:remove', id),
    listNeverSave: () => ipcRenderer.invoke('passwords:never-list'),
    addNeverSave: (origin: string) => ipcRenderer.invoke('passwords:never-add', origin),
    removeNeverSave: (origin: string) => ipcRenderer.invoke('passwords:never-remove', origin),
    fillInActiveTab: (id: string) => ipcRenderer.invoke('passwords:fill-active', id),
  },
  extensions: {
    list: () => ipcRenderer.invoke('extensions:list'),
    installFromWebStore: (urlOrId: string) => ipcRenderer.invoke('extensions:install-webstore', urlOrId),
    installFromFile: () => ipcRenderer.invoke('extensions:install-file'),
    installFromFolder: () => ipcRenderer.invoke('extensions:install-folder'),
    toggleEnabled: (id: string, enabled: boolean) => ipcRenderer.invoke('extensions:toggle', id, enabled),
    remove: (id: string) => ipcRenderer.invoke('extensions:remove', id),
    openPopup: (id: string) => ipcRenderer.invoke('extensions:open-popup', id),
    openOptions: (id: string) => ipcRenderer.invoke('extensions:open-options', id),
  },
  accounts: {
    list: () => ipcRenderer.invoke('accounts:list'),
    registerLocal: (payload) => ipcRenderer.invoke('accounts:register-local', payload),
    loginLocal: (payload) => ipcRenderer.invoke('accounts:login-local', payload),
    loginWithOAuth: (provider: 'google' | 'discord') =>
      ipcRenderer.invoke('accounts:login-oauth', provider),
    switchAccount: (accountId: string) => ipcRenderer.invoke('accounts:switch', accountId),
    logoutToGuest: () => ipcRenderer.invoke('accounts:logout'),
    deleteAccount: (accountId: string) => ipcRenderer.invoke('accounts:delete', accountId),
    getOAuthConfig: () => ipcRenderer.invoke('accounts:oauth-get'),
    saveOAuthConfig: (update: OAuthConfigUpdate) =>
      ipcRenderer.invoke('accounts:oauth-save', update),
  },
  imageSearch: {
    searchByUrl: (imageUrl: string, engine?: ImageSearchEngine) =>
      ipcRenderer.invoke('image-search:url', imageUrl, engine),
    searchByFile: (filePath: string, engine?: ImageSearchEngine) =>
      ipcRenderer.invoke('image-search:file', filePath, engine),
    searchByDataUrl: (dataUrl: string, engine?: ImageSearchEngine) =>
      ipcRenderer.invoke('image-search:data-url', dataUrl, engine),
    pickFileAndSearch: (engine?: ImageSearchEngine) =>
      ipcRenderer.invoke('image-search:pick', engine),
  },
  onStateChange: (callback: (snapshot: WindowSnapshot) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, snapshot: WindowSnapshot) => {
      callback(snapshot);
    };
    ipcRenderer.on('yidai:state', handler);
    return () => ipcRenderer.removeListener('yidai:state', handler);
  },
  onUIEvent: (callback: (event: UIEventPayload) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: UIEventPayload) => {
      callback(payload);
    };
    ipcRenderer.on('yidai:ui-event', handler);
    return () => ipcRenderer.removeListener('yidai:ui-event', handler);
  },
  onHudProgress: (callback: (progress: number) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: number) => {
      callback(progress);
    };
    ipcRenderer.on('yidai:hud-progress', handler);
    return () => ipcRenderer.removeListener('yidai:hud-progress', handler);
  },
};

contextBridge.exposeInMainWorld('yidai', yidaiApi);
