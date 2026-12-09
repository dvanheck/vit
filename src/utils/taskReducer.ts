import { DEFAULT_WORKSPACE_ID, SEED_WORKSPACES } from '../data/seedTasks';
import {
  ParsedVimCommand,
  Task,
  TaskBucket,
  TaskPriority,
  TaskStateSnapshot,
  Workspace,
  WorkspaceState,
} from '../types/task';

const MAX_HISTORY = 40;
const WORKSPACE_NAME_MAX = 40;

export const BUCKET_ORDER: TaskBucket[] = ['active', 'ideas', 'backlog', 'completed', 'obe'];

export const BUCKET_META: Record<
  TaskBucket,
  {
    label: string;
    shortLabel: string;
    bufferKey: string;
    description: string;
  }
> = {
  active: {
    label: 'Active Queue',
    shortLabel: 'Active',
    bufferKey: '1',
    description: 'Prioritized execution queue. Drag rows or use J / K or Shift+↑/↓ to rank.',
  },
  ideas: {
    label: 'Ideas & Research',
    shortLabel: 'Ideas',
    bufferKey: '2',
    description: 'Forming thoughts and things to investigate without breaking focus. Press Shift+I anywhere to capture.',
  },
  backlog: {
    label: 'Backlog',
    shortLabel: 'Backlog',
    bufferKey: '3',
    description: 'Formed future tasks waiting for promotion into Active.',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Completed',
    bufferKey: '4',
    description: 'Finished work kept for reference and quick recall.',
  },
  obe: {
    label: 'Overcome By Events',
    shortLabel: 'OBE',
    bufferKey: '5',
    description: 'Superseded or irrelevant items archived to keep your workspace clean.',
  },
};

export function normalizeWorkspaces(workspaces: Workspace[]): Workspace[] {
  const source = workspaces.length > 0 ? workspaces : [SEED_WORKSPACES[0]];
  return [...source]
    .sort((a, b) => a.order - b.order)
    .map((ws, index) => ({ ...ws, order: index }));
}

export function createInitialState(
  seedTasks: Task[],
  seedWorkspaces: Workspace[] = SEED_WORKSPACES,
  initialWorkspaceId?: string
): WorkspaceState {
  const workspaces = normalizeWorkspaces(seedWorkspaces);
  const activeWorkspaceId =
    initialWorkspaceId && workspaces.some((w) => w.id === initialWorkspaceId)
      ? initialWorkspaceId
      : workspaces[0].id;
  const fallbackWsId = workspaces[0].id;

  const assignedTasks = seedTasks.map((t) => ({
    ...t,
    workspaceId: t.workspaceId || fallbackWsId,
  }));
  const normalized = normalizeAllBucketOrders(assignedTasks);
  const firstActive = getBucketTasks(normalized, 'active', activeWorkspaceId)[0]?.id ?? null;

  return {
    workspaces,
    activeWorkspaceId,
    tasks: normalized,
    activeBucket: 'active',
    selectedTaskId: firstActive,
    priorityFilter: 'all',
    searchQuery: '',
    undoStack: [],
    redoStack: [],
    lastMessage: 'Ready · press w for workspaces · ? for keymap',
  };
}

export function normalizeAllBucketOrders(tasks: Task[]): Task[] {
  const workspaceIds = new Set<string>();
  for (const task of tasks) {
    workspaceIds.add(task.workspaceId || DEFAULT_WORKSPACE_ID);
  }

  const result: Task[] = [];
  for (const wsId of workspaceIds) {
    for (const bucket of BUCKET_ORDER) {
      const bucketTasks = tasks
        .filter((t) => (t.workspaceId || DEFAULT_WORKSPACE_ID) === wsId && t.bucket === bucket)
        .sort((a, b) => a.order - b.order);
      bucketTasks.forEach((task, index) => {
        result.push({ ...task, workspaceId: wsId, order: index });
      });
    }
  }
  return result;
}

export function getBucketTasks(
  tasks: Task[],
  bucket: TaskBucket,
  workspaceId?: string
): Task[] {
  return tasks
    .filter(
      (t) =>
        t.bucket === bucket &&
        (workspaceId === undefined || t.workspaceId === workspaceId)
    )
    .sort((a, b) => a.order - b.order);
}

