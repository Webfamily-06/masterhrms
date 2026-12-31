import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isRetryablePunchRejection,
  reconcileOfflinePunchSyncV2,
  reconcileOfflinePunchSyncWithCurrentQueue,
} from '../utils/offline-punch-queue.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

// ---------------------------------------------------------------------------
// P4-HR09-004 (P0): Offline Punch Sync Mutex, Concurrent Preservation & Cache Invalidation
// ---------------------------------------------------------------------------
test('P4-HR09-004: reconcileOfflinePunchSyncWithCurrentQueue preserves retryable and concurrently-queued punches and respects explicit retryable flag', () => {
  const syncedBatch = [
    {
      offlineClientUuid: 'u-synced',
      punchType: 'check_in',
      captureMode: 'offline_sync',
      punchTime: '2026-04-10T04:00:00.000Z',
      latitude: 12.97,
      longitude: 77.59,
    },
    {
      offlineClientUuid: 'u-retry',
      punchType: 'check_out',
      captureMode: 'offline_sync',
      punchTime: '2026-04-10T12:00:00.000Z',
      latitude: 12.97,
      longitude: 77.59,
    },
    {
      offlineClientUuid: 'u-terminal',
      punchType: 'check_in',
      captureMode: 'offline_sync',
      punchTime: '2026-04-10T12:05:00.000Z',
      latitude: null,
      longitude: null,
    },
  ];

  // User buffered another punch while sync was in-flight
  const concurrentPunch = {
    offlineClientUuid: 'u-concurrent',
    punchType: 'check_in',
    captureMode: 'wfh',
    punchTime: '2026-04-11T04:00:00.000Z',
    latitude: null,
    longitude: null,
  };

  const currentQueue = [...syncedBatch, concurrentPunch];

  const syncResult = {
    total: 3,
    syncedCount: 1,
    duplicateCount: 0,
    rejectedCount: 2,
    results: [
      { offlineClientUuid: 'u-synced', status: 'synced', syncedToCoreAttendance: true },
      {
        offlineClientUuid: 'u-retry',
        status: 'rejected',
        code: 'CUSTOM_TRANSIENT',
        retryable: true,
        reason: 'Transient downstream failure',
      },
      {
        offlineClientUuid: 'u-terminal',
        status: 'rejected',
        code: 'PERIOD_LOCKED',
        retryable: false,
        reason: 'Month locked',
      },
    ],
  };

  assert.equal(isRetryablePunchRejection(syncResult.results[1]), true);
  assert.equal(isRetryablePunchRejection(syncResult.results[2]), false);

  const reconciled = reconcileOfflinePunchSyncWithCurrentQueue(currentQueue, syncedBatch, syncResult);
  assert.deepEqual(reconciled.syncedUuids, ['u-synced']);
  assert.deepEqual(reconciled.retryableUuids, ['u-retry']);
  assert.deepEqual(reconciled.droppedUuids, ['u-terminal']);
  assert.deepEqual(
    reconciled.remainingQueue.map((p) => p.offlineClientUuid),
    ['u-retry', 'u-concurrent']
  );

  // Also check base reconcileOfflinePunchSyncV2 preserves omitted items on partial server responses
  const partial = reconcileOfflinePunchSyncV2(syncedBatch.slice(0, 2), {
    total: 2,
    syncedCount: 1,
    duplicateCount: 0,
    rejectedCount: 0,
    results: [{ offlineClientUuid: 'u-synced', status: 'synced' }],
  });
  assert.deepEqual(
    partial.remainingQueue.map((p) => p.offlineClientUuid),
    ['u-retry']
  );
});

