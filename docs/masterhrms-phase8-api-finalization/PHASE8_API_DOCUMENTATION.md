# MasterHRMS Phase 8 — API Documentation (Canonical Contracts)

## Standardized Error Envelope
```json
{
  "success": false,
  "error": "Human-readable message",
  "code": "MACHINE_READABLE_CODE",
  "requestId": "uuid-correlation-id"
}
```

## Key Finalized Endpoints
- `POST /api/auth/request-otp` — `{ purpose?: "payroll_approval" | "password_change" }` → `{ success, maskedEmail, emailSent, cooldownSeconds: 30, expiresInMinutes: 5 }`
- `PUT /api/wfh/:id/review` — `{ status: "approved" | "rejected" | "completed", reviewRemarks? }` (Legacy alias: `POST /api/v1/hr/attendance/wfh-requests/:id/action`)
- `PUT /api/overtime/:id/review` — `{ status: "approved" | "rejected", reviewRemarks? }` (Legacy alias: `POST /api/v1/hr/attendance/overtime-requests/:id/action`)
- `GET /api/hr/organization/branches?limit=100` — Canonical tenant branch lookup
- `GET /api/qz/certificate` & `POST /api/qz/sign` — Rate-limited, tenant-scoped QZ-Tray signing (503 when unconfigured)
