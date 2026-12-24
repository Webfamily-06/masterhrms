/**
 * MasterHRMS Fast-Cut Full Employee Lifecycle 30.00 FPS CFR Recorder (Episode 02 — 05_EMPLOYEE_MANAGEMENT)
 *
 * Records:
 *  - 6 Fast-Cut Desktop 1920x1080 @ 30.00 FPS CFR Takes:
 *      1. emp_desktop_01_branch          (Stage 1: Create Branch `Chennai Tech Campus` / `MAA-02`)
 *      2. emp_desktop_02_department      (Stage 2: Create Department `Cloud Engineering` mapped to `Chennai Tech Campus`)
 *      3. emp_desktop_03_fullform_login  (Stage 3: Full Employee Form Steps 1 & 2 — Identity, Login Email & Password, Branch/Dept)
 *      4. emp_desktop_04_fullform_submit (Stage 4: Full Employee Form Steps 3, 4 & 5 — Contact, Banking, Live Prorated Payslip & Create)
 *      5. emp_desktop_05_view_edit       (Stage 5: View Employee 360 Profile & Edit Employee 5-Step Update)
 *      6. emp_desktop_06_password_delete (Stage 6: Change/Set Employee Login Password & Confirm Delete Employee)
 *  - 4 Fast-Cut Native Mobile 390x844 @ 2x DPR (780x1688) @ 30.00 FPS CFR Social Reel Takes:
 *      1. emp_mobile_01_branch_dept
 *      2. emp_mobile_02_fullform
 *      3. emp_mobile_03_view_edit
 *      4. emp_mobile_04_pass_delete
 *
 * Enforces ZERO Super Admin / Super-06 exposure and ZERO Quick Add / Quick Hire shortcuts.
 */
import { chromium, CDPSession, Locator, Page } from "playwright";
import { execFileSync, spawn, ChildProcessWithoutNullStreams } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { assertNoSuperAdminUrl } from "./blur-selectors";

const BASE_URL = process.env.E2E_BASE_URL || "http://localhost:3000";
const OWNER_EMAIL = "owner@apexnova-demo.test";
const OWNER_PASS = process.env.TUTORIAL_DEMO_PASSWORD || "DemoPass#2026";
const FPS = 30;

const REPO_ROOT = process.cwd();
const RAW_ARCHIVE_DIR = path.join(REPO_ROOT, "MASTERHRMS_VIDEO_PROJECT", "01_RAW_FOOTAGE", "05_EMPLOYEE_MANAGEMENT");
const PUBLIC_EP_DIR = path.join(REPO_ROOT, "video-studio", "remotion-studio", "public", "mhrms-emp");
const PUBLIC_TAKES_DIR = path.join(PUBLIC_EP_DIR, "takes");
const VO_MANIFEST_PATH = path.join(PUBLIC_EP_DIR, "voiceover_manifest.json");

const CLEAN_STUDIO_CSS = `
nextjs-portal,
#__next-build-indicator,
[data-nextjs-toast],
[data-nextjs-dialog-overlay],
[data-nextjs-dev-tools-button],
[data-next-mark],
button[aria-label*="Next.js"],
[data-sonner-toaster],
[data-testid="demo-credentials-box"] {
  display: none !important;
}
::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
::-webkit-scrollbar-thumb {
  background: rgba(15, 23, 42, 0.18);
  border-radius: 99px;
}
`;

interface CursorSample { f: number; nx: number; ny: number; }
interface ClickSample { f: number; nx: number; ny: number; label: string; }
interface ZoomWindow { startF: number; endF: number; nx: number; ny: number; scale: number; }

interface TakeTelemetry {
  takeId: string;
  mode: "desktop" | "mobile";
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  durationSec: number;
  videoFile: string;
  cursor: CursorSample[];
  clicks: ClickSample[];
  zooms: ZoomWindow[];
  successFrame?: number;
  verifiedLabel?: string;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function seedCleanEmployeeBaseline() {
  execFileSync(
    process.execPath,
    [path.join(REPO_ROOT, "video-studio", "scripts", "seed-employee-episode.mjs")],
    { stdio: "inherit" }
  );
}

class CfrTakeRecorder {
  public readonly takeId: string;
  public readonly mode: "desktop" | "mobile";
  public frame = 0;
  public successFrame?: number;
  public verifiedLabel?: string;

  private page: Page;
  private cdp: CDPSession;
  private vpWidth: number;
  private vpHeight: number;
  private outWidth: number;
  private outHeight: number;
  private cursorX: number;
  private cursorY: number;
  private cursorLog: CursorSample[] = [];
  private clickLog: ClickSample[] = [];
  private zoomLog: ZoomWindow[] = [];
  private ffmpeg!: ChildProcessWithoutNullStreams;
  private ffmpegDone!: Promise<void>;
  private outPublicMp4: string;
  private lastFrameBuf: Buffer | null = null;

  constructor(opts: {
    takeId: string;
    mode: "desktop" | "mobile";
    page: Page;
    cdp: CDPSession;
    initCursor?: { x: number; y: number };
  }) {
    this.takeId = opts.takeId;
    this.mode = opts.mode;
    this.page = opts.page;
    this.cdp = opts.cdp;
    this.vpWidth = opts.mode === "desktop" ? 1920 : 390;
    this.vpHeight = opts.mode === "desktop" ? 1080 : 844;
    this.outWidth = opts.mode === "desktop" ? 1920 : 780;
    this.outHeight = opts.mode === "desktop" ? 1080 : 1688;
    this.cursorX = opts.initCursor?.x ?? Math.round(this.vpWidth * 0.48);
    this.cursorY = opts.initCursor?.y ?? Math.round(this.vpHeight * 0.42);

    fs.mkdirSync(PUBLIC_TAKES_DIR, { recursive: true });
    fs.mkdirSync(RAW_ARCHIVE_DIR, { recursive: true });
    this.outPublicMp4 = path.join(PUBLIC_TAKES_DIR, `${this.takeId}.mp4`);
  }

  public getCursor() {
    return { x: this.cursorX, y: this.cursorY };
  }

  public addZoom(startF: number, endF: number, nx: number, ny: number, scale = 1.26) {
    this.zoomLog.push({
      startF: Math.max(0, Math.round(startF)),
      endF: Math.max(startF + 16, Math.round(endF)),
      nx: Number(Math.min(0.88, Math.max(0.12, nx)).toFixed(4)),
      ny: Number(Math.min(0.86, Math.max(0.14, ny)).toFixed(4)),
      scale: Number(Math.min(1.30, Math.max(1.12, scale)).toFixed(3)),
    });
  }

