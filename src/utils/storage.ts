import { DEFAULT_WORKSPACE_ID, SEED_TASKS, SEED_WORKSPACES } from '../data/seedTasks';
import { Task, Workspace } from '../types/task';
import { normalizeAllBucketOrders, normalizeWorkspaces } from './taskReducer';

export const TASKS_STORAGE_KEY = 'vit.workspace.tasks.v1';
export const WORKSPACES_STORAGE_KEY = 'vit.workspace.spaces.v1';
export const ACTIVE_WORKSPACE_STORAGE_KEY = 'vit.workspace.active_space.v1';

export const LEGACY_TASKS_STORAGE_KEY = 'triage.workspace.tasks.v1';
export const LEGACY_WORKSPACES_STORAGE_KEY = 'triage.workspace.spaces.v1';
export const LEGACY_ACTIVE_WORKSPACE_STORAGE_KEY = 'triage.workspace.active_space.v1';

function readStorageWithMigration(primaryKey: string, legacyKey: string): string | null {
  const current = window.localStorage.getItem(primaryKey);
  if (current !== null) return current;

  const legacy = window.localStorage.getItem(legacyKey);
  if (legacy !== null) {
    try {
      window.localStorage.setItem(primaryKey, legacy);
    } catch {
      // Ignore quota errors while still returning legacy data cleanly
    }
    return legacy;
  }

  return null;
}

export function loadStoredWorkspaces(): Workspace[] {
  if (typeof window === 'undefined') return SEED_WORKSPACES;
  try {
    const raw = readStorageWithMigration(WORKSPACES_STORAGE_KEY, LEGACY_WORKSPACES_STORAGE_KEY);
    if (!raw) return SEED_WORKSPACES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return SEED_WORKSPACES;

    const cleaned: Workspace[] = parsed
      .filter(
        (item): item is Workspace =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          item.id.trim().length > 0 &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0
      )
      .map((item, idx) => ({
        id: item.id,
        name: item.name.trim().slice(0, 40),
        order: typeof item.order === 'number' ? item.order : idx,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }));

    return cleaned.length > 0 ? normalizeWorkspaces(cleaned) : SEED_WORKSPACES;
  } catch {
    return SEED_WORKSPACES;
  }
}

export function saveStoredWorkspaces(workspaces: Workspace[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WORKSPACES_STORAGE_KEY, JSON.stringify(workspaces));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadStoredActiveWorkspaceId(workspaces: Workspace[]): string {
  const fallback = workspaces[0]?.id ?? DEFAULT_WORKSPACE_ID;
  if (typeof window === 'undefined') return fallback;
  try {
    const stored = readStorageWithMigration(
      ACTIVE_WORKSPACE_STORAGE_KEY,
      LEGACY_ACTIVE_WORKSPACE_STORAGE_KEY
    );
    if (stored && workspaces.some((w) => w.id === stored)) {
      return stored;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredActiveWorkspaceId(workspaceId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, workspaceId);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadStoredTasks(defaultWorkspaceId: string = DEFAULT_WORKSPACE_ID): Task[] {
  if (typeof window === 'undefined') return SEED_TASKS;
  try {
    const raw = readStorageWithMigration(TASKS_STORAGE_KEY, LEGACY_TASKS_STORAGE_KEY);
    if (!raw) return SEED_TASKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SEED_TASKS;

    const validBuckets = new Set(['active', 'ideas', 'backlog', 'completed', 'obe']);
    const validPriorities = new Set([1, 2, 3]);

    const cleaned: Task[] = parsed
      .filter(
        (item): item is Task =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.title === 'string' &&
          validBuckets.has(item.bucket) &&
          validPriorities.has(item.priority)
      )
      .map((item, idx) => ({
        ...item,
        workspaceId:
          typeof item.workspaceId === 'string' && item.workspaceId.trim().length > 0
            ? item.workspaceId
            : defaultWorkspaceId,
        notes: typeof item.notes === 'string' ? item.notes : '',
        area: typeof item.area === 'string' ? item.area : 'general',
        order: typeof item.order === 'number' ? item.order : idx,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      }));

    return normalizeAllBucketOrders(cleaned);
  } catch {
    return SEED_TASKS;
  }
}

export function saveStoredTasks(tasks: Task[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getExportFilename(date: Date = new Date()): string {
  return `vit-export-${date.toISOString().slice(0, 10)}.json`;
}

export function exportTasksJson(tasks: Task[], workspaces?: Workspace[]): void {
  const payload = workspaces ? { workspaces, tasks } : tasks;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = getExportFilename();
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
