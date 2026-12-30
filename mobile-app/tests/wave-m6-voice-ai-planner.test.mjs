import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..');

function readMobileFile(relPath) {
  return fs.readFileSync(path.join(MOBILE_ROOT, relPath), 'utf8');
}

test('Wave FS-6: Zero raw <TextInput>, zero withRepeat(, zero Alert.alert across Copilot, Voice Teammate & AI Project Planner', () => {
  const files = [
    'app/(tabs)/copilot/index.tsx',
    'app/sheets/create-project.tsx',
    'components/copilot/voice-teammate-widgets.tsx',
    'components/copilot/risk-triage-and-planner.tsx',
  ];

  for (const rel of files) {
    const src = readMobileFile(rel);
    assert.equal(/<TextInput\b/.test(src), false, `${rel} must use AppInput v2 instead of raw <TextInput>`);
    assert.equal(/withRepeat\s*\(/.test(src), false, `${rel} must not use infinite withRepeat( loops`);
    assert.equal(/Alert\.alert\s*\(/.test(src), false, `${rel} must not use blocking Alert.alert dialogs`);
  }
});

test('Wave FS-6: Voice Teammate supports 30-bar waveform, Offline Pending Captures, Processing Checklist, Clarify, Diff Review & Source Transcript', () => {
  const widgets = readMobileFile('components/copilot/voice-teammate-widgets.tsx');
  assert.ok(widgets.includes('WAVEFORM_BAR_COUNT = 30'));
  assert.ok(widgets.includes('mhrms_ai_pending_captures_v1'));
  assert.ok(widgets.includes('AI PROCESSING CHECKLIST'));
  assert.ok(widgets.includes('Clarify Capture'));
  assert.ok(widgets.includes('Review Proposed Changes'));
  assert.ok(widgets.includes('SourceTranscriptModal'));
  assert.ok(widgets.includes('DailyDigestView'));
  assert.ok(widgets.includes('Mark all seen'));
  assert.ok(widgets.includes('showUndoToast'));
  assert.ok(widgets.includes('showOfflineToast'));

  const copilot = readMobileFile('app/(tabs)/copilot/index.tsx');
  assert.ok(copilot.includes('VoiceTeammateComposer'));
  assert.ok(copilot.includes('DailyDigestView'));
  assert.ok(copilot.includes('RiskDetailAndTriageModal'));
  assert.ok(copilot.includes("capture === 'voice'"));
});

test('Wave FS-6: Risk Triage modal, 4-Week AI Project Planner & Rich OS Push AI_TASK_CHECKIN category are wired', () => {
  const triage = readMobileFile('components/copilot/risk-triage-and-planner.tsx');
  assert.ok(triage.includes('RiskDetailAndTriageModal'));
  assert.ok(triage.includes('AiProjectPlannerFlow'));
  assert.ok(triage.includes("'reassign'"));
  assert.ok(triage.includes("'deadline'"));
  assert.ok(triage.includes("'nudge'"));
  assert.ok(triage.includes("'dismiss'"));
  assert.ok(triage.includes("'blocked'"));
  assert.ok(triage.includes("'ask'"));
  assert.ok(triage.includes('Discard drafted plan?'));

  const createProj = readMobileFile('app/sheets/create-project.tsx');
  assert.ok(createProj.includes('AiProjectPlannerFlow'));
  assert.ok(createProj.includes('AI 4-Week Planner'));

  const pushSrc = readMobileFile('services/push-notifications.ts');
  assert.ok(pushSrc.includes("AI_TASK_CHECKIN_CATEGORY_ID = 'AI_TASK_CHECKIN'"));
  assert.ok(pushSrc.includes("buttonTitle: 'On track'"));
  assert.ok(pushSrc.includes("buttonTitle: 'Done'"));
  assert.ok(pushSrc.includes("buttonTitle: 'Still blocked'"));
  assert.ok(pushSrc.includes("buttonTitle: 'Reply by voice'"));
  assert.ok(pushSrc.includes('/(tabs)/copilot?capture=voice'));
});