test('P4-HR09-004: _layout.tsx uses sync mutex + reconcileOfflinePunchSyncWithCurrentQueue instead of clearOfflineQueue and invalidates attendance queries', () => {
  const layoutSrc = readMobileFile('app/_layout.tsx');
  assert.equal(
    layoutSrc.includes('.then(() => clearOfflineQueue())'),
    false,
    '_layout.tsx must NEVER unconditionally clearOfflineQueue after sync'
  );
  assert.ok(layoutSrc.includes('offlineSyncInFlightRef'), '_layout.tsx must guard reconnect sync with an in-flight mutex');
  assert.ok(layoutSrc.includes('reconcileOfflinePunchSyncWithCurrentQueue'));
  assert.ok(layoutSrc.includes("queryKey: ['me-attendance-records']"));
  assert.ok(layoutSrc.includes("queryKey: ['me-attendance-status']"));
  assert.ok(layoutSrc.includes("queryKey: ['me-dashboard']"));
});

// ---------------------------------------------------------------------------
// P4-HR09-005 (P0): Mobile Break Tracking Normalization
// ---------------------------------------------------------------------------
test('P4-HR09-005: getBreakState, attendance tab, and BreakStopwatchCard map activeBreak.startTime and totalMinutesToday * 60', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const idx = apiSrc.indexOf('async getBreakState()');
  assert.ok(idx !== -1);
  const block = apiSrc.slice(idx, idx + 900);
  assert.ok(block.includes('activeBreak?.startTime'), 'getBreakState must map activeBreak.startTime -> breakStartedAt');
  assert.ok(block.includes('totalMinutesToday'), 'getBreakState must map totalMinutesToday * 60 -> totalBreakSeconds');
  assert.ok(block.includes('onBreak'), 'getBreakState must compute boolean onBreak');

  const attSrc = readMobileFile('app/(tabs)/attendance/index.tsx');
  assert.ok(attSrc.includes('breakState?.onBreak || breakState?.breakStartedAt || breakState?.activeBreak'));
  assert.ok(attSrc.includes('breakState?.totalMinutesToday'));

  const widgetSrc = readMobileFile('components/ess/attendance-break-leave-widgets.tsx');
  assert.ok(widgetSrc.includes('activeBreak?.startTime'));
  assert.ok(widgetSrc.includes('breakState?.totalMinutesToday'));
});

// ---------------------------------------------------------------------------
// P4-HR09-006 (P0): Upload attachments via uploadPersonalFile, never send base64 dataUrl
// ---------------------------------------------------------------------------
test('P4-HR09-006: apply-leave, workforce-panels, workspace-panels, and add-employee upload files via uploadProofAttachment instead of base64 dataUrl', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const uploadIdx = apiSrc.indexOf('async uploadProofAttachment(');
  assert.ok(uploadIdx !== -1, 'hrms-api.ts must provide uploadProofAttachment');
  const uploadBlock = apiSrc.slice(uploadIdx, uploadIdx + 1200);
  assert.ok(uploadBlock.includes('this.uploadPersonalFile('));
  assert.ok(uploadBlock.includes("!explicitUrl.startsWith('data:')"));

  const applyLeaveSrc = readMobileFile('app/sheets/apply-leave.tsx');
  assert.ok(applyLeaveSrc.includes('hrmsApi.uploadProofAttachment(attachment)'));
  assert.equal(applyLeaveSrc.includes('attachmentUrl: attachment?.dataUrl'), false);

  const workforceSrc = readMobileFile('components/ess/workforce-panels.tsx');
  assert.ok(workforceSrc.includes('hrmsApi.uploadProofAttachment(proof)'));
  assert.equal(workforceSrc.includes('attachmentUrl: proof?.dataUrl'), false);

  const workspaceSrc = readMobileFile('components/ess/workspace-panels.tsx');
  assert.ok(workspaceSrc.includes('hrmsApi.uploadProofAttachment(file)'));
  assert.equal(workspaceSrc.includes('fileUrl: file.dataUrl'), false);

  const addEmpSrc = readMobileFile('app/sheets/add-employee.tsx');
  assert.ok(addEmpSrc.includes('hrmsApi.uploadProofAttachment(docAttachment)'));
  assert.equal(addEmpSrc.includes('payload.documentUrl = docAttachment.dataUrl'), false);
  assert.equal(addEmpSrc.includes('fileUrl: docAttachment?.dataUrl'), false);
});

