import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_TASKS, SEED_WORKSPACES } from '../data/seedTasks';
import { clampMinutes, formatTimerClock } from '../hooks/useFocusTimer';
import {
  ACTIVE_WORKSPACE_STORAGE_KEY,
  DEFAULT_FOCUS_PREFS,
  LEGACY_ACTIVE_WORKSPACE_STORAGE_KEYS,
  LEGACY_TASKS_STORAGE_KEYS,
  LEGACY_WORKSPACES_STORAGE_KEYS,
  TASKS_STORAGE_KEY,
  WORKSPACES_STORAGE_KEY,
  getExportFilename,
  loadFocusPrefs,
  loadStoredActiveWorkspaceId,
  loadStoredTasks,
  loadStoredWorkspaces,
  saveFocusPrefs,
} from './storage';
import {
  addTask,
  clearObeTasks,
  computeDropTargetIndex,
  createInitialState,
  createWorkspace,
  cycleTaskPriority,
  cycleWorkspace,
  deleteTask,
  deleteWorkspace,
  formatExactDateTime,
  getBucketCounts,
  getBucketTasks,
  getTaskDisplayTimestamp,
  getVisibleTasks,
  getWorkspaceTaskCounts,
  moveSelection,
  moveTaskToBucket,
  moveTaskToWorkspace,
  parseQuickAddInput,
  parseVimCommand,
  redoState,
  renameWorkspace,
  reorderTaskByStep,
  reorderTaskRelativeToTarget,
  resolveWorkspaceByQuery,
  sortBucket,
  switchBucket,
  switchWorkspace,
  toggleTaskComplete,
  undoState,
  updateTask,
} from './taskReducer';

test('initializes normalized orders per workspace and selects first active task in active workspace', () => {
  const state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  assert.equal(state.activeWorkspaceId, 'ws-work');
  const workActive = getBucketTasks(state.tasks, 'active', 'ws-work');
  const homelabActive = getBucketTasks(state.tasks, 'active', 'ws-homelab');
  assert.equal(workActive.length, 5);
  assert.equal(homelabActive.length, 2);
  assert.deepEqual(
    workActive.map((t) => t.order),
    [0, 1, 2, 3, 4]
  );
  assert.deepEqual(
    homelabActive.map((t) => t.order),
    [0, 1]
  );
  assert.equal(state.selectedTaskId, workActive[0].id);
});

test('quick-add parses inline priority and area metadata cleanly', () => {
  const parsed = parseQuickAddInput('Migrate legacy cron workers !1 #ops');
  assert.equal(parsed.title, 'Migrate legacy cron workers');
  assert.equal(parsed.priority, 1);
  assert.equal(parsed.area, 'ops');

  const parsedFallback = parseQuickAddInput('Write postmortem notes', 3);
  assert.equal(parsedFallback.title, 'Write postmortem notes');
  assert.equal(parsedFallback.priority, 3);
  assert.equal(parsedFallback.area, '');
});

test('adds tasks at bottom (o) and top (O) scoped to active workspace with contiguous ranks', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  state = addTask(state, { rawTitle: 'Bottom task !2 #core', position: 'bottom', id: 'bottom-1' });
  let active = getBucketTasks(state.tasks, 'active', 'ws-work');
  assert.equal(active[active.length - 1].id, 'bottom-1');
  assert.equal(active[active.length - 1].workspaceId, 'ws-work');
  assert.equal(state.selectedTaskId, 'bottom-1');

  state = addTask(state, { rawTitle: 'Urgent top task !1 #sec', position: 'top', id: 'top-1' });
  active = getBucketTasks(state.tasks, 'active', 'ws-work');
  assert.equal(active[0].id, 'top-1');
  assert.equal(active[0].order, 0);
  assert.equal(active[1].order, 1);
});

