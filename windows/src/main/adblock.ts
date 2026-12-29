import { Session } from 'electron';

const BUILTIN_BLOCKED_DOMAINS: string[] = [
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

const URL_AD_PATTERN =
  /\/pagead\/(?:js|ads|aclk|conversion)|\/ads\/(?:banner|popup|popunder|track|pixel)|\/adserver\/|\/doubleclick\/|[?&](?:ad_type|ad_slot|adunit|utm_campaign_ad)=|\/prebid(?:\.min)?\.js|\/gpt\.js(?:\?|$)|\/popunder\.js/i;

const NEVER_BLOCK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'discord.com',
  'cdn.discordapp.com',
]);

const MAX_HOST_CACHE = 1024;

/**
 * Low-memory zero-array-allocation AdBlocker with bounded O(1) hostname decision cache.
 */
export class AdBlocker {
  private enabled = true;
  private blockedDomains: Set<string>;
  private hostDecisionCache = new Map<string, boolean>();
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
    this.hostDecisionCache.clear();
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

  private isBlockedHost(host: string): boolean {
    const cached = this.hostDecisionCache.get(host);
    if (cached !== undefined) return cached;

    let blocked = false;
    if (!NEVER_BLOCK_HOSTS.has(host)) {
      let start = 0;
      while (true) {
        const candidate = start === 0 ? host : host.slice(start);
        if (this.blockedDomains.has(candidate)) {
          blocked = true;
          break;
        }
        const dot = host.indexOf('.', start);
        if (dot === -1) break;
        start = dot + 1;
      }
    }

    if (this.hostDecisionCache.size >= MAX_HOST_CACHE) {
      // Evict oldest entry (bounded O(1) memory)
      const firstKey = this.hostDecisionCache.keys().next().value;
      if (firstKey !== undefined) this.hostDecisionCache.delete(firstKey);
    }
    this.hostDecisionCache.set(host, blocked);
    return blocked;
  }

  shouldBlock(urlString: string, resourceType?: string): boolean {
    if (!this.enabled || resourceType === 'mainFrame') return false;

    // Fast protocol check without constructing a URL object
    const isHttp = urlString.startsWith('http://');
    const isHttps = !isHttp && urlString.startsWith('https://');
    if (!isHttp && !isHttps) return false;

    const hostStart = isHttps ? 8 : 7;
    let hostEnd = urlString.indexOf('/', hostStart);
    const queryIdx = urlString.indexOf('?', hostStart);
    if (hostEnd === -1 || (queryIdx !== -1 && queryIdx < hostEnd)) {
      hostEnd = queryIdx;
    }
    const rawAuthorityEnd = hostEnd === -1 ? urlString.length : hostEnd;
    const colonIdx = urlString.indexOf(':', hostStart);
    const finalHostEnd =
      colonIdx !== -1 && colonIdx < rawAuthorityEnd ? colonIdx : rawAuthorityEnd;
    if (finalHostEnd <= hostStart) return false;

    const host = urlString.slice(hostStart, finalHostEnd).toLowerCase();
    if (NEVER_BLOCK_HOSTS.has(host)) return false;
    if (this.isBlockedHost(host)) return true;

    // Fast zero-allocation hint scan before running RegExp on path/query
    if (hostEnd !== -1) {
      const hasHint =
        urlString.indexOf('ad', hostEnd) !== -1 ||
        urlString.indexOf('AD', hostEnd) !== -1 ||
        urlString.indexOf('gpt.js', hostEnd) !== -1 ||
        urlString.indexOf('prebid', hostEnd) !== -1 ||
        urlString.indexOf('popunder', hostEnd) !== -1 ||
        urlString.indexOf('doubleclick', hostEnd) !== -1;
      if (hasHint) {
        return URL_AD_PATTERN.test(urlString);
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
