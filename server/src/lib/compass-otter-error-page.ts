import type { Request } from "express";

export interface CompassOtterErrorHtmlOptions {
  statusCode: number;
  codeLabel?: string;
  headline: string;
  subcopy: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryLabel?: string;
  secondaryHref?: string;
  requestId?: string;
  badgeText?: string;
  brandName?: string;
  topActionLabel?: string;
  topActionHref?: string;
}

function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHref(raw: string | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return trimmed;
  return fallback;
}

/**
 * Returns true ONLY for direct browser HTML navigations to non-API paths.
 * Guarantees all /api/** endpoints, webhooks, health checks, curl, and XHR/fetch JSON
 * callers continue receiving strict JSON responses.
 */
export function prefersHtmlErrorResponse(req: Request): boolean {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "HEAD") return false;

  const urlPath = (req.originalUrl || req.path || "").split("?")[0].toLowerCase();
  if (
    urlPath.startsWith("/api/") ||
    urlPath === "/api" ||
    urlPath.startsWith("/iclock") ||
    urlPath.startsWith("/webhooks") ||
    urlPath.startsWith("/health") ||
    urlPath === "/live" ||
    urlPath === "/ready" ||
    /\.(json|xml|js|mjs|cjs|css|map|png|jpg|jpeg|webp|gif|svg|ico|woff2?|ttf)$/i.test(urlPath)
  ) {
    return false;
  }

  if (req.xhr || String(req.headers["x-requested-with"] || "").toLowerCase() === "xmlhttprequest") {
    return false;
  }

  const accept = String(req.headers.accept || "").toLowerCase();
  if (!accept.includes("text/html")) return false;
  return req.accepts(["json", "html"]) === "html";
}

/**
 * Generates a self-contained, CSP-friendly, XSS-safe Compass Otter HTML error page
 * served by the Express server for browser HTML 404 / 500 / 503 / 403 error responses.
 */