// ---------------------------------------------------------------------------
// P4-HR09-007 (P0) & P4-HR09-008 (P1) & P4-HR09-009 (P1)
// ---------------------------------------------------------------------------
test('P4-HR09-007: createMyShiftSwap sends canonical shiftDate and EssTimesheetPanel routes SHIFT_SWAP with targetEmployeeId', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const idx = apiSrc.indexOf('async createMyShiftSwap(');
  assert.ok(idx !== -1);
  const block = apiSrc.slice(idx, idx + 450);
  assert.ok(block.includes('shiftDate: resolvedShiftDate'), 'createMyShiftSwap must send canonical shiftDate');
  assert.ok(block.includes('targetEmployeeId: payload.targetEmployeeId'));

  const workforceSrc = readMobileFile('components/ess/workforce-panels.tsx');
  assert.ok(workforceSrc.includes("if (reqType === 'SHIFT_SWAP')"));
  assert.ok(workforceSrc.includes('hrmsApi.createMyShiftSwap('));
  assert.ok(workforceSrc.includes('swapTargetEmployeeId'));
});

test('P4-HR09-008: HR timesheets approval screen sends lowercase status filters', () => {
  const tsSrc = readMobileFile('app/hr/timesheets.tsx');
  assert.ok(tsSrc.includes("type TimesheetFilter = 'pending' | 'approved' | 'rejected' | 'all'"));
  assert.ok(tsSrc.includes('status: filter.toLowerCase()'));
});

test('P4-HR09-009: HR live attendance reads todayPunches and computes Present KPI from checkedIn + checkedOut', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const idx = apiSrc.indexOf('async getHrLiveAttendance()');
  assert.ok(idx !== -1);
  const block = apiSrc.slice(idx, idx + 1100);
  assert.ok(block.includes('data.todayPunches'));
  assert.ok(block.includes('checkedIn + checkedOut'));
  assert.ok(apiSrc.includes('async getHrAttendanceLive()'));

  const opsSrc = readMobileFile('components/hr/operations-panels.tsx');
  assert.ok(opsSrc.includes('liveQuery.data?.todayPunches'));
  assert.ok(opsSrc.includes('asNum(liveSummary.checkedIn, 0) + asNum(liveSummary.checkedOut, 0)'));

  const homeSrc = readMobileFile('app/(tabs)/home/index.tsx');
  assert.ok(homeSrc.includes('hrLiveQuery.data?.todayPunches'));
});

// ---------------------------------------------------------------------------
// P4-HR09-010 (P1) & P4-HR09-011 (P1) & P4-HR09-012 (P1)
// ---------------------------------------------------------------------------
test('P4-HR09-010: my-profile.tsx sends only changed fields and renders Present Address read-only with Change Request CTA', () => {
  const profSrc = readMobileFile('app/sheets/my-profile.tsx');
  assert.equal(profSrc.includes('address: address.trim()'), false, 'my-profile.tsx must not unconditionally send address');
  assert.ok(profSrc.includes('Request Address Change'));
  assert.ok(profSrc.includes("router.push('/sheets/profile-change-request')"));
});

test('P4-HR09-011: Attendance & Home hydrate shiftState from /me/attendance/status, route Selfie AI to SmartPunchPanel, preserve WFH, guard in-flight punch, fallback offline, and expand Idempotency-Key', () => {
  const attSrc = readMobileFile('app/(tabs)/attendance/index.tsx');
  assert.ok(attSrc.includes('hrmsApi.getAttendanceStatus()'));
  assert.ok(attSrc.includes("if (mode === 'selfie_smart')"));
  assert.ok(attSrc.includes("router.push('/ess/smart-punch'"));
  assert.ok(attSrc.includes("mode === 'wfh' ? 'wfh'"));
  assert.ok(attSrc.includes('res.syncedToCoreAttendance === false'));
  assert.ok(attSrc.includes('if (loading || punchInFlightRef.current) return false'));
  assert.ok(attSrc.includes('await queueOfflinePunch('));

  const homeSrc = readMobileFile('app/(tabs)/home/index.tsx');
  assert.ok(homeSrc.includes('hrmsApi.getAttendanceStatus()'));
  assert.equal(
    homeSrc.includes('Boolean(meDashQuery.data?.attendanceToday?.checkIn && !meDashQuery.data?.attendanceToday?.checkOut) ||\n    shiftState.checkedIn'),
    false,
    'Home must not OR stale shiftState.checkedIn over server attendance status'
  );

  const apiClientSrc = readMobileFile('services/api.ts');
  assert.ok(apiClientSrc.includes('idempotencyKey?: string'));
  assert.ok(apiClientSrc.includes('invoices|employees|addons'));
  assert.ok(apiClientSrc.includes('attendance|punch|regularization|profile|timesheet|wfh|shifts'));
});

