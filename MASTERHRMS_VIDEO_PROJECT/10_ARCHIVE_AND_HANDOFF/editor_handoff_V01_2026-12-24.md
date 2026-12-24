# MasterHRMS Video Production — Editor Handoff & 5-Gate QA Record

*(Completed per Section 16 & Section 19 of `MASTERHRMS — Master Video Production Skill v1.0`)*

- **Project name:** MasterHRMS — Tenant Workspace Onboarding & Guided Tour (`V01`)
- **Video type:**
  - `Style B — Professional Product Tutorial` (`16:9` Master & LinkedIn)
  - `Style C — Social Feature Reel` (`9:16` Instagram Reels & YouTube Shorts)
- **Module / feature:** Tenant Workspace 4-Step Standalone Onboarding (`/onboarding/personal-profile` → `/onboarding/company-profile` → `/onboarding/initializing` → `/onboarding/welcome`) & Interactive Guided Product Tour (`/tenant/dashboard?tour=1`)
- **Product version / environment:** Local MasterHRMS Live Stack (`CMS` Next.js `:3000` + `Server` Express/Prisma `:4000`) using verified synthetic demo tenant `ApexNova Tech Pvt Ltd` (`apexnova-demo`)
- **Target audience:** Workspace Owners, Tenant Administrators, and HR Leads onboarding a new organization
- **Primary platform:** YouTube, Documentation / Help Centre, LinkedIn, Instagram Reels, YouTube Shorts
- **Aspect ratio / resolution:** `1920×1080` (`16:9`) and `1080×1920` (`9:16`)
- **Frame rate:** `30.00 FPS` Constant Frame Rate (`30/1` progressive)
- **Approved script:** `00_BRIEF_AND_APPROVALS/approved_script.md`
- **Voiceover source:** 48 kHz PCM studio narration (`en-US-AndrewNeural`), archived per scene and master stem in `02_VOICEOVER/`
- **Music and sound licences:** 100% original deterministic 48 kHz PCM synthesized audio stems (`03_MUSIC/corporate_ambient_bed_48khz.wav` and `04_SOUND_EFFECTS/*`) — zero third-party copyright claims or licensing restrictions
- **Font names and licences:**
  - `Manrope` (`SemiBold 600`, `Bold 700`, `ExtraBold 800`) — SIL Open Font License 1.1
  - `Inter` (`Regular 400`, `Medium 500`, `SemiBold 600`, `Bold 700`) — SIL Open Font License 1.1
  - Documented in `05_BRAND_ASSETS/FONTS_AND_LICENCES/FONT_LICENCES.md`
- **Motion graphics used:** Centralised `v1.0` reusable library (`06_MOTION_GRAPHICS/ASSET_LIBRARY_INDEX.md`): `BrandIntroSlate`, `OnboardingWorkflowDiagram`, `TopEditorialChapterBar`, `EditorialCalloutCard`, `DeliberateCursorOverlay` (`#2563EB` click ripple strictly on genuine clicks), `computeSmartFocusTransform` (`114%–120%` eased zoom), `GenuineVerifiedBadge` (`#16A34A` post-completion), `SentenceCaptionBar`, `BrandOutroCard`
- **Raw footage folder:** `01_RAW_FOOTAGE/03_TENANT_ONBOARDING/` (9 `30.00 FPS` CFR H.264 takes + clean static UI plates + frame-exact telemetry JSONs)
- **Premiere project:** `07_PROJECT_FILES/PREMIERE/` (multitrack `V1–V5` / `A1–A5` structure mirrored in programmatic Remotion project)
- **After Effects project:** `07_PROJECT_FILES/AFTER_EFFECTS/` & `07_PROJECT_FILES/REMOTION_TIMELINE/` (`MasterTutorial16x9.tsx`, `SocialFeatureReel9x16.tsx`, `ReusableAssets.tsx`)
- **Export file names:**
  - `09_FINAL_EXPORTS/MASTER_16X9/MHRMS_TUTORIAL_TENANT-ONBOARDING_V01_2026-12-24.mp4`
  - `09_FINAL_EXPORTS/MASTER_16X9/MHRMS_TUTORIAL_TENANT-ONBOARDING_CLEAN_V01_2026-12-24.mp4`
  - `09_FINAL_EXPORTS/LINKEDIN/MHRMS_TUTORIAL_TENANT-ONBOARDING_LINKEDIN_V01_2026-12-24.mp4`
  - `09_FINAL_EXPORTS/INSTAGRAM_9X16/MHRMS_REEL_TENANT-ONBOARDING_V01_2026-12-24.mp4`
  - `09_FINAL_EXPORTS/YOUTUBE_SHORTS/MHRMS_SHORTS_TENANT-ONBOARDING_V01_2026-12-24.mp4`
- **Product owner approval:** Verified against live application build (zero Super Admin routes exposed; all metrics and states genuine)
- **QA reviewer:** Automated FFmpeg `ebur128` + `blackdetect` + Full Multi-Chapter Visual Frame Audit (`08_PREVIEWS_AND_REVIEW/QA_FRAMES/`)
- **Outstanding limitations:** None — synthetic demo data (`ApexNova Tech Pvt Ltd`) used throughout; zero real PII.
- **Final approval date:** `2026-12-24`
