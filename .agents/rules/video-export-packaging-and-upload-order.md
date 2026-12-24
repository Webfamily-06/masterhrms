---
trigger: always_on
description: Mandatory per-video numbered asset bundle folder packaging and auto-updating UPLOAD_ORDER.md publishing manifests across all MasterHRMS social media and platform export folders.
---

# MasterHRMS Video Export Packaging & Multi-Platform Upload Order Rule

Whenever creating, rendering, revising, or deleting any MasterHRMS product video across `MASTERHRMS_VIDEO_PROJECT/09_FINAL_EXPORTS/`:

1. **Zero Loose Media Clutter — Per-Video Numbered Asset Bundle Folders Only:**
   - NEVER dump `.mp4`, `.srt`, `.vtt`, or `.jpg`/`.png` thumbnail/cover files loosely inside the root of `INSTAGRAM_9X16/`, `YOUTUBE_SHORTS/`, `LINKEDIN/`, or `MASTER_16X9/`.
   - Every episode MUST reside inside its own zero-padded upload-order subfolder (`<ORDER>_<MODULE-SLUG>/`, e.g., `01_TENANT-ONBOARDING/`, `02_EMPLOYEE-MANAGEMENT/`, `03_ATTENDANCE/`) inside **each** platform folder.
   - Each episode subfolder MUST bundle all companion assets for that video together in one place:
     - Single rendered `.mp4` (for `16:9` `MASTER_16X9` & `LINKEDIN`: NEVER generate a duplicate burned-in bottom caption `SentenceCaptionBar` `.mp4` — always export ONE single clean `16:9` `.mp4` paired with `.srt`/`.vtt` subtitles!)
     - Subtitle sidecar files (`.srt` and `.vtt`)
     - Platform thumbnail (`1280×720` `.jpg` for `16:9`) or vertical cover (`1080×1920` `.jpg` for `9:16`)

2. **Auto-Updated `UPLOAD_ORDER.md` Across ALL Social Media & Platform Folders:**
   - Every platform directory (`INSTAGRAM_9X16/UPLOAD_ORDER.md`, `YOUTUBE_SHORTS/UPLOAD_ORDER.md`, `LINKEDIN/UPLOAD_ORDER.md`, `MASTER_16X9/UPLOAD_ORDER.md`) AND the root `09_FINAL_EXPORTS/UPLOAD_ORDER.md` MUST maintain an up-to-date sequential publishing guide (`#01` → `#10+`) covering both **completed (`READY TO UPLOAD`)** and **planned (`NEXT IN PRODUCTION` / `UPCOMING`)** episodes.
   - Whenever a new episode is added to the roadmap, Update `video-studio/scripts/mhrms-publishing-catalog.json`.
   - After EVERY video render, revision, or cleanup, ALWAYS run:
     ```powershell
     node video-studio/scripts/sync-export-manifests.mjs
     ```
     (automatically invoked by `video-studio/scripts/render-mhrms-episode.mjs`) so every social media folder's `UPLOAD_ORDER.md` immediately reflects exact verified filenames, durations, file sizes, subtitles, covers, post hooks, and hashtags.

3. **Strict Scope Guard:**
   - Never add or list any Super Admin / Super-06 video or route in `mhrms-publishing-catalog.json` or any `UPLOAD_ORDER.md` manifest unless explicitly requested by the user.
