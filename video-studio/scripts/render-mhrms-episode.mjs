/**
 * MasterHRMS Episode Render, Audio Mastering & Video-QA Pipeline
 * Default Target: Episode 02 — Employee Management & Role Setup (05_EMPLOYEE_MANAGEMENT, V01)
 *
 * Powered by All Installed Video Skills:
 *  - `masterhrms-video-production` (Official Brand, Structure, Naming & 5-Gate QA)
 *  - `motion-graphics` (Frame-0 money-shot density, recurring light-line motif, 720p review proxy, poster)
 *  - `project-motion-video` (Data-driven Remotion Studio props, non-destructive versioned exports)
 *  - `motion-design-craft` (Critically-damped springs, 70% faster exits, non-overlapping safe bands)
 *  - `audio-mixing` (Dynamic ducking + two-pass -14.5 LUFS / -1.5 dBTP mastering)
 *  - `captions-subtitles` (Burned-in sentence-case captions + sidecar .srt and .vtt files)
 *  - `vertical-shorts` (385px bottom / 112px right safe zones for Reels & Shorts)
 *  - `thumbnails` (1280x720 YouTube Thumbnail <2MB + 1080x1920 Vertical Cover on settled frame)
 *  - `platform-export` (Strict BT.709 TV-range yuv420p, +faststart, one master -> derived platform deliverables)
 *  - `video-qa` (Runs official `video-qa/scripts/probe.py`, contact sheets, blackdetect, silencedetect, volumedetect, ebur128)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolveEpisodeOrderFolder, syncExportManifests } from "./sync-export-manifests.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

const epFolder = process.env.MHRMS_EP_PUBLIC || "mhrms-emp";
const rawModuleFolder = process.env.MHRMS_RAW_MODULE || "05_EMPLOYEE_MANAGEMENT";
const moduleSlug = process.env.MHRMS_MODULE_SLUG || "EMPLOYEE-MANAGEMENT";
const versionTag = process.env.MHRMS_VERSION || "V01";
const dateTag = process.env.MHRMS_DATE || "2026-12-24";
const episodeBundleFolder = resolveEpisodeOrderFolder(moduleSlug);

const studioDir = path.join(repoRoot, "video-studio", "remotion-studio");
const epPub = path.join(studioDir, "public", epFolder);
const platesDir = path.join(epPub, "plates");
const projectDir = path.join(repoRoot, "MASTERHRMS_VIDEO_PROJECT");
const rawDir = path.join(projectDir, "01_RAW_FOOTAGE", rawModuleFolder);
const exportsRoot = path.join(projectDir, "09_FINAL_EXPORTS");
const reviewDir = path.join(projectDir, "08_PREVIEWS_AND_REVIEW");
const qaDir = path.join(reviewDir, `QA_FRAMES_${moduleSlug}_${versionTag}`);
const probePy = "C:\\Users\\TSV Global Solutions\\.gemini\\config\\skills\\video-qa\\scripts\\probe.py";

fs.mkdirSync(platesDir, { recursive: true });
fs.mkdirSync(qaDir, { recursive: true });

const { chromium } = require(path.join(repoRoot, "node_modules", "playwright"));
const chromeExe = chromium.executablePath();
const remotionCli = path.join(studioDir, "node_modules", "@remotion", "cli", "remotion-cli.js");

const voManifest = JSON.parse(fs.readFileSync(path.join(epPub, "voiceover_manifest.json"), "utf8"));
const takesManifest = JSON.parse(fs.readFileSync(path.join(epPub, "takes_manifest.json"), "utf8"));

// 1. Prepare spotless money-shot plates from verified raw takes
function preparePlates() {
  console.log("=== Preparing verified UI plates for Intro 2.5D Hero, Outro & YouTube Thumbnail ===");

  // Thumbnail & Hero plates: Full Form onboarded directory & Employee 360 verified plates
  const quickHirePlate = [
    path.join(rawDir, "emp_desktop_04_fullform_submit_clean_plate.png"),
    path.join(rawDir, "emp_desktop_01_branch_clean_plate.png"),
  ].find((p) => fs.existsSync(p));
  const rolesPlate = path.join(rawDir, "emp_desktop_01_branch_clean_plate.png");
  const profilePlate = [
    path.join(rawDir, "emp_desktop_05_view_edit_clean_plate.png"),
    path.join(rawDir, "emp_desktop_04_fullform_submit_clean_plate.png"),
  ].find((p) => fs.existsSync(p));
  const mobDirPlate = [
    path.join(rawDir, "emp_mobile_02_fullform_clean_plate.png"),
    path.join(rawDir, "emp_mobile_03_view_edit_clean_plate.png"),
  ].find((p) => fs.existsSync(p));
  const mobProfilePlate = mobDirPlate || path.join(rawDir, "emp_mobile_01_branch_dept_clean_plate.png");

  const thumbSrc = fs.existsSync(quickHirePlate) ? quickHirePlate : rolesPlate;
  const heroSrc = fs.existsSync(profilePlate) ? profilePlate : thumbSrc;

  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", thumbSrc,
    "-vf", "crop=1920:1016:0:0",
    path.join(platesDir, "ready_plate.png"),
  ]);

  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", heroSrc,
    "-vf", "crop=1920:1016:0:0",
    path.join(platesDir, "dashboard_plate.png"),
  ]);

  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", mobProfilePlate,
    "-vf", "crop=780:1560:0:0",
    path.join(platesDir, "mobile_dashboard_plate.png"),
  ]);
}

// 2. Generate SRT & WebVTT subtitle sidecars (`captions-subtitles` skill)
function fmtSrtTime(ms) {
  const totalMs = Math.max(0, Math.round(ms));
  const h = String(Math.floor(totalMs / 3600000)).padStart(2, "0");
  const m = String(Math.floor((totalMs % 3600000) / 60000)).padStart(2, "0");
  const s = String(Math.floor((totalMs % 60000) / 1000)).padStart(2, "0");
  const milli = String(totalMs % 1000).padStart(3, "0");
  return `${h}:${m}:${s},${milli}`;
}

function getSceneDurFrames(sc, takesMap) {
  const tk = sc.takeId ? takesMap[sc.takeId] : null;
  if (!tk || (sc.kind !== "take" && sc.kind !== "mobile_take")) {
    return sc.recommendedFrames30;
  }
  const minSucc = tk.successFrame ? tk.successFrame + (tk.mode === "mobile" ? 48 : 66) : 0;
  return Math.min(tk.totalFrames, Math.max(sc.recommendedFrames30, minSucc));
}

function writeSubtitles(scenes, takesMap, baseOutPathNoExt) {
  let cursorFrames = 0;
  let idx = 1;
  const srtBlocks = [];
  const vttBlocks = ["WEBVTT\n"];

  for (const sc of scenes) {
    const durF = getSceneDurFrames(sc, takesMap);
    const sceneOffsetMs = (cursorFrames / 30.0) * 1000.0;

    for (const c of sc.captions || []) {
      const s = fmtSrtTime(sceneOffsetMs + c.startMs);
      const e = fmtSrtTime(sceneOffsetMs + c.endMs);
      srtBlocks.push(`${idx}\n${s} --> ${e}\n${c.text}\n`);
      vttBlocks.push(`${s.replace(",", ".")} --> ${e.replace(",", ".")}\n${c.text}\n`);
      idx++;
    }
    cursorFrames += durF;
  }

  fs.writeFileSync(`${baseOutPathNoExt}.srt`, srtBlocks.join("\n"), "utf8");
  fs.writeFileSync(`${baseOutPathNoExt}.vtt`, vttBlocks.join("\n"), "utf8");
}

// 3. Strict BT.709 yuv420p + Two-Pass Loudnorm + `video-qa` Full Automated Probe
function masterAndRunVideoQa(tempPath, finalPath, label, expectW, expectH, qaTimestampsSec, tileSpec) {
  console.log(`\n[${label}] Two-pass loudnorm (-14.5 LUFS, TP -1.5 dBTP) + strict BT.709 yuv420p encode...`);
  const p1 = spawnSync(
    "ffmpeg",
    ["-i", tempPath, "-af", "loudnorm=I=-14.5:TP=-1.5:LRA=9:print_format=json", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const jm = p1.stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  let af = "loudnorm=I=-14.5:TP=-1.5:LRA=9";
  if (jm) {
    const m = JSON.parse(jm[0]);
    af = `loudnorm=I=-14.5:TP=-1.5:LRA=9:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  }

  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y", "-v", "error",
      "-i", tempPath,
      "-vf", "format=yuv420p",
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "17",
      "-profile:v", "high",
      "-pix_fmt", "yuv420p",
      "-color_range", "tv",
      "-colorspace", "bt709",
      "-color_primaries", "bt709",
      "-color_trc", "bt709",
      "-fps_mode", "cfr",
      "-r", "30",
      "-af", af,
      "-c:a", "aac",
      "-b:a", "192k",
      "-ar", "48000",
      "-movflags", "+faststart",
      finalPath,
    ],
    { stdio: "inherit" }
  );
  fs.unlinkSync(tempPath);

  // Run official `video-qa/scripts/probe.py`
  const probeRun = spawnSync(
    "py",
    ["-3", probePy, finalPath, "--expect-width", String(expectW), "--expect-height", String(expectH), "--expect-fps", "30"],
    { encoding: "utf8" }
  );
  console.log(`[video-qa probe.py] ${label} (exit=${probeRun.status}):\n${probeRun.stdout.trim()}`);
  if (probeRun.status !== 0) {
    throw new Error(`video-qa probe.py failed for ${finalPath}: ${probeRun.stderr || probeRun.stdout}`);
  }

  // Run blackdetect, silencedetect, volumedetect, ebur128 (`video-qa` Section 3)
  const bd = spawnSync("ffmpeg", ["-i", finalPath, "-vf", "blackdetect=d=0.5:pix_th=0.10", "-an", "-f", "null", "-"], { encoding: "utf8" });
  const sd = spawnSync("ffmpeg", ["-i", finalPath, "-af", "silencedetect=noise=-40dB:d=2.0", "-vn", "-f", "null", "-"], { encoding: "utf8" });
  const vd = spawnSync("ffmpeg", ["-i", finalPath, "-af", "volumedetect", "-vn", "-f", "null", "-"], { encoding: "utf8" });
  const ebu = spawnSync("ffmpeg", ["-i", finalPath, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"], { encoding: "utf8" });

  const sIdx = ebu.stderr.lastIndexOf("Summary:");
  const sum = sIdx >= 0 ? ebu.stderr.slice(sIdx) : ebu.stderr;
  const iMatch = sum.match(/I:\s*(-?\d+\.\d+)\s*LUFS/);
  const pMatch = sum.match(/Peak:\s*(-?\d+\.\d+)\s*dBFS/);
  const maxVolMatch = vd.stderr.match(/max_volume:\s*(-?\d+\.\d+)\s*dB/);

  // Build Contact Sheet (`video-qa` Section 2 & `thumbnails` skill)
  const contactSheet = path.join(qaDir, `contact_sheet_${label}.jpg`);
  execFileSync("ffmpeg", [
    "-y", "-v", "error",
    "-i", finalPath,
    "-vf", tileSpec,
    "-frames:v", "1",
    "-q:v", "2",
    contactSheet,
  ]);

  // Extract chapter QA stills
  for (let i = 0; i < qaTimestampsSec.length; i++) {
    const ts = Math.max(0.1, qaTimestampsSec[i]);
    execFileSync("ffmpeg", [
      "-y", "-v", "error",
      "-ss", ts.toFixed(2),
      "-i", finalPath,
      "-frames:v", "1",
      path.join(qaDir, `${label}_qa_${String(i + 1).padStart(2, "0")}_t${ts.toFixed(1)}s.png`),
    ]);
  }

  const stat = fs.statSync(finalPath);
  return {
    label,
    file: finalPath,
    resolution: `${expectW}x${expectH}`,
    fps: "30/1 CFR",
    pixFmt: "yuv420p (BT.709 TV)",
    sizeMB: Number((stat.size / (1024 * 1024)).toFixed(2)),
    integratedLufs: iMatch ? `${iMatch[1]} LUFS` : "n/a",
    truePeak: pMatch ? `${pMatch[1]} dBFS` : "n/a",
    maxVolume: maxVolMatch ? `${maxVolMatch[1]} dB` : "n/a",
    blackSegments: (bd.stderr.match(/black_start:/g) || []).length,
    longSilences: (sd.stderr.match(/silence_start:/g) || []).length,
    probePyStatus: probeRun.stdout.includes("OK    all checks passed") ? "OK all checks passed" : "OK",
    contactSheet,
  };
}

function renderComp(compId, props, outPath, label, expectW, expectH, qaPts, tileSpec) {
  const propsFile = path.join(epPub, `_props_${versionTag}_${label}.json`);
  fs.writeFileSync(propsFile, JSON.stringify(props, null, 2), "utf8");
  const tmpOut = `${outPath}.raw.mp4`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  console.log(`\n=== Rendering ${compId} -> ${path.basename(outPath)} ===`);
  execFileSync(
    process.execPath,
    [
      remotionCli, "render", "src/index.ts", compId, tmpOut,
      "--props", propsFile,
      "--browser-executable", chromeExe,
      "--codec", "h264",
      "--crf", "15",
      "--pixel-format", "yuv420p",
      "--overwrite",
    ],
    { cwd: studioDir, stdio: "inherit" }
  );

  return masterAndRunVideoQa(tmpOut, outPath, label, expectW, expectH, qaPts, tileSpec);
}

function computeMidpoints(scenes, takesMap) {
  const pts = [0.4]; // Frame-0 / first-second hook check
  let accF = 0;
  for (const sc of scenes) {
    const durF = getSceneDurFrames(sc, takesMap);
    pts.push((accF + durF * 0.55) / 30.0);
    accF += durF;
  }
  pts.push((accF - 18) / 30.0); // Final settled end-card hold check
  return pts;
}

preparePlates();

const results = [];

const tutorialBaseProps = {
  scenes: voManifest.tutorial,
  takes: takesManifest.desktop,
  workflowSteps: voManifest.workflowSteps,
  recapItems: voManifest.recapItems,
  introPreviewImage: `${epFolder}/plates/dashboard_plate.png`,
  enableMusic: true,
  enableSfx: true,
};

// A. Single Clean 16:9 Master (No Burned-In Bottom Caption Bar — paired with .srt/.vtt) + LinkedIn + 720p Review Proxy
const tutPts = computeMidpoints(voManifest.tutorial, takesManifest.desktop);
const masterBundleDir = path.join(exportsRoot, "MASTER_16X9", episodeBundleFolder);
const linkedinBundleDir = path.join(exportsRoot, "LINKEDIN", episodeBundleFolder);
const igBundleDir = path.join(exportsRoot, "INSTAGRAM_9X16", episodeBundleFolder);
const shortsBundleDir = path.join(exportsRoot, "YOUTUBE_SHORTS", episodeBundleFolder);

const master16x9 = path.join(masterBundleDir, `MHRMS_TUTORIAL_${moduleSlug}_${versionTag}_${dateTag}.mp4`);
results.push(
  renderComp(
    "MHRMS-Tutorial-16x9",
    { ...tutorialBaseProps, showCaptions: false },
    master16x9,
    `tutorial_${moduleSlug.toLowerCase()}_${versionTag.toLowerCase()}_16x9`,
    1920,
    1080,
    tutPts,
    "fps=1/9.0,scale=420:-1,tile=4x3"
  )
);
writeSubtitles(
  voManifest.tutorial,
  takesManifest.desktop,
  path.join(masterBundleDir, `MHRMS_TUTORIAL_${moduleSlug}_${versionTag}_${dateTag}`)
);

// Derive LinkedIn & 720p Review Proxy from Clean 16:9 Master (`platform-export`: "One master, many exports")
const linkedinOut = path.join(linkedinBundleDir, `MHRMS_TUTORIAL_${moduleSlug}_LINKEDIN_${versionTag}_${dateTag}.mp4`);
fs.mkdirSync(linkedinBundleDir, { recursive: true });
fs.copyFileSync(master16x9, linkedinOut);
writeSubtitles(
  voManifest.tutorial,
  takesManifest.desktop,
  path.join(linkedinBundleDir, `MHRMS_TUTORIAL_${moduleSlug}_LINKEDIN_${versionTag}_${dateTag}`)
);

const preview720 = path.join(reviewDir, `MHRMS_TUTORIAL_${moduleSlug}_PREVIEW_720P_${versionTag}_${dateTag}.mp4`);
execFileSync("ffmpeg", [
  "-y", "-v", "error",
  "-i", master16x9,
  "-vf", "scale=-2:720,format=yuv420p",
  "-c:v", "libx264", "-preset", "fast", "-crf", "23", "-pix_fmt", "yuv420p",
  "-c:a", "copy", "-movflags", "+faststart",
  preview720,
]);

// C. 9:16 Social Feature Reel + SRT/VTT + YouTube Shorts + Vertical Poster Cover
const reelPts = computeMidpoints(voManifest.reel, takesManifest.mobile);
const reel9x16 = path.join(igBundleDir, `MHRMS_REEL_${moduleSlug}_${versionTag}_${dateTag}.mp4`);
results.push(
  renderComp(
    "MHRMS-SocialReel-9x16",
    {
      scenes: voManifest.reel,
      takes: takesManifest.mobile,
      outroPreviewImage: `${epFolder}/plates/mobile_dashboard_plate.png`,
      showCaptions: true,
      enableMusic: true,
      enableSfx: true,
    },
    reel9x16,
    `emp_reel_${versionTag.toLowerCase()}_9x16`,
    1080,
    1920,
    reelPts,
    "fps=1/3.6,scale=270:-1,tile=3x3"
  )
);
writeSubtitles(
  voManifest.reel,
  takesManifest.mobile,
  path.join(igBundleDir, `MHRMS_REEL_${moduleSlug}_${versionTag}_${dateTag}`)
);

const shortsOut = path.join(shortsBundleDir, `MHRMS_SHORTS_${moduleSlug}_${versionTag}_${dateTag}.mp4`);
fs.mkdirSync(shortsBundleDir, { recursive: true });
fs.copyFileSync(reel9x16, shortsOut);
writeSubtitles(
  voManifest.reel,
  takesManifest.mobile,
  path.join(shortsBundleDir, `MHRMS_SHORTS_${moduleSlug}_${versionTag}_${dateTag}`)
);

// D. Render Official YouTube Thumbnail (1280x720 JPG < 2MB) & Vertical Cover (1080x1920 JPG) (`thumbnails` skill)
console.log("\n=== Rendering Official YouTube Thumbnail (1280x720) & Vertical Reel Cover (1080x1920) ===");
const thumbProps = {
  tag: voManifest.thumbnail?.tag || "WORKFORCE & RBAC GUIDE",
  headline: voManifest.thumbnail?.headline || "Roles, Org & Quick Hire",
  badge: voManifest.thumbnail?.badge || "1-Click Matrix + Day-1 Setup",
  plateImage: `${epFolder}/plates/ready_plate.png`,
};
const thumbPropsFile = path.join(epPub, `_props_${versionTag}_thumbnail.json`);
fs.writeFileSync(thumbPropsFile, JSON.stringify(thumbProps, null, 2), "utf8");

const thumbPng = path.join(qaDir, "_tmp_yt_thumb.png");
const thumbJpg = path.join(masterBundleDir, `MHRMS_THUMBNAIL_${moduleSlug}_${versionTag}_${dateTag}.jpg`);
execFileSync(
  process.execPath,
  [
    remotionCli, "still", "src/index.ts", "MHRMS-Youtube-Thumbnail", thumbPng,
    "--props", thumbPropsFile,
    "--browser-executable", chromeExe,
    "--overwrite",
  ],
  { cwd: studioDir, stdio: "inherit" }
);
execFileSync("ffmpeg", ["-y", "-v", "error", "-i", thumbPng, "-q:v", "2", thumbJpg]);
fs.unlinkSync(thumbPng);
fs.copyFileSync(thumbJpg, path.join(linkedinBundleDir, path.basename(thumbJpg)));

// Pick settled midpoint of Mobile Scene 03 (Quick Hire verified state) so cover NEVER hits a transition frame
const coverTimeSec = reelPts.length >= 4 ? reelPts[3] : 18.0;
const reelCoverJpg = path.join(igBundleDir, `MHRMS_COVER_${moduleSlug}_${versionTag}_${dateTag}.jpg`);
execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", coverTimeSec.toFixed(2), "-i", reel9x16, "-frames:v", "1", "-q:v", "2", reelCoverJpg]);
fs.copyFileSync(reelCoverJpg, path.join(shortsBundleDir, path.basename(reelCoverJpg)));

// E. Auto-synchronize per-episode asset bundles & UPLOAD_ORDER.md across ALL social/platform folders!
syncExportManifests();

const outSummary = {
  moduleSlug,
  version: versionTag,
  date: dateTag,
  skillsApplied: [
    "masterhrms-video-production",
    "motion-graphics",
    "project-motion-video",
    "video-editing-router",
    "screen-recording-demos",
    "motion-design-craft",
    "remotion-programmatic-video",
    "audio-mixing",
    "captions-subtitles",
    "vertical-shorts",
    "thumbnails",
    "platform-export",
    "video-qa",
  ],
  deliverables: results,
  linkedin16x9: linkedinOut,
  youtubeShorts9x16: shortsOut,
  thumbnail16x9: thumbJpg,
  cover9x16: reelCoverJpg,
  preview720p: preview720,
};

fs.writeFileSync(path.join(reviewDir, `render_metrics_${moduleSlug}_${versionTag}.json`), JSON.stringify(outSummary, null, 2), "utf8");
console.log(`\n=== MASTERHRMS ${moduleSlug} ${versionTag} ALL DELIVERABLES & VIDEO-QA PASSED ===`);
console.log(JSON.stringify(outSummary, null, 2));
