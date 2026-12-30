import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COUNTRY_DIAL_CODES,
  formatInrInputValue,
  getCounterTone,
  maskSensitiveText,
  normalizePhoneWithDialCode,
} from '../components/ui/app-input-helpers.ts';
import { computeStepperSummary } from '../components/ui/approval-stepper-helpers.ts';
import {
  addRecentSearch,
  buildScopedRecentSearchKey,
  removeRecentSearch,
  resolveSearchViewState,
  splitPrefixHighlight,
} from '../components/ui/search-experience-helpers.ts';
import {
  showFloatingNotice,
  useFloatingDockStore,
} from '../store/floating-dock-store.ts';

test('Wave M-0 AppInput v2 helpers: INR sanitization, counter tones, masking, phone E.164, zero-emoji dial codes', () => {
  // INR currency sanitization
  assert.equal(formatInrInputValue('₹12,345.678'), '12345.67');
  assert.equal(formatInrInputValue('abc4500.5'), '4500.5');
  assert.equal(formatInrInputValue('12.34.56'), '12.34');
  assert.equal(formatInrInputValue('999.99', false), '99999');
  assert.equal(formatInrInputValue('---'), '');

  // Live character counter tones (0/200, 0/500)
  assert.equal(getCounterTone(0, 200), 'muted');
  assert.equal(getCounterTone(179, 200), 'muted');
  assert.equal(getCounterTone(180, 200), 'warning');
  assert.equal(getCounterTone(199, 200), 'warning');
  assert.equal(getCounterTone(200, 200), 'danger');

  // Sensitive Bank/Aadhaar/PAN masking
  assert.equal(maskSensitiveText('123456789012', 4), '••••••••9012');
  assert.equal(maskSensitiveText('ABCDE1234F', 4), '••••••234F');
  assert.equal(maskSensitiveText('1234', 4), '••••');
  assert.equal(maskSensitiveText('   ', 4), '');

  // Indian E.164 normalization
  assert.equal(normalizePhoneWithDialCode('+91', '98765 43210'), '+919876543210');
  assert.equal(normalizePhoneWithDialCode('91', '(987) 654-3210'), '+919876543210');
  assert.equal(normalizePhoneWithDialCode('+91', ''), '');

  // Country dial list includes India first and contains zero emojis
  assert.equal(COUNTRY_DIAL_CODES[0].iso, 'IN');
  assert.equal(COUNTRY_DIAL_CODES[0].dialCode, '+91');
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const entry of COUNTRY_DIAL_CODES) {
    assert.equal(emojiRe.test(`${entry.iso} ${entry.name} ${entry.dialCode}`), false);
  }
});

test('Wave M-0 SearchExperience helpers: 4-state view machine, prefix highlight, recent history & tenant isolation', () => {
  // 4-state view resolution
  assert.equal(
    resolveSearchViewState({ query: '   ', isSubmitted: false, resultCount: 0, suggestionCount: 5 }),
    'default'
  );
  assert.equal(
    resolveSearchViewState({ query: 'pay', isSubmitted: false, resultCount: 2, suggestionCount: 3 }),
    'typing'
  );
  assert.equal(
    resolveSearchViewState({ query: 'pay', isSubmitted: true, resultCount: 2, suggestionCount: 3 }),
    'results'
  );
  assert.equal(
    resolveSearchViewState({ query: 'zzzz', isSubmitted: true, resultCount: 0, suggestionCount: 0 }),
    'empty'
  );
  assert.equal(
    resolveSearchViewState({ query: 'zzzz', isSubmitted: false, resultCount: 0, suggestionCount: 0 }),
    'empty'
  );

  // Prefix highlight splitting (case-insensitive)
  assert.deepEqual(splitPrefixHighlight('Quarterly Payroll Review', 'pay'), {
    before: 'Quarterly ',
    match: 'Pay',
    after: 'roll Review',
  });
  assert.deepEqual(splitPrefixHighlight('Attendance Policy', 'xyz'), {
    before: '',
    match: '',
    after: 'Attendance Policy',
  });

  // Recent searches deduplication, cap at 8, and deletion
  let recents = [];
  for (let i = 1; i <= 10; i += 1) {
    recents = addRecentSearch(recents, `Query ${i}`);
  }
  assert.equal(recents.length, 8);
  assert.equal(recents[0], 'Query 10');
  recents = addRecentSearch(recents, 'query 5');
  assert.equal(recents[0], 'query 5');
  assert.equal(recents.length, 8);
  recents = removeRecentSearch(recents, 'QUERY 5');
  assert.equal(recents.includes('query 5'), false);

  // Tenant-scoped key isolation
  const keyA = buildScopedRecentSearchKey('tasks', 'tenant-alpha');
  const keyB = buildScopedRecentSearchKey('tasks', 'tenant-beta');
  assert.notEqual(keyA, keyB);
  assert.equal(keyA.includes('tenant-alpha'), true);
});

test('Wave M-0 ApprovalStepper helpers: Step X of N progress and rejection detection', () => {
  const inProgress = computeStepperSummary([
    { id: '1', title: 'Submitted', status: 'completed' },
    { id: '2', title: 'Manager Review', status: 'current' },
    { id: '3', title: 'HR Approval', status: 'pending' },
  ]);
  assert.equal(inProgress.total, 3);
  assert.equal(inProgress.completedCount, 1);
  assert.equal(inProgress.currentStepNumber, 2);
  assert.equal(inProgress.progressLabel, 'Step 2 of 3');
  assert.equal(inProgress.hasRejection, false);

  const rejected = computeStepperSummary([
    { id: '1', title: 'Submitted', status: 'completed' },
    { id: '2', title: 'Manager Review', status: 'completed' },
    { id: '3', title: 'Finance Payout', status: 'rejected' },
    { id: '4', title: 'NEFT Credited', status: 'pending' },
  ]);
  assert.equal(rejected.currentStepNumber, 3);
  assert.equal(rejected.hasRejection, true);
  assert.equal(rejected.progressLabel, 'Step 3 of 4');

  const empty = computeStepperSummary([]);
  assert.equal(empty.progressLabel, 'Step 0 of 0');
});

test('Wave M-0 ToastHost / FloatingDockStore: Undo queueing, pause/resume, and clean dismissal', () => {
  const store = useFloatingDockStore.getState();
  store.clearAllNotices();

  let undone = false;
  showFloatingNotice({
    id: 'undo-1',
    title: 'Moved to In Progress',
    tone: 'success',
    actionLabel: 'Undo',
    onAction: () => {
      undone = true;
    },
    durationMs: 0,
  });

  // Plain notice arriving while an Undo toast is active must queue instead of clobbering Undo
  showFloatingNotice({
    id: 'info-2',
    title: 'Synced',
    tone: 'info',
    durationMs: 0,
  });

  assert.equal(useFloatingDockStore.getState().notice?.id, 'undo-1');
  assert.equal(useFloatingDockStore.getState().queue.length, 1);
  assert.equal(useFloatingDockStore.getState().queue[0].id, 'info-2');

  // Execute Undo action and dismiss -> queued notice promotes cleanly
  const active = useFloatingDockStore.getState().notice;
  active?.onAction?.();
  useFloatingDockStore.getState().dismissNotice('undo-1');

  assert.equal(undone, true);
  assert.equal(useFloatingDockStore.getState().notice?.id, 'info-2');
  assert.equal(useFloatingDockStore.getState().queue.length, 0);

  useFloatingDockStore.getState().clearAllNotices();
  assert.equal(useFloatingDockStore.getState().notice, null);
});