  public async start(): Promise<void> {
    this.ffmpeg = spawn(
      "ffmpeg",
      [
        "-y",
        "-v", "error",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-framerate", String(FPS),
        "-i", "-",
        "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p",
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "14",
        "-pix_fmt", "yuv420p",
        "-color_range", "tv",
        "-colorspace", "bt709",
        "-g", "15",
        "-r", String(FPS),
        "-movflags", "+faststart",
        this.outPublicMp4,
      ],
      { stdio: ["pipe", "pipe", "pipe"] }
    );

    let stderr = "";
    this.ffmpeg.stderr.on("data", (d) => (stderr += d.toString()));
    this.ffmpegDone = new Promise((resolve, reject) => {
      this.ffmpeg.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited ${code} on ${this.takeId}: ${stderr}`));
      });
    });

    await this.page.mouse.move(this.cursorX, this.cursorY);
  }

  public async captureFrame(targetTickMs = 8): Promise<void> {
    const t0 = Date.now();
    assertNoSuperAdminUrl(this.page.url());
    let buf: Buffer | null = null;
    try {
      const shot = (await Promise.race([
        this.cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92 }),
        new Promise<null>((r) => setTimeout(() => r(null), 1200)),
      ])) as { data: string } | null;
      if (shot?.data) {
        buf = Buffer.from(shot.data, "base64");
        this.lastFrameBuf = buf;
      }
    } catch {}
    if (!buf) {
      if (this.lastFrameBuf) {
        buf = this.lastFrameBuf;
      } else {
        buf = await this.page.screenshot({ type: "jpeg", quality: 92 });
        this.lastFrameBuf = buf;
      }
    }

    if (!this.ffmpeg.stdin.write(buf)) {
      await new Promise<void>((res) => this.ffmpeg.stdin.once("drain", () => res()));
    }

    this.cursorLog.push({
      f: this.frame,
      nx: Number((this.cursorX / this.vpWidth).toFixed(4)),
      ny: Number((this.cursorY / this.vpHeight).toFixed(4)),
    });
    this.frame += 1;

    const elapsed = Date.now() - t0;
    if (targetTickMs > elapsed) {
      await this.page.waitForTimeout(targetTickMs - elapsed);
    }
  }

  public async holdFrames(count: number, realtime = false): Promise<void> {
    for (let i = 0; i < count; i++) {
      await this.captureFrame(realtime ? 20 : 4);
    }
  }

  public async smoothScrollBy(deltaY: number, frames = 12): Promise<void> {
    let prev = 0;
    for (let i = 1; i <= frames; i++) {
      const eased = easeInOutCubic(i / frames) * deltaY;
      const step = eased - prev;
      prev = eased;
      await this.page.evaluate((dy) => {
        const dlg = document.querySelector('[role="dialog"][data-state="open"]') as HTMLElement | null;
        if (dlg && dlg.scrollHeight > dlg.clientHeight + 4) {
          dlg.scrollTop += dy;
        } else {
          window.scrollBy(0, dy);
        }
      }, step);
      await this.captureFrame(8);
    }
  }

  public async ensureVisibleSmooth(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
    let box = await locator.boundingBox();
    if (!box) {
      await locator.waitFor({ state: "visible", timeout: 15_000 });
      box = await locator.boundingBox();
    }
    if (!box) throw new Error(`Locator has no boundingBox in ${this.takeId}`);

    const marginTop = 80;
    const marginBot = this.vpHeight - 175; // Clears bottom-right floating Support AI pill completely!
    if (box.y < marginTop || box.y + box.height > marginBot) {
      const targetCenter = box.y + box.height / 2;
      const desiredCenter = this.vpHeight * 0.42;
      const delta = targetCenter - desiredCenter;
      if (Math.abs(delta) > 20) {
        const frames = 10; // Fast-cut scroll!
        let prev = 0;
        for (let i = 1; i <= frames; i++) {
          const eased = easeInOutCubic(i / frames) * delta;
          const step = eased - prev;
          prev = eased;
          await locator.evaluate((el, dy) => {
            let p: HTMLElement | null = el.parentElement;
            while (p && p !== document.body && p !== document.documentElement) {
              const st = window.getComputedStyle(p);
              if ((st.overflowY === "auto" || st.overflowY === "scroll") && p.scrollHeight > p.clientHeight + 4) {
                p.scrollTop += dy;
                return;
              }
              p = p.parentElement;
            }
            window.scrollBy(0, dy);
          }, step);
          await this.captureFrame(8);
        }
        box = (await locator.boundingBox()) || box;
      }
      if (box.y < 48 || box.y + box.height > this.vpHeight - 85) {
        await locator.scrollIntoViewIfNeeded().catch(() => {});
        await this.captureFrame(8);
        box = (await locator.boundingBox()) || box;
      }
    }
    return { x: box.x, y: box.y, width: box.width, height: box.height };
  }

  // Click center of small icon buttons, or left-center of wide buttons so right-edge widgets never intercept
  public async moveTo(locator: Locator, frames = 9): Promise<{ nx: number; ny: number }> {
    const box = await this.ensureVisibleSmooth(locator);
    const offsetX = box.width <= 52 ? box.width * 0.5 : Math.min(box.width * 0.35, 100);
    const tx = Math.max(4, Math.min(this.vpWidth - 4, box.x + offsetX));
    const ty = Math.max(4, Math.min(this.vpHeight - 4, box.y + box.height * 0.5));
    const sx = this.cursorX;
    const sy = this.cursorY;

    for (let i = 1; i <= frames; i++) {
      const e = easeOutCubic(i / frames);
      this.cursorX = Number((sx + (tx - sx) * e).toFixed(2));
      this.cursorY = Number((sy + (ty - sy) * e).toFixed(2));
      await this.page.mouse.move(this.cursorX, this.cursorY);
      await this.captureFrame(8);
    }
    return {
      nx: Number((this.cursorX / this.vpWidth).toFixed(4)),
      ny: Number((this.cursorY / this.vpHeight).toFixed(4)),
    };
  }

  public async clickLocator(
    locator: Locator,
    label: string,
    opts?: { moveFrames?: number; holdBefore?: number; holdAfter?: number }
  ): Promise<{ nx: number; ny: number; clickFrame: number }> {
    const pos = await this.moveTo(locator, opts?.moveFrames ?? 9);
    await this.holdFrames(opts?.holdBefore ?? 2, false);
    const clickFrame = this.frame;
    this.clickLog.push({ f: clickFrame, nx: pos.nx, ny: pos.ny, label });

    if (this.mode === "mobile") {
      await this.page.touchscreen.tap(this.cursorX, this.cursorY);
      await this.captureFrame(10);
    } else {
      await this.page.mouse.down();
      await this.captureFrame(10);
      await this.page.mouse.up();
    }
    await this.holdFrames(opts?.holdAfter ?? 8, true);
    return { ...pos, clickFrame };
  }

  // Brisk fast-cut typing (3-4 chars per frame so forms populate rapidly with zero boring drag)
  public async typeFast(
    locator: Locator,
    value: string,
    label: string,
    opts?: { clearFirst?: boolean; charsPerFrame?: number; registerClick?: boolean }
  ): Promise<{ nx: number; ny: number }> {
    const pos =
      opts?.registerClick === false
        ? await this.moveTo(locator, 6)
        : await this.clickLocator(locator, label, { moveFrames: 7, holdBefore: 1, holdAfter: 2 });
    await locator.focus().catch(() => {});
    if (opts?.clearFirst !== false) {
      await locator.fill("").catch(() => {});
      await this.captureFrame(6);
    }
    const cpf = opts?.charsPerFrame ?? 3;
    for (let i = 0; i < value.length; i += cpf) {
      const chunk = value.slice(i, i + cpf);
      await this.page.keyboard.insertText(chunk);
      await this.captureFrame(6);
    }
    // Ensure controlled React input registers final exact value
    const curVal = await locator.inputValue().catch(() => value);
    if (curVal !== value) {
      await locator.fill(value).catch(() => {});
    }
    await this.holdFrames(3, false);
    return pos;
  }

  public async recordLiveUntil(predicate: () => Promise<boolean>, maxFrames = 300): Promise<boolean> {
    for (let i = 0; i < maxFrames; i++) {
      await this.captureFrame(24);
      if (await predicate().catch(() => false)) {
        return true;
      }
    }
    return false;
  }

  public async finish(minFrames = 90): Promise<TakeTelemetry> {
    if (this.frame < minFrames) {
      await this.holdFrames(minFrames - this.frame, false);
    }
    const platePath = path.join(RAW_ARCHIVE_DIR, `${this.takeId}_clean_plate.png`);
    await this.page.screenshot({ path: platePath }).catch(() => {});

    this.ffmpeg.stdin.end();
    await this.ffmpegDone;

    fs.copyFileSync(this.outPublicMp4, path.join(RAW_ARCHIVE_DIR, `${this.takeId}_30fps_cfr.mp4`));

    const telemetry: TakeTelemetry = {
      takeId: this.takeId,
      mode: this.mode,
      fps: FPS,
      width: this.outWidth,
      height: this.outHeight,
      totalFrames: this.frame,
      durationSec: Number((this.frame / FPS).toFixed(2)),
      videoFile: `mhrms-emp/takes/${this.takeId}.mp4`,
      cursor: this.cursorLog,
      clicks: this.clickLog,
      zooms: this.zoomLog,
      successFrame: this.successFrame,
      verifiedLabel: this.verifiedLabel,
    };

    fs.writeFileSync(path.join(PUBLIC_TAKES_DIR, `${this.takeId}.telemetry.json`), JSON.stringify(telemetry, null, 2), "utf8");
    fs.writeFileSync(path.join(RAW_ARCHIVE_DIR, `${this.takeId}.telemetry.json`), JSON.stringify(telemetry, null, 2), "utf8");
    console.log(`[CFR-30] Finished ${this.takeId}: ${this.frame} frames (${telemetry.durationSec}s), ${this.clickLog.length} clicks`);
    return telemetry;
  }
}

function getTargetFrames(manifest: any, variant: "tutorial" | "reel", sceneId: string, fallbackSec: number): number {
  const list = manifest?.[variant] || [];
  const found = list.find((s: any) => s.id === sceneId);
  return found ? found.recommendedFrames30 + 12 : Math.round(fallbackSec * FPS);
}

async function signInAsWorkspaceOwner(page: Page): Promise<string> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
  const emailInput = page.locator('input[type="email"][placeholder="you@example.com"], input[type="email"]').first();
  const passInput = page.locator('input[autocomplete="current-password"], input[type="password"]').first();
  await emailInput.waitFor({ state: "visible", timeout: 20_000 });
  await page.waitForTimeout(1800);

  await emailInput.click();
  await emailInput.fill("");
  await page.keyboard.type(OWNER_EMAIL, { delay: 8 });
  if ((await emailInput.inputValue()) !== OWNER_EMAIL) {
    await emailInput.fill(OWNER_EMAIL);
  }

  await passInput.click();
  await passInput.fill("");
  await page.keyboard.type(OWNER_PASS, { delay: 8 });
  if ((await passInput.inputValue()) !== OWNER_PASS) {
    await passInput.fill(OWNER_PASS);
  }

  await page.waitForTimeout(250);
  await page.getByRole("button", { name: /^Sign In$/i }).first().click();

  await page.waitForFunction(() => !window.location.pathname.includes("/login"), null, { timeout: 45_000 });
  await page.waitForTimeout(1000);
  assertNoSuperAdminUrl(page.url());
  const u = new URL(page.url());
  return `${u.protocol}//${u.host}`;
}

async function recordDesktopTakes(voManifest: any, resumeMode: "none" | "stage5" | "stage6" = "none"): Promise<Record<string, TakeTelemetry>> {
  console.log(
    resumeMode !== "none"
      ? `\n=== Resuming Desktop from ${resumeMode.toUpperCase()} (Reusing Verified Earlier Takes) ===`
      : "\n=== Seeding Baseline & Recording 6 Fast-Cut Desktop 1920x1080 @ 30fps CFR Takes ==="
  );
  if (resumeMode === "none") {
    seedCleanEmployeeBaseline();
  }

  const browser = await chromium.launch({
    headless: true,
    args: ["--font-render-hinting=none", "--force-color-profile=srgb"],
  });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await context.addInitScript((css) => {
    const apply = () => {
      if (!document.getElementById("mh-studio-clean")) {
        const st = document.createElement("style");
        st.id = "mh-studio-clean";
        st.textContent = css;
        (document.head || document.documentElement).appendChild(st);
      }
      document
        .querySelectorAll("nextjs-portal, #__next-build-indicator, [data-nextjs-toast], [data-nextjs-dev-tools-button]")
        .forEach((el) => el.remove());
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
    else apply();
    new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true });
    setInterval(apply, 150);
  }, CLEAN_STUDIO_CSS);

  const page = await context.newPage();
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) assertNoSuperAdminUrl(f.url());
  });
  const cdp = await context.newCDPSession(page);
  const takes: Record<string, TakeTelemetry> = {};

