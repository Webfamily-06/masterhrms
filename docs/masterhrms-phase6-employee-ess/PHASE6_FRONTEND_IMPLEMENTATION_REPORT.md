# Phase 6 — Frontend (CMS Website) Implementation Report

- **Shared hub bar:** `CMS/src/app/(workspace)/me/_shared/use-me-hub-tab.tsx` upgraded to `min-h-11` (`44px`) on all viewports, ARIA `role="tablist"`/`role="tab"`/`aria-selected`, keyboard `focus-visible` ring, and new exported `MeQueryErrorBanner` (`role="alert"`, `min-h-11` Retry button).
- **Mobile tab visibility:** `CMS/src/app/(workspace)/me/approvals/page.tsx` updated with `sidebarMenu={false}` so tabs stay visible on 375px mobile viewports.
- **Swallowed query catches removed:** `36` silent `try/catch` blocks unwrapped across `22` live CMS `/me/**` files (attendance, shifts, shift-swaps, policies, WFH, timesheet, leave, encashment-compoff, payroll overview, payslips, tax, FBP/bank-split, benefits, documents vault, performance reviews, certifications, awards, feedback, reminders, helpdesk tickets, asset requests, settings), with `MeQueryErrorBanner` rendered on error.
- **Syntax fix caught by `tsc`:** Corrected fallback `try/catch` indentation inside `me/attendance/timesheet/page.tsx` `projectOptions` query.
- **Test registration:** Added `src/tests/phase6-*.test.{ts,tsx}` to `CMS/vitest.config.ts`.