test('P4-HR09-012: actionHrLeaveApplication uses canonical /api/v1/hr/leave/applications/:id/action and sends comments alongside actionHrRegularization', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const leaveIdx = apiSrc.indexOf('async actionHrLeaveApplication(');
  assert.ok(leaveIdx !== -1);
  const leaveBlock = apiSrc.slice(leaveIdx, leaveIdx + 360);
  assert.ok(leaveBlock.includes('/api/v1/hr/leave/applications/${encoded}/action'));
  assert.ok(leaveBlock.includes('comments: remarks'));
  assert.equal(leaveBlock.includes('/api/leave/requests/'), false);

  const regIdx = apiSrc.indexOf('async actionHrRegularization(');
  assert.ok(regIdx !== -1);
  const regBlock = apiSrc.slice(regIdx, regIdx + 550);
  assert.ok(regBlock.includes('comments: remarks'));
});

// ---------------------------------------------------------------------------
// P4-HR09-013 (P1): Authenticated Document / Attachment Downloads
// ---------------------------------------------------------------------------
test('P4-HR09-013: protected/relative attachment URLs route through openProtectedOrExternalUrl -> downloadAuthenticatedFile with error toasts', () => {
  const extSrc = readMobileFile('utils/external-links.ts');
  assert.ok(extSrc.includes('export function isProtectedApiUrl('));
  assert.ok(extSrc.includes('export async function openProtectedOrExternalUrl('));
  assert.ok(extSrc.includes('downloadAuthenticatedFile('));

  for (const file of [
    'components/ess/payroll-expense-widgets.tsx',
    'components/ess/attendance-break-leave-widgets.tsx',
    'components/ess/people-holidays-announcements.tsx',
    'app/apps/ticket-detail.tsx',
  ]) {
    const src = readMobileFile(file);
    assert.ok(src.includes('openProtectedOrExternalUrl('), `${file} must use openProtectedOrExternalUrl`);
    assert.equal(src.includes('openSafeUrl('), false, `${file} must not call bare unauthenticated openSafeUrl`);
    assert.ok(src.includes('showErrorToast('), `${file} must surface fallback error toast when open fails`);
  }
});

// ---------------------------------------------------------------------------
// P4-HR09-014, P4-HR09-015, P4-HR09-016 (P1)
// ---------------------------------------------------------------------------
test('P4-HR09-014: HrLeavePanel balances, HrAttendancePanel OT/Swaps, EssTimesheetPanel rosters/policies, and canonical daily-reports routes are fixed', () => {
  const opsSrc = readMobileFile('components/hr/operations-panels.tsx');
  assert.ok(opsSrc.includes('Array.isArray(empRow.balances)'), 'HrLeavePanel must flatten nested employee balances[]');
  assert.ok(opsSrc.includes('ot.hoursRequested ?? ot.hours'));
  assert.ok(opsSrc.includes('ot.overtimeDate || ot.date'));
  assert.ok(opsSrc.includes('sw.shiftDate || sw.swapDate || sw.date'));
  assert.ok(opsSrc.includes("const isPendingManager = rawStatus === 'pending_manager'"));
  assert.ok(opsSrc.includes('dr.reportSummary || nestedDr?.summary || dr.summary'));

  const wfSrc = readMobileFile('components/ess/workforce-panels.tsx');
  assert.ok(wfSrc.includes('shiftsQuery.data?.rosters'));
  assert.ok(wfSrc.includes('shiftsQuery.data?.swaps'));
  assert.equal(wfSrc.includes("'Standard General Shift'"), false);

  const apiSrc = readMobileFile('services/hrms-api.ts');
  const polIdx = apiSrc.indexOf('async getMyAttendancePolicies()');
  assert.ok(apiSrc.slice(polIdx, polIdx + 650).includes('return [single]'));
  assert.ok(apiSrc.includes("'/api/v1/hr/attendance/daily-reports'"));
  assert.ok(apiSrc.includes("'/api/v1/me/attendance/daily-reports'"));
  assert.equal(apiSrc.includes("'/api/attendance/daily-report'"), false);
  assert.equal(apiSrc.includes("'/api/attendance/my-daily-reports'"), false);
});

