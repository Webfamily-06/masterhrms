/**
 * MasterHRMS Export Packaging & Multi-Platform Upload Order Synchronizer
 *
 * Enforces two permanent studio rules across ALL platform folders in `MASTERHRMS_VIDEO_PROJECT/09_FINAL_EXPORTS/`:
 *  1. Per-Video Numbered Asset Bundle Folders (`<ORDER>_<MODULE-SLUG>/`, e.g., `01_TENANT-ONBOARDING/`, `02_EMPLOYEE-MANAGEMENT/`):
 *     - Every video's `.mp4` + Clean Master (where applicable) + `.srt` + `.vtt` + Thumbnail/Cover `.jpg`
 *       are co-located neatly inside its own numbered episode subfolder — ZERO loose media clutter in platform roots!
 *  2. Auto-Updated `UPLOAD_ORDER.md` in EVERY Social Media / Platform Folder (`INSTAGRAM_9X16`, `YOUTUBE_SHORTS`, `LINKEDIN`, `MASTER_16X9`)
 *     plus `09_FINAL_EXPORTS/UPLOAD_ORDER.md`:
 *     - Automatically detects completed episodes on disk (`READY TO UPLOAD`) and queues upcoming episodes (`UPCOMING`)
 *       in exact 1st-to-10th publishing order with durations, file sizes, subtitles, covers, titles, captions, and hashtags.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..", "..");
const catalogPath = path.join(__dirname, "mhrms-publishing-catalog.json");
const exportsRoot = path.join(repoRoot, "MASTERHRMS_VIDEO_PROJECT", "09_FINAL_EXPORTS");

const PLATFORMS = [
  {
    dirName: "INSTAGRAM_9X16",
    displayName: "Instagram Reels (9:16 Vertical)",
    aspect: "9:16 (1080×1920 @ 30 FPS CFR)",
    primaryPrefix: "MHRMS_REEL_",
    coverPrefix: "MHRMS_COVER_",
    cadenceTip: "Upload in strict sequential order (#01 → #10). Pin #01 (Workspace Onboarding) to the Reels grid so new visitors start from Step 1.",
    checklist: [
      "Upload the `.mp4` Reel file from the numbered episode folder.",
      "Select the matching `MHRMS_COVER_*.jpg` (`1080×1920`) as the Reel Cover.",
      "Burned-in safe-zone captions are already included (`385px` bottom & `112px` right clearance); attach `.srt` if using Meta Business Suite closed captions.",
      "Paste the Recommended Hook Caption & Hashtags below."
    ]
  },
  {
    dirName: "YOUTUBE_SHORTS",
    displayName: "YouTube Shorts (9:16 Vertical)",
    aspect: "9:16 (1080×1920 @ 30 FPS CFR)",
    primaryPrefix: "MHRMS_SHORTS_",
    coverPrefix: "MHRMS_COVER_",
    cadenceTip: "Publish each Short 2–4 hours after its full 16:9 YouTube Tutorial and link the Related Video field in YouTube Studio to the matching `MASTER_16X9` episode.",
    checklist: [
      "Upload the `MHRMS_SHORTS_*.mp4` file from the numbered episode folder.",
      "Upload `.srt` / `.vtt` subtitles in YouTube Studio Subtitles tab for multilingual auto-translate.",
      "Link 'Related Video' to the matching full 16:9 Tutorial episode.",
      "Use the `MHRMS_COVER_*.jpg` frame reference when picking the Shorts shelf thumbnail."
    ]
  },
  {
    dirName: "LINKEDIN",
    displayName: "LinkedIn Product Video Series (16:9 HD)",
    aspect: "16:9 (1920×1080 @ 30 FPS CFR)",
    primaryPrefix: "MHRMS_TUTORIAL_",
    coverPrefix: "MHRMS_THUMBNAIL_",
    cadenceTip: "Publish 2–3 episodes per week in strict #01 → #10 sequence so HR leaders and founders follow the complete implementation journey.",
    checklist: [
      "Upload the `MHRMS_TUTORIAL_*_LINKEDIN_*.mp4` video from the numbered episode folder.",
      "Attach the `.srt` sidecar file in LinkedIn's Video Captions panel for native accessibility.",
      "Upload `MHRMS_THUMBNAIL_*.jpg` (`1280×720`) as the custom video thumbnail.",
      "Paste the LinkedIn Post Copy & Hashtags below."
    ]
  },
  {
    dirName: "MASTER_16X9",
    displayName: "YouTube Long-Form Tutorials & Help Centre Masters (16:9 HD)",
    aspect: "16:9 (1920×1080 @ 30 FPS CFR)",
    primaryPrefix: "MHRMS_TUTORIAL_",
    coverPrefix: "MHRMS_THUMBNAIL_",
    cadenceTip: "Organize all episodes inside an official YouTube Playlist titled 'MasterHRMS Official Setup & Walkthrough Series' ordered #01 → #10.",
    checklist: [
      "Upload the single clean `MHRMS_TUTORIAL_<MODULE>_V*.mp4` video (no burned-in bottom captions — full crisp 16:9 UI).",
      "Upload `MHRMS_THUMBNAIL_*.jpg` (`1280×720`, `< 2 MB`) as the official YouTube Thumbnail.",
      "Upload `.srt` or `.vtt` in YouTube Studio -> Subtitles so viewers can toggle/translate CC cleanly.",
      "Add to the official MasterHRMS Tutorial Playlist in exact `#01 → #10` order."
    ]
  }
];

function probeVideoMeta(mp4Path) {
  const res = spawnSync(
    "ffprobe",
    [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height,r_frame_rate:format=duration,size",
      "-of", "json",
      mp4Path,
    ],
    { encoding: "utf8" }
  );
  if (res.status !== 0 || !res.stdout) {
    const st = fs.statSync(mp4Path);
    return { durationSec: 0, durationFmt: "n/a", sizeMB: (st.size / (1024 * 1024)).toFixed(2), res: "n/a", fps: "30" };
  }
  try {
    const parsed = JSON.parse(res.stdout);
    const s = (parsed.streams && parsed.streams[0]) || {};
    const f = parsed.format || {};
    const dur = Number(f.duration || 0);
    const mins = Math.floor(dur / 60);
    const secs = Math.round(dur % 60);
    const durationFmt = mins > 0 ? `${mins}m ${String(secs).padStart(2, "0")}s (${dur.toFixed(1)}s)` : `${dur.toFixed(1)}s`;
    const sizeMB = (Number(f.size || fs.statSync(mp4Path).size) / (1024 * 1024)).toFixed(2);
    return {
      durationSec: dur,
      durationFmt,
      sizeMB,
      res: s.width && s.height ? `${s.width}×${s.height}` : "n/a",
      fps: s.r_frame_rate === "30/1" ? "30 FPS CFR" : (s.r_frame_rate || "30 FPS"),
    };
  } catch {
    const st = fs.statSync(mp4Path);
    return { durationSec: 0, durationFmt: "n/a", sizeMB: (st.size / (1024 * 1024)).toFixed(2), res: "n/a", fps: "30 FPS" };
  }
}

function moveLooseFilesIntoEpisodeBundles(catalog) {
  for (const plat of PLATFORMS) {
    const platDir = path.join(exportsRoot, plat.dirName);
    fs.mkdirSync(platDir, { recursive: true });
    const entries = fs.readdirSync(platDir, { withFileTypes: true });

    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (ent.name.toUpperCase() === "UPLOAD_ORDER.MD") continue;

      const matchedEp = catalog.episodes.find((ep) => ent.name.includes(`_${ep.moduleSlug}_`));
      if (!matchedEp) continue;

      const bundleDir = path.join(platDir, `${matchedEp.orderCode}_${matchedEp.moduleSlug}`);
      fs.mkdirSync(bundleDir, { recursive: true });
      const src = path.join(platDir, ent.name);
      const dst = path.join(bundleDir, ent.name);
      if (fs.existsSync(dst)) fs.unlinkSync(dst);
      fs.renameSync(src, dst);
    }
  }
}

function ensureCompleteCompanionAssets(catalog) {
  // Ensure LINKEDIN bundles also include their matching .srt, .vtt, and 16:9 thumbnail from MASTER_16X9,
  // and YOUTUBE_SHORTS bundles also include their matching .srt, .vtt, and 9:16 cover from INSTAGRAM_9X16!
  for (const ep of catalog.episodes) {
    const folderName = `${ep.orderCode}_${ep.moduleSlug}`;
    const masterBundle = path.join(exportsRoot, "MASTER_16X9", folderName);
    const linkedinBundle = path.join(exportsRoot, "LINKEDIN", folderName);
    const igBundle = path.join(exportsRoot, "INSTAGRAM_9X16", folderName);
    const shortsBundle = path.join(exportsRoot, "YOUTUBE_SHORTS", folderName);

    if (fs.existsSync(masterBundle) && fs.existsSync(linkedinBundle)) {
      const mFiles = fs.readdirSync(masterBundle);
      const liMp4 = fs.readdirSync(linkedinBundle).find((f) => f.endsWith(".mp4"));
      if (liMp4) {
        const liBase = liMp4.replace(/\.mp4$/i, "");
        const mSrt = mFiles.find((f) => f.endsWith(".srt"));
        const mVtt = mFiles.find((f) => f.endsWith(".vtt"));
        const mThumb = mFiles.find((f) => f.startsWith("MHRMS_THUMBNAIL_") && f.endsWith(".jpg"));
        if (mSrt && !fs.existsSync(path.join(linkedinBundle, `${liBase}.srt`))) {
          fs.copyFileSync(path.join(masterBundle, mSrt), path.join(linkedinBundle, `${liBase}.srt`));
        }
        if (mVtt && !fs.existsSync(path.join(linkedinBundle, `${liBase}.vtt`))) {
          fs.copyFileSync(path.join(masterBundle, mVtt), path.join(linkedinBundle, `${liBase}.vtt`));
        }
        if (mThumb && !fs.existsSync(path.join(linkedinBundle, mThumb))) {
          fs.copyFileSync(path.join(masterBundle, mThumb), path.join(linkedinBundle, mThumb));
        }
      }
    }

    if (fs.existsSync(igBundle) && fs.existsSync(shortsBundle)) {
      const igFiles = fs.readdirSync(igBundle);
      const shMp4 = fs.readdirSync(shortsBundle).find((f) => f.endsWith(".mp4"));
      if (shMp4) {
        const shBase = shMp4.replace(/\.mp4$/i, "");
        const igSrt = igFiles.find((f) => f.endsWith(".srt"));
        const igVtt = igFiles.find((f) => f.endsWith(".vtt"));
        const igCover = igFiles.find((f) => f.startsWith("MHRMS_COVER_") && f.endsWith(".jpg"));
        if (igSrt && !fs.existsSync(path.join(shortsBundle, `${shBase}.srt`))) {
          fs.copyFileSync(path.join(igBundle, igSrt), path.join(shortsBundle, `${shBase}.srt`));
        }
        if (igVtt && !fs.existsSync(path.join(shortsBundle, `${shBase}.vtt`))) {
          fs.copyFileSync(path.join(igBundle, igVtt), path.join(shortsBundle, `${shBase}.vtt`));
        }
        if (igCover && !fs.existsSync(path.join(shortsBundle, igCover))) {
          fs.copyFileSync(path.join(igBundle, igCover), path.join(shortsBundle, igCover));
        }
      }
    }
  }
}

function inspectBundle(platDir, ep) {
  const folderName = `${ep.orderCode}_${ep.moduleSlug}`;
  const bundlePath = path.join(platDir, folderName);
  if (!fs.existsSync(bundlePath)) return { ready: false, folderName };

  const files = fs.readdirSync(bundlePath).sort();
  const mp4s = files.filter((f) => f.endsWith(".mp4"));
  if (mp4s.length === 0) return { ready: false, folderName };

  const primaryMp4 = mp4s.find((f) => !f.includes("_CLEAN_")) || mp4s[0];
  const cleanMp4 = mp4s.find((f) => f.includes("_CLEAN_")) || null;
  const srt = files.find((f) => f.endsWith(".srt")) || null;
  const vtt = files.find((f) => f.endsWith(".vtt")) || null;
  const cover = files.find((f) => f.endsWith(".jpg") || f.endsWith(".png")) || null;
  const meta = probeVideoMeta(path.join(bundlePath, primaryMp4));

  return {
    ready: true,
    folderName,
    bundlePath,
    files,
    primaryMp4,
    cleanMp4,
    srt,
    vtt,
    cover,
    meta,
  };
}

function buildPlatformMarkdown(catalog, plat, states, nextUpcomingOrder) {
  const readyCount = states.filter((s) => s.bundle.ready).length;
  const totalCount = states.length;
  const nowDate = new Date().toISOString().slice(0, 10);

  const lines = [];
  lines.push(`# ${plat.displayName} — Official Upload Order & Asset Guide`);
  lines.push("");
  lines.push(`> **Auto-Synchronized Publishing Manifest** · Last Updated: \`${nowDate}\` · Completed: **${readyCount} / ${totalCount} Episodes**`);
  lines.push(`> **Format:** \`${plat.aspect}\` · **Scope:** ${catalog.scopeRule}`);
  lines.push(`> **Publishing Strategy:** ${plat.cadenceTip}`);
  lines.push("");
  lines.push("## 1. Sequential Upload Order (`#01` → `#10`)");
  lines.push("");
  lines.push("| Upload # | Status | Episode Folder | Module Title | Duration | Size | Complete Bundle Assets |");
  lines.push("|---|---|---|---|---|---|---|");

  for (const { ep, bundle } of states) {
    if (bundle.ready) {
      const assetTags = [
        "`Video .mp4`",
        bundle.cleanMp4 ? "`Clean .mp4`" : null,
        bundle.srt ? "`.srt`" : null,
        bundle.vtt ? "`.vtt`" : null,
        bundle.cover ? "`Cover/Thumb .jpg`" : null,
      ]
        .filter(Boolean)
        .join(" + ");
      lines.push(
        `| **#${ep.orderCode}** | **READY TO UPLOAD** | [\`${bundle.folderName}/\`](./${bundle.folderName}/) | **${ep.title}** | \`${bundle.meta.durationFmt}\` | \`${bundle.meta.sizeMB} MB\` | ${assetTags} |`
      );
    } else {
      const statusLabel = ep.order === nextUpcomingOrder ? "**NEXT IN PRODUCTION**" : "UPCOMING";
      lines.push(
        `| **#${ep.orderCode}** | ${statusLabel} | \`${bundle.folderName}/\` *(auto-created on render)* | ${ep.title} | *Planned* | *—* | *Auto-populated when rendered* |`
      );
    }
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 2. Platform Upload Checklist");
  lines.push("");
  for (const item of plat.checklist) {
    lines.push(`- [ ] ${item}`);
  }

  lines.push("");
  lines.push("---");
  lines.push("");
  lines.push("## 3. Ready-to-Upload Episode Packages (In Exact Upload Sequence)");
  lines.push("");

  for (const { ep, bundle } of states) {
    if (!bundle.ready) continue;
    const postCopy =
      plat.dirName === "MASTER_16X9"
        ? ep.youtubeTitle
        : plat.dirName === "LINKEDIN"
          ? ep.linkedinHook
          : ep.reelHook;

    lines.push(`### Upload #${ep.orderCode} — ${ep.title}`);
    lines.push("");
    lines.push(`- **Bundle Folder:** [\`./${bundle.folderName}/\`](./${bundle.folderName}/)`);
    lines.push(`- **Primary Video File:** [\`${bundle.primaryMp4}\`](./${bundle.folderName}/${bundle.primaryMp4}) (\`${bundle.meta.res}\`, \`${bundle.meta.fps}\`, \`${bundle.meta.durationFmt}\`, \`${bundle.meta.sizeMB} MB\`)`);
    if (bundle.cleanMp4) {
      lines.push(`- **Clean Master (No Burned Captions):** [\`${bundle.cleanMp4}\`](./${bundle.folderName}/${bundle.cleanMp4})`);
    }
    if (bundle.cover) {
      lines.push(`- **Thumbnail / Cover Image:** [\`${bundle.cover}\`](./${bundle.folderName}/${bundle.cover})`);
    }
    if (bundle.srt || bundle.vtt) {
      const subs = [
        bundle.srt ? `[\`${bundle.srt}\`](./${bundle.folderName}/${bundle.srt})` : null,
        bundle.vtt ? `[\`${bundle.vtt}\`](./${bundle.folderName}/${bundle.vtt})` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      lines.push(`- **Subtitle Files:** ${subs}`);
    }
    lines.push(`- **Target Audience:** ${ep.audience}`);
    lines.push(`- **Workflows Covered:** \`${ep.routesCovered}\``);
    lines.push(`- **Recommended Post Title / Caption:**`);
    lines.push("  ```text");
    lines.push(`  ${postCopy}`);
    lines.push(`  ${ep.hashtags}`);
    lines.push("  ```");
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push("## 4. Upcoming Episodes Queue (Auto-Updated on Render)");
  lines.push("");
  for (const { ep, bundle } of states) {
    if (bundle.ready) continue;
    const tag = ep.order === nextUpcomingOrder ? " **(NEXT UP)**" : "";
    lines.push(`- **Upload #${ep.orderCode} (\`${bundle.folderName}/\`)** — **${ep.title}**${tag}: \`${ep.routesCovered}\``);
  }
  lines.push("");

  return lines.join("\n");
}

function buildMasterRootMarkdown(catalog, allPlatformStates, nextUpcomingOrder) {
  const nowDate = new Date().toISOString().slice(0, 10);
  const masterStates = allPlatformStates.MASTER_16X9 || [];
  const readyCount = masterStates.filter((s) => s.bundle.ready).length;

  const lines = [];
  lines.push("# MasterHRMS Final Exports — Master Multi-Platform Upload Order & Folder Architecture");
  lines.push("");
  lines.push(`> **Auto-Synchronized Master Publishing Index** · Last Updated: \`${nowDate}\` · Ready Episodes: **${readyCount} / ${catalog.episodes.length}**`);
  lines.push(`> **Scope Policy:** ${catalog.scopeRule}`);
  lines.push("");
  lines.push("## 1. Platform Publishing Folders & Dedicated Upload Guides");
  lines.push("");
  lines.push("| Platform Folder | Format | Dedicated Upload Guide | Bundle Structure |");
  lines.push("|---|---|---|---|");
  for (const plat of PLATFORMS) {
    lines.push(
      `| [\`./${plat.dirName}/\`](./${plat.dirName}/) | \`${plat.aspect}\` | [\`${plat.dirName}/UPLOAD_ORDER.md\`](./${plat.dirName}/UPLOAD_ORDER.md) | \`<ORDER>_<MODULE>/\` (Video + Cover/Thumb + \`.srt\` + \`.vtt\`) |`
    );
  }

  lines.push("");
  lines.push("## 2. Cross-Platform Upload Sequence (`#01` → `#10`)");
  lines.push("");
  lines.push("| Order | Module | YouTube (`MASTER_16X9`) | Instagram (`INSTAGRAM_9X16`) | YouTube Shorts (`YOUTUBE_SHORTS`) | LinkedIn (`LINKEDIN`) |");
  lines.push("|---|---|---|---|---|---|");

  for (let i = 0; i < catalog.episodes.length; i++) {
    const ep = catalog.episodes[i];
    const folder = `${ep.orderCode}_${ep.moduleSlug}`;
    const cell = (dirName) => {
      const st = (allPlatformStates[dirName] || [])[i];
      if (st?.bundle?.ready) {
        return `**READY** · [\`${folder}/\`](./${dirName}/${folder}/)`;
      }
      return ep.order === nextUpcomingOrder ? "**NEXT UP**" : "Upcoming";
    };
    lines.push(
      `| **#${ep.orderCode}** | **${ep.title}** | ${cell("MASTER_16X9")} | ${cell("INSTAGRAM_9X16")} | ${cell("YOUTUBE_SHORTS")} | ${cell("LINKEDIN")} |`
    );
  }

  lines.push("");
  lines.push("## 3. Clean Per-Video Asset Bundle Standard");
  lines.push("");
  lines.push("Every single episode is isolated inside its own numbered subfolder (`01_TENANT-ONBOARDING/`, `02_EMPLOYEE-MANAGEMENT/`, etc.) so video files, thumbnails/covers, and subtitle tracks are never mixed loose across episodes:");
  lines.push("");
  lines.push("```text");
  lines.push("09_FINAL_EXPORTS/");
  lines.push("├── UPLOAD_ORDER.md                          # Master cross-platform publishing tracker");
  lines.push("├── INSTAGRAM_9X16/");
  lines.push("│   ├── UPLOAD_ORDER.md                      # Instagram Reels 1st -> 10th upload order & captions");
  lines.push("│   ├── 01_TENANT-ONBOARDING/                # Reel .mp4 + Cover .jpg + .srt + .vtt");
  lines.push("│   └── 02_EMPLOYEE-MANAGEMENT/              # Reel .mp4 + Cover .jpg + .srt + .vtt");
  lines.push("├── YOUTUBE_SHORTS/");
  lines.push("│   ├── UPLOAD_ORDER.md                      # YouTube Shorts 1st -> 10th upload order & metadata");
  lines.push("│   ├── 01_TENANT-ONBOARDING/                # Shorts .mp4 + Cover .jpg + .srt + .vtt");
  lines.push("│   └── 02_EMPLOYEE-MANAGEMENT/              # Shorts .mp4 + Cover .jpg + .srt + .vtt");
  lines.push("├── LINKEDIN/");
  lines.push("│   ├── UPLOAD_ORDER.md                      # LinkedIn 1st -> 10th upload order & post copy");
  lines.push("│   ├── 01_TENANT-ONBOARDING/                # LinkedIn .mp4 + Thumbnail .jpg + .srt + .vtt");
  lines.push("│   └── 02_EMPLOYEE-MANAGEMENT/              # LinkedIn .mp4 + Thumbnail .jpg + .srt + .vtt");
  lines.push("└── MASTER_16X9/");
  lines.push("    ├── UPLOAD_ORDER.md                      # YouTube 16:9 & Help Centre 1st -> 10th upload order");
  lines.push("    ├── 01_TENANT-ONBOARDING/                # Single clean .mp4 + Thumbnail .jpg + .srt + .vtt");
  lines.push("    └── 02_EMPLOYEE-MANAGEMENT/              # Single clean .mp4 + Thumbnail .jpg + .srt + .vtt");
  lines.push("```");
  lines.push("");

  return lines.join("\n");
}

export function syncExportManifests() {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  moveLooseFilesIntoEpisodeBundles(catalog);
  ensureCompleteCompanionAssets(catalog);

  const allPlatformStates = {};
  let nextUpcomingOrder = null;

  for (const plat of PLATFORMS) {
    const platDir = path.join(exportsRoot, plat.dirName);
    const states = catalog.episodes.map((ep) => ({
      ep,
      bundle: inspectBundle(platDir, ep),
    }));
    allPlatformStates[plat.dirName] = states;
    if (nextUpcomingOrder === null) {
      const firstNotReady = states.find((s) => !s.bundle.ready);
      if (firstNotReady) nextUpcomingOrder = firstNotReady.ep.order;
    }
  }

  for (const plat of PLATFORMS) {
    const platDir = path.join(exportsRoot, plat.dirName);
    const md = buildPlatformMarkdown(catalog, plat, allPlatformStates[plat.dirName], nextUpcomingOrder);
    fs.writeFileSync(path.join(platDir, "UPLOAD_ORDER.md"), md, "utf8");
  }

  const rootMd = buildMasterRootMarkdown(catalog, allPlatformStates, nextUpcomingOrder);
  fs.writeFileSync(path.join(exportsRoot, "UPLOAD_ORDER.md"), rootMd, "utf8");

  console.log("EXPORT_BUNDLES_AND_UPLOAD_ORDER_SYNCED");
}

export function resolveEpisodeOrderFolder(moduleSlug) {
  const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  const ep = catalog.episodes.find((e) => e.moduleSlug === moduleSlug);
  if (ep) return `${ep.orderCode}_${ep.moduleSlug}`;
  const nextNum = String(catalog.episodes.length + 1).padStart(2, "0");
  return `${nextNum}_${moduleSlug}`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  syncExportManifests();
}