export function getVisibleTasks(
  tasks: Task[],
  bucket: TaskBucket,
  priorityFilter: TaskPriority | 'all',
  searchQuery: string,
  workspaceId?: string
): Task[] {
  const query = searchQuery.trim().toLowerCase();
  return getBucketTasks(tasks, bucket, workspaceId).filter((task) => {
    if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
      return false;
    }
    if (!query) return true;
    const haystack = [task.title, task.notes, task.area, task.obeReason ?? '']
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}

export function getBucketCounts(
  tasks: Task[],
  workspaceId?: string
): Record<TaskBucket, number> {
  const scoped =
    workspaceId === undefined
      ? tasks
      : tasks.filter((t) => t.workspaceId === workspaceId);
  return {
    active: scoped.filter((t) => t.bucket === 'active').length,
    ideas: scoped.filter((t) => t.bucket === 'ideas').length,
    backlog: scoped.filter((t) => t.bucket === 'backlog').length,
    completed: scoped.filter((t) => t.bucket === 'completed').length,
    obe: scoped.filter((t) => t.bucket === 'obe').length,
  };
}

export function getWorkspaceTaskCounts(
  tasks: Task[]
): Record<string, { active: number; total: number }> {
  const map: Record<string, { active: number; total: number }> = {};
  for (const task of tasks) {
    const wsId = task.workspaceId || DEFAULT_WORKSPACE_ID;
    if (!map[wsId]) {
      map[wsId] = { active: 0, total: 0 };
    }
    map[wsId].total += 1;
    if (task.bucket === 'active') {
      map[wsId].active += 1;
    }
  }
  return map;
}

export function resolveWorkspaceByQuery(
  workspaces: Workspace[],
  rawQuery: string
): Workspace | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  const numericIdx = Number(q);
  if (/^\d+$/.test(q) && numericIdx >= 1 && numericIdx <= workspaces.length) {
    return workspaces[numericIdx - 1];
  }

  const exact = workspaces.find((w) => w.name.toLowerCase() === q || w.id.toLowerCase() === q);
  if (exact) return exact;

  const prefix = workspaces.find((w) => w.name.toLowerCase().startsWith(q));
  if (prefix) return prefix;

  const partial = workspaces.find((w) => w.name.toLowerCase().includes(q));
  return partial ?? null;
}

function captureSnapshot(state: WorkspaceState): TaskStateSnapshot {
  return {
    tasks: state.tasks.map((t) => ({ ...t })),
    workspaces: state.workspaces.map((w) => ({ ...w })),
    activeWorkspaceId: state.activeWorkspaceId,
    activeBucket: state.activeBucket,
    selectedTaskId: state.selectedTaskId,
  };
}

function withHistory(
  state: WorkspaceState,
  nextTasks: Task[],
  nextSelectedId: string | null,
  lastMessage: string,
  options?: {
    nextBucket?: TaskBucket;
    nextWorkspaces?: Workspace[];
    nextActiveWorkspaceId?: string;
  }
): WorkspaceState {
  const undoStack = [...state.undoStack, captureSnapshot(state)].slice(-MAX_HISTORY);
  return {
    ...state,
    workspaces: options?.nextWorkspaces
      ? normalizeWorkspaces(options.nextWorkspaces)
      : state.workspaces,
    activeWorkspaceId: options?.nextActiveWorkspaceId ?? state.activeWorkspaceId,
    tasks: normalizeAllBucketOrders(nextTasks),
    activeBucket: options?.nextBucket ?? state.activeBucket,
    selectedTaskId: nextSelectedId,
    undoStack,
    redoStack: [],
    lastMessage,
  };
}

export function parseQuickAddInput(
  raw: string,
  defaultPriority: TaskPriority = 2
): { title: string; priority: TaskPriority; area: string } {
  let priority: TaskPriority = defaultPriority;
  let area = '';
  let text = raw.trim();

  const priorityMatch = text.match(/(?:^|\s)(?:!([123])|p([123]))(?=\s|$)/i);
  if (priorityMatch) {
    const parsed = Number(priorityMatch[1] || priorityMatch[2]) as TaskPriority;
    priority = parsed;
    text = text.replace(priorityMatch[0], ' ');
  }

  const areaMatch = text.match(/(?:^|\s)#([a-zA-Z0-9_-]{1,24})(?=\s|$)/);
  if (areaMatch) {
    area = areaMatch[1].toLowerCase();
    text = text.replace(areaMatch[0], ' ');
  }

  const normalizedTitle = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    title: normalizedTitle,
    priority,
    area,
  };
}

function clampArea(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'general';
}

function makeWorkspaceId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `ws-${slug || 'space'}-${suffix}`;
}