test('P4-HR09-015: Resignation, WFH, and Trip date fields align with backend schemas', () => {
  const apiSrc = readMobileFile('services/hrms-api.ts');
  const resigIdx = apiSrc.indexOf('async submitMyResignation(');
  const resigBlock = apiSrc.slice(resigIdx, resigIdx + 800);
  assert.ok(resigBlock.includes('requestedLastWorkingDay:'));
  assert.ok(resigBlock.includes('description:'));

  const wfhIdx = apiSrc.indexOf('async createMyWfhRequest(');
  const wfhBlock = apiSrc.slice(wfhIdx, wfhIdx + 520);
  assert.ok(wfhBlock.includes('fromDate: resolvedFrom'));
  assert.ok(wfhBlock.includes('toDate: resolvedTo'));

  const growthSrc = readMobileFile('components/ess/growth-panels.tsx');
  assert.ok(growthSrc.includes('formatShortDate(t.fromDate || t.startDate)'));
  assert.ok(growthSrc.includes('formatShortDate(t.toDate || t.endDate)'));

  const talentSrc = readMobileFile('components/hr/talent-org-panels.tsx');
  assert.ok(talentSrc.includes('formatShortDate(t.fromDate || t.startDate)'));
  assert.ok(talentSrc.includes('formatShortDate(t.toDate || t.endDate)'));
});

test('P4-HR09-016: HrDocumentsPanel verification & letter queue, HrLeavePanel reversal, and HrAttendancePanel WFH queue are wired', () => {
  const talentSrc = readMobileFile('components/hr/talent-org-panels.tsx');
  assert.ok(talentSrc.includes('hrmsApi.updateHrDocumentStatus('));
  assert.ok(talentSrc.includes('hrmsApi.getHrDocumentRequests()'));
  assert.ok(talentSrc.includes('hrmsApi.resolveHrDocumentRequest('));
  assert.ok(talentSrc.includes('<DocumentPreviewModal'));

  const opsSrc = readMobileFile('components/hr/operations-panels.tsx');
  assert.ok(opsSrc.includes('hrmsApi.reverseHrLeaveApplication('));
  assert.ok(opsSrc.includes('hrmsApi.getHrWfhRequests()'));
  assert.ok(opsSrc.includes('hrmsApi.reviewHrWfhRequest('));
  assert.ok(opsSrc.includes("{ key: 'wfh', label: 'WFH Queue' }"));
});

// ---------------------------------------------------------------------------
// P4-HR09-017, P4-HR09-018, P4-HR09-019 (P2 / P3)
// ---------------------------------------------------------------------------
test('P4-HR09-017: SmartPunchPanel checks GPS permission silently on mount and SlideToPunch only confirms on settled success', () => {
  const smartSrc = readMobileFile('components/ess/smart-punch-panel.tsx');
  assert.ok(smartSrc.includes('Location.getForegroundPermissionsAsync()'));
  assert.equal(
    smartSrc.includes('useEffect(() => {\n    void handleAcquireGps();\n  }, [handleAcquireGps])'),
    false,
    'SmartPunchPanel must not auto-request foreground GPS permission on mount'
  );

  const slideSrc = readMobileFile('components/ui/slide-to-punch.tsx');
  assert.ok(slideSrc.includes('if (outcome === false) return;'));
  assert.ok(slideSrc.includes('setMorphConfirmed(false)'));
  assert.ok(slideSrc.includes('morphConfirmed ? theme.success : fillColor'));
});

