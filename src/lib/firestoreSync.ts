import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_WORKSPACE_ID } from '../data/seedTasks';
import { Task, TaskBucket, TaskPriority, Workspace } from '../types/task';
import { normalizeAllBucketOrders, normalizeWorkspaces } from '../utils/taskReducer';
import { OperationType, db, handleFirestoreError } from './firebase';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const ADMIN_EMAIL = 'davidvanheck@gmail.com';
export const EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const LIMITS = {
  TITLE_MAX: 500,
  NOTES_MAX: 4000,
  AREA_MAX: 32,
  OBE_REASON_MAX: 240,
  DISPLAY_NAME_MAX: 120,
  WORKSPACE_NAME_MAX: 40,
  ID_MAX: 128,
  EMAIL_MAX: 254,
  NOTE_MAX: 120,
} as const;

export interface AllowedEmailEntry {
  email: string;
  note: string;
  addedBy: string;
  createdAt: string;
  updatedAt: string;
}

const VALID_BUCKETS = new Set<TaskBucket>(['active', 'ideas', 'backlog', 'completed', 'obe']);

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, LIMITS.EMAIL_MAX);
}

export function isValidEmail(raw: string): boolean {
  const normalized = normalizeEmail(raw);
  return normalized.length >= 5 && normalized.length <= LIMITS.EMAIL_MAX && EMAIL_REGEX.test(normalized);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && normalizeEmail(email) === ADMIN_EMAIL);
}

export function sanitizeArea(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.AREA_MAX);
  return cleaned || 'general';
}

export function sanitizeTaskId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  return cleaned || `tsk-${Date.now().toString(36)}`;
}

export function sanitizeWorkspaceId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, LIMITS.ID_MAX);
  return cleaned || DEFAULT_WORKSPACE_ID;
}

export function sanitizeWorkspaceName(raw: string): string {
  return raw.trim().slice(0, LIMITS.WORKSPACE_NAME_MAX) || 'Workspace';
}

export function sanitizeText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

