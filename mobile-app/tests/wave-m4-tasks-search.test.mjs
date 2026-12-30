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

test('Wave FS-4: Zero raw <TextInput> across Tasks, Create Task, Task Detail & Global Search', () => {
  const files = [
    'app/apps/tasks.tsx',
    'app/sheets/create-task.tsx',
    'app/sheets/task-detail.tsx',
    'app/(tabs)/search/index.tsx',
    'components/tasks/task-workspace-widgets.tsx',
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

test('Wave FS-4: Tasks hub wires TaskFolderGrid, Due Soon/Upcoming/Overdue chips, FlashList, QuickCreateFabPopup & SearchExperience', () => {
  const tasksSrc = readMobileFile('app/apps/tasks.tsx');
  assert.ok(tasksSrc.includes('TaskFolderGrid'), 'tasks.tsx must render TaskFolderGrid');
  assert.ok(tasksSrc.includes('RichTaskCard'), 'tasks.tsx must render RichTaskCard');
  assert.ok(tasksSrc.includes('QuickCreateFabPopup'), 'tasks.tsx must mount QuickCreateFabPopup');
  assert.ok(tasksSrc.includes('WorkspaceTaskDetailModal'), 'tasks.tsx must mount WorkspaceTaskDetailModal');
  assert.ok(tasksSrc.includes('SearchExperience'), 'tasks.tsx must integrate 4-state SearchExperience');
  assert.ok(tasksSrc.includes('FlashList'), 'tasks.tsx must virtualize task rows with FlashList');
  assert.ok(tasksSrc.includes("'due_soon'") && tasksSrc.includes("'overdue'"), 'tasks.tsx must expose due buckets');
  assert.ok(tasksSrc.includes('showUndoToast'), 'toggling a task must show Undo toast');

  const widgetsSrc = readMobileFile('components/tasks/task-workspace-widgets.tsx');
  assert.ok(widgetsSrc.includes('Add New Task'));
  assert.ok(widgetsSrc.includes('Add New Project'));
  assert.ok(widgetsSrc.includes('Schedule a Meeting'));
  assert.ok(widgetsSrc.includes('addTaskSubtask') && widgetsSrc.includes('toggleTaskSubtask'));
  assert.ok(widgetsSrc.includes('addTaskComment'));
});

test('Wave FS-4: Global Search supports Tasks category + Typing Mode prefix highlight', () => {
  const searchSrc = readMobileFile('app/(tabs)/search/index.tsx');
  assert.ok(searchSrc.includes("value: 'tasks'"), 'Global Search must include Tasks category tab');
  assert.ok(searchSrc.includes('splitPrefixHighlight'), 'Global Search must highlight matching prefixes while typing');
  assert.ok(searchSrc.includes('/apps/tasks?taskId='), 'Task search results must deep-link into tasks screen');
});