export function switchWorkspace(
  state: WorkspaceState,
  workspaceId: string
): WorkspaceState {
  const target = state.workspaces.find((w) => w.id === workspaceId);
  if (!target) {
    return { ...state, lastMessage: 'Workspace not found' };
  }
  if (target.id === state.activeWorkspaceId) {
    return { ...state, lastMessage: `Already in workspace ${target.name}` };
  }

  const visible = getVisibleTasks(
    state.tasks,
    state.activeBucket,
    state.priorityFilter,
    state.searchQuery,
    target.id
  );
  return {
    ...state,
    activeWorkspaceId: target.id,
    selectedTaskId: visible[0]?.id ?? null,
    lastMessage: `Switched workspace to ${target.name}`,
  };
}

export function cycleWorkspace(
  state: WorkspaceState,
  direction: 'next' | 'prev'
): WorkspaceState {
  if (state.workspaces.length <= 1) {
    return { ...state, lastMessage: 'Only one workspace exists · press w to create another' };
  }
  const idx = state.workspaces.findIndex((w) => w.id === state.activeWorkspaceId);
  const currentIdx = idx === -1 ? 0 : idx;
  const nextIdx =
    direction === 'next'
      ? (currentIdx + 1) % state.workspaces.length
      : (currentIdx - 1 + state.workspaces.length) % state.workspaces.length;
  return switchWorkspace(state, state.workspaces[nextIdx].id);
}

export function createWorkspace(
  state: WorkspaceState,
  rawName: string,
  options?: { id?: string; now?: string; switchTo?: boolean }
): WorkspaceState {
  const name = rawName.trim().slice(0, WORKSPACE_NAME_MAX);
  if (!name) {
    return { ...state, lastMessage: 'Workspace name cannot be empty' };
  }
  if (state.workspaces.some((w) => w.name.toLowerCase() === name.toLowerCase())) {
    return { ...state, lastMessage: `Workspace "${name}" already exists` };
  }

  const now = options?.now ?? new Date().toISOString();
  const id = options?.id ?? makeWorkspaceId(name);
  const newWorkspace: Workspace = {
    id,
    name,
    order: state.workspaces.length,
    createdAt: now,
    updatedAt: now,
  };

  const nextWorkspaces = [...state.workspaces, newWorkspace];
  const shouldSwitch = options?.switchTo ?? true;
  const nextActiveWorkspaceId = shouldSwitch ? id : state.activeWorkspaceId;
  const nextSelectedId = shouldSwitch ? null : state.selectedTaskId;

  return withHistory(
    state,
    state.tasks,
    nextSelectedId,
    `Created workspace "${name}"`,
    {
      nextWorkspaces,
      nextActiveWorkspaceId,
      nextBucket: shouldSwitch ? 'active' : state.activeBucket,
    }
  );
}

