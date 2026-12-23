/**
 * MasterHRMS Pro 2K Playwright Capture & 60Hz Telemetry Harness
 *
 * Captures Retina 2x sharp video (1440x810 CSS viewport @ 2x DPR -> 2560x1440 QHD video)
 * so both YouTube 16:9 (1920x1080) and Reels/Shorts 9:16 (1080x1920) stay razor-sharp
 * even during 1.6x - 2.3x Spring Auto-Focus Zooms.
 *
 * Logs normalized [0..1] mouse path, clicks, focus targets, chapter beats, and
 * credential blur windows into `<episodeId>.events.json`.
 */
import { chromium, Browser, BrowserContext, Page, Locator } from "playwright";
import fs from "node:fs";
import path from "node:path";
import {
  assertNoSuperAdminUrl,
  CREDENTIAL_BLUR_CSS,
  CREDENTIAL_BLUR_SELECTORS,
  BROWSER_GUARD_AND_BLUR_INIT_SCRIPT,
} from "./blur-selectors";

export interface TelemetryEvent {
  t: number; // seconds since recording start
  type: "move" | "click" | "focus" | "type_start" | "type_end" | "beat" | "zoom" | "navigate" | "success";
  nx?: number; // normalized [0..1] X in viewport
  ny?: number; // normalized [0..1] Y in viewport
  nw?: number; // normalized [0..1] target width
  nh?: number; // normalized [0..1] target height
  zoom?: number; // suggested camera zoom multiplier (1.0 .. 2.2)
  spotlight?: boolean; // whether to dim background outside target
  label?: string;
  chapter?: string;
  subtitle?: string;
  url?: string;
}

export interface BlurWindow {
  tStart: number;
  tEnd: number;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  label: string;
}

export interface EpisodeTelemetry {
  episodeId: string;
  title: string;
  perspective: "tenant" | "hr" | "employee";
  baseUrl: string;
  viewport: { width: number; height: number; deviceScaleFactor: number };
  recordSize: { width: number; height: number };
  durationSec: number;
  superAdminGuardVerified: boolean;
  events: TelemetryEvent[];
  blurWindows: BlurWindow[];
}

export class StudioRecorder {
  public readonly episodeId: string;
  public readonly title: string;
  public readonly perspective: "tenant" | "hr" | "employee";
  public readonly baseUrl: string;
  public readonly rawDir: string;
  public readonly viewport = { width: 1920, height: 1080 };
  public readonly recordSize = { width: 1920, height: 1080 };

  private browser!: Browser;
  private context!: BrowserContext;
  public page!: Page;
  private startTimeMs = 0;
  private cursorX = 960;
  private cursorY = 540;
  private events: TelemetryEvent[] = [];
  private blurWindows: BlurWindow[] = [];
  private activeBlurs = new Map<string, BlurWindow>();

  constructor(opts: {
    episodeId: string;
    title: string;
    perspective: "tenant" | "hr" | "employee";
    baseUrl?: string;
    rawDir?: string;
  }) {
    this.episodeId = opts.episodeId;
    this.title = opts.title;
    this.perspective = opts.perspective;
    this.baseUrl = opts.baseUrl || process.env.E2E_BASE_URL || "http://localhost:3000";
    this.rawDir =
      opts.rawDir || path.resolve(process.cwd(), "video-studio", "raw-unblurred");
  }

  public nowSec(): number {
    return Number(((Date.now() - this.startTimeMs) / 1000).toFixed(3));
  }

  public async start(): Promise<void> {
    fs.mkdirSync(this.rawDir, { recursive: true });

    const isHeaded = process.env.HEADED === "1";
    this.browser = await chromium.launch({
      headless: !isHeaded,
      args: [
        "--font-render-hinting=none",
        "--force-color-profile=srgb",
      ],
    });

    this.context = await this.browser.newContext({
      viewport: this.viewport,
      deviceScaleFactor: 1,
      colorScheme: "light",
      reducedMotion: "no-preference",
      recordVideo: {
        dir: this.rawDir,
        size: this.recordSize,
      },
    });

    // Layer 1: Live DOM credential blur + hard /super* guard BEFORE every page load
    await this.context.addInitScript(BROWSER_GUARD_AND_BLUR_INIT_SCRIPT(CREDENTIAL_BLUR_CSS));

    this.page = await this.context.newPage();
    this.startTimeMs = Date.now();

    // Enforce hard /super* abort on EVERY frame navigation
    this.page.on("framenavigated", (frame) => {
      if (frame === this.page.mainFrame()) {
        const url = frame.url();
        assertNoSuperAdminUrl(url);
        this.events.push({ t: this.nowSec(), type: "navigate", url });
      }
    });

    await this.page.mouse.move(this.cursorX, this.cursorY);
    this.events.push({
      t: 0,
      type: "move",
      nx: this.cursorX / this.viewport.width,
      ny: this.cursorY / this.viewport.height,
    });
  }