export async function checkAccountAllowed(user: User): Promise<boolean> {
  if (!user.emailVerified || !user.email) return false;
  const normalized = normalizeEmail(user.email);
  if (!isValidEmail(normalized)) return false;
  if (isAdminEmail(normalized)) return true;

  const entryPath = `allowedEmails/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'allowedEmails', normalized));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, entryPath);
  }
}

export function subscribeAllowedEmails(
  adminUid: string,
  onEmails: (entries: AllowedEmailEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'allowedEmails';
  const q = query(
    collection(db, 'allowedEmails'),
    where('addedBy', '==', adminUid),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: AllowedEmailEntry[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        entries.push({
          email: typeof d.email === 'string' ? d.email : docSnap.id,
          note: typeof d.note === 'string' ? d.note : '',
          addedBy: typeof d.addedBy === 'string' ? d.addedBy : '',
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        });
      });
      entries.sort((a, b) => a.email.localeCompare(b.email));
      onEmails(entries);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function addAllowedEmail(
  adminUid: string,
  rawEmail: string,
  rawNote: string = ''
): Promise<string> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Enter a valid email address.');
  }
  const note = sanitizeText(rawNote, LIMITS.NOTE_MAX);
  const path = `allowedEmails/${email}`;
  try {
    await setDoc(doc(db, 'allowedEmails', email), {
      email,
      note,
      addedBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return email;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAllowedEmail(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (isAdminEmail(email)) {
    throw new Error('Cannot remove the primary admin account.');
  }
  const path = `allowedEmails/${email}`;
  try {
    await deleteDoc(doc(db, 'allowedEmails', email));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function createStarterWorkspaces(): Array<{ id: string; name: string; order: number }> {
  return [
    { id: 'ws-work', name: 'Work', order: 0 },
    { id: 'ws-homelab', name: 'Homelab', order: 1 },
    { id: 'ws-personal', name: 'Personal', order: 2 },
  ];
}

function createStarterTasks(): Array<{
  id: string;
  workspaceId: string;
  title: string;
  notes: string;
  bucket: TaskBucket;
  priority: TaskPriority;
  area: string;
  order: number;
  obeReason?: string;
}> {
  return [
    {
      id: 'starter-active-1',
      workspaceId: 'ws-work',
      title: 'Prioritize top tasks with drag-and-drop, J / K, or Shift+↑ / ↓',
      notes: 'Press Enter or e to open the task modal, or press f to jump straight into a timed Focus session.',
      bucket: 'active',
      priority: 1,
      area: 'workflow',
      order: 0,
    },
    {
      id: 'starter-active-2',
      workspaceId: 'ws-work',
      title: 'Capture fleeting thoughts with Shift+I without losing focus',
      notes: 'Press Shift+I from any queue to send a half-formed research spark straight to Ideas while staying right where you are.',
      bucket: 'active',
      priority: 2,
      area: 'workflow',
      order: 1,
    },
    {
      id: 'starter-idea-1',
      workspaceId: 'ws-work',
      title: 'Investigate keyboard macros for recurring weekly review',
      notes: 'Rough spark — explore whether quick :sort priority plus moving stale items to Backlog or OBE saves time.',
      bucket: 'ideas',
      priority: 2,
      area: 'research',
      order: 0,
    },
    {
      id: 'starter-backlog-1',
      workspaceId: 'ws-work',
      title: 'Organize deferred projects ready to promote when bandwidth opens',
      notes: 'Press a on any Backlog or Ideas item to promote it into your Active queue.',
      bucket: 'backlog',
      priority: 3,
      area: 'planning',
      order: 0,
    },
    {
      id: 'starter-obe-1',
      workspaceId: 'ws-work',
      title: 'Example archived task overcome by events',
      notes: 'Press x on any obsolete task to clear your active queue while keeping a concise record of why.',
      bucket: 'obe',
      priority: 3,
      area: 'archive',
      order: 0,
      obeReason: 'Resolved upstream before work started',
    },
    {
      id: 'starter-hl-1',
      workspaceId: 'ws-homelab',
      title: 'Press w or gt / gT to switch between separate workspaces',
      notes: 'Each workspace keeps its own Active, Ideas, Backlog, Completed, and OBE buffers isolated.',
      bucket: 'active',
      priority: 2,
      area: 'infra',
      order: 0,
    },
    {
      id: 'starter-per-1',
      workspaceId: 'ws-personal',
      title: 'Track personal errands separately from work and homelab queues',
      notes: 'Drag any task onto a sidebar workspace or run :move-ws <name> to move it across workspaces.',
      bucket: 'active',
      priority: 2,
      area: 'life',
      order: 0,
    },
  ];
}

export async function ensureUserWorkspace(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeDisplayName = sanitizeText(user.displayName || 'Workspace Owner', LIMITS.DISPLAY_NAME_MAX);

  let needsSeed = false;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        ownerId: user.uid,
        displayName: safeDisplayName,
        seeded: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      needsSeed = true;
    } else {
      const data = snap.data();
      needsSeed = data?.seeded === false;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  if (needsSeed) {
    try {
      const batch = writeBatch(db);
      for (const ws of createStarterWorkspaces()) {
        const wsRef = doc(db, 'users', user.uid, 'workspaces', ws.id);
        batch.set(wsRef, {
          ownerId: user.uid,
          name: sanitizeWorkspaceName(ws.name),
          order: ws.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const item of createStarterTasks()) {
        const taskRef = doc(db, 'users', user.uid, 'tasks', item.id);
        batch.set(taskRef, {
          ownerId: user.uid,
          workspaceId: sanitizeWorkspaceId(item.workspaceId),
          title: sanitizeText(item.title, LIMITS.TITLE_MAX),
          notes: sanitizeText(item.notes, LIMITS.NOTES_MAX),
          bucket: item.bucket,
          priority: item.priority,
          area: sanitizeArea(item.area),
          order: item.order,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          completedAt: item.bucket === 'completed' ? serverTimestamp() : null,
          obeAt: item.bucket === 'obe' ? serverTimestamp() : null,
          obeReason:
            item.bucket === 'obe'
              ? sanitizeText(item.obeReason || 'Overcome by events', LIMITS.OBE_REASON_MAX)
              : null,
        });
      }
      batch.update(userRef, {
        seeded: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `${userPath}/tasks`);
    }
    return;
  }

  try {
    const wsQuery = query(
      collection(db, 'users', user.uid, 'workspaces'),
      where('ownerId', '==', user.uid),
      limit(50)
    );
    const existingWs = await getDocs(wsQuery);
    if (existingWs.empty) {
      const defaultRef = doc(db, 'users', user.uid, 'workspaces', DEFAULT_WORKSPACE_ID);
      await setDoc(defaultRef, {
        ownerId: user.uid,
        name: 'Work',
        order: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath}/workspaces`);
  }
}

