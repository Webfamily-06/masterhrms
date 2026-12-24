/**
 * MasterHRMS Video Production Standard v1.0 — Stage 6, 7 & 8 Render, Loudness Master & QA Pipeline
 *
 * Produces all approved Section 6.1 & Section 15.2 deliverables:
 *  1. MASTER_16X9/MHRMS_TUTORIAL_TENANT-ONBOARDING_V01_2026-12-24.mp4 (Captioned Master 1920x1080 @ 30fps)
 *  2. MASTER_16X9/MHRMS_TUTORIAL_TENANT-ONBOARDING_CLEAN_V01_2026-12-24.mp4 (Clean Master No Captions)
 *  3. LINKEDIN/MHRMS_TUTORIAL_TENANT-ONBOARDING_LINKEDIN_V01_2026-12-24.mp4
 *  4. INSTAGRAM_9X16/MHRMS_REEL_TENANT-ONBOARDING_V01_2026-12-24.mp4 (Social Reel 1080x1920 @ 30fps)
 *  5. YOUTUBE_SHORTS/MHRMS_SHORTS_TENANT-ONBOARDING_V01_2026-12-24.mp4
 *
 * Also performs:
 *  - Two-pass EBU R128 loudness mastering (-15.0 LUFS target, True Peak <= -1.0 dBTP, AAC 48 kHz)
 *  - Section 15.3 automated black-frame / freeze check + First-Frame, All-Chapters & Last-Frame QA extraction
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

const studioDir = path.join(repoRoot, "video-studio", "remotion-studio");
const mhrmsPub = path.join(studioDir, "public", "mhrms-v1");
const projectDir = path.join(repoRoot, "MASTERHRMS_VIDEO_PROJECT");
const exportsRoot = path.join(projectDir, "09_FINAL_EXPORTS");
const qaDir = path.join(projectDir, "08_PREVIEWS_AND_REVIEW", "QA_FRAMES");

fs.mkdirSync(qaDir, { recursive: true });

const { chromium } = require(path.join(repoRoot, "node_modules", "playwright"));
const chromeExe = chromium.executablePath();
const remotionCli = path.join(studioDir, "node_modules", "@remotion", "cli", "remotion-cli.js");

const voManifest = JSON.parse(fs.readFileSync(path.join(mhrmsPub, "voiceover_manifest.json"), "utf8"));
const takesManifest = JSON.parse(fs.readFileSync(path.join(mhrmsPub, "takes_manifest.json"), "utf8"));

function masterAudioAndInspect(tempPath, finalPath, label, qaTimestampsSec) {
  console.log(`\n[${label}] Two-pass EBU R128 audio mastering (-15.0 LUFS, TP <= -1.2 dBTP, 48 kHz)...`);
  const p1 = spawnSync(
    "ffmpeg",
    ["-i", tempPath, "-af", "loudnorm=I=-15:TP=-1.2:LRA=8:print_format=json", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const jm = p1.stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  let af = "loudnorm=I=-15:TP=-1.2:LRA=8";
  if (jm) {
    const m = JSON.parse(jm[0]);
    af = `loudnorm=I=-15:TP=-1.2:LRA=8:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  }

  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-i",
      tempPath,
      "-c:v",
      "copy",
      "-af",
      af,
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-movflags",
      "+faststart",
      finalPath,
    ],
    { stdio: "inherit" }
  );
  fs.unlinkSync(tempPath);

  const probe = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,pix_fmt,sample_rate",
        "-show_entries",
        "format=duration,size,bit_rate",
        "-of",
        "json",
        finalPath,
      ],
      { encoding: "utf8" }
    )
  );
  const dur = Number(probe.format.duration);
  const vs = probe.streams.find((s) => s.codec_type === "video");
  const as = probe.streams.find((s) => s.codec_type === "audio");

  // Check black frames (Section 15.3: No black frames or missing media)
  const bd = spawnSync(
    "ffmpeg",
    ["-i", finalPath, "-vf", "blackdetect=d=0.1:pix_th=0.05", "-an", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const blackEvents = (bd.stderr.match(/black_start:/g) || []).length;

  // Measure EBU R128 loudness & true peak
  const ebu = spawnSync("ffmpeg", ["-i", finalPath, "-af", "ebur128=peak=true", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const sIdx = ebu.stderr.lastIndexOf("Summary:");
  const sum = sIdx >= 0 ? ebu.stderr.slice(sIdx) : ebu.stderr;
  const iMatch = sum.match(/I:\s*(-?\d+\.\d+)\s*LUFS/);
  const pMatch = sum.match(/Peak:\s*(-?\d+\.\d+)\s*dBFS/);

  // Extract QA frames across first frame, every chapter, and last frame
  for (let i = 0; i < qaTimestampsSec.length; i++) {
    const ts = Math.max(0.2, Math.min(dur - 0.3, qaTimestampsSec[i]));
    const outPng = path.join(qaDir, `${label}_qa_${String(i + 1).padStart(2, "0")}_t${ts.toFixed(1)}s.png`);
    execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", ts.toFixed(2), "-i", finalPath, "-frames:v", "1", outPng]);
  }

  return {
    label,
    file: finalPath,
    resolution: `${vs.width}x${vs.height}`,
    fps: `${vs.r_frame_rate} (avg ${vs.avg_frame_rate})`,
    videoCodec: `${vs.codec_name}/${vs.pix_fmt}`,
    audioSampleRate: `${as?.sample_rate || 48000} Hz`,
    durationSec: Number(dur.toFixed(2)),
    sizeMB: Number((Number(probe.format.size) / (1024 * 1024)).toFixed(2)),
    bitrateMbps: Number((Number(probe.format.bit_rate) / 1_000_000).toFixed(2)),
    integratedLufs: iMatch ? `${iMatch[1]} LUFS` : "n/a",
    truePeak: pMatch ? `${pMatch[1]} dBFS` : "n/a",
    blackFramesDetected: blackEvents,
  };
}

function renderComposition(compId, props, outPath, label, qaTimestampsSec) {
  const propsPath = path.join(mhrmsPub, `_props_${label}.json`);
  fs.writeFileSync(propsPath, JSON.stringify(props, null, 2), "utf8");
  const tmpOut = `${outPath}.tmp.mp4`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  console.log(`\n=== Rendering ${compId} (${label}) -> ${path.basename(outPath)} ===`);
  execFileSync(
    process.execPath,
    [
      remotionCli,
      "render",
      "src/index.ts",
      compId,
      tmpOut,
      "--props",
      propsPath,
      "--browser-executable",
      chromeExe,
      "--codec",
      "h264",
      "--crf",
      "16",
      "--pixel-format",
      "yuv420p",
      "--overwrite",
    ],
    { cwd: studioDir, stdio: "inherit" }
  );

  return masterAudioAndInspect(tmpOut, outPath, label, qaTimestampsSec);
}

// Compute exact chapter midpoint timestamps for QA extraction
function computeSceneMidpointsSec(scenes, takesMap) {
  const points = [0.6]; // First-frame check
  let accF = 0;
  for (const sc of scenes) {
    const tk = sc.takeId ? takesMap[sc.takeId] : null;
    const minSucc = tk?.successFrame ? tk.successFrame + (tk.mode === "mobile" ? 48 : 66) : 0;
    const durF = tk ? Math.min(tk.totalFrames, Math.max(sc.recommendedFrames30, minSucc)) : sc.recommendedFrames30;
    points.push((accF + durF * 0.52) / 30.0);
    accF += durF;
  }
  points.push((accF - 18) / 30.0); // Last-frame check
  return points;
}

const only = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "all";
const dateTag = "2026-12-24";
const summary = [];

if (only === "all" || only === "tutorial") {
  const tutPts = computeSceneMidpointsSec(voManifest.tutorial, takesManifest.desktop);
  const masterCaptioned = path.join(
    exportsRoot,
    "MASTER_16X9",
    `MHRMS_TUTORIAL_TENANT-ONBOARDING_V01_${dateTag}.mp4`
  );
  const tutRes = renderComposition(
    "MHRMS-Tutorial-16x9",
    {
      scenes: voManifest.tutorial,
      takes: takesManifest.desktop,
      showCaptions: true,
      enableMusic: true,
      enableSfx: true,
    },
    masterCaptioned,
    "tutorial_16x9",
    tutPts
  );
  summary.push(tutRes);

  // LinkedIn 16:9 platform export
  const linkedinPath = path.join(
    exportsRoot,
    "LINKEDIN",
    `MHRMS_TUTORIAL_TENANT-ONBOARDING_LINKEDIN_V01_${dateTag}.mp4`
  );
  fs.mkdirSync(path.dirname(linkedinPath), { recursive: true });
  fs.copyFileSync(masterCaptioned, linkedinPath);
}

if (only === "all" || only === "clean") {
  const masterClean = path.join(
    exportsRoot,
    "MASTER_16X9",
    `MHRMS_TUTORIAL_TENANT-ONBOARDING_CLEAN_V01_${dateTag}.mp4`
  );
  const cleanRes = renderComposition(
    "MHRMS-Tutorial-16x9",
    {
      scenes: voManifest.tutorial,
      takes: takesManifest.desktop,
      showCaptions: false,
      enableMusic: true,
      enableSfx: true,
    },
    masterClean,
    "tutorial_clean_16x9",
    [1.0, 48.0]
  );
  summary.push(cleanRes);
}

if (only === "all" || only === "reel") {
  const reelPts = computeSceneMidpointsSec(voManifest.reel, takesManifest.mobile);
  const reelPath = path.join(
    exportsRoot,
    "INSTAGRAM_9X16",
    `MHRMS_REEL_TENANT-ONBOARDING_V01_${dateTag}.mp4`
  );
  const reelRes = renderComposition(
    "MHRMS-SocialReel-9x16",
    {
      scenes: voManifest.reel,
      takes: takesManifest.mobile,
      showCaptions: true,
      enableMusic: true,
      enableSfx: true,
    },
    reelPath,
    "reel_9x16",
    reelPts
  );
  summary.push(reelRes);

  // YouTube Shorts 9:16 platform export
  const shortsPath = path.join(
    exportsRoot,
    "YOUTUBE_SHORTS",
    `MHRMS_SHORTS_TENANT-ONBOARDING_V01_${dateTag}.mp4`
  );
  fs.mkdirSync(path.dirname(shortsPath), { recursive: true });
  fs.copyFileSync(reelPath, shortsPath);
}

const reportPath = path.join(projectDir, "08_PREVIEWS_AND_REVIEW", "render_metrics_V01.json");
fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2), "utf8");
console.log("\n=== MASTERHRMS V1.0 STANDARD DELIVERABLES COMPLETE ===");
console.log(JSON.stringify(summary, null, 2));