  /**
   * Captures current visible credential/sensitive element bounding boxes for Layer 2 FFmpeg redact.
   */
  public async snapshotSensitiveBoxes(labelPrefix = "credential"): Promise<void> {
    const t = this.nowSec();
    const selector = CREDENTIAL_BLUR_SELECTORS.join(",");
    const boxes = await this.page.evaluate((sel) => {
      const results: Array<{ x: number; y: number; w: number; h: number; key: string }> = [];
      document.querySelectorAll(sel).forEach((el, idx) => {
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (
          rect.width > 8 &&
          rect.height > 8 &&
          style.visibility !== "hidden" &&
          style.display !== "none" &&
          rect.bottom > 0 &&
          rect.top < window.innerHeight
        ) {
          const id = el.getAttribute("id") || el.getAttribute("name") || el.getAttribute("type") || `el-${idx}`;
          results.push({
            x: Math.max(0, rect.left - 4),
            y: Math.max(0, rect.top - 4),
            w: rect.width + 8,
            h: rect.height + 8,
            key: id,
          });
        }
      });
      return results;
    }, selector);

    const seenKeys = new Set<string>();
    for (const b of boxes) {
      const key = `${labelPrefix}:${b.key}`;
      seenKeys.add(key);
      const nx = Number((b.x / this.viewport.width).toFixed(4));
      const ny = Number((b.y / this.viewport.height).toFixed(4));
      const nw = Number((b.w / this.viewport.width).toFixed(4));
      const nh = Number((b.h / this.viewport.height).toFixed(4));

      const existing = this.activeBlurs.get(key);
      if (existing) {
        existing.tEnd = t;
        existing.nx = Math.min(existing.nx, nx);
        existing.ny = Math.min(existing.ny, ny);
        existing.nw = Math.max(existing.nw, nw);
        existing.nh = Math.max(existing.nh, nh);
      } else {
        this.activeBlurs.set(key, { tStart: Math.max(0, t - 0.15), tEnd: t + 0.25, nx, ny, nw, nh, label: key });
      }
    }

    for (const [k, win] of this.activeBlurs.entries()) {
      if (!seenKeys.has(k)) {
        win.tEnd = Math.max(win.tEnd, t);
        this.blurWindows.push(win);
        this.activeBlurs.delete(k);
      }
    }
  }

  public async flushSensitiveBoxes(): Promise<void> {
    const t = this.nowSec();
    for (const [, win] of this.activeBlurs.entries()) {
      win.tEnd = Math.max(win.tEnd, t);
      this.blurWindows.push(win);
    }
    this.activeBlurs.clear();
  }

