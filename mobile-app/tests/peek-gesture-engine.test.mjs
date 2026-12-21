import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLensSquashStretch,
  GestureTabEngine,
  isPointInRect,
  PEEK_LENS_SPRING,
} from '../utils/gesture-tab-engine.ts';

test('PEEK #1 Drop to Save bookmarks item in place without switching active tab', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 0;

  const ok = engine.dropItemOnTarget('holiday-diwali', 'saved-tab');
  assert.equal(ok, true);
  assert.equal(engine.active, 0);
  assert.deepEqual(events, [
    { type: 'SAVE_IN_PLACE', itemId: 'holiday-diwali', activeTabPreserved: 0 },
  ]);
});

test('PEEK #2 Park a Draft collapses composer into pen badge and restores on Inbox tap', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });

  engine.parkDraft('Please approve my Q2 travel claim.');
  assert.equal(engine.parkedDraft, 'Please approve my Q2 travel claim.');
  assert.deepEqual(events[0], {
    type: 'DRAFT_PARKED',
    badge: 'pen',
    text: 'Please approve my Q2 travel claim.',
  });

  // Switching to Inbox (tab 2) automatically restores the parked draft
  engine.tapTab(2, [0, 2]);
  assert.equal(engine.active, 2);
  assert.equal(engine.parkedDraft, null);
  assert.deepEqual(events[1], { type: 'SWITCH_TAB', active: 2, restoreDraft: true });
  assert.deepEqual(events[2], {
    type: 'DRAFT_RESTORED',
    text: 'Please approve my Q2 travel claim.',
  });
});

test('PEEK #3 Scroll Rewind springs to y=0 on Home retap and rewinds to savedScrollY on second retap', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 0;
  engine.scrollY = 480;

  engine.tapTab(0);
  assert.equal(engine.scrollY, 0);
  assert.equal(engine.savedScrollY, 480);
  assert.deepEqual(events[0], { type: 'SCROLL_TOP', canRewindTo: 480 });

  engine.tapTab(0);
  assert.equal(engine.scrollY, 480);
  assert.equal(engine.savedScrollY, 0);
  assert.deepEqual(events[1], { type: 'SCROLL_REWIND', y: 480 });
});

test('PEEK #4 Next Unread Hop cycles unread Inbox rows when retapping active Inbox', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 2;

  engine.tapTab(2, [1, 4, 7]);
  engine.tapTab(2, [1, 4, 7]);
  engine.tapTab(2, [1, 4, 7]);
  engine.tapTab(2, [1, 4, 7]);

  assert.deepEqual(events, [
    { type: 'JUMP_UNREAD', rowIndex: 1 },
    { type: 'JUMP_UNREAD', rowIndex: 4 },
    { type: 'JUMP_UNREAD', rowIndex: 7 },
    { type: 'JUMP_UNREAD', rowIndex: 1 },
  ]);
});

test('PEEK #5 Hold to Reorder commits new slot order cleanly with boundary clamping', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });

  assert.equal(engine.holdMs, 320);
  engine.moveTab(4, 1);
  assert.deepEqual(engine.order, [0, 4, 1, 2, 3]);
  assert.deepEqual(events[0], { type: 'TABS_REORDERED', order: [0, 4, 1, 2, 3] });

  engine.moveTab(0, 99);
  assert.deepEqual(engine.order, [4, 1, 2, 3, 0]);
});

test('PEEK #6 Tab History Fan opens when pulling upward > 14% on the currently active tab', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 1;

  const outcome = engine.releaseVerticalPull(1, 0.22);
  assert.equal(outcome, 'history');
  assert.deepEqual(events, [{ type: 'OPEN_HISTORY_FAN', tabId: 1 }]);
});

test('PEEK #7 Pull to Peek (< 45%) snaps shut cleanly without switching route', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 0;

  const outcome = engine.releaseVerticalPull(2, 0.34);
  assert.equal(outcome, 'peek-closed');
  assert.equal(engine.splitLocked, false);
  assert.equal(engine.active, 0);
  assert.deepEqual(events, [{ type: 'DISMISS_PEEK' }]);
});

test('PEEK #8 Split-Screen Drop (>= 45%) locks dual panes and enables cross-divider card attachment', () => {
  const events = [];
  const engine = new GestureTabEngine({ onChange: (e) => events.push(e) });
  engine.active = 0;

  // Before split lock, dropping onto split-draft is rejected
  assert.equal(engine.dropItemOnTarget('card-1', 'split-draft'), false);

  const outcome = engine.releaseVerticalPull(2, 0.52);
  assert.equal(outcome, 'split');
  assert.equal(engine.splitLocked, true);
  assert.deepEqual(events[0], { type: 'LOCK_SPLIT_VIEW', topTab: 0, bottomTab: 2 });

  // Once split-locked, dragging a card across the divider attaches it to the reply draft
  assert.equal(engine.dropItemOnTarget('card-1', 'split-draft'), true);
  assert.deepEqual(events[1], { type: 'ATTACH_TO_SPLIT_DRAFT', itemId: 'card-1' });
});

test('PEEK 2nd-order spring lens constants, squash-stretch physics and hit-test rect geometry', () => {
  assert.equal(PEEK_LENS_SPRING.stiffness, 360);
  assert.equal(PEEK_LENS_SPRING.damping, 25);

  const idle = computeLensSquashStretch(0);
  assert.equal(idle.scaleX, 1);
  assert.equal(idle.scaleY, 1);

  const fast = computeLensSquashStretch(600);
  assert.ok(fast.scaleX > 1.2 && fast.scaleX <= 1.24);
  assert.ok(fast.scaleY < 1 && fast.scaleY > 0.88);
  assert.ok(Math.abs(fast.scaleX * fast.scaleY * fast.scaleY - 1) < 1e-6);

  const rect = { x: 240, y: 760, width: 60, height: 52 };
  assert.equal(isPointInRect(270, 785, rect), true);
  assert.equal(isPointInRect(225, 785, rect, 20), true);
  assert.equal(isPointInRect(100, 100, rect, 20), false);
});
