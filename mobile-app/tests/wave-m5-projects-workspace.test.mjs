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

test('Wave FS-5: Zero raw <TextInput> across Projects Portfolio, 5-Tab Workspace, Tabs Kit & Task Detail', () => {
  const files = [
    'app/apps/projects.tsx',
    'app/apps/projects/[id].tsx',
    'components/projects/project-workspace-tabs.tsx',
    'app/sheets/task-detail.tsx',
  ];

  for (const rel of files) {
    const src = readMobileFile(rel);
    assert.equal(
      /<TextInput\b/.test(src),
      false,
      `${rel} must use AppInput v2 instead of raw <TextInput>`
    );
  }
});

test('Wave FS-5: Project Workspace implements 5-Tab Architecture (List, Board, Timeline, Activity, Health) + Settings & Undo Toast', () => {
  const screenSrc = readMobileFile('app/apps/projects/[id].tsx');
  assert.ok(screenSrc.includes("'list'"), 'must include List tab');
  assert.ok(screenSrc.includes("'board'"), 'must include Board tab');
  assert.ok(screenSrc.includes("'timeline'"), 'must include Timeline tab');
  assert.ok(screenSrc.includes("'activity'"), 'must include Activity tab');
  assert.ok(screenSrc.includes("'health'"), 'must include Health tab');
  assert.ok(screenSrc.includes('showUndoToast'), 'Kanban/List move must display Undo toast');
  assert.ok(screenSrc.includes('ProjectSettingsSheet'), 'must mount ProjectSettingsSheet');
  assert.ok(screenSrc.includes('AddProjectMemberSheet'), 'must mount AddProjectMemberSheet');

  const tabsSrc = readMobileFile('components/projects/project-workspace-tabs.tsx');
  assert.ok(tabsSrc.includes('ProjectListAccordionView'));
  assert.ok(tabsSrc.includes('ProjectKanbanBoardView'));
  assert.ok(tabsSrc.includes('ProjectGanttTimelineView'));
  assert.ok(tabsSrc.includes('ProjectActivityFeedView'));
  assert.ok(tabsSrc.includes('ProjectHealthView'));
  assert.ok(tabsSrc.includes('7-Day Delivery Pulse'));
  assert.ok(tabsSrc.includes('Filter Activity by Person'));
});

test('Wave FS-5: Task Detail supports dedicated Picker Sheets, Workload Hints, @mention popover & Delete Confirm', () => {
  const detailSrc = readMobileFile('app/sheets/task-detail.tsx');
  assert.ok(detailSrc.includes("type PickerSheet = null | 'status' | 'priority' | 'people' | 'attach' | 'delete'"));
  assert.ok(detailSrc.includes('task-mention-popover'), 'Task Detail must render floating @mention autocomplete popover');
  assert.ok(detailSrc.includes('workloadMap'), 'People Picker must surface real workload hints');
  assert.ok(detailSrc.includes('Delete Task?'), 'Delete Task must prompt confirmation dialog before deletion');
});