export function subscribeUserWorkspaces(
  uid: string,
  onWorkspaces: (workspaces: Workspace[]) => void,
  onError: (err: Error) => void
): () => void {
  const wsPath = `users/${uid}/workspaces`;
  const q = query(
    collection(db, 'users', uid, 'workspaces'),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const loaded: Workspace[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        loaded.push({
          id: docSnap.id,
          name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : 'Workspace',
          order: typeof d.order === 'number' ? d.order : 0,
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        });
      });
      if (loaded.length > 0) {
        onWorkspaces(normalizeWorkspaces(loaded));
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, wsPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserTasks(
  uid: string,
  defaultWorkspaceId: string,
  onTasks: (tasks: Task[]) => void,
  onError: (err: Error) => void
): () => void {
  const tasksPath = `users/${uid}/tasks`;
  const q = query(
    collection(db, 'users', uid, 'tasks'),
    where('ownerId', '==', uid),
    limit(1000)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const loaded: Task[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        const bucket: TaskBucket = VALID_BUCKETS.has(d.bucket) ? d.bucket : 'active';
        const priority: TaskPriority =
          d.priority === 1 || d.priority === 2 || d.priority === 3 ? d.priority : 2;
        const wsId =
          typeof d.workspaceId === 'string' && d.workspaceId.trim().length > 0
            ? d.workspaceId
            : defaultWorkspaceId;
        loaded.push({
          id: docSnap.id,
          workspaceId: wsId,
          title: typeof d.title === 'string' ? d.title : '',
          notes: typeof d.notes === 'string' ? d.notes : '',
          bucket,
          priority,
          area: typeof d.area === 'string' ? d.area : 'general',
          order: typeof d.order === 'number' ? d.order : 0,
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
          completedAt: d.completedAt ? timestampToIso(d.completedAt) : undefined,
          obeAt: d.obeAt ? timestampToIso(d.obeAt) : undefined,
          obeReason: typeof d.obeReason === 'string' ? d.obeReason : undefined,
        });
      });
      onTasks(normalizeAllBucketOrders(loaded));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, tasksPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function syncWorkspacesDiff(
  uid: string,
  prevWorkspaces: Workspace[],
  nextWorkspaces: Workspace[]
): Promise<void> {
  const prevById = new Map(prevWorkspaces.map((w) => [w.id, w]));
  const nextById = new Map(nextWorkspaces.map((w) => [w.id, w]));
  const wsPath = `users/${uid}/workspaces`;

  const batch = writeBatch(db);
  let opCount = 0;

  for (const [id] of prevById) {
    if (!nextById.has(id)) {
      batch.delete(doc(db, 'users', uid, 'workspaces', sanitizeWorkspaceId(id)));
      opCount += 1;
    }
  }

  for (const next of nextWorkspaces) {
    const safeId = sanitizeWorkspaceId(next.id);
    const ref = doc(db, 'users', uid, 'workspaces', safeId);
    const prev = prevById.get(next.id);

    if (!prev) {
      batch.set(ref, {
        ownerId: uid,
        name: sanitizeWorkspaceName(next.name),
        order: Math.max(0, next.order),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      opCount += 1;
      continue;
    }

    if (prev.name === next.name && prev.order === next.order) continue;

    batch.update(ref, {
      name: sanitizeWorkspaceName(next.name),
      order: Math.max(0, next.order),
      updatedAt: serverTimestamp(),
    });
    opCount += 1;
  }

  if (opCount === 0) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, wsPath);
  }
}

export async function syncTasksDiff(
  uid: string,
  prevTasks: Task[],
  nextTasks: Task[]
): Promise<void> {
  const prevById = new Map(prevTasks.map((t) => [t.id, t]));
  const nextById = new Map(nextTasks.map((t) => [t.id, t]));
  const tasksPath = `users/${uid}/tasks`;

  const batch = writeBatch(db);
  let opCount = 0;

  for (const [id] of prevById) {
    if (!nextById.has(id)) {
      batch.delete(doc(db, 'users', uid, 'tasks', sanitizeTaskId(id)));
      opCount += 1;
    }
  }

  for (const next of nextTasks) {
    const safeId = sanitizeTaskId(next.id);
    const ref = doc(db, 'users', uid, 'tasks', safeId);
    const prev = prevById.get(next.id);

    if (!prev) {
      batch.set(ref, {
        ownerId: uid,
        workspaceId: sanitizeWorkspaceId(next.workspaceId),
        title: sanitizeText(next.title, LIMITS.TITLE_MAX) || 'Untitled task',
        notes: sanitizeText(next.notes, LIMITS.NOTES_MAX),
        bucket: next.bucket,
        priority: next.priority,
        area: sanitizeArea(next.area),
        order: Math.max(0, next.order),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        completedAt: next.bucket === 'completed' ? serverTimestamp() : null,
        obeAt: next.bucket === 'obe' ? serverTimestamp() : null,
        obeReason:
          next.bucket === 'obe'
            ? sanitizeText(next.obeReason || 'Overcome by events', LIMITS.OBE_REASON_MAX)
            : null,
      });
      opCount += 1;
      continue;
    }

    const workspaceChanged = prev.workspaceId !== next.workspaceId;
    const bucketChanged = prev.bucket !== next.bucket;
    const orderChanged = prev.order !== next.order;
    const priorityChanged = prev.priority !== next.priority;
    const detailChanged =
      prev.title !== next.title ||
      prev.notes !== next.notes ||
      prev.area !== next.area ||
      (prev.obeReason ?? '') !== (next.obeReason ?? '');

    if (!workspaceChanged && !bucketChanged && !orderChanged && !priorityChanged && !detailChanged) {
      continue;
    }

    if (workspaceChanged) {
      batch.update(ref, {
        workspaceId: sanitizeWorkspaceId(next.workspaceId),
        order: Math.max(0, next.order),
        updatedAt: serverTimestamp(),
      });
    } else if (bucketChanged) {
      batch.update(ref, {
        bucket: next.bucket,
        order: Math.max(0, next.order),
        completedAt: next.bucket === 'completed' ? serverTimestamp() : null,
        obeAt: next.bucket === 'obe' ? serverTimestamp() : null,
        obeReason:
          next.bucket === 'obe'
            ? sanitizeText(next.obeReason || 'Overcome by events', LIMITS.OBE_REASON_MAX)
            : null,
        updatedAt: serverTimestamp(),
      });
    } else if (detailChanged) {
      batch.update(ref, {
        title: sanitizeText(next.title, LIMITS.TITLE_MAX) || 'Untitled task',
        notes: sanitizeText(next.notes, LIMITS.NOTES_MAX),
        priority: next.priority,
        area: sanitizeArea(next.area),
        obeReason:
          next.bucket === 'obe'
            ? sanitizeText(next.obeReason || 'Overcome by events', LIMITS.OBE_REASON_MAX)
            : null,
        updatedAt: serverTimestamp(),
      });
    } else if (priorityChanged) {
      batch.update(ref, {
        priority: next.priority,
        updatedAt: serverTimestamp(),
      });
    } else if (orderChanged) {
      batch.update(ref, {
        order: Math.max(0, next.order),
        updatedAt: serverTimestamp(),
      });
    }
    opCount += 1;
  }

  if (opCount === 0) return;

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, tasksPath);
  }
}