export function renderCompassOtterErrorHtml(opts: CompassOtterErrorHtmlOptions): string {
  const code = escapeHtml((opts.codeLabel || String(opts.statusCode || 500)).slice(0, 4).toUpperCase());
  const headline = escapeHtml(opts.headline);
  const subcopy = escapeHtml(opts.subcopy);
  const brandName = escapeHtml(opts.brandName || "MasterHRMS");
  const ctaLabel = escapeHtml(opts.ctaLabel || "Take me home");
  const ctaHref = escapeHtml(sanitizeHref(opts.ctaHref, "/"));
  const topActionLabel = escapeHtml(opts.topActionLabel || "Sign in");
  const topActionHref = escapeHtml(sanitizeHref(opts.topActionHref, "/auth"));
  const secondaryLabel = opts.secondaryLabel ? escapeHtml(opts.secondaryLabel) : "";
  const secondaryHref = opts.secondaryHref ? escapeHtml(sanitizeHref(opts.secondaryHref, "/")) : "";
  const requestId = opts.requestId ? escapeHtml(opts.requestId) : "";
  const badgeText = opts.badgeText ? escapeHtml(opts.badgeText) : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${brandName} · ${code} · ${headline}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: #FFFFFF; color: #19140D;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    -webkit-font-smoothing: antialiased; user-select: none;
  }
  .stage-bg {
    position: fixed; inset: 0; z-index: 0;
    background:
      radial-gradient(ellipse 58% 44% at 50% 20%, rgba(255, 244, 204, 0.70) 0%, rgba(255, 238, 186, 0.18) 55%, transparent 78%),
      radial-gradient(ellipse 90% 26% at 50% 80%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0.55) 45%, transparent 75%),
      linear-gradient(180deg, #F0C968 0%, #F3D37F 20%, #F6DD98 38%, #F9E8BC 54%, #FCF4DF 64%, #FFFCF5 71%, #FFFFFF 78%, #FFFFFF 100%);
  }
  .top-header {
    position: fixed; left: 0; right: 0; top: 0;
    max-width: 1280px; margin: 0 auto;
    padding: 28px clamp(20px, 3.2vw, 32px) 0;
    display: flex; align-items: center; justify-content: space-between;
    z-index: 10;
  }
  .brand-mark {
    display: inline-flex; align-items: center; gap: 10px;
    text-decoration: none; color: #0F172A; font-weight: 700; font-size: 20px; letter-spacing: -0.028em;
  }
  .signin {
    display: inline-flex; align-items: center; justify-content: center;
    height: 44px; padding: 0 20px; border-radius: 999px; text-decoration: none;
    background: rgba(255, 255, 255, 0.86); border: 1px solid rgba(15, 23, 42, 0.12);
    backdrop-filter: blur(14px); color: #0F172A; font-size: 13px; font-weight: 600;
    transition: background 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .signin:hover { background: #FFFFFF; transform: translateY(-1px); }
  .stage {
    position: fixed; inset: 0; z-index: 1; pointer-events: none;
    display: flex; align-items: center; justify-content: center;
  }
  .code-backdrop {
    position: absolute; top: 20%; left: 0; right: 0; text-align: center;
    font-size: clamp(132px, 28vw, 370px); font-weight: 900; line-height: 0.9;
    letter-spacing: -0.04em; color: #FFF9EE;
    text-shadow:
      0 2px 0 #F5E7CB, 0 5px 0 #EEDBB5, 0 9px 0 #E5CB9A, 0 13px 0 #DAB97E,
      0 26px 46px rgba(122, 84, 20, 0.24);
    will-change: transform;
  }
  .otter-wrap {
    position: relative; height: min(67vh, 560px); aspect-ratio: 835 / 1624;
    transform-origin: 50% 98%; will-change: transform;
    margin-bottom: 12vh;
  }
  .otter-shadow {
    position: absolute; bottom: 0.4%; left: 50%; transform: translateX(-50%);
    width: 78%; height: 4.5%; border-radius: 999px;
    background: radial-gradient(ellipse at center, rgba(92, 61, 22, 0.42) 0%, rgba(92, 61, 22, 0.14) 55%, transparent 78%);
  }
  .otter-img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .eye-socket {
    position: absolute; width: 16.8%; height: 7.8%; border-radius: 999px; overflow: hidden;
    transform: translate(-50%, -50%);
    background: radial-gradient(circle at 40% 35%, #FAF4EC 0%, #E9DED0 100%);
    box-shadow: inset 0 2px 5px rgba(58, 36, 20, 0.36);
  }
  .eye-socket.left { left: 31.61%; top: 24.43%; }
  .eye-socket.right { left: 68.28%; top: 24.48%; }
  .eye-track { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; will-change: transform; }
  .iris-disc {
    position: relative; height: 86%; aspect-ratio: 1 / 1; border-radius: 999px; overflow: hidden;
    display: flex; align-items: center; justify-content: center;
  }
  .iris-disc img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pupil { position: absolute; width: 54%; height: 54%; border-radius: 999px; background: #180E08; }
  .catch-a { position: absolute; width: 26%; height: 22%; top: 17%; left: 21%; border-radius: 999px; background: rgba(255,255,255,0.95); }
  .catch-b { position: absolute; width: 11%; height: 11%; bottom: 20%; right: 22%; border-radius: 999px; background: rgba(255,255,255,0.55); }
  .eyelid {
    position: absolute; left: 0; right: 0; top: 0; height: 0%;
    background: #78533B; border-bottom: 0 solid #2A190E;
    transition: height 95ms ease;
  }
  .eye-socket.is-blink .eyelid { height: 100%; border-bottom-width: 2px; }
  .bottom-copy {
    position: fixed; left: 0; right: 0; bottom: max(22px, 3vh); z-index: 10;
    display: flex; flex-direction: column; align-items: center; text-align: center; padding: 0 24px;
  }
  .badge {
    display: inline-flex; align-items: center; gap: 6px; margin-bottom: 10px;
    padding: 4px 12px; border-radius: 999px; font-size: 13px; font-weight: 600;
    background: rgba(255, 255, 255, 0.9); color: #334155;
    border: 1px solid rgba(15, 23, 42, 0.12);
  }
  .headline {
    font-size: clamp(28px, 3vw, 42px); font-weight: 700; line-height: 1.08;
    letter-spacing: -0.035em; color: #0F172A; max-width: 680px;
  }
  .subcopy {
    margin-top: 12px; font-size: 16px; line-height: 1.5;
    color: #475569; max-width: 560px;
  }
  .actions { margin-top: 24px; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; }
  .home-cta {
    display: inline-flex; align-items: center; gap: 8px; height: 48px; padding: 0 24px;
    border-radius: 999px; text-decoration: none; color: #FFFFFF; font-size: 16px; font-weight: 600;
    background: #059669;
    transition: background 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .home-cta:hover { background: #047857; transform: translateY(-2px); }
  .home-cta:active { transform: translateY(0) scale(0.98); }
  .sec-cta {
    display: inline-flex; align-items: center; height: 48px; padding: 0 22px; border-radius: 999px;
    text-decoration: none; color: #0F172A; font-size: 16px; font-weight: 600;
    background: #FFFFFF; border: 1px solid rgba(15, 23, 42, 0.14);
    transition: background 0.7s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.7s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .sec-cta:hover { background: #F8FAFC; border-color: rgba(15, 23, 42, 0.28); }
  .req-id {
    margin-top: 12px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 13px; color: #64748B; user-select: text;
  }
</style>
</head>
<body>
  <div class="stage-bg" aria-hidden="true"></div>
  <header class="top-header">
    <a class="brand-mark" href="${ctaHref}">
      <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <circle cx="14" cy="14" r="11.2" stroke="#2A2012" stroke-width="2.5" />
        <path d="M14 6.4 L17.0 14 L14 14 L11.0 14 Z" fill="#C45D14" />
        <path d="M14 21.6 L17.0 14 L14 14 L11.0 14 Z" fill="#2A2012" />
        <circle cx="14" cy="14" r="2.0" fill="#F2D27C" stroke="#2A2012" stroke-width="1.1" />
      </svg>
      <span>${brandName}</span>
    </a>
    <a class="signin" href="${topActionHref}">${topActionLabel}</a>
  </header>

  <div class="stage" aria-hidden="true">
    <div class="code-backdrop" id="code-bg">${code}</div>
    <div class="otter-wrap" id="otter-wrap">
      <div class="otter-shadow"></div>
      <img class="otter-img" src="/assets/error-otter/otter.webp" alt="Compass Otter explorer" />
      <div class="eye-socket left" id="eye-l">
        <div class="eye-track" id="track-l">
          <div class="iris-disc">
            <img src="/assets/error-otter/otter-iris.webp" alt="" />
            <span class="pupil"></span><span class="catch-a"></span><span class="catch-b"></span>
          </div>
        </div>
        <div class="eyelid"></div>
      </div>
      <div class="eye-socket right" id="eye-r">
        <div class="eye-track" id="track-r">
          <div class="iris-disc">
            <img src="/assets/error-otter/otter-iris.webp" alt="" />
            <span class="pupil"></span><span class="catch-a"></span><span class="catch-b"></span>
          </div>
        </div>
        <div class="eyelid"></div>
      </div>
    </div>
  </div>

  <main class="bottom-copy">
    ${badgeText ? `<div class="badge">${badgeText}</div>` : ""}
    <h1 class="headline">${headline}</h1>
    <p class="subcopy">${subcopy}</p>
    <div class="actions">
      <a class="home-cta" id="home-cta" href="${ctaHref}">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10.2 3.2 L5.4 8 L10.2 12.8" />
        </svg>
        <span>${ctaLabel}</span>
      </a>
      ${secondaryLabel ? `<a class="sec-cta" href="${secondaryHref}">${secondaryLabel}</a>` : ""}
    </div>
    ${requestId ? `<div class="req-id">Reference ID: ${requestId}</div>` : ""}
  </main>

<script>
(() => {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;
  const trackL = document.getElementById('track-l');
  const trackR = document.getElementById('track-r');
  const eyeL = document.getElementById('eye-l');
  const eyeR = document.getElementById('eye-r');
  const otter = document.getElementById('otter-wrap');
  const codeBg = document.getElementById('code-bg');
  const cta = document.getElementById('home-cta');

  let tx = 0, ty = 0, cx = 0, cy = 0, hop = 0, hopV = 0, t = 0;
  window.addEventListener('pointermove', (e) => {
    tx = Math.max(-1, Math.min(1, (e.clientX / (window.innerWidth || 1) - 0.5) * 2));
    ty = Math.max(-1, Math.min(1, (e.clientY / (window.innerHeight || 1) - 0.42) * 2));
  }, { passive: true });
  if (cta) {
    cta.addEventListener('click', () => { hopV = 14; });
  }
  function scheduleBlink() {
    setTimeout(() => {
      if (eyeL) eyeL.classList.add('is-blink');
      if (eyeR) eyeR.classList.add('is-blink');
      setTimeout(() => {
        if (eyeL) eyeL.classList.remove('is-blink');
        if (eyeR) eyeR.classList.remove('is-blink');
        scheduleBlink();
      }, 145);
    }, 2600 + Math.random() * 2800);
  }
  scheduleBlink();
  function frame() {
    t += 0.016;
    cx += (tx - cx) * 0.14;
    cy += (ty - cy) * 0.14;
    hopV += (-hop * 0.18 - hopV * 0.22);
    hop += hopV * 0.16;
    const breath = Math.sin(t * 1.75) * 0.006;
    const ex = (cx * 18).toFixed(2);
    const ey = (cy * 13).toFixed(2);
    if (trackL) trackL.style.transform = 'translate(' + ex + '%, ' + ey + '%)';
    if (trackR) trackR.style.transform = 'translate(' + ex + '%, ' + ey + '%)';
    if (otter) {
      otter.style.transform = 'translateY(' + (-Math.max(0, hop)).toFixed(2) + 'px) rotate(' + (cx * 1.6).toFixed(2) + 'deg) scale(' + (1 - breath * 0.3).toFixed(4) + ',' + (1 + breath).toFixed(4) + ')';
    }
    if (codeBg) {
      codeBg.style.transform = 'translate3d(' + (-cx * 14).toFixed(2) + 'px,' + (-cy * 7).toFixed(2) + 'px,0)';
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>`;
}