test('P4-HR09-018: leave cancellation modal, dry-run errors, regularization ?mode=overtime, ticket swipe RBAC, cache cross-invalidation, and no hardcoded 94%', () => {
  const reqSrc = readMobileFile('app/(tabs)/requests/index.tsx');
  assert.ok(reqSrc.includes('<LeaveDetailAndCancelModal'));
  assert.ok(reqSrc.includes('onPress={() => setSelectedLeaveDetail(req)}'));

  const wfSrc = readMobileFile('components/ess/workforce-panels.tsx');
  assert.ok(wfSrc.includes("st === 'APPROVED' && Boolean(endIso) && endIso >= todayIsoDate()"));
  assert.ok(wfSrc.includes('dryRunQuery.isError'));
  assert.ok(wfSrc.includes('<LeaveDetailAndCancelModal'));

  const applySrc = readMobileFile('app/sheets/apply-leave.tsx');
  assert.ok(applySrc.includes('dryRunQuery.isError'));

  const regSheetSrc = readMobileFile('app/sheets/submit-regularization.tsx');
  assert.ok(regSheetSrc.includes('useLocalSearchParams<{ mode?: string }>()'));
  assert.ok(regSheetSrc.includes("=== 'overtime'"));

  const ticketsSrc = readMobileFile('app/apps/tickets.tsx');
  assert.ok(ticketsSrc.includes('canManageTicketStatus'));
  assert.ok(ticketsSrc.includes('canSwipeStatus={canManageTicketStatus}'));

  const opsSrc = readMobileFile('components/hr/operations-panels.tsx');
  assert.ok(opsSrc.includes("queryKey: ['hr-regs']"));
  assert.ok(opsSrc.includes("queryKey: ['hr-regularizations']"));
  assert.ok(opsSrc.includes("queryKey: ['hr-leave-apps-pending']"));
  assert.ok(opsSrc.includes("queryKey: ['hr-leave-apps']"));

  const talentSrc = readMobileFile('components/hr/talent-org-panels.tsx');
  assert.equal(talentSrc.includes('asNum(metrics.attendanceRate, 94)'), false, 'Hardcoded 94% fallback must be removed');
});

test('P4-HR09-019: ErrorState with onRetry is rendered across all audited ESS & HR core panels', () => {
  const checks = [
    ['components/ess/workspace-panels.tsx', ['docsQuery.isError', 'reqsQuery.isError', 'contractsQuery.isError', 'acksQuery.isError', 'assetsQuery.isError', 'dirQuery.isError', 'engQuery.isError', 'ticketsQuery.isError', 'poshQuery.isError']],
    ['components/ess/people-holidays-announcements.tsx', ['annQuery.isError', 'holQuery.isError']],
    ['components/ess/workforce-panels.tsx', ['logsQuery.isError', 'timesheetsQuery.isError', 'regQuery.isError', 'reqQuery.isError', 'shiftsQuery.isError', 'leavesQuery.isError']],
    ['components/hr/operations-panels.tsx', ['liveQuery.isError', 'recordsQuery.isError', 'otQuery.isError', 'wfhQuery.isError', 'shiftsQuery.isError', 'swapsQuery.isError', 'dailyReportsQuery.isError', 'verificationQuery.isError', 'appsQuery.isError', 'compOffQuery.isError', 'balQuery.isError', 'typesQuery.isError']],
    ['components/hr/talent-org-panels.tsx', ['docsQuery.isError', 'reqsQuery.isError', 'contractsQuery.isError', 'lettersQuery.isError']],
  ];

  for (const [relPath, markers] of checks) {
    const src = readMobileFile(relPath);
    assert.ok(src.includes('<ErrorState'), `${relPath} must render <ErrorState`);
    for (const marker of markers) {
      assert.ok(src.includes(marker), `${relPath} must handle ${marker}`);
    }
  }
});
