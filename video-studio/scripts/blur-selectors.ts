/**
 * MasterHRMS Credential Blurring & Strict Zero-Super-Admin Route Guard
 *
 * Layer 1 Protection:
 *  - Injected into Playwright pages BEFORE navigation so sensitive fields are blurred
 *    before Chromium renders pixels.
 *  - Hard aborts recording if any URL ever hits /super, /super06, /super-login, or /super/*.
 */

export const FORBIDDEN_ROUTE_REGEX = /^\/super(?:06|-login|\/|$)/i;

export function assertNoSuperAdminUrl(urlString: string): void {
  try {
    const parsed = new URL(urlString, "http://127.0.0.1:3000");
    if (FORBIDDEN_ROUTE_REGEX.test(parsed.pathname)) {
      throw new Error(
        `FORBIDDEN_SUPER_ADMIN_ROUTE: Tutorial recording attempted to visit "${parsed.pathname}". Super Admin pages must NEVER be exposed.`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("FORBIDDEN_SUPER_ADMIN_ROUTE")) {
      throw err;
    }
  }
}

/**
 * CSS selectors matching EVERY credential, password, OTP, secret, API key,
 * banking, and statutory PII field across MasterHRMS Tenant, HR & Employee flows.
 */
export const CREDENTIAL_BLUR_SELECTORS: string[] = [
  // Universal auth & secret inputs
  'input[type="password"]',
  'input[autocomplete="current-password"]',
  'input[autocomplete="new-password"]',
  'input[autocomplete="one-time-code"]',
  'input[placeholder*="••••"]',
  'input[placeholder*="****"]',
  'input[placeholder*="secret" i]',
  'input[placeholder*="token" i]',
  'input[placeholder*="api key" i]',
  'input[placeholder*="app password" i]',
  'input[id*="password" i]',
  'input[id*="secret" i]',
  'input[id*="token" i]',
  'input[id*="api-key" i]',
  'input[name*="secret" i]',
  'input[name*="token" i]',
  'input[name="clientSecret"]',
  'input[name="authKey"]',

  // MasterHRMS login email (so user credentials on /login are cleanly blurred in raw footage)
  'form input[type="email"][placeholder="you@example.com"]',
  '[data-testid="reset-new-password-input"]',

  // Tenant integrations, API keys, SSO, gateways
  "#one-time-raw-api-key",
  "#sso-client-id",
  "#sso-client-secret",
  "#rzp-key-id",
  "#rzp-key-secret",
  "#rzp-webhook-secret",
  "#legacy-auth-key",
  "#sec-email-otp",

  // Onboarding personal contact & statutory tax IDs
  "#pp-phone",
  "#pp-personal-email",
  "#cp-phone",
  "#cp-email",
  "#cp-gstin",
  "#cp-pan",
  "#cp-cin",

  // Employee PII, banking, statutory IDs & salary
  "#emp-password",
  "#emp-pan",
  "#emp-aadhaar",
  "#emp-uan",
  "#emp-pf",
  "#bank-account",
  "#bank-ifsc",
  "#emp-salary",
  'input[placeholder="Enter account number"]',
  'input[placeholder="Set strong initial password"]',

  // Explicit runtime data-attribute tagger (applied by our live DOM observer)
  '[data-mh-blur="true"]',
];

export const CREDENTIAL_BLUR_CSS = `
${CREDENTIAL_BLUR_SELECTORS.join(",\n")} {
  filter: blur(8px) !important;
  -webkit-filter: blur(8px) !important;
  transition: none !important;
  user-select: none !important;
}

/* Hide Next.js dev overlay pill & any accidental dev demo-credentials box during recordings */
nextjs-portal,
#__next-build-indicator,
[data-nextjs-toast],
[data-testid="demo-credentials-box"] {
  display: none !important;
}

/* Keep scrollbars sleek & subtle during studio capture */
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-thumb {
  background: rgba(134, 79, 254, 0.25);
  border-radius: 9999px;
}
`;

/**
 * Browser init script injected via context.addInitScript():
 * 1. Injects CREDENTIAL_BLUR_CSS immediately on DOM ready
 * 2. Watches DOM mutations to tag TOTP QR images, raw secrets, PAN/Aadhaar/IFSC patterns
 * 3. Hard-blocks navigation into /super* routes
 */
export const BROWSER_GUARD_AND_BLUR_INIT_SCRIPT = (css: string) => `
(() => {
  const FORBIDDEN = /^\\/super(?:06|-login|\\/|$)/i;
  const checkRoute = () => {
    if (FORBIDDEN.test(window.location.pathname)) {
      document.documentElement.innerHTML = '<div style="background:#000;color:#f43f5e;font-family:sans-serif;padding:48px;font-size:24px;">BLOCKED: Super Admin route forbidden in tutorial capture.</div>';
      throw new Error('FORBIDDEN_SUPER_ADMIN_ROUTE: ' + window.location.pathname);
    }
  };
  checkRoute();

  const injectStyle = () => {
    if (document.getElementById('mh-tutorial-blur-style')) return;
    const style = document.createElement('style');
    style.id = 'mh-tutorial-blur-style';
    style.textContent = ${JSON.stringify(css)};
    (document.head || document.documentElement).appendChild(style);
  };

  const SENSITIVE_TEXT_PATTERNS = [
    /\\b[A-Z]{5}\\d{4}[A-Z]\\b/,          // Indian PAN
    /\\b\\d{4}\\s\\d{4}\\s\\d{4}\\b/,     // Aadhaar
    /\\b[A-Z]{4}0[A-Z0-9]{6}\\b/,         // IFSC
    /\\bxox[baprs]-[A-Za-z0-9-]+\\b/,     // Slack token
    /\\bsk-[A-Za-z0-9_-]{16,}\\b/,        // OpenAI / Secret key
    /\\bAIza[0-9A-Za-z_-]{20,}\\b/,       // Google API key
    /\\brzp_(?:live|test)_[A-Za-z0-9]+\\b/ // Razorpay key
  ];

  const scanSensitiveDom = () => {
    checkRoute();
    // Blur password inputs even if toggled to text via eye icon
    document.querySelectorAll('input[autocomplete*="password"], input[placeholder*="••••"], input[placeholder*="****"]').forEach((el) => {
      el.setAttribute('data-mh-blur', 'true');
    });
    // Blur login email inputs & credentials boxes
    document.querySelectorAll('form input[type="email"]').forEach((el) => {
      if (window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/auth')) {
        el.setAttribute('data-mh-blur', 'true');
      }
    });
    // Blur TOTP QR codes and raw manual secret blocks
    document.querySelectorAll('img[alt*="QR" i], img[alt*="TOTP" i], code, strong').forEach((el) => {
      const txt = (el.textContent || '').trim();
      if (el.tagName === 'IMG' && (el.getAttribute('src') || '').startsWith('data:image/')) {
        if ((el.getAttribute('alt') || '').toLowerCase().includes('qr') || window.location.pathname.includes('security')) {
          el.setAttribute('data-mh-blur', 'true');
        }
      } else if (txt.length >= 10 && txt.length <= 120) {
        for (const rx of SENSITIVE_TEXT_PATTERNS) {
          if (rx.test(txt)) {
            el.setAttribute('data-mh-blur', 'true');
            break;
          }
        }
      }
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { injectStyle(); scanSensitiveDom(); });
  } else {
    injectStyle();
    scanSensitiveDom();
  }

  const mo = new MutationObserver(() => {
    injectStyle();
    scanSensitiveDom();
  });
  mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'value'] });
})();
`;
