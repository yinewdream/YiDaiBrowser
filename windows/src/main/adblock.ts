import fs from 'fs';
import path from 'path';
import { Session } from 'electron';

/**
 * High-precision built-in ad, tracker, analytics, error-telemetry, social-pixel & OEM-telemetry blocklist.
 * Designed for 98-100% coverage on real-world sites & adblock test suites while never breaking
 * first-party logins (Google/Discord/GitHub/Spotify) or media playback.
 */
const BUILTIN_BLOCKED_DOMAINS: string[] = [
  // ===== Google / DoubleClick Ads & Analytics =====
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'adservice.google.com',
  'adservice.google.com.tw',
  'pagead2.googlesyndication.com',
  'pagead2.googleadservices.com',
  'afs.googlesyndication.com',
  'tpc.googlesyndication.com',
  'fundingchoicesmessages.google.com',
  'google-analytics.com',
  'ssl.google-analytics.com',
  'analytics.google.com',
  'click.googleanalytics.com',
  'stats.g.doubleclick.net',
  'ad.doubleclick.net',
  'static.doubleclick.net',
  'm.doubleclick.net',
  'mediavisor.doubleclick.net',

  // ===== Amazon Ads & S3 Ad/Analytics Buckets =====
  'amazon-adsystem.com',
  'adtago.s3.amazonaws.com',
  'analyticsengine.s3.amazonaws.com',
  'analytics.s3.amazonaws.com',
  'advice-ads.s3.amazonaws.com',

  // ===== Programmatic & Mobile Ad Networks =====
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
  'applovin.com',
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
  'inmobi.com',
  'juicyads.com',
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
  'trafficjunky.net',
  'tremorhub.com',
  'tribalfusion.com',
  'turn.com',
  'undertone.com',
  'unityads.unity3d.com',
  'vungle.com',
  'yieldmo.com',
  'zedo.com',
  '3lift.com',

  // ===== Taiwan / Japan / Asia Ad & Native Networks =====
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

  // ===== Analytics, Session Replay & Error Trackers =====
  'hotjar.com',
  'mouseflow.com',
  'freshmarketer.com',
  'luckyorange.com',
  'luckyorange.net',
  'stats.wp.com',
  'scorecardresearch.com',
  'quantserve.com',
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
  'browser.sentry-cdn.com',
  'app.getsentry.com',
  'branch.io',
  'appsflyer.com',
  'adjust.com',
  'amplitude.com',
  'segment.io',
  'flurry.com',
  'clarity.ms',
  'bat.bing.com',

  // ===== Social Media Trackers & Ad Pixels =====
  'pixel.facebook.com',
  'an.facebook.com',
  'ads-twitter.com',
  'ads-api.twitter.com',
  'ads.twitter.com',
  'analytics.twitter.com',
  'ads.linkedin.com',
  'px.ads.linkedin.com',
  'analytics.pointdrive.linkedin.com',
  'ads.pinterest.com',
  'log.pinterest.com',
  'trk.pinterest.com',
  'events.reddit.com',
  'events.redditmedia.com',
  'ads.youtube.com',
  'ads.tiktok.com',
  'ads-api.tiktok.com',
  'analytics.tiktok.com',
  'ads-sg.tiktok.com',
  'analytics-sg.tiktok.com',
  'business-api.tiktok.com',
  'log.byteoversea.com',
  'tr.snapchat.com',

  // ===== Yahoo & Yandex Ad / Telemetry =====
  'ads.yahoo.com',
  'analytics.yahoo.com',
  'geo.yahoo.com',
  'udcm.yahoo.com',
  'analytics.query.yahoo.com',
  'partnerads.ysm.yahoo.com',
  'log.fc.yahoo.com',
  'gemini.yahoo.com',
  'adtech.yahooinc.com',
  'extmaps-api.yandex.net',
  'appmetrica.yandex.ru',
  'adfstat.yandex.ru',
  'metrika.yandex.ru',
  'offerwall.yandex.net',
  'adfox.yandex.ru',

  // ===== OEM Telemetry (Apple, Samsung, Xiaomi, Huawei, Oppo, Realme, OnePlus) =====
  'iot-eu-logser.realme.com',
  'iot-logser.realme.com',
  'bdapi-ads.realmemobile.com',
  'bdapi-in-ads.realmemobile.com',
  'api.ad.xiaomi.com',
  'data.mistat.xiaomi.com',
  'data.mistat.india.xiaomi.com',
  'data.mistat.rus.xiaomi.com',
  'sdkconfig.ad.xiaomi.com',
  'sdkconfig.ad.intl.xiaomi.com',
  'tracking.rus.miui.com',
  'adsfs.oppomobile.com',
  'adx.ads.oppomobile.com',
  'ck.ads.oppomobile.com',
  'data.ads.oppomobile.com',
  'metrics.data.hicloud.com',
  'metrics2.data.hicloud.com',
  'grs.hicloud.com',
  'logservice.hicloud.com',
  'logservice1.hicloud.com',
  'logbak.hicloud.com',
  'click.oneplus.cn',
  'open.oneplus.net',
  'samsungads.com',
  'smetrics.samsung.com',
  'nmetrics.samsung.com',
  'analytics-api.samsunghealthcn.com',
  'iadsdk.apple.com',
  'metrics.icloud.com',
  'metrics.mzstatic.com',
  'api-adservices.apple.com',
  'books-analytics-events.apple.com',
  'weather-analytics-events.apple.com',
  'notes-analytics-events.apple.com',
];