test('reorders tasks via J/K step and drag-and-drop relative drop placement within workspace', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  const originalOrder = getBucketTasks(state.tasks, 'active', 'ws-work').map((t) => t.id);

  // Move rank #2 up to rank #1 (K)
  state = reorderTaskByStep(state, originalOrder[1], 'up');
  assert.deepEqual(
    getBucketTasks(state.tasks, 'active', 'ws-work').map((t) => t.id),
    [originalOrder[1], originalOrder[0], originalOrder[2], originalOrder[3], originalOrder[4]]
  );

  // Drag rank #1 after rank #4
  state = reorderTaskRelativeToTarget(state, originalOrder[1], originalOrder[3], 'after');
  assert.deepEqual(
    getBucketTasks(state.tasks, 'active', 'ws-work').map((t) => t.id),
    [originalOrder[0], originalOrder[2], originalOrder[3], originalOrder[1], originalOrder[4]]
  );

  assert.equal(computeDropTargetIndex(0, 3, 'after'), 3);
  assert.equal(computeDropTargetIndex(4, 1, 'before'), 1);
});

test('moves tasks to Backlog, marks OBE with reason, toggles Done, and supports undo/redo', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  const firstId = state.selectedTaskId!;
  const initialCounts = getBucketCounts(state.tasks, 'ws-work');

  // Send to backlog
  state = moveTaskToBucket(state, firstId, 'backlog');
  assert.equal(getBucketCounts(state.tasks, 'ws-work').active, initialCounts.active - 1);
  assert.equal(getBucketCounts(state.tasks, 'ws-work').backlog, initialCounts.backlog + 1);
  assert.notEqual(state.selectedTaskId, firstId);

  // Undo returns it to Active
  state = undoState(state);
  assert.equal(getBucketCounts(state.tasks, 'ws-work').active, initialCounts.active);
  assert.equal(state.selectedTaskId, firstId);

  // Redo moves it back to Backlog
  state = redoState(state);
  assert.equal(getBucketCounts(state.tasks, 'ws-work').backlog, initialCounts.backlog + 1);

  // Mark next selected Active task as OBE with reason
  const obeTargetId = state.selectedTaskId!;
  state = moveTaskToBucket(state, obeTargetId, 'obe', {
    obeReason: 'Superseded by managed service',
  });
  const obeTask = state.tasks.find((t) => t.id === obeTargetId)!;
  assert.equal(obeTask.bucket, 'obe');
  assert.equal(obeTask.obeReason, 'Superseded by managed service');
  assert.ok(obeTask.obeAt);

  // Toggle complete and back
  const nextActiveId = state.selectedTaskId!;
  state = toggleTaskComplete(state, nextActiveId);
  assert.equal(state.tasks.find((t) => t.id === nextActiveId)?.bucket, 'completed');
  state = toggleTaskComplete(state, nextActiveId);
  assert.equal(state.tasks.find((t) => t.id === nextActiveId)?.bucket, 'active');
});

test('selection movement, filtering, priority cycling, sorting, delete, and workspace-scoped clear-obe', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  state = moveSelection(state, 'bottom');
  const active = getBucketTasks(state.tasks, 'active', 'ws-work');
  assert.equal(state.selectedTaskId, active[active.length - 1].id);

  state = moveSelection(state, 'top');
  assert.equal(state.selectedTaskId, active[0].id);

  // Search filtering scoped to Work
  const filtered = getVisibleTasks(state.tasks, 'active', 'all', 'SQL', 'ws-work');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'tsk-02');

  // Cycle priority
  const prevP = state.tasks.find((t) => t.id === 'tsk-01')!.priority;
  state = cycleTaskPriority(state, 'tsk-01');
  assert.equal(state.tasks.find((t) => t.id === 'tsk-01')!.priority, prevP === 1 ? 2 : 1);

  // Sort active by priority puts P1 first
  state = sortBucket(state, 'active', 'priority');
  const afterSort = getBucketTasks(state.tasks, 'active', 'ws-work');
  assert.equal(afterSort[0].priority, 1);

  // Delete and undo
  const countBefore = state.tasks.length;
  state = deleteTask(state, 'tsk-01');
  assert.equal(state.tasks.length, countBefore - 1);
  state = undoState(state);
  assert.equal(state.tasks.length, countBefore);

  // Clear OBE only clears OBE in active workspace (Work), keeping Homelab OBE intact
  const homelabObeBefore = getBucketCounts(state.tasks, 'ws-homelab').obe;
  assert.ok(homelabObeBefore > 0);
  state = switchBucket(state, 'obe');
  state = clearObeTasks(state);
  assert.equal(getBucketCounts(state.tasks, 'ws-work').obe, 0);
  assert.equal(getBucketCounts(state.tasks, 'ws-homelab').obe, homelabObeBefore);
});

