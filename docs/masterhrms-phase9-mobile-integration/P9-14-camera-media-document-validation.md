# Phase 9 — Camera, Media & Document Validation

- `app/sheets/bug-report.tsx`: uses `apiUpload`, enforces 5 MB limit and PNG/JPEG/WebP allowlist, invalidates `['my-bug-reports']`.
- `utils/attachment-picker.ts`: uses `expo-file-system/legacy`, MIME allowlist, 10 MB size guard before base64 read, media-library permission request.
- `utils/file-download.ts`: refreshes auth token on 401 for both web and native downloads.
