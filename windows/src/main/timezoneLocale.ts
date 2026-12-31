export interface TimezoneLanguageInfo {
  timeZone: string;
  primaryLocale: string;
  acceptLanguage: string;
  displayName: string;
}

interface LocaleRule {
  primaryLocale: string;
  acceptLanguage: string;
  displayName: string;
}

const EXACT_TZ_MAP: Record<string, LocaleRule> = {
  // Traditional Chinese
  'Asia/Taipei': {
    primaryLocale: 'zh-TW',
    acceptLanguage: 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '繁體中文（台灣）',
  },
  'Asia/Hong_Kong': {
    primaryLocale: 'zh-HK',
    acceptLanguage: 'zh-HK,zh-TW;q=0.9,zh;q=0.8,en-US;q=0.7,en;q=0.6',
    displayName: '繁體中文（香港）',
  },
  'Asia/Macau': {
    primaryLocale: 'zh-MO',
    acceptLanguage: 'zh-MO,zh-HK;q=0.9,zh-TW;q=0.8,zh;q=0.7,en;q=0.6',
    displayName: '繁體中文（澳門）',
  },
  // Simplified Chinese
  'Asia/Shanghai': {
    primaryLocale: 'zh-CN',
    acceptLanguage: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '簡體中文（中國）',
  },
  'Asia/Chongqing': {
    primaryLocale: 'zh-CN',
    acceptLanguage: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '簡體中文（中國）',
  },
  'Asia/Harbin': {
    primaryLocale: 'zh-CN',
    acceptLanguage: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '簡體中文（中國）',
  },
  'Asia/Urumqi': {
    primaryLocale: 'zh-CN',
    acceptLanguage: 'zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '簡體中文（中國）',
  },
  // East & Southeast Asia
  'Asia/Tokyo': {
    primaryLocale: 'ja-JP',
    acceptLanguage: 'ja-JP,ja;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '日本語（日本）',
  },
  'Asia/Seoul': {
    primaryLocale: 'ko-KR',
    acceptLanguage: 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: '한국어（韓國）',
  },
  'Asia/Singapore': {
    primaryLocale: 'zh-SG',
    acceptLanguage: 'zh-SG,en-SG;q=0.9,zh;q=0.8,en;q=0.7',
    displayName: '中文 / English（新加坡）',
  },
  'Asia/Kuala_Lumpur': {
    primaryLocale: 'ms-MY',
    acceptLanguage: 'ms-MY,ms;q=0.9,zh-MY;q=0.8,en-MY;q=0.7,en;q=0.6',
    displayName: 'Bahasa Melayu（馬來西亞）',
  },
  'Asia/Bangkok': {
    primaryLocale: 'th-TH',
    acceptLanguage: 'th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'ไทย（泰國）',
  },
  'Asia/Ho_Chi_Minh': {
    primaryLocale: 'vi-VN',
    acceptLanguage: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Tiếng Việt（越南）',
  },
  'Asia/Saigon': {
    primaryLocale: 'vi-VN',
    acceptLanguage: 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Tiếng Việt（越南）',
  },
  'Asia/Jakarta': {
    primaryLocale: 'id-ID',
    acceptLanguage: 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Bahasa Indonesia（印尼）',
  },
  'Asia/Manila': {
    primaryLocale: 'en-PH',
    acceptLanguage: 'en-PH,en;q=0.9,fil;q=0.8',
    displayName: 'English / Filipino（菲律賓）',
  },
  'Asia/Kolkata': {
    primaryLocale: 'en-IN',
    acceptLanguage: 'en-IN,en;q=0.9,hi-IN;q=0.8,hi;q=0.7',
    displayName: 'English / हिन्दी（印度）',
  },
  'Asia/Dubai': {
    primaryLocale: 'ar-AE',
    acceptLanguage: 'ar-AE,ar;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'العربية（阿聯酋）',
  },
  'Asia/Riyadh': {
    primaryLocale: 'ar-SA',
    acceptLanguage: 'ar-SA,ar;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'العربية（沙烏地阿拉伯）',
  },
  'Asia/Jerusalem': {
    primaryLocale: 'he-IL',
    acceptLanguage: 'he-IL,he;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'עברית（以色列）',
  },
  // Europe
  'Europe/London': {
    primaryLocale: 'en-GB',
    acceptLanguage: 'en-GB,en;q=0.9,en-US;q=0.8',
    displayName: 'English (UK)',
  },
  'Europe/Dublin': {
    primaryLocale: 'en-IE',
    acceptLanguage: 'en-IE,en;q=0.9',
    displayName: 'English (Ireland)',
  },
  'Europe/Paris': {
    primaryLocale: 'fr-FR',
    acceptLanguage: 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Français（法國）',
  },
  'Europe/Brussels': {
    primaryLocale: 'fr-BE',
    acceptLanguage: 'fr-BE,nl-BE;q=0.9,fr;q=0.8,en;q=0.7',
    displayName: 'Français / Nederlands（比利時）',
  },
  'Europe/Berlin': {
    primaryLocale: 'de-DE',
    acceptLanguage: 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Deutsch（德國）',
  },
  'Europe/Vienna': {
    primaryLocale: 'de-AT',
    acceptLanguage: 'de-AT,de;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Deutsch（奧地利）',
  },
  'Europe/Zurich': {
    primaryLocale: 'de-CH',
    acceptLanguage: 'de-CH,de;q=0.9,fr-CH;q=0.8,en;q=0.7',
    displayName: 'Deutsch / Français（瑞士）',
  },
  'Europe/Madrid': {
    primaryLocale: 'es-ES',
    acceptLanguage: 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（西班牙）',
  },
  'Europe/Rome': {
    primaryLocale: 'it-IT',
    acceptLanguage: 'it-IT,it;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Italiano（義大利）',
  },
  'Europe/Amsterdam': {
    primaryLocale: 'nl-NL',
    acceptLanguage: 'nl-NL,nl;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Nederlands（荷蘭）',
  },
  'Europe/Lisbon': {
    primaryLocale: 'pt-PT',
    acceptLanguage: 'pt-PT,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Português（葡萄牙）',
  },
  'Europe/Warsaw': {
    primaryLocale: 'pl-PL',
    acceptLanguage: 'pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Polski（波蘭）',
  },
  'Europe/Stockholm': {
    primaryLocale: 'sv-SE',
    acceptLanguage: 'sv-SE,sv;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Svenska（瑞典）',
  },
  'Europe/Oslo': {
    primaryLocale: 'nb-NO',
    acceptLanguage: 'nb-NO,nb;q=0.9,no;q=0.8,en;q=0.7',
    displayName: 'Norsk（挪威）',
  },
  'Europe/Copenhagen': {
    primaryLocale: 'da-DK',
    acceptLanguage: 'da-DK,da;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Dansk（丹麥）',
  },
  'Europe/Helsinki': {
    primaryLocale: 'fi-FI',
    acceptLanguage: 'fi-FI,fi;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Suomi（芬蘭）',
  },
  'Europe/Prague': {
    primaryLocale: 'cs-CZ',
    acceptLanguage: 'cs-CZ,cs;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Čeština（捷克）',
  },
  'Europe/Athens': {
    primaryLocale: 'el-GR',
    acceptLanguage: 'el-GR,el;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Ελληνικά（希臘）',
  },
  'Europe/Istanbul': {
    primaryLocale: 'tr-TR',
    acceptLanguage: 'tr-TR,tr;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Türkçe（土耳其）',
  },
  'Europe/Moscow': {
    primaryLocale: 'ru-RU',
    acceptLanguage: 'ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Русский（俄羅斯）',
  },
  'Europe/Kyiv': {
    primaryLocale: 'uk-UA',
    acceptLanguage: 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Українська（烏克蘭）',
  },
  'Europe/Kiev': {
    primaryLocale: 'uk-UA',
    acceptLanguage: 'uk-UA,uk;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Українська（烏克蘭）',
  },
  // Americas
  'America/New_York': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Chicago': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Denver': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Los_Angeles': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Phoenix': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Anchorage': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'Pacific/Honolulu': {
    primaryLocale: 'en-US',
    acceptLanguage: 'en-US,en;q=0.9',
    displayName: 'English (US)',
  },
  'America/Toronto': {
    primaryLocale: 'en-CA',
    acceptLanguage: 'en-CA,en;q=0.9,fr-CA;q=0.8',
    displayName: 'English / Français (Canada)',
  },
  'America/Vancouver': {
    primaryLocale: 'en-CA',
    acceptLanguage: 'en-CA,en;q=0.9,zh-TW;q=0.7',
    displayName: 'English (Canada)',
  },
  'America/Montreal': {
    primaryLocale: 'fr-CA',
    acceptLanguage: 'fr-CA,fr;q=0.9,en-CA;q=0.8,en;q=0.7',
    displayName: 'Français (Canada)',
  },
  'America/Sao_Paulo': {
    primaryLocale: 'pt-BR',
    acceptLanguage: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Português（巴西）',
  },
  'America/Mexico_City': {
    primaryLocale: 'es-MX',
    acceptLanguage: 'es-MX,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（墨西哥）',
  },
  'America/Buenos_Aires': {
    primaryLocale: 'es-AR',
    acceptLanguage: 'es-AR,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（阿根廷）',
  },
  'America/Argentina/Buenos_Aires': {
    primaryLocale: 'es-AR',
    acceptLanguage: 'es-AR,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（阿根廷）',
  },
  'America/Santiago': {
    primaryLocale: 'es-CL',
    acceptLanguage: 'es-CL,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（智利）',
  },
  'America/Bogota': {
    primaryLocale: 'es-CO',
    acceptLanguage: 'es-CO,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（哥倫比亞）',
  },
  'America/Lima': {
    primaryLocale: 'es-PE',
    acceptLanguage: 'es-PE,es;q=0.9,en-US;q=0.8,en;q=0.7',
    displayName: 'Español（秘魯）',
  },
  // Oceania
  'Australia/Sydney': {
    primaryLocale: 'en-AU',
    acceptLanguage: 'en-AU,en;q=0.9',
    displayName: 'English (Australia)',
  },
  'Australia/Melbourne': {
    primaryLocale: 'en-AU',
    acceptLanguage: 'en-AU,en;q=0.9',
    displayName: 'English (Australia)',
  },
  'Australia/Brisbane': {
    primaryLocale: 'en-AU',
    acceptLanguage: 'en-AU,en;q=0.9',
    displayName: 'English (Australia)',
  },
  'Australia/Perth': {
    primaryLocale: 'en-AU',
    acceptLanguage: 'en-AU,en;q=0.9',
    displayName: 'English (Australia)',
  },
  'Pacific/Auckland': {
    primaryLocale: 'en-NZ',
    acceptLanguage: 'en-NZ,en;q=0.9',
    displayName: 'English (New Zealand)',
  },
};