test('captures forming ideas without switching away from active queue and supports promoting them', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  const initialActiveSelected = state.selectedTaskId;
  const ideasBefore = getBucketCounts(state.tasks, 'ws-work').ideas;

  state = addTask(state, {
    rawTitle: 'Investigate SQLite WAL mode for local cache !2 #storage',
    bucket: 'ideas',
    position: 'top',
    stayInCurrentBucket: true,
    id: 'idea-new-1',
  });

  assert.equal(state.activeBucket, 'active');
  assert.equal(state.selectedTaskId, initialActiveSelected);
  assert.equal(getBucketCounts(state.tasks, 'ws-work').ideas, ideasBefore + 1);
  assert.equal(getBucketTasks(state.tasks, 'ideas', 'ws-work')[0].id, 'idea-new-1');

  state = switchBucket(state, 'ideas');
  assert.equal(state.selectedTaskId, 'idea-new-1');
  state = moveTaskToBucket(state, 'idea-new-1', 'active');
  assert.equal(state.tasks.find((t) => t.id === 'idea-new-1')?.bucket, 'active');
});

test('creates, switches, cycles, renames, deletes workspaces and isolates tasks per workspace', () => {
  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  assert.equal(state.activeWorkspaceId, 'ws-work');

  // Cycle next (gt) -> Homelab -> Personal -> wraps to Work
  state = cycleWorkspace(state, 'next');
  assert.equal(state.activeWorkspaceId, 'ws-homelab');
  assert.equal(state.selectedTaskId, 'tsk-hl-01');

  state = cycleWorkspace(state, 'next');
  assert.equal(state.activeWorkspaceId, 'ws-personal');

  state = cycleWorkspace(state, 'prev');
  assert.equal(state.activeWorkspaceId, 'ws-homelab');

  // Create new workspace & add task isolated inside it
  state = createWorkspace(state, 'Side Project', { id: 'ws-side' });
  assert.equal(state.activeWorkspaceId, 'ws-side');
  assert.equal(getBucketTasks(state.tasks, 'active', 'ws-side').length, 0);

  // Reject duplicate name (case-insensitive)
  const dupAttempt = createWorkspace(state, 'side project');
  assert.equal(dupAttempt.workspaces.length, state.workspaces.length);

  state = addTask(state, { rawTitle: 'Launch CLI prototype !1 #build', id: 'tsk-side-1' });
  assert.equal(getBucketTasks(state.tasks, 'active', 'ws-side').length, 1);
  assert.equal(
    getBucketTasks(state.tasks, 'active', 'ws-work').some((t) => t.id === 'tsk-side-1'),
    false
  );

  // Move task from Side Project to Homelab
  const hlCountBefore = getWorkspaceTaskCounts(state.tasks)['ws-homelab'].active;
  state = moveTaskToWorkspace(state, 'tsk-side-1', 'ws-homelab');
  assert.equal(getBucketTasks(state.tasks, 'active', 'ws-side').length, 0);
  assert.equal(getWorkspaceTaskCounts(state.tasks)['ws-homelab'].active, hlCountBefore + 1);

  // Rename workspace
  state = renameWorkspace(state, 'ws-side', 'Experiments');
  assert.equal(state.workspaces.find((w) => w.id === 'ws-side')?.name, 'Experiments');

  // Resolve workspace by query (name, prefix, 1-based number)
  assert.equal(resolveWorkspaceByQuery(state.workspaces, 'home')?.id, 'ws-homelab');
  assert.equal(resolveWorkspaceByQuery(state.workspaces, '1')?.id, 'ws-work');

  // Delete workspace removes it and switches to neighbor; undo restores it
  state = deleteWorkspace(state, 'ws-side');
  assert.equal(state.workspaces.some((w) => w.id === 'ws-side'), false);
  assert.notEqual(state.activeWorkspaceId, 'ws-side');

  state = undoState(state);
  assert.equal(state.workspaces.some((w) => w.id === 'ws-side'), true);
  assert.equal(state.activeWorkspaceId, 'ws-side');

  // Block deleting the last remaining workspace
  state = switchWorkspace(state, 'ws-work');
  state = deleteWorkspace(state, 'ws-side');
  state = deleteWorkspace(state, 'ws-personal');
  state = deleteWorkspace(state, 'ws-homelab');
  assert.equal(state.workspaces.length, 1);
  const blocked = deleteWorkspace(state, 'ws-work');
  assert.equal(blocked.workspaces.length, 1);
  assert.match(blocked.lastMessage, /Cannot delete/i);
});