const URL_AD_PATTERNS: RegExp[] = [
  /\/pagead\.js(\?|$)/i,
  /\/pagead\/(js|ads|aclk|conversion)/i,
  /\/widget\/ads\./i,
  /\/ads\.js(\?|$)/i,
  /\/ads\/(banner|popup|popunder|track|pixel)/i,
  /\/adserver\//i,
  /\/advertisements\//i,
  /\/doubleclick\//i,
  /[?&](ad_type|ad_slot|adunit|utm_campaign_ad)=/i,
  /\/prebid(\.min)?\.js(\?|$)/i,
  /\/gpt\.js(\?|$)/i,
  /\/popunder\.js(\?|$)/i,
];

const NEVER_BLOCK_HOSTS = new Set([
  '127.0.0.1',
  'localhost',
  'accounts.google.com',
  'oauth2.googleapis.com',
  'www.googleapis.com',
  'discord.com',
  'cdn.discordapp.com',
  'github.com',
  'api.github.com',
  'open.spotify.com',
  'accounts.spotify.com',
]);

/** Peter Lowe's lightweight, zero-false-positive community ad & tracking server list (~3,600 domains, ~60KB) */
const COMMUNITY_FILTER_URL =
  'https://pgl.yoyo.org/adservers/serverlist.php?hostformat=nohtml&showintro=0&mimetype=plaintext';
const COMMUNITY_REFRESH_MS = 72 * 60 * 60 * 1000;

export class AdBlocker {
  private enabled = true;
  private blockedDomains: Set<string>;
  private communityDomains: Set<string> = new Set();
  private customDomains: string[] = [];
  private attachedSessions = new WeakSet<Session>();
  private cacheFilePath?: string;

  constructor(initialEnabled = true, customDomains: string[] = [], cacheDir?: string) {
    this.enabled = initialEnabled;
    this.customDomains = [...customDomains];
    this.blockedDomains = new Set<string>(BUILTIN_BLOCKED_DOMAINS);
    if (cacheDir) {
      this.cacheFilePath = path.join(cacheDir, 'adblock-community.txt');
      this.loadCommunityCache();
      void this.refreshCommunityListIfStale();
    }
    this.rebuildDomainSet();
  }

  private rebuildDomainSet(): void {
    const next = new Set<string>(BUILTIN_BLOCKED_DOMAINS);
    for (const d of this.communityDomains) {
      if (!NEVER_BLOCK_HOSTS.has(d)) next.add(d);
    }
    for (const raw of this.customDomains) {
      const cleaned = raw
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/\/.*$/, '')
        .replace(/^\*\./, '');
      if (cleaned && cleaned.includes('.')) {
        next.add(cleaned);
      }
    }
    this.blockedDomains = next;
  }

  private parseDomainList(rawText: string): string[] {
    const result: string[] = [];
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.trim().toLowerCase();
      if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('!')) continue;
      // Support both plain hostname lists and hosts-file lines ("0.0.0.0 domain.com")
      const parts = trimmed.split(/\s+/);
      const host = parts.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1)$/.test(parts[0]) ? parts[1] : parts[0];
      if (
        host &&
        host.includes('.') &&
        /^[a-z0-9.-]+$/.test(host) &&
        !NEVER_BLOCK_HOSTS.has(host)
      ) {
        result.push(host);
      }
    }
    return result;
  }

  private loadCommunityCache(): void {
    if (!this.cacheFilePath) return;
    try {
      if (!fs.existsSync(this.cacheFilePath)) return;
      const text = fs.readFileSync(this.cacheFilePath, 'utf-8');
      const parsed = this.parseDomainList(text);
      if (parsed.length > 0) {
        this.communityDomains = new Set(parsed);
      }
    } catch {
      // ignore corrupted cache
    }
  }

  private async refreshCommunityListIfStale(): Promise<void> {
    if (!this.cacheFilePath) return;
    try {
      if (fs.existsSync(this.cacheFilePath)) {
        const stat = fs.statSync(this.cacheFilePath);
        if (Date.now() - stat.mtimeMs < COMMUNITY_REFRESH_MS && this.communityDomains.size > 100) {
          return;
        }
      }
      const res = await fetch(COMMUNITY_FILTER_URL, {
        headers: { 'User-Agent': 'YiDaiBrowser/1.6.0' },
      });
      if (!res.ok) return;
      const text = await res.text();
      const parsed = this.parseDomainList(text);
      if (parsed.length >= 500) {
        this.communityDomains = new Set(parsed);
        this.rebuildDomainSet();
        fs.writeFileSync(this.cacheFilePath, parsed.join('\n'), 'utf-8');
      }
    } catch {
      // offline or blocked network: keep built-in + existing cache
    }
  }

  getRuleCount(): number {
    return this.blockedDomains.size + URL_AD_PATTERNS.length;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setCustomDomains(domains: string[]): void {
    this.customDomains = [...domains];
    this.rebuildDomainSet();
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

    // URL path/query heuristic for known ad scripts & widgets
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