  try {
    const tenantOrigin = await signInAsWorkspaceOwner(page);
    console.log("Authenticated on tenant origin:", tenantOrigin);

    if (resumeMode === "stage5" || resumeMode === "stage6") {
      const preloadIds = [
        "emp_desktop_01_branch",
        "emp_desktop_02_department",
        "emp_desktop_03_fullform_login",
        "emp_desktop_04_fullform_submit",
        ...(resumeMode === "stage6" ? ["emp_desktop_05_view_edit"] : []),
      ];
      for (const id of preloadIds) {
        takes[id] = JSON.parse(fs.readFileSync(path.join(PUBLIC_TAKES_DIR, `${id}.telemetry.json`), "utf8"));
      }
      await page.goto(`${tenantOrigin}/hr/employees`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => document.body.innerText.includes("Karthik Subramanian"), { timeout: 25_000 });
      await page.waitForTimeout(500);
    } else {
    // =========================================================================
    // STAGE 01: CREATE A BRANCH (/hr/organization/branches)
    // =========================================================================
    console.log("[Desktop Stage 01] Navigating to /hr/organization/branches...");
    await page.goto(`${tenantOrigin}/hr/organization/branches`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Branch/i }).waitFor({ state: "visible", timeout: 25_000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Loading branches"), { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(500);

    const t1Min = getTargetFrames(voManifest, "tutorial", "emp_01_branch", 12.8);
    const rec1 = new CfrTakeRecorder({ takeId: "emp_desktop_01_branch", mode: "desktop", page, cdp, initCursor: { x: 1180, y: 260 } });
    await rec1.start();
    await rec1.holdFrames(32, false); // Window for Stage 1 Kinetic Banner + Blur-to-Focus pull

    await rec1.clickLocator(page.getByRole("button", { name: /Add Branch/i }), "Add Branch", { holdAfter: 10 });
    const bDialog = page.locator('[role="dialog"]');
    await bDialog.waitFor({ state: "visible", timeout: 10_000 });

    const z1Start = rec1.frame;
    await rec1.typeFast(bDialog.getByPlaceholder("e.g. Main Office"), "Chennai Tech Campus", "Branch Name");
    await rec1.typeFast(bDialog.getByPlaceholder("e.g. HQ-01"), "MAA-02", "Branch Code", { registerClick: false });
    await rec1.typeFast(bDialog.getByPlaceholder("branch@company.com"), "chennai@apexnova-demo.test", "Branch Email", { registerClick: false, charsPerFrame: 4 });
    await rec1.typeFast(bDialog.getByPlaceholder("+91 98765 43210"), "+91 44 4810 2200", "Branch Phone", { registerClick: false, charsPerFrame: 4 });
    await rec1.typeFast(bDialog.getByPlaceholder("Street, City, State"), "OMR IT Corridor, Taramani, Chennai", "Branch Address", { registerClick: false, charsPerFrame: 4 });
    rec1.addZoom(z1Start - 4, rec1.frame + 12, 0.50, 0.48, 1.26);

    await rec1.clickLocator(bDialog.getByRole("button", { name: /Create Branch/i }), "Create Branch", { holdAfter: 6 });
    await rec1.recordLiveUntil(
      async () =>
        page.evaluate(
          () => document.body.innerText.includes("Chennai Tech Campus") && !document.querySelector('[role="dialog"]')
        ),
      180
    );
    rec1.successFrame = rec1.frame;
    rec1.verifiedLabel = "Verified: Chennai Tech Campus active";
    await rec1.holdFrames(36, false);
    takes[rec1.takeId] = await rec1.finish(t1Min);

    // =========================================================================
    // STAGE 02: CREATE A DEPARTMENT (/hr/organization/departments)
    // =========================================================================
    console.log("[Desktop Stage 02] Navigating to /hr/organization/departments...");
    await page.goto(`${tenantOrigin}/hr/organization/departments`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Department/i }).waitFor({ state: "visible", timeout: 25_000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Loading departments"), { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(500);

    const t2Min = getTargetFrames(voManifest, "tutorial", "emp_02_department", 10.5);
    const rec2 = new CfrTakeRecorder({ takeId: "emp_desktop_02_department", mode: "desktop", page, cdp, initCursor: { x: 1180, y: 260 } });
    await rec2.start();
    await rec2.holdFrames(32, false); // Window for Stage 2 Kinetic Banner + Blur-to-Focus pull

    await rec2.clickLocator(page.getByRole("button", { name: /Add Department/i }), "Add Department", { holdAfter: 10 });
    const dDialog = page.locator('[role="dialog"]');
    await dDialog.waitFor({ state: "visible", timeout: 10_000 });

    const z2Start = rec2.frame;
    await rec2.typeFast(dDialog.getByPlaceholder("e.g. Human Resources"), "Cloud Engineering", "Department Name");

    const branchCombo = dDialog.locator('button[role="combobox"]').first();
    await rec2.clickLocator(branchCombo, "Select Branch", { holdAfter: 8 });
    const maaOpt = page.locator('[role="option"]').filter({ hasText: /Chennai Tech Campus/i }).first();
    await maaOpt.waitFor({ state: "visible", timeout: 8_000 });
    await rec2.clickLocator(maaOpt, "Branch: Chennai Tech Campus", { holdAfter: 8 });

    await rec2.typeFast(
      dDialog.getByPlaceholder("Brief department summary"),
      "Cloud infrastructure & platform reliability",
      "Department Summary",
      { registerClick: false, charsPerFrame: 4 }
    );
    rec2.addZoom(z2Start - 4, rec2.frame + 10, 0.50, 0.48, 1.26);

    await rec2.clickLocator(dDialog.getByRole("button", { name: /Create Department/i }), "Create Department", { holdAfter: 6 });
    await rec2.recordLiveUntil(
      async () =>
        page.evaluate(
          () => document.body.innerText.includes("Cloud Engineering") && !document.querySelector('[role="dialog"]')
        ),
      180
    );
    rec2.successFrame = rec2.frame;
    rec2.verifiedLabel = "Verified: Cloud Engineering mapped";
    await rec2.holdFrames(34, false);
    takes[rec2.takeId] = await rec2.finish(t2Min);

    // =========================================================================
    // STAGE 03: FULL EMPLOYEE FORM — STEPS 1 & 2 (IDENTITY, LOGIN CREDENTIALS & MAPPING)
    // =========================================================================
    console.log("[Desktop Stage 03] Navigating to /hr/employees -> Full Form...");
    await page.goto(`${tenantOrigin}/hr/employees`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("hr-employee-new-form");
      localStorage.removeItem("hr-employee-new-meta");
      sessionStorage.removeItem("hr-employee-new-form");
      sessionStorage.removeItem("hr-employee-new-meta");
    });
    await page.getByRole("button", { name: /Full Form/i }).or(page.getByRole("link", { name: /Full Form/i })).first().waitFor({ state: "visible", timeout: 25_000 });
    await page.waitForTimeout(500);

    const t3Min = getTargetFrames(voManifest, "tutorial", "emp_03_fullform_login", 15.8);
    const rec3 = new CfrTakeRecorder({ takeId: "emp_desktop_03_fullform_login", mode: "desktop", page, cdp, initCursor: { x: 1420, y: 200 } });
    await rec3.start();
    await rec3.holdFrames(32, false); // Window for Stage 3 Kinetic Banner

    // Launch Full Form (NOT Quick Hire!)
    const fullFormBtn = page.getByRole("link", { name: /Full Form/i }).or(page.getByRole("button", { name: /Full Form/i })).first();
    await rec3.clickLocator(fullFormBtn, "Launch 5-Step Full Form", { holdAfter: 8 });
    await rec3.recordLiveUntil(async () => page.locator("#emp-full-name").isVisible().catch(() => false), 180);

    // Step 1: Personal + Login Username/Email & Initial Password
    const z3a = rec3.frame;
    await rec3.typeFast(page.locator("#emp-full-name"), "Karthik Subramanian", "Full Name");
    await rec3.typeFast(page.locator("#emp-code"), "APEX-204", "Employee Code", { registerClick: false });
    await rec3.typeFast(page.locator("#emp-email"), "karthik.s@apexnova-demo.test", "Login Email", { charsPerFrame: 4 });
    rec3.addZoom(z3a, rec3.frame + 6, 0.52, 0.36, 1.24);

    // Set Initial Portal Password
    const z3Pass = rec3.frame;
    const passLoc = page.locator("#emp-password");
    await rec3.typeFast(passLoc, "Karthik@2026#", "Initial Login Password", { charsPerFrame: 3 });

    const phoneInput = page.locator("#emp-phone input, input#emp-phone, input[placeholder*='98765']").first();
    await rec3.typeFast(phoneInput, "9840277190", "Phone Number", { registerClick: false, charsPerFrame: 4 });

    const dobInput = page.locator("#emp-dob");
    await rec3.moveTo(dobInput, 6);
    await dobInput.fill("1996-08-14");
    await rec3.captureFrame(8);
    rec3.addZoom(z3Pass, rec3.frame + 8, 0.52, 0.56, 1.25);

    // Advance to Step 2 (Employment Details)
    await rec3.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Employment Details", { holdAfter: 10 });
    await page.getByText("Employment Details").first().waitFor({ state: "visible", timeout: 10_000 });
    await page.evaluate(() => window.scrollTo(0, 0));

    // Cascading Branch -> Department selection!
    const z3b = rec3.frame;
    const wizCombos = page.locator("form button[role='combobox']");
    await rec3.clickLocator(wizCombos.nth(0), "Select Branch", { holdAfter: 8 });
    const wizBranchOpt = page.locator('[role="option"]').filter({ hasText: /Chennai Tech Campus/i }).first();
    await wizBranchOpt.waitFor({ state: "visible", timeout: 8_000 });
    await rec3.clickLocator(wizBranchOpt, "Chennai Tech Campus", { holdAfter: 8 });

    await rec3.clickLocator(wizCombos.nth(1), "Select Cascading Department", { holdAfter: 8 });
    const wizDeptOpt = page.locator('[role="option"]').filter({ hasText: /Cloud Engineering/i }).first();
    await wizDeptOpt.waitFor({ state: "visible", timeout: 8_000 });
    await rec3.clickLocator(wizDeptOpt, "Cloud Engineering", { holdAfter: 10 });
    rec3.addZoom(z3b, rec3.frame + 12, 0.52, 0.42, 1.26);

    await rec3.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Contact Info", { holdAfter: 8 });
    await page.locator("#emp-address").waitFor({ state: "visible", timeout: 10_000 });
    takes[rec3.takeId] = await rec3.finish(t3Min);

    // =========================================================================
    // STAGE 04: FULL EMPLOYEE FORM — STEPS 3, 4 (LIVE PAYSLIP) & 5 (CREATE EMPLOYEE)
    // =========================================================================
    console.log("[Desktop Stage 04] Recording Contact, Banking, Live Payslip & Create Employee...");
    await page.evaluate(() => window.scrollTo(0, 0));
    const t4Min = getTargetFrames(voManifest, "tutorial", "emp_04_fullform_submit", 12.8);
    const rec4 = new CfrTakeRecorder({ takeId: "emp_desktop_04_fullform_submit", mode: "desktop", page, cdp, initCursor: rec3.getCursor() });
    await rec4.start();
    await rec4.holdFrames(32, false); // Window for Stage 4 Kinetic Banner

    // Step 3: Contact Info
    await rec4.typeFast(page.locator("#emp-address"), "42 OMR Tech Corridor, Taramani", "Address", { charsPerFrame: 5 });
    await rec4.typeFast(page.locator("#emp-city"), "Chennai", "City", { registerClick: false });
    await rec4.typeFast(page.locator("#emp-pincode"), "600113", "Pincode", { registerClick: false });
    await rec4.typeFast(page.locator("#em-name"), "Divya Subramanian", "Emergency Contact", { registerClick: false, charsPerFrame: 4 });
    await rec4.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Banking & Compensation", { holdAfter: 10 });
    await page.locator("#bank-name").waitFor({ state: "visible", timeout: 10_000 });
    await page.evaluate(() => window.scrollTo(0, 0));

    // Step 4: Banking + Annual CTC + Live Prorated Payslip Preview!
    const z4Bank = rec4.frame;
    await rec4.typeFast(page.locator("#bank-name"), "HDFC Bank", "Bank Name");
    await rec4.typeFast(page.locator("#bank-account"), "5010088412099", "Account Number", { registerClick: false, charsPerFrame: 4 });
    await rec4.typeFast(page.locator("#bank-ifsc"), "HDFC0001234", "IFSC Code", { registerClick: false, charsPerFrame: 4 });
    await rec4.typeFast(page.locator("#emp-pan"), "ABCPS4821K", "PAN", { registerClick: false, charsPerFrame: 4 });
    await rec4.typeFast(page.locator("#emp-salary"), "1440000", "Annual CTC", { charsPerFrame: 3 });
    rec4.addZoom(z4Bank, rec4.frame + 4, 0.38, 0.48, 1.24);

    // Hold briefly & zoom onto right-side Live Prorated First Payslip Preview card!
    const z4Payslip = rec4.frame;
    await rec4.holdFrames(26, true);
    rec4.addZoom(z4Payslip, rec4.frame + 4, 0.76, 0.48, 1.25);

    await rec4.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Documents & Notes", { holdAfter: 10 });
    await page.locator("#emp-onboarding-notes").waitFor({ state: "visible", timeout: 10_000 });

    // Step 5: Onboarding Notes & Create Employee
    await rec4.typeFast(
      page.locator("#emp-onboarding-notes"),
      "Chennai Tech Campus workstation & ESS login provisioned.",
      "Onboarding Notes",
      { charsPerFrame: 5 }
    );
    await rec4.clickLocator(page.getByRole("button", { name: /Create Employee/i }).first(), "Create Employee", { holdAfter: 8 });
    await rec4.recordLiveUntil(
      async () =>
        page.evaluate(
          () => window.location.pathname === "/hr/employees" && document.body.innerText.includes("Karthik Subramanian")
        ),
      320
    );
    rec4.successFrame = rec4.frame;
    rec4.verifiedLabel = "Verified: Karthik Subramanian active";
    await rec4.holdFrames(32, false);
    takes[rec4.takeId] = await rec4.finish(t4Min);
    }

    // =========================================================================
    // STAGE 05: VIEW EMPLOYEE 360 & EDIT EMPLOYEE (/hr/employees/[id] -> /edit)
    // =========================================================================
    if (resumeMode !== "stage6") {
    console.log("[Desktop Stage 05] Recording View Employee 360 & Edit Employee...");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);

    const t5Min = getTargetFrames(voManifest, "tutorial", "emp_05_view_edit", 12.6);
    const rec5 = new CfrTakeRecorder({ takeId: "emp_desktop_05_view_edit", mode: "desktop", page, cdp, initCursor: { x: 1200, y: 620 } });
    await rec5.start();
    await rec5.holdFrames(32, false); // Window for Stage 5 Kinetic Banner

    const view360Btn = page.locator('button[aria-label*="View 360 profile for Karthik Subramanian"]').first();
    await rec5.clickLocator(view360Btn, "View Employee 360 Profile", { holdAfter: 10 });
    await rec5.recordLiveUntil(
      async () =>
        page.evaluate(
          () => window.location.pathname.startsWith("/hr/employees/") && document.body.innerText.includes("Self-Service Enabled")
        ),
      200
    );

    const z5View = rec5.frame;
    await rec5.holdFrames(24, false);
    rec5.addZoom(z5View, rec5.frame + 6, 0.54, 0.46, 1.20);

    // Click Edit Employee
    const editEmpBtn = page.getByRole("button", { name: /Edit Employee/i }).or(page.getByRole("link", { name: /Edit Employee/i })).first();
    await rec5.clickLocator(editEmpBtn, "Edit Employee", { holdAfter: 10 });
    await rec5.recordLiveUntil(async () => page.locator("#firstName").isVisible().catch(() => false), 180);

    // Jump through stepper to Step 4 (Banking/Salary), update Annual CTC to 1560000, jump to Step 5 & click Update Employee!
    const step4Tab = page.locator("nav[aria-label='Progress'] button").filter({ hasText: /Banking/i }).first();
    if (await step4Tab.isVisible().catch(() => false)) {
      // Advance sequentially 1 -> 2 -> 3 -> 4 rapidly via Next button so all steps validate & mark Completed
      for (let s = 1; s <= 3; s++) {
        await rec5.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), `Next Step ${s + 1}`, {
          moveFrames: 6,
          holdAfter: 4,
        });
      }
    }
    const salaryEdit = page.locator("#salary");
    if (await salaryEdit.isVisible().catch(() => false)) {
      const z5Sal = rec5.frame;
      await rec5.typeFast(salaryEdit, "1560000", "Updated Annual CTC");
      rec5.addZoom(z5Sal, rec5.frame + 8, 0.48, 0.52, 1.25);
    }
    await rec5.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Finalize Edit", { moveFrames: 6, holdAfter: 6 });
    await rec5.clickLocator(page.getByRole("button", { name: /Update Employee/i }).first(), "Update Employee", { holdAfter: 8 });
    await rec5.recordLiveUntil(
      async () =>
        page.evaluate(
          () => !window.location.pathname.endsWith("/edit") && document.body.innerText.includes("Karthik Subramanian")
        ),
      220
    );
    rec5.successFrame = rec5.frame;
    rec5.verifiedLabel = "Verified: Employee 360 record updated";
    await rec5.holdFrames(28, false);
    takes[rec5.takeId] = await rec5.finish(t5Min);
    }

    // =========================================================================
    // STAGE 06: SET / RESET LOGIN PASSWORD & DELETE EMPLOYEE (/hr/employees)
    // =========================================================================
    console.log("[Desktop Stage 06] Navigating to /hr/employees -> Set Password & Delete Employee...");
    await page.goto(`${tenantOrigin}/hr/employees`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.innerText.includes("Karthik Subramanian"), { timeout: 20_000 });
    await page.evaluate(() => window.scrollTo(0, 320));
    await page.waitForTimeout(500);

    const t6Min = getTargetFrames(voManifest, "tutorial", "emp_06_password_delete", 11.4);
    const rec6 = new CfrTakeRecorder({ takeId: "emp_desktop_06_password_delete", mode: "desktop", page, cdp, initCursor: { x: 1320, y: 580 } });
    await rec6.start();
    await rec6.holdFrames(32, false); // Window for Stage 6 Kinetic Banner

    // 1) Open Change Password modal
    const passBtn = page.locator('button[aria-label*="Change password for Karthik Subramanian"]').first();
    await rec6.clickLocator(passBtn, "Set Employee Password", { holdAfter: 10 });
    const pDialog = page.locator('[role="dialog"]').filter({ hasText: /Password/i }).last();
    await pDialog.waitFor({ state: "visible", timeout: 10_000 });

    const z6Pass = rec6.frame;
    await rec6.typeFast(pDialog.locator("input").nth(0), "Secure@2026#", "New Login Password");
    await rec6.typeFast(pDialog.locator("input").nth(1), "Secure@2026#", "Confirm Password", { registerClick: false });
    rec6.addZoom(z6Pass - 4, rec6.frame + 10, 0.50, 0.48, 1.28);

    await rec6.clickLocator(pDialog.getByRole("button", { name: /^Save$/i }), "Save Password", { holdAfter: 8 });
    await rec6.recordLiveUntil(async () => !(await pDialog.isVisible().catch(() => false)), 150);
    await rec6.holdFrames(12, false);

    // 2) Open Delete Employee modal & Confirm Delete!
    const delBtn = page.locator('button[aria-label*="Delete Karthik Subramanian"]').first();
    await rec6.clickLocator(delBtn, "Delete Employee", { holdAfter: 10 });
    const delDialog = page.locator('[role="dialog"]').filter({ hasText: /Delete Employee/i }).last();
    await delDialog.waitFor({ state: "visible", timeout: 10_000 });

    const z6Del = rec6.frame;
    await rec6.holdFrames(14, false);
    rec6.addZoom(z6Del - 4, rec6.frame + 16, 0.50, 0.48, 1.28);
    await rec6.clickLocator(delDialog.getByRole("button", { name: /Confirm Delete/i }), "Confirm Delete", { holdAfter: 8 });

    await rec6.recordLiveUntil(
      async () =>
        page.evaluate(
          () => !document.body.innerText.includes("Karthik Subramanian") && !document.querySelector('[role="dialog"]')
        ),
      200
    );
    rec6.successFrame = rec6.frame;
    rec6.verifiedLabel = "Verified: Credentials & Clean Deletion";
    await rec6.holdFrames(32, false);
    takes[rec6.takeId] = await rec6.finish(t6Min);
  } finally {
    await context.close();
    await browser.close();
  }

  return takes;
}

