# MasterHRMS Final Exports — Master Multi-Platform Upload Order & Folder Architecture

> **Auto-Synchronized Master Publishing Index** · Last Updated: `2026-12-24` · Ready Episodes: **2 / 10**
> **Scope Policy:** 100% Tenant Owner, HR Administrator & Employee Self-Service flows ONLY — ZERO Super Admin / Super-06 exposure.

## 1. Platform Publishing Folders & Dedicated Upload Guides

| Platform Folder | Format | Dedicated Upload Guide | Bundle Structure |
|---|---|---|---|
| [`./INSTAGRAM_9X16/`](./INSTAGRAM_9X16/) | `9:16 (1080×1920 @ 30 FPS CFR)` | [`INSTAGRAM_9X16/UPLOAD_ORDER.md`](./INSTAGRAM_9X16/UPLOAD_ORDER.md) | `<ORDER>_<MODULE>/` (Video + Cover/Thumb + `.srt` + `.vtt`) |
| [`./YOUTUBE_SHORTS/`](./YOUTUBE_SHORTS/) | `9:16 (1080×1920 @ 30 FPS CFR)` | [`YOUTUBE_SHORTS/UPLOAD_ORDER.md`](./YOUTUBE_SHORTS/UPLOAD_ORDER.md) | `<ORDER>_<MODULE>/` (Video + Cover/Thumb + `.srt` + `.vtt`) |
| [`./LINKEDIN/`](./LINKEDIN/) | `16:9 (1920×1080 @ 30 FPS CFR)` | [`LINKEDIN/UPLOAD_ORDER.md`](./LINKEDIN/UPLOAD_ORDER.md) | `<ORDER>_<MODULE>/` (Video + Cover/Thumb + `.srt` + `.vtt`) |
| [`./MASTER_16X9/`](./MASTER_16X9/) | `16:9 (1920×1080 @ 30 FPS CFR)` | [`MASTER_16X9/UPLOAD_ORDER.md`](./MASTER_16X9/UPLOAD_ORDER.md) | `<ORDER>_<MODULE>/` (Video + Cover/Thumb + `.srt` + `.vtt`) |

## 2. Cross-Platform Upload Sequence (`#01` → `#10`)

| Order | Module | YouTube (`MASTER_16X9`) | Instagram (`INSTAGRAM_9X16`) | YouTube Shorts (`YOUTUBE_SHORTS`) | LinkedIn (`LINKEDIN`) |
|---|---|---|---|---|---|
| **#01** | **Workspace Onboarding & Guided Company Setup** | **READY** · [`01_TENANT-ONBOARDING/`](./MASTER_16X9/01_TENANT-ONBOARDING/) | **READY** · [`01_TENANT-ONBOARDING/`](./INSTAGRAM_9X16/01_TENANT-ONBOARDING/) | **READY** · [`01_TENANT-ONBOARDING/`](./YOUTUBE_SHORTS/01_TENANT-ONBOARDING/) | **READY** · [`01_TENANT-ONBOARDING/`](./LINKEDIN/01_TENANT-ONBOARDING/) |
| **#02** | **Branch, Department & Full Employee Lifecycle (Full Form, Login, Edit & Delete)** | **READY** · [`02_EMPLOYEE-MANAGEMENT/`](./MASTER_16X9/02_EMPLOYEE-MANAGEMENT/) | **READY** · [`02_EMPLOYEE-MANAGEMENT/`](./INSTAGRAM_9X16/02_EMPLOYEE-MANAGEMENT/) | **READY** · [`02_EMPLOYEE-MANAGEMENT/`](./YOUTUBE_SHORTS/02_EMPLOYEE-MANAGEMENT/) | **READY** · [`02_EMPLOYEE-MANAGEMENT/`](./LINKEDIN/02_EMPLOYEE-MANAGEMENT/) |
| **#03** | **Attendance Policies, Shifts, Live Check-Ins & Kiosk** | **NEXT UP** | **NEXT UP** | **NEXT UP** | **NEXT UP** |
| **#04** | **Leave Policies, Accrual Balances & LOP-Aware Approvals** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#05** | **3-Step Monthly Payroll Run, Payslips & Statutory Compliance** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#06** | **ATS Job Postings, Candidate Pipeline, Offers & Pre-Boarding** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#07** | **Company Branding, Custom Domain, Email & Biometric Sync** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#08** | **Employee Self-Service Portal — Punch-In, Leaves, Payslips & Letters** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#09** | **MasterHRMS Mobile App — Slide-to-Punch, Pay Privacy & Digital ID** | Upcoming | Upcoming | Upcoming | Upcoming |
| **#10** | **HR Analytics, Unified Approvals Center & Exit / F&F Lifecycle** | Upcoming | Upcoming | Upcoming | Upcoming |

## 3. Clean Per-Video Asset Bundle Standard

Every single episode is isolated inside its own numbered subfolder (`01_TENANT-ONBOARDING/`, `02_EMPLOYEE-MANAGEMENT/`, etc.) so video files, thumbnails/covers, and subtitle tracks are never mixed loose across episodes:

```text
09_FINAL_EXPORTS/
├── UPLOAD_ORDER.md                          # Master cross-platform publishing tracker
├── INSTAGRAM_9X16/
│   ├── UPLOAD_ORDER.md                      # Instagram Reels 1st -> 10th upload order & captions
│   ├── 01_TENANT-ONBOARDING/                # Reel .mp4 + Cover .jpg + .srt + .vtt
│   └── 02_EMPLOYEE-MANAGEMENT/              # Reel .mp4 + Cover .jpg + .srt + .vtt
├── YOUTUBE_SHORTS/
│   ├── UPLOAD_ORDER.md                      # YouTube Shorts 1st -> 10th upload order & metadata
│   ├── 01_TENANT-ONBOARDING/                # Shorts .mp4 + Cover .jpg + .srt + .vtt
│   └── 02_EMPLOYEE-MANAGEMENT/              # Shorts .mp4 + Cover .jpg + .srt + .vtt
├── LINKEDIN/
│   ├── UPLOAD_ORDER.md                      # LinkedIn 1st -> 10th upload order & post copy
│   ├── 01_TENANT-ONBOARDING/                # LinkedIn .mp4 + Thumbnail .jpg + .srt + .vtt
│   └── 02_EMPLOYEE-MANAGEMENT/              # LinkedIn .mp4 + Thumbnail .jpg + .srt + .vtt
└── MASTER_16X9/
    ├── UPLOAD_ORDER.md                      # YouTube 16:9 & Help Centre 1st -> 10th upload order
    ├── 01_TENANT-ONBOARDING/                # Single clean .mp4 + Thumbnail .jpg + .srt + .vtt
    └── 02_EMPLOYEE-MANAGEMENT/              # Single clean .mp4 + Thumbnail .jpg + .srt + .vtt
```
