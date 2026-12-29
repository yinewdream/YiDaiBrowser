import { Session } from 'electron';

/**
 * Built-in fast ad & tracker domain blocklist.
 * Focused on major ad networks, popunders, and analytics trackers
 * while avoiding breaking first-party logins (Google/Discord/GitHub) or media playback.
 */
const BUILTIN_BLOCKED_DOMAINS: string[] = [
  // Google / DoubleClick Ads
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'adservice.google.com.tw',
  'pagead2.googlesyndication.com',
  'tpc.googlesyndication.com',
  'fundingchoicesmessages.google.com',
  'google-analytics.com',
  'ssl.google-analytics.com',
  // Programmatic Ad Networks
  'adnxs.com',
  'adsrvr.org',
  'advertising.com',
  'adform.net',
  'adroll.com',
  'adcolony.com',
  'adblade.com',
  'adition.com',
  'admixer.net',
  'admob.com',
  'adsafeprotected.com',
  'adskeeper.co.uk',
  'adsterra.com',
  'adtechus.com',
  'amazon-adsystem.com',
  'bidswitch.net',
  'casalemedia.com',
  'criteo.com',
  'criteo.net',
  'crwdcntrl.net',
  'demdex.net',
  'exelator.com',
  'exoclick.com',
  'flashtalking.com',
  'indexww.com',
  'krxd.net',
  'lijit.com',
  'media.net',
  'mgid.com',
  'moatads.com',
  'openx.net',
  'outbrain.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'pubmatic.com',
  'revcontent.com',
  'rlcdn.com',
  'rubiconproject.com',
  'sharethrough.com',
  'smartadserver.com',
  'sonobi.com',
  'spotxchange.com',
  'taboola.com',
  'tapad.com',
  'teads.tv',
  'tidaltv.com',
  'tremorhub.com',
  'tribalfusion.com',
  'turn.com',
  'undertone.com',
  'yieldmo.com',
  'zedo.com',
  // Taiwan / Asia common ad & native ad networks
  'dable.io',
  'tenmax.io',
  'popin.cc',
  'innity.com',
  'bridgewell.com',
  'scupio.com',
  'onead.com.tw',
  'guoshipartners.com',
  'microad.jp',
  'microad.net',
  'genieesspv.jp',
  'i-mobile.co.jp',
  'nend.net',
  'im-apps.net',
  'ladsp.com',
  // Analytics / Telemetry / Trackers
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'mouseflow.com',
  'fullstory.com',
  'crazyegg.com',
  'mixpanel.com',
  'chartbeat.com',
  'chartbeat.net',
  'omtrdc.net',
  '2o7.net',
  'newrelic.com',
  'nr-data.net',
  'bugsnag.com',
  'branch.io',
  'appsflyer.com',
  'adjust.com',
  'amplitude.com',
  'segment.io',
  'clarity.ms',
  'bat.bing.com',
  'ads.yahoo.com',
  'analytics.yahoo.com',
  'ads.twitter.com',
  'analytics.twitter.com',
  'ads.tiktok.com',
  'analytics.tiktok.com',
  'ads.pinterest.com',
  'ads.linkedin.com',
  'px.ads.linkedin.com',
  'tr.snapchat.com',
  'pixel.facebook.com',
  'an.facebook.com',
];

const URL_AD_PATTERNS: RegExp[] = [
  /\/pagead\/(js|ads|aclk|conversion)/i,
  /\/ads\/(banner|popup|popunder|track|pixel)/i,
  /\/adserver\//i,
  /\/doubleclick\//i,
  /[?&](ad_type|ad_slot|adunit|utm_campaign_ad)=/i,
  /\/prebid(\.min)?\.js/i,
  /\/gpt\.js(\?|$)/i,
  /\/popunder\.js/i,
];

const NEVER_BLOCK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'discord.com',
  'cdn.discordapp.com',
]);

export class AdBlocker {
  private enabled = true;
  private blockedDomains: Set<string>;
  private attachedSessions = new WeakSet<Session>();

  constructor(initialEnabled = true, customDomains: string[] = []) {
    this.enabled = initialEnabled;
    this.blockedDomains = new Set<string>(BUILTIN_BLOCKED_DOMAINS);
    this.setCustomDomains(customDomains);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setCustomDomains(domains: string[]): void {
    this.blockedDomains = new Set<string>(BUILTIN_BLOCKED_DOMAINS);
    for (const raw of domains) {
      const cleaned = raw
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
        .replace(/^\*\./, '');
      if (cleaned && cleaned.includes('.')) {
        this.blockedDomains.add(cleaned);
      }
    }
  }

  shouldBlock(urlString: string, resourceType?: string): boolean {
    if (!this.enabled) return false;
    // Never block top-level user navigations so links can still open intentionally
    if (resourceType === 'mainFrame') return false;

    let parsed: URL;
    try {
      parsed = new URL(urlString);
    } catch {
      return false;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    if (NEVER_BLOCK_HOSTS.has(host)) return false;

    // Fast O(k) domain suffix lookup (e.g. a.b.doubleclick.net -> doubleclick.net)
    const parts = host.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const candidate = parts.slice(i).join('.');
      if (this.blockedDomains.has(candidate)) {
        return true;
      }
    }

    // URL path/query heuristic for known ad scripts
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    for (const pattern of URL_AD_PATTERNS) {
      if (pattern.test(pathAndQuery)) {
        return true;
      }
    }

    return false;
  }

  attachToSession(
    targetSession: Session,
    onBlocked?: (webContentsId: number | undefined, url: string) => void
  ): void {
    if (this.attachedSessions.has(targetSession)) return;
    this.attachedSessions.add(targetSession);

    targetSession.webRequest.onBeforeRequest({ urls: ['*://*/*'] }, (details, callback) => {
      if (this.shouldBlock(details.url, details.resourceType)) {
        if (onBlocked) {
          onBlocked(details.webContentsId, details.url);
        }
        callback({ cancel: true });
        return;
      }
      callback({ cancel: false });
    });
  }
}