export function renameWorkspace(
  state: WorkspaceState,
  workspaceId: string,
  rawName: string,
  now: string = new Date().toISOString()
): WorkspaceState {
  const existing = state.workspaces.find((w) => w.id === workspaceId);
  if (!existing) return state;

  const name = rawName.trim().slice(0, WORKSPACE_NAME_MAX);
  if (!name) {
    return { ...state, lastMessage: 'Workspace name cannot be empty' };
  }
  if (
    state.workspaces.some(
      (w) => w.id !== workspaceId && w.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    return { ...state, lastMessage: `Workspace "${name}" already exists` };
  }
  if (existing.name === name) return state;

  const nextWorkspaces = state.workspaces.map((w) =>
    w.id === workspaceId ? { ...w, name, updatedAt: now } : w
  );

  return withHistory(
    state,
    state.tasks,
    state.selectedTaskId,
    `Renamed workspace to "${name}"`,
    { nextWorkspaces }
  );
}

export function deleteWorkspace(
  state: WorkspaceState,
  workspaceId: string
): WorkspaceState {
  if (state.workspaces.length <= 1) {
    return { ...state, lastMessage: 'Cannot delete your only workspace' };
  }
  const target = state.workspaces.find((w) => w.id === workspaceId);
  if (!target) return state;

  const targetIdx = state.workspaces.findIndex((w) => w.id === workspaceId);
  const nextWorkspaces = normalizeWorkspaces(
    state.workspaces.filter((w) => w.id !== workspaceId)
  );
  const nextTasks = state.tasks.filter((t) => t.workspaceId !== workspaceId);

  const nextActiveWorkspaceId =
    state.activeWorkspaceId === workspaceId
      ? nextWorkspaces[Math.min(targetIdx, nextWorkspaces.length - 1)].id
      : state.activeWorkspaceId;

  const nextSelectedId =
    state.activeWorkspaceId === workspaceId
      ? (getVisibleTasks(
          nextTasks,
          state.activeBucket,
          state.priorityFilter,
          state.searchQuery,
          nextActiveWorkspaceId
        )[0]?.id ?? null)
      : state.selectedTaskId;

  return withHistory(
    state,
    nextTasks,
    nextSelectedId,
    `Deleted workspace "${target.name}" · u to undo`,
    {
      nextWorkspaces,
      nextActiveWorkspaceId,
    }
  );
}

export function moveTaskToWorkspace(
  state: WorkspaceState,
  taskId: string,
  targetWorkspaceId: string,
  now: string = new Date().toISOString()
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  const targetWs = state.workspaces.find((w) => w.id === targetWorkspaceId);
  if (!task || !targetWs) return state;

  if (task.workspaceId === targetWorkspaceId) {
    return {
      ...state,
      lastMessage: `"${truncate(task.title, 34)}" is already in ${targetWs.name}`,
    };
  }

  const visibleBefore = getVisibleTasks(
    state.tasks,
    state.activeBucket,
    state.priorityFilter,
    state.searchQuery,
    state.activeWorkspaceId
  );
  const currentIndex = visibleBefore.findIndex((t) => t.id === taskId);

  const targetBucketTasks = getBucketTasks(state.tasks, task.bucket, targetWorkspaceId);
  const nextTasks = state.tasks.map((t) =>
    t.id === taskId
      ? {
          ...t,
          workspaceId: targetWorkspaceId,
          order: targetBucketTasks.length,
          updatedAt: now,
        }
      : t
  );

  let nextSelectedId: string | null = state.selectedTaskId;
  if (task.workspaceId === state.activeWorkspaceId) {
    const remaining = visibleBefore.filter((t) => t.id !== taskId);
    if (remaining.length === 0) {
      nextSelectedId = null;
    } else {
      const fallbackIndex = Math.min(Math.max(currentIndex, 0), remaining.length - 1);
      nextSelectedId = remaining[fallbackIndex].id;
    }
  }

  return withHistory(
    state,
    nextTasks,
    nextSelectedId,
    `Moved "${truncate(task.title, 34)}" to ${targetWs.name} · u to undo`
  );
}

export function addTask(
  state: WorkspaceState,
  input: {
    rawTitle: string;
    workspaceId?: string;
    bucket?: TaskBucket;
    priority?: TaskPriority;
    area?: string;
    notes?: string;
    position?: 'top' | 'bottom';
    stayInCurrentBucket?: boolean;
    id?: string;
    now?: string;
  }
): WorkspaceState {
  const parsed = parseQuickAddInput(input.rawTitle, input.priority ?? 2);
  const clampedTitle = parsed.title.slice(0, 500).trim();
  if (!clampedTitle) {
    return { ...state, lastMessage: 'Task title cannot be empty' };
  }

  const targetWorkspaceId = input.workspaceId ?? state.activeWorkspaceId;
  const targetBucket = input.bucket ?? state.activeBucket;
  const now = input.now ?? new Date().toISOString();
  const id = input.id ?? `tsk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const existingInBucket = getBucketTasks(state.tasks, targetBucket, targetWorkspaceId);
  const position = input.position ?? 'bottom';
  const defaultArea = targetBucket === 'ideas' ? 'research' : 'general';

  const newTask: Task = {
    id,
    workspaceId: targetWorkspaceId,
    title: clampedTitle,
    notes: (input.notes?.trim() ?? '').slice(0, 4000),
    bucket: targetBucket,
    priority: input.priority && input.rawTitle === parsed.title ? input.priority : parsed.priority,
    area: clampArea(input.area?.trim() || parsed.area || defaultArea),
    order: position === 'top' ? -1 : existingInBucket.length,
    createdAt: now,
    updatedAt: now,
    ...(targetBucket === 'completed' ? { completedAt: now } : {}),
    ...(targetBucket === 'obe' ? { obeAt: now } : {}),
  };

  const nextTasks = [...state.tasks, newTask];
  const stayHere = Boolean(input.stayInCurrentBucket) && targetBucket !== state.activeBucket;
  const nextBucket = stayHere ? state.activeBucket : targetBucket;
  const nextSelectedId = stayHere ? state.selectedTaskId : id;
  const message = stayHere
    ? `Captured idea "${truncate(clampedTitle, 38)}" · stayed in ${BUCKET_META[state.activeBucket].shortLabel}`
    : `Added "${truncate(clampedTitle, 42)}" to ${BUCKET_META[targetBucket].shortLabel}`;

  return withHistory(state, nextTasks, nextSelectedId, message, { nextBucket });
}

export function updateTask(
  state: WorkspaceState,
  taskId: string,
  patch: Partial<Pick<Task, 'title' | 'notes' | 'priority' | 'area' | 'obeReason'>>,
  now: string = new Date().toISOString()
): WorkspaceState {
  const existing = state.tasks.find((t) => t.id === taskId);
  if (!existing) return state;

  const nextTitle =
    patch.title !== undefined ? patch.title.trim().slice(0, 500) : existing.title;
  if (!nextTitle) {
    return { ...state, lastMessage: 'Task title cannot be empty' };
  }

  const nextTasks = state.tasks.map((t) =>
    t.id === taskId
      ? {
          ...t,
          ...patch,
          title: nextTitle,
          notes: patch.notes !== undefined ? patch.notes.slice(0, 4000) : t.notes,
          area: patch.area !== undefined ? clampArea(patch.area) : t.area,
          obeReason:
            patch.obeReason !== undefined
              ? patch.obeReason.trim().slice(0, 240)
              : t.obeReason,
          updatedAt: now,
        }
      : t
  );

  return withHistory(state, nextTasks, taskId, `Updated "${truncate(nextTitle, 42)}"`);
}

export function moveTaskToBucket(
  state: WorkspaceState,
  taskId: string,
  targetBucket: TaskBucket,
  options?: { obeReason?: string; position?: 'top' | 'bottom'; now?: string }
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;

  const now = options?.now ?? new Date().toISOString();
  const prevBucket = task.bucket;
  const visibleBefore = getVisibleTasks(
    state.tasks,
    state.activeBucket,
    state.priorityFilter,
    state.searchQuery,
    state.activeWorkspaceId
  );
  const currentIndex = visibleBefore.findIndex((t) => t.id === taskId);

  if (prevBucket === targetBucket && targetBucket !== 'obe') {
    return {
      ...state,
      lastMessage: `"${truncate(task.title, 36)}" is already in ${BUCKET_META[targetBucket].shortLabel}`,
    };
  }

  const targetBucketTasks = getBucketTasks(
    state.tasks,
    targetBucket,
    task.workspaceId
  ).filter((t) => t.id !== taskId);
  const position = options?.position ?? (targetBucket === 'active' ? 'bottom' : 'top');
  const nextOrder = position === 'top' ? -1 : targetBucketTasks.length;

  const nextTasks = state.tasks.map((t) => {
    if (t.id !== taskId) return t;
    return {
      ...t,
      bucket: targetBucket,
      order: nextOrder,
      updatedAt: now,
      completedAt: targetBucket === 'completed' ? now : undefined,
      obeAt: targetBucket === 'obe' ? now : undefined,
      obeReason:
        targetBucket === 'obe'
          ? (options?.obeReason?.trim() || t.obeReason || 'Overcome by events')
          : undefined,
    };
  });

  // Keep cursor cleanly on the next remaining item in the current buffer if task left it
  let nextSelectedId: string | null = taskId;
  if (
    task.workspaceId === state.activeWorkspaceId &&
    prevBucket === state.activeBucket &&
    targetBucket !== state.activeBucket
  ) {
    const remaining = visibleBefore.filter((t) => t.id !== taskId);
    if (remaining.length === 0) {
      nextSelectedId = null;
    } else {
      const fallbackIndex = Math.min(Math.max(currentIndex, 0), remaining.length - 1);
      nextSelectedId = remaining[fallbackIndex].id;
    }
  }

  const reasonSuffix =
    targetBucket === 'obe' && options?.obeReason?.trim()
      ? ` (${truncate(options.obeReason.trim(), 32)})`
      : '';
  const verb =
    targetBucket === 'obe'
      ? 'Marked OBE'
      : targetBucket === 'completed'
        ? 'Completed'
        : targetBucket === 'active'
          ? 'Promoted to Active'
          : targetBucket === 'ideas'
            ? 'Moved to Ideas'
            : 'Moved to Backlog';

  return withHistory(
    state,
    nextTasks,
    nextSelectedId,
    `${verb}: "${truncate(task.title, 36)}"${reasonSuffix} · u to undo`
  );
}

export function toggleTaskComplete(
  state: WorkspaceState,
  taskId: string,
  now: string = new Date().toISOString()
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;
  if (task.bucket === 'completed') {
    return moveTaskToBucket(state, taskId, 'active', { now });
  }
  return moveTaskToBucket(state, taskId, 'completed', { now });
}

export function deleteTask(state: WorkspaceState, taskId: string): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;

  const visibleBefore = getVisibleTasks(
    state.tasks,
    state.activeBucket,
    state.priorityFilter,
    state.searchQuery,
    state.activeWorkspaceId
  );
  const idx = visibleBefore.findIndex((t) => t.id === taskId);
  const remaining = visibleBefore.filter((t) => t.id !== taskId);
  const nextSelectedId =
    remaining.length > 0 ? remaining[Math.min(Math.max(idx, 0), remaining.length - 1)].id : null;

  const nextTasks = state.tasks.filter((t) => t.id !== taskId);
  return withHistory(
    state,
    nextTasks,
    nextSelectedId,
    `Deleted "${truncate(task.title, 40)}" · u to undo`
  );
}

export function clearObeTasks(state: WorkspaceState): WorkspaceState {
  const obeCount = state.tasks.filter(
    (t) => t.workspaceId === state.activeWorkspaceId && t.bucket === 'obe'
  ).length;
  if (obeCount === 0) {
    return { ...state, lastMessage: 'OBE archive is already empty' };
  }
  const nextTasks = state.tasks.filter(
    (t) => !(t.workspaceId === state.activeWorkspaceId && t.bucket === 'obe')
  );
  const nextSelectedId =
    state.activeBucket === 'obe' ? null : state.selectedTaskId;
  return withHistory(
    state,
    nextTasks,
    nextSelectedId,
    `Cleared ${obeCount} OBE ${obeCount === 1 ? 'task' : 'tasks'} · u to undo`
  );
}

export function reorderTaskByStep(
  state: WorkspaceState,
  taskId: string,
  direction: 'up' | 'down'
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;

  const bucketTasks = getBucketTasks(state.tasks, task.bucket, task.workspaceId);
  const currentIndex = bucketTasks.findIndex((t) => t.id === taskId);
  if (currentIndex === -1) return state;

  const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= bucketTasks.length) {
    return state;
  }

  return reorderTaskToIndex(state, taskId, targetIndex);
}

export function computeDropTargetIndex(
  dragIndex: number,
  hoverIndex: number,
  placement: 'before' | 'after'
): number {
  let targetIndex = placement === 'before' ? hoverIndex : hoverIndex + 1;
  if (dragIndex < targetIndex) {
    targetIndex -= 1;
  }
  return Math.max(0, targetIndex);
}

export function reorderTaskToIndex(
  state: WorkspaceState,
  draggedId: string,
  targetIndex: number
): WorkspaceState {
  const dragged = state.tasks.find((t) => t.id === draggedId);
  if (!dragged) return state;

  const bucketTasks = getBucketTasks(state.tasks, dragged.bucket, dragged.workspaceId);
  const fromIndex = bucketTasks.findIndex((t) => t.id === draggedId);
  if (fromIndex === -1) return state;

  const clampedTarget = Math.max(0, Math.min(targetIndex, bucketTasks.length - 1));
  if (fromIndex === clampedTarget) return state;

  const reordered = [...bucketTasks];
  const [moved] = reordered.splice(fromIndex, 1);
  reordered.splice(clampedTarget, 0, moved);

  const orderById = new Map<string, number>();
  reordered.forEach((t, idx) => orderById.set(t.id, idx));

  const nextTasks = state.tasks.map((t) =>
    orderById.has(t.id) ? { ...t, order: orderById.get(t.id)! } : t
  );

  return withHistory(
    state,
    nextTasks,
    draggedId,
    `Moved "${truncate(dragged.title, 34)}" to rank #${String(clampedTarget + 1).padStart(2, '0')}`
  );
}

