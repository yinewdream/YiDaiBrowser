import { ipcRenderer, webFrame } from 'electron';

interface PagePolicy {
  isNinja: boolean;
  adBlockEnabled: boolean;
  passkeyBlockMode: 'conditional' | 'all' | 'off';
  savePasswordsEnabled: boolean;
  autoFillPasswords: boolean;
}

interface SiteCredential {
  id: string;
  username: string;
  password: string;
}

// Fetch page security/autofill policy synchronously at document_start so WebAuthn shield & cosmetic adblock run BEFORE any page JS!
let policy: PagePolicy = {
  isNinja: false,
  adBlockEnabled: true,
  passkeyBlockMode: 'conditional',
  savePasswordsEnabled: true,
  autoFillPasswords: true,
};

try {
  const res = ipcRenderer.sendSync('yidai-web:get-page-policy') as PagePolicy | null;
  if (res && typeof res === 'object') {
    policy = res;
  }
} catch {
  // use safe defaults
}

// ===== 0. Cosmetic Ad Element Hiding (Collapses blank ad slots & static banner containers) =====
if (policy.adBlockEnabled !== false) {
  const cosmeticCss = `
    .textads,
    .adsbox,
    .ad-banner,
    .ad-banner-wrap,
    .ad-slot,
    .ad-container,
    .ad-placeholder,
    .sponsored-ad,
    .google-auto-placed,
    ins.adsbygoogle,
    [id^="google_ads_iframe"],
    [id^="div-gpt-ad"],
    [data-ad-slot],
    [data-google-query-id],
    .taboola-container,
    #taboola-below-article-thumbnails,
    .OUTBRAIN,
    .dable-widget,
    .onead-container {
      display: none !important;
      visibility: hidden !important;
      height: 0 !important;
      min-height: 0 !important;
      max-height: 0 !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }
  `;
  try {
    webFrame.insertCSS(cosmeticCss);
  } catch {
    // ignore
  }
}

// ===== 1. Passkey / Windows Hello Auto-Popup Shield (Main World, runs before website scripts) =====
if (policy.passkeyBlockMode !== 'off') {
  const blockAll = policy.passkeyBlockMode === 'all';
  const shieldScript = `
    (function() {
      try {
        const blockAll = ${blockAll ? 'true' : 'false'};
        if (typeof window.PublicKeyCredential !== 'undefined') {
          try {
            Object.defineProperty(window.PublicKeyCredential, 'isConditionalMediationAvailable', {
              configurable: true,
              value: () => Promise.resolve(false),
            });
          } catch {}
          if (blockAll) {
            try {
              Object.defineProperty(window.PublicKeyCredential, 'isUserVerifyingPlatformAuthenticatorAvailable', {
                configurable: true,
                value: () => Promise.resolve(false),
              });
            } catch {}
          }
        }

        if (navigator.credentials && typeof navigator.credentials.get === 'function') {
          const origGet = navigator.credentials.get.bind(navigator.credentials);
          navigator.credentials.get = function(options) {
            try {
              if (options && options.publicKey) {
                const isConditional = options.mediation === 'conditional';
                const hasUserGesture = Boolean(navigator.userActivation && navigator.userActivation.isActive);
                if (blockAll || isConditional || !hasUserGesture) {
                  return Promise.resolve(null);
                }
              }
            } catch {}
            return origGet(options);
          };
        }

        if (blockAll && navigator.credentials && typeof navigator.credentials.create === 'function') {
          const origCreate = navigator.credentials.create.bind(navigator.credentials);
          navigator.credentials.create = function(options) {
            if (options && options.publicKey) {
              return Promise.reject(new DOMException('Passkey disabled by YiDai Browser settings', 'NotAllowedError'));
            }
            return origCreate(options);
          };
        }
      } catch {}
    })();
  `;
  void webFrame.executeJavaScript(shieldScript).catch(() => {});
}

// Strip 'webauthn' token from autocomplete attributes so Chromium's native C++ autofill never pops Windows Hello on focus
function stripWebAuthnAutocomplete(root: ParentNode = document): void {
  if (policy.passkeyBlockMode === 'off') return;
  try {
    const inputs = root.querySelectorAll<HTMLInputElement>('input[autocomplete*="webauthn" i]');
    inputs.forEach((inp) => {
      const cleaned = (inp.getAttribute('autocomplete') || '')
        .split(/\s+/)
        .filter((tok) => tok.toLowerCase() !== 'webauthn')
        .join(' ');
      if (cleaned) inp.setAttribute('autocomplete', cleaned);
      else inp.removeAttribute('autocomplete');
    });
  } catch {
    // ignore
  }
}

// ===== 2. Built-in Password Auto-Fill & Save Capture (Strictly Disabled in Ninja Mode) =====

function isVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const proto = window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  if (descriptor?.set) {
    descriptor.set.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function findPasswordAndUsernameInputs(): {
  passwordInput: HTMLInputElement | null;
  usernameInput: HTMLInputElement | null;
} {
  const allPasswords = Array.from(document.querySelectorAll<HTMLInputElement>('input[type="password"]')).filter(
    (el) => !el.disabled && !el.readOnly && isVisible(el)
  );
  if (allPasswords.length === 0) {
    return { passwordInput: null, usernameInput: null };
  }

  // Prefer the first non-empty password input, or the first visible one
  const passwordInput = allPasswords.find((p) => p.value.length > 0) || allPasswords[0];
  const scope: ParentNode = passwordInput.form || document;
  const candidates = Array.from(
    scope.querySelectorAll<HTMLInputElement>(
      'input[type="email"], input[type="text"], input[type="tel"], input:not([type])'
    )
  ).filter((el) => {
    if (el === passwordInput || el.disabled || el.readOnly || !isVisible(el)) return false;
    const hint = `${el.name} ${el.id} ${el.autocomplete} ${el.placeholder}`.toLowerCase();
    // Skip search boxes or OTP/captcha fields
    if (/search|captcha|otp|code|verify|promo|coupon/.test(hint)) return false;
    return true;
  });

  // Prefer input explicitly marked as username/email/login, or the closest one before passwordInput
  const prioritized = candidates.find((el) => {
    const hint = `${el.type} ${el.name} ${el.id} ${el.autocomplete} ${el.placeholder}`.toLowerCase();
    return /email|user|account|login|phone|mobile|帳號|信箱|手機/.test(hint);
  });

  let usernameInput: HTMLInputElement | null = prioritized || null;
  if (!usernameInput && candidates.length > 0) {
    // Pick the last candidate appearing before passwordInput in DOM order
    const before = candidates.filter(
      (c) => (c.compareDocumentPosition(passwordInput) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    );
    usernameInput = before[before.length - 1] || candidates[0];
  }

  return { passwordInput, usernameInput };
}

let autofilledOrigin = '';
let lastCapturedSignature = '';
let lastCapturedAt = 0;

function applyCredentialToPage(cred: SiteCredential, force = false): boolean {
  const { passwordInput, usernameInput } = findPasswordAndUsernameInputs();
  if (!passwordInput && !usernameInput) return false;

  let filledAny = false;
  if (usernameInput && (force || !usernameInput.value.trim()) && cred.username) {
    setNativeInputValue(usernameInput, cred.username);
    filledAny = true;
  }
  if (passwordInput && (force || !passwordInput.value) && cred.password) {
    setNativeInputValue(passwordInput, cred.password);
    filledAny = true;
  }
  return filledAny;
}

async function tryAutoFillForOrigin(): Promise<void> {
  if (policy.isNinja || !policy.autoFillPasswords) return;
  if (!/^https?:$/i.test(window.location.protocol)) return;
  const origin = window.location.origin;
  if (!origin || autofilledOrigin === `${origin}::${window.location.pathname}`) return;

  const { passwordInput } = findPasswordAndUsernameInputs();
  if (!passwordInput) return;

  try {
    const creds = (await ipcRenderer.invoke('yidai-web:get-credentials', origin)) as SiteCredential[];
    if (Array.isArray(creds) && creds.length > 0) {
      // Auto-fill the most recently used / primary credential for this site
      if (applyCredentialToPage(creds[0], false)) {
        autofilledOrigin = `${origin}::${window.location.pathname}`;
      }
    }
  } catch {
    // ignore
  }
}

function captureAndNotifyPassword(): void {
  if (policy.isNinja || !policy.savePasswordsEnabled) return;
  if (!/^https?:$/i.test(window.location.protocol)) return;

  const { passwordInput, usernameInput } = findPasswordAndUsernameInputs();
  if (!passwordInput) return;
  const password = passwordInput.value;
  if (!password || password.length < 1) return;

  const username = (usernameInput?.value || '').trim();
  const origin = window.location.origin;
  const signature = `${origin}|${username}|${password}`;
  const now = Date.now();
  if (signature === lastCapturedSignature && now - lastCapturedAt < 4000) return;

  lastCapturedSignature = signature;
  lastCapturedAt = now;

  ipcRenderer.send('yidai-web:password-submitted', {
    origin,
    url: window.location.href,
    siteTitle: document.title || window.location.hostname,
    username,
    password,
  });
}

// Listen for manual fill commands from TopHud's Key button
ipcRenderer.on('yidai-web:fill-credential', (_event, cred: SiteCredential) => {
  applyCredentialToPage(cred, true);
});

window.addEventListener('DOMContentLoaded', () => {
  stripWebAuthnAutocomplete(document);
  void tryAutoFillForOrigin();

  // Capture form submissions
  document.addEventListener(
    'submit',
    () => {
      captureAndNotifyPassword();
    },
    true
  );

  // Capture Enter key inside a password input (many SPA login pages don't use <form>)
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target instanceof HTMLInputElement && target.type === 'password' && target.value) {
          captureAndNotifyPassword();
        }
      }
    },
    true
  );

  // Capture click on login/submit buttons when password input has a value
  document.addEventListener(
    'click',
    (e) => {
      const target = (e.target as HTMLElement | null)?.closest('button, input[type="submit"], [role="button"]');
      if (!target) return;
      const { passwordInput } = findPasswordAndUsernameInputs();
      if (passwordInput && passwordInput.value.length > 0) {
        const text = (target.textContent || (target as HTMLInputElement).value || '').toLowerCase();
        const isSubmit =
          (target as HTMLButtonElement).type === 'submit' ||
          /log\s*in|sign\s*in|submit|next|continue|登入|登錄|確認|下一步|送出/.test(text);
        if (isSubmit) {
          captureAndNotifyPassword();
        }
      }
    },
    true
  );

  // Observe dynamic SPA login forms (Discord, GitHub, Google, etc.)
  let mutationTimer: number | null = null;
  const observer = new MutationObserver(() => {
    if (mutationTimer !== null) return;
    mutationTimer = window.setTimeout(() => {
      mutationTimer = null;
      stripWebAuthnAutocomplete(document);
      void tryAutoFillForOrigin();
    }, 300);
  });
  if (document.documentElement) {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['autocomplete'],
    });
  }
});