async function recordMobileTakes(voManifest: any): Promise<Record<string, TakeTelemetry>> {
  console.log("\n=== Seeding Baseline & Recording 4 Fast-Cut Native Mobile 9:16 @ 30fps CFR Takes ===");
  seedCleanEmployeeBaseline();

  const browser = await chromium.launch({
    headless: true,
    args: ["--font-render-hinting=none", "--force-color-profile=srgb"],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await context.addInitScript((css) => {
    const apply = () => {
      if (!document.getElementById("mh-studio-clean")) {
        const st = document.createElement("style");
        st.id = "mh-studio-clean";
        st.textContent = css;
        (document.head || document.documentElement).appendChild(st);
      }
      document
        .querySelectorAll("nextjs-portal, #__next-build-indicator, [data-nextjs-toast], [data-nextjs-dev-tools-button]")
        .forEach((el) => el.remove());
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
    else apply();
    new MutationObserver(apply).observe(document.documentElement, { childList: true, subtree: true });
    setInterval(apply, 150);
  }, CLEAN_STUDIO_CSS);

  const page = await context.newPage();
  page.on("framenavigated", (f) => {
    if (f === page.mainFrame()) assertNoSuperAdminUrl(f.url());
  });
  const cdp = await context.newCDPSession(page);
  const takes: Record<string, TakeTelemetry> = {};

  try {
    const tenantOrigin = await signInAsWorkspaceOwner(page);

    // --- MOBILE STAGE 01: Create Branch + Create Cascading Department ---
    console.log("[Mobile Stage 01] Recording Mobile Branch & Department...");
    await page.goto(`${tenantOrigin}/hr/organization/branches`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Branch/i }).waitFor({ state: "visible", timeout: 25_000 });
    await page.waitForTimeout(500);

    const m1Min = getTargetFrames(voManifest, "reel", "emp_reel_01_branch_dept", 7.2);
    const m1 = new CfrTakeRecorder({ takeId: "emp_mobile_01_branch_dept", mode: "mobile", page, cdp });
    await m1.start();
    await m1.holdFrames(24, false); // Window for Mobile Stage 1 Banner

    await m1.clickLocator(page.getByRole("button", { name: /Add Branch/i }), "Add Branch", { holdAfter: 8 });
    const mbDlg = page.locator('[role="dialog"]');
    await mbDlg.waitFor({ state: "visible", timeout: 10_000 });
    await m1.typeFast(mbDlg.getByPlaceholder("e.g. Main Office"), "Chennai Tech Campus", "Branch Name", { charsPerFrame: 4 });
    await m1.typeFast(mbDlg.getByPlaceholder("e.g. HQ-01"), "MAA-02", "Code", { registerClick: false });
    await m1.clickLocator(mbDlg.getByRole("button", { name: /Create Branch/i }), "Create Branch", { holdAfter: 8 });
    await m1.recordLiveUntil(
      async () => page.evaluate(() => document.body.innerText.includes("Chennai Tech Campus") && !document.querySelector('[role="dialog"]')),
      140
    );

    // Fast-cut straight to Departments & map Cloud Engineering -> Chennai Tech Campus
    await page.goto(`${tenantOrigin}/hr/organization/departments`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /Add Department/i }).waitFor({ state: "visible", timeout: 20_000 });
    await m1.captureFrame(8);
    await m1.clickLocator(page.getByRole("button", { name: /Add Department/i }), "Add Department", { holdAfter: 8 });
    const mdDlg = page.locator('[role="dialog"]');
    await mdDlg.waitFor({ state: "visible", timeout: 10_000 });
    await m1.typeFast(mdDlg.getByPlaceholder("e.g. Human Resources"), "Cloud Engineering", "Department Name", { charsPerFrame: 4 });
    await m1.clickLocator(mdDlg.locator('button[role="combobox"]').first(), "Select Branch", { holdAfter: 6 });
    const mBranchOpt = page.locator('[role="option"]').filter({ hasText: /Chennai Tech Campus/i }).first();
    if (await mBranchOpt.isVisible().catch(() => false)) {
      await m1.clickLocator(mBranchOpt, "Chennai Tech Campus", { holdAfter: 6 });
    }
    await m1.clickLocator(mdDlg.getByRole("button", { name: /Create Department/i }), "Create Department", { holdAfter: 8 });
    await m1.recordLiveUntil(
      async () => page.evaluate(() => document.body.innerText.includes("Cloud Engineering") && !document.querySelector('[role="dialog"]')),
      140
    );
    await m1.smoothScrollBy(240, 10);
    m1.successFrame = m1.frame;
    m1.verifiedLabel = "Verified: Branch & Dept Live";
    await m1.holdFrames(22, false);
    takes[m1.takeId] = await m1.finish(m1Min);

    // --- MOBILE STAGE 02: 5-Step Full Employee Form + Login Password + Create ---
    console.log("[Mobile Stage 02] Recording Mobile 5-Step Full Form & Login...");
    await page.goto(`${tenantOrigin}/hr/employees/new`, { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      localStorage.removeItem("hr-employee-new-form");
      localStorage.removeItem("hr-employee-new-meta");
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#emp-full-name").waitFor({ state: "visible", timeout: 25_000 });
    await page.waitForTimeout(400);

    const m2Min = getTargetFrames(voManifest, "reel", "emp_reel_02_fullform", 10.2);
    const m2 = new CfrTakeRecorder({ takeId: "emp_mobile_02_fullform", mode: "mobile", page, cdp });
    await m2.start();
    await m2.holdFrames(24, false); // Window for Mobile Stage 2 Banner

    await m2.typeFast(page.locator("#emp-full-name"), "Karthik Subramanian", "Full Name", { charsPerFrame: 4 });
    await m2.typeFast(page.locator("#emp-code"), "APEX-204", "Code", { registerClick: false });
    await m2.typeFast(page.locator("#emp-email"), "karthik.s@apexnova-demo.test", "Login Email", { registerClick: false, charsPerFrame: 5 });
    await m2.typeFast(page.locator("#emp-password"), "Karthik@2026#", "Login Password", { charsPerFrame: 4 });
    const mPhone = page.locator("#emp-phone input, input#emp-phone, input[placeholder*='98765']").first();
    await m2.typeFast(mPhone, "9840277190", "Phone", { registerClick: false, charsPerFrame: 5 });
    await page.locator("#emp-dob").fill("1996-08-14");
    await m2.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Employment", { holdAfter: 8 });

    // Step 2: Cascading Branch -> Dept
    const mCombos = page.locator("form button[role='combobox']");
    await m2.clickLocator(mCombos.nth(0), "Select Branch", { holdAfter: 6 });
    const mbOpt = page.locator('[role="option"]').filter({ hasText: /Chennai Tech Campus/i }).first();
    if (await mbOpt.isVisible().catch(() => false)) {
      await m2.clickLocator(mbOpt, "Chennai Tech Campus", { holdAfter: 6 });
    }
    await m2.clickLocator(mCombos.nth(1), "Select Dept", { holdAfter: 6 });
    const mdOpt = page.locator('[role="option"]').filter({ hasText: /Cloud Engineering/i }).first();
    if (await mdOpt.isVisible().catch(() => false)) {
      await m2.clickLocator(mdOpt, "Cloud Engineering", { holdAfter: 6 });
    }
    await m2.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Contact", { holdAfter: 6 });

    // Step 3 -> Step 4 (CTC) -> Step 5 (Create Employee)
    await page.locator("#emp-city").fill("Chennai");
    await page.locator("#emp-pincode").fill("600113");
    await m2.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Banking", { holdAfter: 6 });
    await m2.typeFast(page.locator("#emp-salary"), "1440000", "Annual CTC", { charsPerFrame: 4 });
    await m2.holdFrames(14, true);
    await m2.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), "Next: Documents", { holdAfter: 6 });
    await m2.clickLocator(page.getByRole("button", { name: /Create Employee/i }).first(), "Create Employee", { holdAfter: 8 });

    await m2.recordLiveUntil(
      async () => page.evaluate(() => window.location.pathname === "/hr/employees" && document.body.innerText.includes("Karthik Subramanian")),
      300
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    m2.successFrame = m2.frame;
    m2.verifiedLabel = "Verified: Full Form Hired";
    await m2.holdFrames(22, false);
    takes[m2.takeId] = await m2.finish(m2Min);

    // --- MOBILE STAGE 03: View Employee 360 & Edit Employee ---
    console.log("[Mobile Stage 03] Recording Mobile View & Edit Employee...");
    const mGridBtn = page.locator('button[aria-label="Grid View"]').first();
    if (await mGridBtn.isVisible().catch(() => false)) {
      await mGridBtn.click();
      await page.waitForTimeout(400);
    }

    const m3Min = getTargetFrames(voManifest, "reel", "emp_reel_03_view_edit", 6.9);
    const m3 = new CfrTakeRecorder({ takeId: "emp_mobile_03_view_edit", mode: "mobile", page, cdp });
    await m3.start();
    await m3.holdFrames(24, false); // Window for Mobile Stage 3 Banner

    const mViewBtn = page.locator('button[aria-label*="View 360 profile for Karthik Subramanian"]').first();
    await m3.clickLocator(mViewBtn, "View Employee 360", { holdAfter: 10 });
    await m3.recordLiveUntil(
      async () => page.evaluate(() => window.location.pathname.startsWith("/hr/employees/") && document.body.innerText.includes("Karthik")),
      180
    );
    await m3.holdFrames(20, false);

    const mEditBtn = page.getByRole("button", { name: /Edit Employee/i }).or(page.getByRole("link", { name: /Edit Employee/i })).first();
    await m3.clickLocator(mEditBtn, "Edit Employee", { holdAfter: 10 });
    await m3.recordLiveUntil(async () => page.locator("#firstName").isVisible().catch(() => false), 160);
    for (let s = 1; s <= 4; s++) {
      await m3.clickLocator(page.getByRole("button", { name: /^Next$/i }).first(), `Step ${s + 1}`, { moveFrames: 5, holdAfter: 3 });
    }
    await m3.clickLocator(page.getByRole("button", { name: /Update Employee/i }).first(), "Update Employee", { holdAfter: 8 });
    await m3.recordLiveUntil(async () => page.evaluate(() => !window.location.pathname.endsWith("/edit")), 180);
    m3.successFrame = m3.frame;
    m3.verifiedLabel = "Verified: 360 Updated";
    await m3.holdFrames(20, false);
    takes[m3.takeId] = await m3.finish(m3Min);

    // --- MOBILE STAGE 04: Reset Login Password & Delete Employee ---
    console.log("[Mobile Stage 04] Recording Mobile Set Password & Delete Employee...");
    await page.goto(`${tenantOrigin}/hr/employees`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.body.innerText.includes("Karthik Subramanian"), { timeout: 20_000 });
    const mGridBtn2 = page.locator('button[aria-label="Grid View"]').first();
    if (await mGridBtn2.isVisible().catch(() => false)) {
      await mGridBtn2.click();
      await page.waitForTimeout(400);
    }

    const m4Min = getTargetFrames(voManifest, "reel", "emp_reel_04_pass_delete", 6.1);
    const m4 = new CfrTakeRecorder({ takeId: "emp_mobile_04_pass_delete", mode: "mobile", page, cdp });
    await m4.start();
    await m4.holdFrames(24, false); // Window for Mobile Stage 4 Banner

    const mPassBtn = page.locator('button[aria-label*="Change password for Karthik Subramanian"]').first();
    await m4.clickLocator(mPassBtn, "Change Password", { holdAfter: 8 });
    const mpDlg = page.locator('[role="dialog"]').filter({ hasText: /Password/i }).last();
    await mpDlg.waitFor({ state: "visible", timeout: 10_000 });
    await m4.typeFast(mpDlg.locator("input").nth(0), "Secure@2026#", "New Password", { charsPerFrame: 4 });
    await m4.typeFast(mpDlg.locator("input").nth(1), "Secure@2026#", "Confirm", { registerClick: false, charsPerFrame: 4 });
    await m4.clickLocator(mpDlg.getByRole("button", { name: /^Save$/i }), "Save Password", { holdAfter: 8 });
    await m4.recordLiveUntil(async () => !(await mpDlg.isVisible().catch(() => false)), 140);

    const mDelBtn = page.locator('button[aria-label*="Delete Karthik Subramanian"]').first();
    await m4.clickLocator(mDelBtn, "Delete Employee", { holdAfter: 8 });
    const mDelDlg = page.locator('[role="dialog"]').filter({ hasText: /Delete Employee/i }).last();
    await mDelDlg.waitFor({ state: "visible", timeout: 10_000 });
    await m4.clickLocator(mDelDlg.getByRole("button", { name: /Confirm Delete/i }), "Confirm Delete", { holdAfter: 8 });
    await m4.recordLiveUntil(
      async () => page.evaluate(() => !document.body.innerText.includes("Karthik Subramanian") && !document.querySelector('[role="dialog"]')),
      180
    );
    m4.successFrame = m4.frame;
    m4.verifiedLabel = "Verified: Lifecycle Complete";
    await m4.holdFrames(22, false);
    takes[m4.takeId] = await m4.finish(m4Min);
  } finally {
    await context.close();
    await browser.close();
  }

  return takes;
}

function loadExistingDesktopTakes(): Record<string, TakeTelemetry> {
  const ids = [
    "emp_desktop_01_branch",
    "emp_desktop_02_department",
    "emp_desktop_03_fullform_login",
    "emp_desktop_04_fullform_submit",
    "emp_desktop_05_view_edit",
    "emp_desktop_06_password_delete",
  ];
  const out: Record<string, TakeTelemetry> = {};
  for (const id of ids) {
    const p = path.join(PUBLIC_TAKES_DIR, `${id}.telemetry.json`);
    if (!fs.existsSync(p)) {
      throw new Error(`Missing desktop telemetry ${p}; run without --mobile-only`);
    }
    out[id] = JSON.parse(fs.readFileSync(p, "utf8"));
  }
  return out;
}

async function main() {
  const voManifest = JSON.parse(fs.readFileSync(VO_MANIFEST_PATH, "utf8"));
  const mobileOnly = process.argv.includes("--mobile-only");
  const resumeMode: "none" | "stage5" | "stage6" = process.argv.includes("--resume-stage6")
    ? "stage6"
    : process.argv.includes("--resume-stage5")
    ? "stage5"
    : "none";
  const desktop = mobileOnly ? loadExistingDesktopTakes() : await recordDesktopTakes(voManifest, resumeMode);
  const mobile = await recordMobileTakes(voManifest);

  const combined = { desktop, mobile };
  fs.writeFileSync(path.join(PUBLIC_EP_DIR, "takes_manifest.json"), JSON.stringify(combined, null, 2), "utf8");
  fs.writeFileSync(path.join(RAW_ARCHIVE_DIR, "takes_manifest.json"), JSON.stringify(combined, null, 2), "utf8");
  console.log("\n=== ALL EPISODE 02 FULL EMPLOYEE LIFECYCLE DESKTOP & MOBILE 30.00 FPS CFR TAKES RECORDED ===");
}

main().catch((err) => {
  console.error("Record Employee Takes Failed:", err);
  process.exit(1);
});