export function reorderTaskRelativeToTarget(
  state: WorkspaceState,
  draggedId: string,
  targetId: string,
  placement: 'before' | 'after'
): WorkspaceState {
  if (draggedId === targetId) return state;
  const dragged = state.tasks.find((t) => t.id === draggedId);
  const target = state.tasks.find((t) => t.id === targetId);
  if (
    !dragged ||
    !target ||
    dragged.bucket !== target.bucket ||
    dragged.workspaceId !== target.workspaceId
  ) {
    return state;
  }

  const bucketTasks = getBucketTasks(state.tasks, dragged.bucket, dragged.workspaceId);
  const dragIndex = bucketTasks.findIndex((t) => t.id === draggedId);
  const hoverIndex = bucketTasks.findIndex((t) => t.id === targetId);
  if (dragIndex === -1 || hoverIndex === -1) return state;

  const nextIndex = computeDropTargetIndex(dragIndex, hoverIndex, placement);
  return reorderTaskToIndex(state, draggedId, nextIndex);
}

export function setTaskPriority(
  state: WorkspaceState,
  taskId: string,
  priority: TaskPriority,
  now: string = new Date().toISOString()
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task || task.priority === priority) return state;
  const nextTasks = state.tasks.map((t) =>
    t.id === taskId ? { ...t, priority, updatedAt: now } : t
  );
  return withHistory(
    state,
    nextTasks,
    taskId,
    `Set "${truncate(task.title, 36)}" to P${priority}`
  );
}