/**
 * Automatically maps the user's current IANA timezone to the most natural webpage language
 * (`Accept-Language` header + primary BCP-47 locale).
 */
export function resolveLanguageForTimezone(customTimeZone?: string): TimezoneLanguageInfo {
  const timeZone =
    customTimeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';

  const exact = EXACT_TZ_MAP[timeZone];
  if (exact) {
    return { timeZone, ...exact };
  }

  // Regional heuristics for unlisted IANA zones
  if (timeZone.startsWith('Australia/')) {
    return {
      timeZone,
      primaryLocale: 'en-AU',
      acceptLanguage: 'en-AU,en;q=0.9',
      displayName: 'English (Australia)',
    };
  }
  if (timeZone.startsWith('America/Argentina/')) {
    return {
      timeZone,
      primaryLocale: 'es-AR',
      acceptLanguage: 'es-AR,es;q=0.9,en;q=0.7',
      displayName: 'Español（阿根廷）',
    };
  }
  if (timeZone.startsWith('America/')) {
    return {
      timeZone,
      primaryLocale: 'en-US',
      acceptLanguage: 'en-US,en;q=0.9',
      displayName: 'English (Americas)',
    };
  }
  if (timeZone.startsWith('Europe/')) {
    return {
      timeZone,
      primaryLocale: 'en-GB',
      acceptLanguage: 'en-GB,en;q=0.9',
      displayName: 'English (Europe)',
    };
  }
  if (timeZone.startsWith('Asia/')) {
    // Check UTC+8 offset fallback (commonly Taiwan/HK/SG/CN)
    const offsetMin = -new Date().getTimezoneOffset();
    if (offsetMin === 480) {
      return {
        timeZone,
        primaryLocale: 'zh-TW',
        acceptLanguage: 'zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7',
        displayName: '繁體中文（UTC+8）',
      };
    }
    return {
      timeZone,
      primaryLocale: 'en-US',
      acceptLanguage: 'en-US,en;q=0.9',
      displayName: 'English (Asia)',
    };
  }

  // Ultimate fallback: respect OS locale
  const osLocale = Intl.DateTimeFormat().resolvedOptions().locale || 'zh-TW';
  const base = osLocale.split('-')[0] || 'en';
  return {
    timeZone,
    primaryLocale: osLocale,
    acceptLanguage: `${osLocale},${base};q=0.9,en;q=0.7`,
    displayName: osLocale,
  };
}