test('Vim command parser handles core commands, ideas capture, workspace commands, and invalid inputs', () => {
  assert.deepEqual(parseVimCommand(':new Ship audit script !1 #ops'), {
    type: 'new',
    title: 'Ship audit script',
    priority: 1,
    area: 'ops',
    position: 'bottom',
  });
  assert.deepEqual(parseVimCommand(':idea Look into eBPF profiling #perf'), {
    type: 'capture-idea',
    title: 'Look into eBPF profiling',
    priority: 2,
    area: 'perf',
  });
  assert.deepEqual(parseVimCommand(':ws homelab'), {
    type: 'ws-switch',
    query: 'homelab',
  });
  assert.deepEqual(parseVimCommand(':ws-new Side Project'), {
    type: 'ws-create',
    name: 'Side Project',
  });
  assert.deepEqual(parseVimCommand(':move-ws personal'), {
    type: 'ws-move-task',
    query: 'personal',
  });
  assert.deepEqual(parseVimCommand(':ideas'), { type: 'move', target: 'ideas' });
  assert.deepEqual(parseVimCommand(':obe Replaced by API v3'), {
    type: 'move',
    target: 'obe',
    reason: 'Replaced by API v3',
  });
  assert.deepEqual(parseVimCommand(':backlog'), { type: 'move', target: 'backlog' });
  assert.deepEqual(parseVimCommand(':p1'), { type: 'priority', priority: 1 });
  assert.deepEqual(parseVimCommand(':sort priority'), { type: 'sort', by: 'priority' });
  assert.deepEqual(parseVimCommand(':b2'), { type: 'bucket', target: 'ideas' });
  assert.deepEqual(parseVimCommand(':b5'), { type: 'bucket', target: 'obe' });
  assert.deepEqual(parseVimCommand(':focus'), { type: 'focus' });
  assert.deepEqual(parseVimCommand(':timer'), { type: 'focus' });
  assert.deepEqual(parseVimCommand(':access'), { type: 'access' });
  assert.deepEqual(parseVimCommand(':allowlist'), { type: 'access' });
  assert.deepEqual(parseVimCommand(':export'), { type: 'export' });
  assert.equal(parseVimCommand(':unknowncmd').type, 'error');
});

test('formats exact completion and OBE timestamps cleanly for reporting and hover tooltips', () => {
  const state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  const completedTask = state.tasks.find((t) => t.id === 'tsk-09')!;
  const obeTask = state.tasks.find((t) => t.id === 'tsk-11')!;
  const activeTask = state.tasks.find((t) => t.id === 'tsk-01')!;

  const completedTs = getTaskDisplayTimestamp(completedTask);
  assert.equal(completedTs.label, 'Completed');
  assert.equal(completedTs.iso, completedTask.completedAt);
  assert.match(formatExactDateTime(completedTs.iso), /2026/);

  const obeTs = getTaskDisplayTimestamp(obeTask);
  assert.equal(obeTs.label, 'Marked OBE');
  assert.equal(obeTs.iso, obeTask.obeAt);
  assert.match(formatExactDateTime(obeTs.iso), /2026/);

  const activeTs = getTaskDisplayTimestamp(activeTask);
  assert.equal(activeTs.label, 'Updated');
  assert.equal(activeTs.iso, activeTask.updatedAt);

  assert.equal(formatExactDateTime('invalid-date'), '');
  assert.equal(formatExactDateTime(undefined), '');
});