export function cycleTaskPriority(
  state: WorkspaceState,
  taskId: string,
  now: string = new Date().toISOString()
): WorkspaceState {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return state;
  const nextPriority: TaskPriority = task.priority === 1 ? 2 : task.priority === 2 ? 3 : 1;
  return setTaskPriority(state, taskId, nextPriority, now);
}

export function sortBucket(
  state: WorkspaceState,
  bucket: TaskBucket,
  by: 'priority' | 'recent'
): WorkspaceState {
  const bucketTasks = getBucketTasks(state.tasks, bucket, state.activeWorkspaceId);
  if (bucketTasks.length < 2) return state;

  const sorted = [...bucketTasks].sort((a, b) => {
    if (by === 'priority') {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.order - b.order;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const orderById = new Map<string, number>();
  sorted.forEach((t, idx) => orderById.set(t.id, idx));

  const nextTasks = state.tasks.map((t) =>
    orderById.has(t.id) ? { ...t, order: orderById.get(t.id)! } : t
  );

  return withHistory(
    state,
    nextTasks,
    state.selectedTaskId,
    `Sorted ${BUCKET_META[bucket].shortLabel} by ${by}`
  );
}

export function undoState(state: WorkspaceState): WorkspaceState {
  if (state.undoStack.length === 0) {
    return { ...state, lastMessage: 'Already at oldest change' };
  }
  const previous = state.undoStack[state.undoStack.length - 1];
  const nextUndoStack = state.undoStack.slice(0, -1);
  const nextRedoStack = [...state.redoStack, captureSnapshot(state)].slice(-MAX_HISTORY);

  return {
    ...state,
    tasks: previous.tasks,
    workspaces: previous.workspaces,
    activeWorkspaceId: previous.activeWorkspaceId,
    activeBucket: previous.activeBucket,
    selectedTaskId: previous.selectedTaskId,
    undoStack: nextUndoStack,
    redoStack: nextRedoStack,
    lastMessage: 'Undid last change',
  };
}

export function redoState(state: WorkspaceState): WorkspaceState {
  if (state.redoStack.length === 0) {
    return { ...state, lastMessage: 'Already at newest change' };
  }
  const next = state.redoStack[state.redoStack.length - 1];
  const nextRedoStack = state.redoStack.slice(0, -1);
  const nextUndoStack = [...state.undoStack, captureSnapshot(state)].slice(-MAX_HISTORY);

  return {
    ...state,
    tasks: next.tasks,
    workspaces: next.workspaces,
    activeWorkspaceId: next.activeWorkspaceId,
    activeBucket: next.activeBucket,
    selectedTaskId: next.selectedTaskId,
    undoStack: nextUndoStack,
    redoStack: nextRedoStack,
    lastMessage: 'Redid change',
  };
}

export function switchBucket(state: WorkspaceState, bucket: TaskBucket): WorkspaceState {
  const visible = getVisibleTasks(
    state.tasks,
    bucket,
    state.priorityFilter,
    state.searchQuery,
    state.activeWorkspaceId
  );
  return {
    ...state,
    activeBucket: bucket,
    selectedTaskId: visible[0]?.id ?? null,
    lastMessage: `Switched to ${BUCKET_META[bucket].label}`,
  };
}

export function moveSelection(
  state: WorkspaceState,
  movement: 'down' | 'up' | 'top' | 'bottom'
): WorkspaceState {
  const visible = getVisibleTasks(
    state.tasks,
    state.activeBucket,
    state.priorityFilter,
    state.searchQuery,
    state.activeWorkspaceId
  );
  if (visible.length === 0) {
    return { ...state, selectedTaskId: null };
  }

  const currentIdx = visible.findIndex((t) => t.id === state.selectedTaskId);
  let nextIdx = 0;

  if (movement === 'top') {
    nextIdx = 0;
  } else if (movement === 'bottom') {
    nextIdx = visible.length - 1;
  } else if (movement === 'down') {
    nextIdx = currentIdx === -1 ? 0 : Math.min(currentIdx + 1, visible.length - 1);
  } else {
    nextIdx = currentIdx === -1 ? 0 : Math.max(currentIdx - 1, 0);
  }

  return {
    ...state,
    selectedTaskId: visible[nextIdx].id,
  };
}

export function parseVimCommand(rawInput: string): ParsedVimCommand {
  const trimmed = rawInput.trim().replace(/^:/, '').trim();
  if (!trimmed) {
    return { type: 'error', message: 'Empty command' };
  }

  const [cmdRaw, ...restParts] = trimmed.split(/\s+/);
  const cmd = cmdRaw.toLowerCase();
  const rest = restParts.join(' ').trim();

  switch (cmd) {
    case 'new':
    case 'add':
    case 'o': {
      if (!rest) {
        return { type: 'error', message: 'Usage: :new <task title> [!1|!2|!3] [#area]' };
      }
      const parsed = parseQuickAddInput(rest);
      return {
        type: 'new',
        title: parsed.title,
        priority: parsed.priority,
        area: parsed.area,
        position: 'bottom',
      };
    }
    case 'top': {
      if (!rest) {
        return { type: 'error', message: 'Usage: :top <task title>' };
      }
      const parsed = parseQuickAddInput(rest);
      return {
        type: 'new',
        title: parsed.title,
        priority: parsed.priority,
        area: parsed.area,
        position: 'top',
      };
    }
    case 'idea':
    case 'spark':
    case 'research': {
      if (!rest) {
        return { type: 'move', target: 'ideas' };
      }
      const parsed = parseQuickAddInput(rest);
      return {
        type: 'capture-idea',
        title: parsed.title,
        priority: parsed.priority,
        area: parsed.area,
      };
    }
    case 'ideas':
      return { type: 'move', target: 'ideas' };
    case 'ws':
    case 'workspace': {
      if (!rest) {
        return { type: 'error', message: 'Usage: :ws <workspace name or number>' };
      }
      return { type: 'ws-switch', query: rest };
    }
    case 'ws-new':
    case 'wsnew': {
      if (!rest) {
        return { type: 'error', message: 'Usage: :ws-new <workspace name>' };
      }
      return { type: 'ws-create', name: rest };
    }
    case 'move-ws':
    case 'mws': {
      if (!rest) {
        return { type: 'error', message: 'Usage: :move-ws <workspace name>' };
      }
      return { type: 'ws-move-task', query: rest };
    }
    case 'obe':
      return { type: 'move', target: 'obe', reason: rest || undefined };
    case 'backlog':
    case 'defer':
      return { type: 'move', target: 'backlog' };
    case 'active':
    case 'promote':
      return { type: 'move', target: 'active' };
    case 'done':
    case 'complete':
      return { type: 'move', target: 'completed' };
    case 'b1':
    case '1':
      return { type: 'bucket', target: 'active' };
    case 'b2':
    case '2':
      return { type: 'bucket', target: 'ideas' };
    case 'b3':
    case '3':
      return { type: 'bucket', target: 'backlog' };
    case 'b4':
    case '4':
      return { type: 'bucket', target: 'completed' };
    case 'b5':
    case '5':
      return { type: 'bucket', target: 'obe' };
    case 'p1':
      return { type: 'priority', priority: 1 };
    case 'p2':
      return { type: 'priority', priority: 2 };
    case 'p3':
      return { type: 'priority', priority: 3 };
    case 'del':
    case 'delete':
    case 'rm':
      return { type: 'delete' };
    case 'u':
    case 'undo':
      return { type: 'undo' };
    case 'redo':
      return { type: 'redo' };
    case 'sort': {
      const by = rest.toLowerCase() === 'recent' ? 'recent' : 'priority';
      return { type: 'sort', by };
    }
    case 'clear-obe':
    case 'purge-obe':
      return { type: 'clear-obe' };
    case 'focus':
    case 'timer':
      return { type: 'focus' };
    case 'access':
    case 'allowlist':
      return { type: 'access' };
    case 'export':
      return { type: 'export' };
    case 'help':
    case 'h':
    case '?':
      return { type: 'help' };
    case 'filter':
    case 'find':
      return { type: 'filter', query: rest };
    default:
      return { type: 'error', message: `Unknown command: :${cmd} (try :help)` };
  }
}

export function formatRelativeAge(isoDate: string, nowMs: number = Date.now()): string {
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - then) / 1000));
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(then).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatExactDateTime(isoDate?: string): string {
  if (!isoDate) return '';
  const then = Date.parse(isoDate);
  if (Number.isNaN(then)) return '';
  return new Date(then).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getTaskDisplayTimestamp(task: Task): { label: string; iso: string } {
  if (task.bucket === 'completed') {
    return { label: 'Completed', iso: task.completedAt ?? task.updatedAt };
  }
  if (task.bucket === 'obe') {
    return { label: 'Marked OBE', iso: task.obeAt ?? task.updatedAt };
  }
  return { label: 'Updated', iso: task.updatedAt };
}

function truncate(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}
