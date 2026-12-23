/**
 * Unified Dual-Format Remotion Pro Render & Broadcast Mastering Orchestrator.
 *
 * Given an episodeId whose raw-blurred master + voiceover already exist:
 *  1. Stages clean blurred raw video into remotion-studio/public/episodes/<id>/
 *  2. Builds exact Remotion props JSON for Model 1 (YouTube 16:9) & Model 2 (Reels/Shorts 9:16)
 *  3. Renders both 60fps H.264 masters using Remotion + Playwright's local Chromium binary
 *  4. Applies FFmpeg broadcast loudness normalization (-14 LUFS, true peak <= -1 dBTP)
 *  5. Extracts QA verification frames and prints full probe + EBU R128 loudness report
 *
 * Usage:
 *   node video-studio/scripts/render-episode.mjs --episode s1-e1-onboarding --script video-studio/scripts/s1-e1-script.json
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

function argVal(flag, fallback = "") {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const episodeId = argVal("--episode", "s1-e1-onboarding");
const scriptPath = path.resolve(repoRoot, argVal("--script", "video-studio/scripts/s1-e1-script.json"));
const onlyMode = argVal("--only", ""); // "youtube" | "reel" | ""

const studioDir = path.join(repoRoot, "video-studio", "remotion-studio");
const rawBlurredDir = path.join(repoRoot, "video-studio", "raw-blurred");
const epPublicDir = path.join(studioDir, "public", "episodes", episodeId);
const exportYtDir = path.join(repoRoot, "video-studio", "exports", "youtube-16x9");
const exportReelDir = path.join(repoRoot, "video-studio", "exports", "reels-9x16");
const qaDir = path.join(repoRoot, "video-studio", "exports", "qa_frames", episodeId);

fs.mkdirSync(epPublicDir, { recursive: true });
fs.mkdirSync(exportYtDir, { recursive: true });
fs.mkdirSync(exportReelDir, { recursive: true });
fs.mkdirSync(qaDir, { recursive: true });

// 1. Copy clean raw-blurred video + telemetry into Remotion public/
const srcBlurredMp4 = path.join(rawBlurredDir, `${episodeId}_raw_blurred.mp4`);
const srcEventsJson = path.join(rawBlurredDir, `${episodeId}.events.json`);
if (!fs.existsSync(srcBlurredMp4)) {
  throw new Error(`Missing raw-blurred master: ${srcBlurredMp4}`);
}
if (!fs.existsSync(srcEventsJson)) {
  throw new Error(`Missing telemetry JSON: ${srcEventsJson}`);
}

const dstBlurredMp4 = path.join(epPublicDir, `${episodeId}_raw_blurred.mp4`);
fs.copyFileSync(srcBlurredMp4, dstBlurredMp4);

const scriptMeta = JSON.parse(fs.readFileSync(scriptPath, "utf8"));
const telemetry = JSON.parse(fs.readFileSync(srcEventsJson, "utf8"));

if (!telemetry.superAdminGuardVerified) {
  throw new Error("SECURITY ABORT: superAdminGuardVerified is false.");
}

// Find local Playwright Chromium so Remotion never needs to download another browser
const { chromium } = require(path.join(repoRoot, "node_modules", "playwright"));
const chromeExe = chromium.executablePath();
if (!fs.existsSync(chromeExe)) {
  throw new Error(`Playwright Chromium not found at ${chromeExe}`);
}

function masterAndVerify(rawRenderPath, finalExportPath, label) {
  // Broadcast loudness mastering (-14 LUFS, true peak <= -1 dBTP) keeping crisp H.264 stream copy
  console.log(`\n[${label}] Mastering audio to -14 LUFS broadcast spec...`);
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-i",
      rawRenderPath,
      "-c:v",
      "copy",
      "-af",
      "loudnorm=I=-14:TP=-1.0:LRA=9",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      finalExportPath,
    ],
    { stdio: "inherit" }
  );
  fs.unlinkSync(rawRenderPath);

  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt",
        "-show_entries",
        "format=duration,size",
        "-of",
        "json",
        finalExportPath,
      ],
      { encoding: "utf8" }
    )
  );
  const dur = Number(probe.format.duration);
  const sizeMB = Number((Number(probe.format.size) / (1024 * 1024)).toFixed(2));
  const vStream = probe.streams.find((s) => s.codec_type === "video");

  // Extract 4 QA verification frames (Intro, Login/Blur beat, Mid Auto-Focus, Outro)
  const fracs = [0.06, 0.25, 0.58, 0.94];
  for (let i = 0; i < fracs.length; i++) {
    const ts = Math.max(0.2, Math.min(dur - 0.2, dur * fracs[i]));
    const pngPath = path.join(qaDir, `${label}_qa_${i + 1}_t${ts.toFixed(1)}s.png`);
    execFileSync("ffmpeg", [
      "-y",
      "-v",
      "error",
      "-ss",
      ts.toFixed(2),
      "-i",
      finalExportPath,
      "-frames:v",
      "1",
      pngPath,
    ]);
  }

  // Measure EBU R128 loudness (read final Summary section, not t=0 frame)
  const ebu = spawnSync(
    "ffmpeg",
    ["-i", finalExportPath, "-af", "ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const summaryIdx = ebu.stderr.lastIndexOf("Summary:");
  const summaryText = summaryIdx >= 0 ? ebu.stderr.slice(summaryIdx) : ebu.stderr;
  const integratedMatch = summaryText.match(/I:\s*(-?\d+\.\d+)\s*LUFS/);
  const peakMatch = summaryText.match(/Peak:\s*(-?\d+\.\d+)\s*dBFS/);

  return {
    label,
    file: finalExportPath,
    resolution: `${vStream.width}x${vStream.height}`,
    fps: vStream.r_frame_rate,
    codec: `${vStream.codec_name}/${vStream.pix_fmt}`,
    durationSec: Number(dur.toFixed(2)),
    sizeMB,
    integratedLufs: integratedMatch ? `${integratedMatch[1]} LUFS` : "n/a",
    truePeak: peakMatch ? `${peakMatch[1]} dBFS` : "n/a",
  };
}

function renderVariant(compId, prefix, outDir, outName) {
  const captions = JSON.parse(fs.readFileSync(path.join(epPublicDir, `${prefix}_captions.json`), "utf8"));
  const timings = JSON.parse(fs.readFileSync(path.join(epPublicDir, `${prefix}_timings.json`), "utf8"));

  const props = {
    episodeId,
    seriesBadge: scriptMeta.seriesBadge,
    title: scriptMeta.title,
    subtitle: scriptMeta.subtitle,
    reelHookTop: scriptMeta.reelHookTop,
    reelHookAccent: scriptMeta.reelHookAccent,
    outroCta: scriptMeta.outroCta,
    nextEpisodeLabel: scriptMeta.nextEpisodeLabel,
    rawVideoFile: `episodes/${episodeId}/${episodeId}_raw_blurred.mp4`,
    voiceoverFile: `episodes/${episodeId}/${prefix}_voiceover.wav`,
    captions,
    timings,
    telemetry,
    enableBgm: true,
    enableSfx: true,
  };

  const propsFile = path.join(epPublicDir, `${prefix}_props.json`);
  fs.writeFileSync(propsFile, JSON.stringify(props, null, 2), "utf8");

  const tempRender = path.join(outDir, `_tmp_${outName}`);
  const finalRender = path.join(outDir, outName);

  console.log(`\n=== Rendering ${compId} -> ${outName} ===`);
  const remotionEntry = path.join(studioDir, "node_modules", "@remotion", "cli", "remotion-cli.js");
  execFileSync(
    process.execPath,
    [
      remotionEntry,
      "render",
      "src/index.ts",
      compId,
      tempRender,
      "--props",
      propsFile,
      "--browser-executable",
      chromeExe,
      "--codec",
      "h264",
      "--crf",
      "17",
      "--pixel-format",
      "yuv420p",
      "--overwrite",
    ],
    { cwd: studioDir, stdio: "inherit" }
  );

  return masterAndVerify(tempRender, finalRender, prefix);
}

const results = [];
if (!onlyMode || onlyMode === "youtube") {
  results.push(
    renderVariant(
      "YoutubeEpisode",
      "youtube",
      exportYtDir,
      `${episodeId}_youtube_16x9_1080p.mp4`
    )
  );
}
if (!onlyMode || onlyMode === "reel") {
  results.push(
    renderVariant(
      "VerticalReel",
      "reel",
      exportReelDir,
      `${episodeId}_reel_9x16_1080x1920.mp4`
    )
  );
}

console.log("\n=== DUAL-FORMAT RENDER & QA SUMMARY ===");
console.log(JSON.stringify({ episodeId, qaFramesDir: qaDir, outputs: results }, null, 2));