test('preserves multiline task titles and allows up to 500 characters on add and update', () => {
  const multilineRaw = 'Audit cluster failover !1 #infra\n- Check node quorum\n- Verify backup restore';
  const parsed = parseQuickAddInput(multilineRaw);
  assert.equal(parsed.priority, 1);
  assert.equal(parsed.area, 'infra');
  assert.equal(
    parsed.title,
    'Audit cluster failover\n- Check node quorum\n- Verify backup restore'
  );

  let state = createInitialState(SEED_TASKS, SEED_WORKSPACES);
  const longTitle = `${'Detailed step '.repeat(35)}end`; // > 450 chars, < 500
  state = addTask(state, { rawTitle: longTitle, id: 'tsk-long-1' });
  const created = state.tasks.find((t) => t.id === 'tsk-long-1')!;
  assert.equal(created.title.length, longTitle.trim().length);
  assert.ok(created.title.length > 240);

  const overLimit = 'x'.repeat(550);
  state = updateTask(state, 'tsk-long-1', { title: overLimit });
  assert.equal(state.tasks.find((t) => t.id === 'tsk-long-1')!.title.length, 500);
});

test('formats Focus Mode timer clocks, clamps minute bounds, and persists Focus preferences', () => {
  assert.equal(formatTimerClock(25 * 60), '25:00');
  assert.equal(formatTimerClock(65), '01:05');
  assert.equal(formatTimerClock(-10), '00:00');
  assert.equal(clampMinutes(25, 1, 180, 25), 25);
  assert.equal(clampMinutes(0, 1, 180, 25), 1);
  assert.equal(clampMinutes(999, 1, 60, 5), 60);
  assert.equal(clampMinutes(Number.NaN, 1, 60, 5), 5);
  assert.deepEqual(DEFAULT_FOCUS_PREFS, { focusMinutes: 25, breakMinutes: 5, muted: false });

  const store = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  const originalWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = { localStorage: mockLocalStorage };
  try {
    assert.deepEqual(loadFocusPrefs(), DEFAULT_FOCUS_PREFS);
    saveFocusPrefs({ focusMinutes: 45, breakMinutes: 10, muted: true });
    assert.deepEqual(loadFocusPrefs(), { focusMinutes: 45, breakMinutes: 10, muted: true });
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('formats Kachow JSON export filenames and migrates legacy vit & triage localStorage keys without data loss', () => {
  assert.equal(
    getExportFilename(new Date('2026-11-30T15:00:00.000Z')),
    'kachow-export-2026-11-30.json'
  );

  for (let legacyIdx = 0; legacyIdx < LEGACY_WORKSPACES_STORAGE_KEYS.length; legacyIdx += 1) {
    const store = new Map<string, string>();
    const mockLocalStorage = {
      getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    };

    const legacyWorkspaces = [
      {
        id: 'ws-custom',
        name: 'Client Ops',
        order: 0,
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    ];
    const legacyTasks = [
      {
        id: 'tsk-legacy-1',
        workspaceId: 'ws-custom',
        title: 'Preserve existing sandbox task across rename',
        notes: '',
        bucket: 'active',
        priority: 1,
        area: 'ops',
        order: 0,
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    ];

    store.set(LEGACY_WORKSPACES_STORAGE_KEYS[legacyIdx], JSON.stringify(legacyWorkspaces));
    store.set(LEGACY_ACTIVE_WORKSPACE_STORAGE_KEYS[legacyIdx], 'ws-custom');
    store.set(LEGACY_TASKS_STORAGE_KEYS[legacyIdx], JSON.stringify(legacyTasks));

    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: mockLocalStorage };

    try {
      const workspaces = loadStoredWorkspaces();
      assert.equal(workspaces.length, 1);
      assert.equal(workspaces[0].id, 'ws-custom');
      assert.equal(workspaces[0].name, 'Client Ops');
      assert.ok(store.has(WORKSPACES_STORAGE_KEY));

      const activeWsId = loadStoredActiveWorkspaceId(workspaces);
      assert.equal(activeWsId, 'ws-custom');
      assert.equal(store.get(ACTIVE_WORKSPACE_STORAGE_KEY), 'ws-custom');

      const tasks = loadStoredTasks('ws-custom');
      assert.equal(tasks.length, 1);
      assert.equal(tasks[0].id, 'tsk-legacy-1');
      assert.ok(store.has(TASKS_STORAGE_KEY));
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
    }
  }
});

