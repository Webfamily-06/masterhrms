/**
 * V2 Flagship Dual-Format 60fps Cinematic Render + Two-Pass Broadcast Mastering (-14.0 LUFS).
 *
 * Renders BOTH:
 *  - Model 1: YouTube 16:9 (1920x1080 @ 60fps, CRF 16, Desktop 2x Retina 3D Showcase)
 *  - Model 2: Instagram Reels / Shorts 9:16 (1080x1920 @ 60fps, CRF 16, Native Mobile iPhone 15 Pro)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

const episodeId = "s1-e1-v2";
const studioDir = path.join(repoRoot, "video-studio", "remotion-studio");
const epPublicDir = path.join(studioDir, "public", "episodes", episodeId);
const exportYtDir = path.join(repoRoot, "video-studio", "exports", "youtube-16x9");
const exportReelDir = path.join(repoRoot, "video-studio", "exports", "reels-9x16");
const qaDir = path.join(repoRoot, "video-studio", "exports", "qa_frames", episodeId);

fs.mkdirSync(exportYtDir, { recursive: true });
fs.mkdirSync(exportReelDir, { recursive: true });
fs.mkdirSync(qaDir, { recursive: true });

const { chromium } = require(path.join(repoRoot, "node_modules", "playwright"));
const chromeExe = chromium.executablePath();
const remotionEntry = path.join(studioDir, "node_modules", "@remotion", "cli", "remotion-cli.js");

function twoPassLoudnormAndQa(rawRenderPath, finalExportPath, label) {
  console.log(`\n[${label}] Running true TWO-PASS EBU R128 loudnorm (-14.0 LUFS, TP <= -1.0 dBTP)...`);
  const pass1 = spawnSync(
    "ffmpeg",
    ["-i", rawRenderPath, "-af", "loudnorm=I=-14:TP=-1.0:LRA=9:print_format=json", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const jsonMatch = pass1.stderr.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
  let af = "loudnorm=I=-14:TP=-1.0:LRA=9";
  if (jsonMatch) {
    const m = JSON.parse(jsonMatch[0]);
    af = `loudnorm=I=-14:TP=-1.0:LRA=9:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  }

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
      af,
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
  const vStream = probe.streams.find((s) => s.codec_type === "video");

  // Extract 5 crisp QA frames across the full arc (Hook, Profile, Locale, 100% Payoff, Tour/Finale)
  const fracs = [0.05, 0.25, 0.48, 0.72, 0.92];
  for (let i = 0; i < fracs.length; i++) {
    const ts = Math.max(0.2, Math.min(dur - 0.2, dur * fracs[i]));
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
      path.join(qaDir, `${label}_qa_${i + 1}_t${ts.toFixed(1)}s.png`),
    ]);
  }

  const ebu = spawnSync("ffmpeg", ["-i", finalExportPath, "-af", "ebur128=peak=true", "-f", "null", "-"], {
    encoding: "utf8",
  });
  const sIdx = ebu.stderr.lastIndexOf("Summary:");
  const sum = sIdx >= 0 ? ebu.stderr.slice(sIdx) : ebu.stderr;
  const iMatch = sum.match(/I:\s*(-?\d+\.\d+)\s*LUFS/);
  const pMatch = sum.match(/Peak:\s*(-?\d+\.\d+)\s*dBFS/);

  return {
    label,
    file: finalExportPath,
    resolution: `${vStream.width}x${vStream.height}`,
    fps: vStream.r_frame_rate,
    codec: `${vStream.codec_name}/${vStream.pix_fmt}`,
    durationSec: Number(dur.toFixed(2)),
    sizeMB: Number((Number(probe.format.size) / (1024 * 1024)).toFixed(2)),
    integratedLufs: iMatch ? `${iMatch[1]} LUFS` : "n/a",
    truePeak: pMatch ? `${pMatch[1]} dBFS` : "n/a",
  };
}

function renderVariant(compId, prefix, outDir, outName) {
  const captions = JSON.parse(fs.readFileSync(path.join(epPublicDir, `${prefix}_captions.json`), "utf8"));
  const timings = JSON.parse(fs.readFileSync(path.join(epPublicDir, `${prefix}_timings.json`), "utf8"));

  const props = {
    shotsBase: `episodes/${episodeId}/shots`,
    voiceoverFile: `episodes/${episodeId}/${prefix}_voiceover.wav`,
    captions,
    beats: timings.beats,
    totalDurationMs: timings.totalDurationMs,
    enableBgm: true,
    enableSfx: true,
  };

  const propsFile = path.join(epPublicDir, `${prefix}_v2_props.json`);
  fs.writeFileSync(propsFile, JSON.stringify(props, null, 2), "utf8");

  const tempRender = path.join(outDir, `_tmp_${outName}`);
  const finalRender = path.join(outDir, outName);

  console.log(`\n=== Rendering ${compId} @ 60fps -> ${outName} ===`);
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
      "16",
      "--pixel-format",
      "yuv420p",
      "--overwrite",
    ],
    { cwd: studioDir, stdio: "inherit" }
  );

  return twoPassLoudnormAndQa(tempRender, finalRender, prefix);
}

const onlyArg = process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] || "all";
const results = [];
if (onlyArg === "all" || onlyArg === "youtube") {
  results.push(
    renderVariant("CinematicYoutube", "youtube", exportYtDir, "s1-e1-onboarding_youtube_16x9_60fps.mp4")
  );
}
if (onlyArg === "all" || onlyArg === "reel") {
  results.push(
    renderVariant("NativeMobileReel", "reel", exportReelDir, "s1-e1-onboarding_mobile_reel_9x16_60fps.mp4")
  );
}

console.log("\n=== V2 60FPS CINEMATIC DUAL-FORMAT SUMMARY ===");
console.log(JSON.stringify({ episodeId, qaFramesDir: qaDir, outputs: results }, null, 2));