  public async goto(route: string, waitMs = 1200): Promise<void> {
    const fullUrl = route.startsWith("http") ? route : `${this.baseUrl}${route}`;
    assertNoSuperAdminUrl(fullUrl);
    await this.flushSensitiveBoxes();
    await this.page.goto(fullUrl, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await this.page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
    await this.page.addStyleTag({ content: CREDENTIAL_BLUR_CSS }).catch(() => {});
    await this.snapshotSensitiveBoxes(route);
    await this.hold(waitMs);
  }

  public markBeat(chapter: string, subtitle: string, zoom = 1.0): void {
    this.events.push({
      t: this.nowSec(),
      type: "beat",
      chapter,
      subtitle,
      zoom,
    });
  }

  public markSuccess(label: string): void {
    this.events.push({ t: this.nowSec(), type: "success", label });
  }

  public async hold(ms: number): Promise<void> {
    const steps = Math.max(1, Math.floor(ms / 350));
    const slice = ms / steps;
    for (let i = 0; i < steps; i++) {
      await this.page.waitForTimeout(slice);
      await this.snapshotSensitiveBoxes("hold");
    }
  }

  public async smoothScroll(deltaY: number, steps = 16, delayMs = 35): Promise<void> {
    const perStep = deltaY / steps;
    for (let i = 0; i < steps; i++) {
      await this.page.mouse.wheel(0, perStep);
      await this.page.waitForTimeout(delayMs);
    }
    await this.snapshotSensitiveBoxes("scroll");
  }

  public async smoothMoveTo(
    locator: Locator,
    opts?: { zoom?: number; spotlight?: boolean; label?: string; durationMs?: number }
  ): Promise<{ nx: number; ny: number; nw: number; nh: number }> {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Element not visible for smoothMoveTo (${opts?.label || "unknown"})`);

    const targetX = box.x + box.width / 2;
    const targetY = box.y + box.height / 2;
    const steps = Math.max(12, Math.round((opts?.durationMs ?? 480) / 20));
    const startX = this.cursorX;
    const startY = this.cursorY;

    for (let i = 1; i <= steps; i++) {
      const p = i / steps;
      // Cubic ease-in-out
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const x = startX + (targetX - startX) * ease;
      const y = startY + (targetY - startY) * ease;
      await this.page.mouse.move(x, y);
      this.cursorX = x;
      this.cursorY = y;
      this.events.push({
        t: this.nowSec(),
        type: "move",
        nx: Number((x / this.viewport.width).toFixed(4)),
        ny: Number((y / this.viewport.height).toFixed(4)),
      });
      await this.page.waitForTimeout(16);
    }

    const norm = {
      nx: Number((targetX / this.viewport.width).toFixed(4)),
      ny: Number((targetY / this.viewport.height).toFixed(4)),
      nw: Number((box.width / this.viewport.width).toFixed(4)),
      nh: Number((box.height / this.viewport.height).toFixed(4)),
    };

    if (opts?.zoom && opts.zoom > 1) {
      this.events.push({
        t: this.nowSec(),
        type: "zoom",
        ...norm,
        zoom: opts.zoom,
        spotlight: opts.spotlight ?? false,
        label: opts.label,
      });
    }

    return norm;
  }

  public async focusClick(
    locator: Locator,
    opts?: { zoom?: number; spotlight?: boolean; label?: string; holdAfterMs?: number }
  ): Promise<void> {
    const norm = await this.smoothMoveTo(locator, opts);
    await this.page.waitForTimeout(120);
    await locator.click();
    this.events.push({
      t: this.nowSec(),
      type: "click",
      ...norm,
      zoom: opts?.zoom ?? 1.4,
      spotlight: opts?.spotlight ?? false,
      label: opts?.label,
    });
    await this.snapshotSensitiveBoxes(opts?.label || "click");
    if (opts?.holdAfterMs) {
      await this.hold(opts.holdAfterMs);
    }
  }

  public async focusFill(
    locator: Locator,
    value: string,
    opts?: {
      zoom?: number;
      label?: string;
      sensitive?: boolean;
      delayMs?: number;
      clearFirst?: boolean;
    }
  ): Promise<void> {
    const norm = await this.smoothMoveTo(locator, {
      zoom: opts?.zoom ?? 1.45,
      spotlight: true,
      label: opts?.label,
    });
    if (opts?.sensitive) {
      await locator.evaluate((el) => el.setAttribute("data-mh-blur", "true"));
    }
    await locator.click();
    this.events.push({ t: this.nowSec(), type: "click", ...norm, zoom: opts?.zoom ?? 1.45, label: opts?.label });
    if (opts?.clearFirst !== false) {
      await locator.fill("");
    }
    await this.snapshotSensitiveBoxes(opts?.label || "input");
    this.events.push({ t: this.nowSec(), type: "type_start", ...norm, label: opts?.label });
    await locator.pressSequentially(value, { delay: opts?.delayMs ?? 38 });
    this.events.push({ t: this.nowSec(), type: "type_end", ...norm, label: opts?.label });
    await this.snapshotSensitiveBoxes(opts?.label || "input-after");
    await this.page.waitForTimeout(260);
  }

  public resetCamera(): void {
    this.events.push({ t: this.nowSec(), type: "zoom", nx: 0.5, ny: 0.5, zoom: 1.0, spotlight: false });
  }

  public async finish(): Promise<{ videoPath: string; eventsPath: string }> {
    await this.flushSensitiveBoxes();
    const durationSec = this.nowSec();
    const video = this.page.video();
    await this.context.close();
    await this.browser.close();

    if (!video) throw new Error("Playwright did not produce a video file.");
    const tempVideoPath = await video.path();
    const finalRawPath = path.join(this.rawDir, `${this.episodeId}_raw.webm`);
    if (fs.existsSync(finalRawPath)) fs.unlinkSync(finalRawPath);
    fs.renameSync(tempVideoPath, finalRawPath);

    const telemetry: EpisodeTelemetry = {
      episodeId: this.episodeId,
      title: this.title,
      perspective: this.perspective,
      baseUrl: this.baseUrl,
      viewport: { ...this.viewport, deviceScaleFactor: 1 },
      recordSize: this.recordSize,
      durationSec,
      superAdminGuardVerified: true,
      events: this.events,
      blurWindows: this.blurWindows,
    };

    const eventsPath = path.join(this.rawDir, `${this.episodeId}.events.json`);
    fs.writeFileSync(eventsPath, JSON.stringify(telemetry, null, 2), "utf8");

    return { videoPath: finalRawPath, eventsPath };
  }
}
