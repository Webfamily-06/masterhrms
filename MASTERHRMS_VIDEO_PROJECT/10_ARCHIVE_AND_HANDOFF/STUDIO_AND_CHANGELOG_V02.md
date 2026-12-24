# MasterHRMS Video Studio Workflow & V02 Revision Changelog

*(Prepared per `project-motion-video`, `motion-graphics`, `agents-video-editing-skills`, and `masterhrms-video-production` Section 6.1 & 19)*

---

## 1. Installed Global Video Editing Skill Stack (`~/.gemini/config/skills/`)

All **28 skills** from the three requested GitHub repositories are permanently installed globally in Antigravity:
1. **`igorls/motion-graphics`:** `motion-graphics` (Frame-0 money-shot craft, recurring light-line motif, 720p review proxy, poster covers).
2. **`itsmoeenahmad/project-motion-video`:** `project-motion-video` (Project-truthful storyboard, versioned non-destructive outputs, editable local Remotion Studio workflow).
3. **`iamaanahmad/agents-video-editing-skills` (26 skills):** `video-editing-router`, `video-planning`, `screen-recording-demos`, `remotion-programmatic-video`, `motion-design-craft`, `audio-mixing`, `voiceover-tts`, `captions-subtitles`, `vertical-shorts`, `platform-export`, `video-qa`, `thumbnails`, `ffmpeg-essentials`, `desktop-video-editing`, `hyperframes-html-video`, `motion-canvas-video`, `manim-technical-animation`, `threejs-video-scenes`, `blender-video-production`, `comfyui-ai-video`, `rembg-background-cutouts`, `video-footage-sourcing`, `demucs-stem-separation`, `audiocraft-audio-generation`, `tonejs-programmatic-audio`, `moviepy-python-video`.

---

## 2. Revision Changelog (`V01` → `V02`)

Per Section 6.1 (*"Use sequential versions. Never overwrite the approved master"*), `V01` files remain intact while `V02` applies eight upgrades from the newly installed skills:

1. **Strict Broadcast/Web BT.709 TV-Range `yuv420p` (`video-qa/scripts/probe.py` & `platform-export`):** Eliminated `yuvj420p` full-range JPEG color space warning so every browser, iPhone, Android, YouTube, LinkedIn, and Instagram player decodes exact gamma (`probe.py` returns `OK all checks passed` with zero warnings).
2. **Frame-0 Money-Shot Visual Density & Recurring Light-Line Motif (`motion-graphics/craft.md`):** Upgraded `BrandIntroSlate` with a restrained 2.5D preview card of the real verified MasterHRMS Command Center from Frame 0, an animated Electric Blue (`#2563EB`) progress beam connecting the 4-step workflow diagram, and matching 5-segment progress bars across every tutorial chapter.
3. **Critically-Damped Springs & Opaque Text Plates (`motion-design-craft` & `craft.md`):** Upgraded springs to `damping: 200` (zero playful bounce), made exits 70% faster than entrances, added subtle 1.8% ambient camera breath on static reads, and used opaque Deep Navy `#101B32` / `#0A1222` caption/callout plates so background UI never bleeds through text.
4. **Full Vertical Social Safe-Zone Compliance (`vertical-shorts`):** Re-proportioned the `9:16` Social Feature Reel so captions clear **`385px` from the bottom** and **`112px` from the right icon column**, and upgraded the vertical end card with a verified mobile Command Center preview card so zero empty void appears.
5. **Dynamic Audio Ducking & `-14.5 LUFS` Mastering (`audio-mixing`):** Music bed naturally breathes to `0.135` on intros, chapter bridges, and outros, ducks smoothly to `0.072` under speech, and passes two-pass EBU R128 mastering (`-14.5 LUFS`, True Peak `<= -1.5 dBTP`).
6. **Sidecar `.srt` & `.vtt` Closed Captions (`captions-subtitles`):** Exported toggleable SRT and WebVTT subtitle tracks alongside both 16:9 and 9:16 masters.
7. **Official `1280×720` YouTube Thumbnail & `1080×1920` Vertical Cover (`thumbnails`):** Rendered high-contrast `MHRMS_THUMBNAIL_TENANT-ONBOARDING_V02_2026-12-24.jpg` (bottom-right clear of YouTube's duration badge) and `MHRMS_COVER_TENANT-ONBOARDING_V02_2026-12-24.jpg`.
8. **Automated `video-qa` Contact Sheets & Lightweight `720p` Review Proxy:** Generated multi-frame contact sheets (`contact_sheet_tutorial_v02_16x9.jpg`, `contact_sheet_reel_v02_9x16.jpg`) and `<10 MB` `MHRMS_TUTORIAL_PREVIEW_720P_V02_2026-12-24.mp4` in `08_PREVIEWS_AND_REVIEW/`.

---

## 3. Local Editable Remotion Studio Commands (`project-motion-video`)

- **Preview & live-edit props in browser:**
  ```powershell
  cd "video-studio\remotion-studio"
  npm run studio
  ```
- **Re-synthesize voiceover after editing `video-studio/scripts/mhrms-onboarding-script.json`:**
  ```powershell
  py -3 video-studio/scripts/build-mhrms-voiceover.py
  ```
- **Re-record live 30.00 FPS CFR raw takes against localhost:3000:**
  ```powershell
  npx.cmd tsx video-studio/scripts/record-mhrms-takes.ts
  ```
- **Render full V02 deliverable suite + thumbnails + SRT/VTT + `video-qa` verification:**
  ```powershell
  node video-studio/scripts/render-mhrms-v2.mjs
  ```
