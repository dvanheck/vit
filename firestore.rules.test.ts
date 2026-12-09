import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

interface SimAuth {
  uid: string;
  email: string;
  emailVerified: boolean;
}

const ADMIN_EMAIL = 'davidvanheck@gmail.com';
const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_AREA_RE = /^[a-z0-9_-]+$/;
const VALID_EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;
const VALID_BUCKETS = new Set(['active', 'ideas', 'backlog', 'completed', 'obe']);
const ALLOWED_TASK_KEYS = new Set([
  'ownerId',
  'workspaceId',
  'title',
  'notes',
  'bucket',
  'priority',
  'area',
  'order',
  'createdAt',
  'updatedAt',
  'completedAt',
  'obeReason',
  'obeAt',
]);
const REQUIRED_TASK_KEYS = [
  'ownerId',
  'workspaceId',
  'title',
  'notes',
  'bucket',
  'priority',
  'area',
  'order',
  'createdAt',
  'updatedAt',
];

function isAdmin(auth: SimAuth | null): boolean {
  return Boolean(auth && auth.emailVerified && auth.email.toLowerCase() === ADMIN_EMAIL);
}

function isAllowed(auth: SimAuth | null, allowlist: Set<string>): boolean {
  if (!auth || !auth.emailVerified) return false;
  return isAdmin(auth) || allowlist.has(auth.email.toLowerCase());
}

function evaluateAllowlistOp(
  op: 'get' | 'list' | 'create' | 'delete',
  auth: SimAuth | null,
  emailKey: string,
  data?: Record<string, unknown>,
  requestTime: number = 0
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (op === 'list') return isAdmin(auth) ? 'ALLOW' : 'PERMISSION_DENIED';
  if (!VALID_EMAIL_RE.test(emailKey) || emailKey.length < 5 || emailKey.length > 254) {
    return 'PERMISSION_DENIED';
  }
  if (op === 'get') {
    return isAdmin(auth) || auth.email.toLowerCase() === emailKey ? 'ALLOW' : 'PERMISSION_DENIED';
  }
  if (op === 'delete') {
    return isAdmin(auth) && emailKey !== ADMIN_EMAIL ? 'ALLOW' : 'PERMISSION_DENIED';
  }
  if (!isAdmin(auth) || !data) return 'PERMISSION_DENIED';
  const keys = Object.keys(data);
  const req = ['email', 'note', 'addedBy', 'createdAt', 'updatedAt'];
  if (!req.every((k) => keys.includes(k)) || keys.length !== req.length) return 'PERMISSION_DENIED';
  if (data.email !== emailKey || data.addedBy !== auth.uid) return 'PERMISSION_DENIED';
  if (typeof data.note !== 'string' || data.note.length > 120) return 'PERMISSION_DENIED';
  if (data.createdAt !== requestTime || data.updatedAt !== requestTime) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateTaskCreate(
  auth: SimAuth | null,
  allowlist: Set<string>,
  userId: string,
  taskId: string,
  data: Record<string, unknown>,
  parentExists: boolean,
  requestTime: number
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(userId) || userId.length > 128 || auth.uid !== userId) {
    return 'PERMISSION_DENIED';
  }
  if (!VALID_ID_RE.test(taskId) || taskId.length < 1 || taskId.length > 128) {
    return 'PERMISSION_DENIED';
  }
  const keys = Object.keys(data);
  if (!REQUIRED_TASK_KEYS.every((k) => keys.includes(k))) return 'PERMISSION_DENIED';
  if (!keys.every((k) => ALLOWED_TASK_KEYS.has(k))) return 'PERMISSION_DENIED';
  if (data.ownerId !== auth.uid || data.ownerId !== userId) return 'PERMISSION_DENIED';
  if (
    typeof data.workspaceId !== 'string' ||
    data.workspaceId.length < 1 ||
    data.workspaceId.length > 128 ||
    !VALID_ID_RE.test(data.workspaceId)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 500) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.notes !== 'string' || data.notes.length > 4000) return 'PERMISSION_DENIED';
  if (typeof data.bucket !== 'string' || !VALID_BUCKETS.has(data.bucket)) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.priority !== 'number' || ![1, 2, 3].includes(data.priority)) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof data.area !== 'string' ||
    data.area.length < 1 ||
    data.area.length > 32 ||
    !VALID_AREA_RE.test(data.area)
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof data.order !== 'number' || data.order < 0 || data.order > 1000000) {
    return 'PERMISSION_DENIED';
  }
  if (data.createdAt !== requestTime || data.updatedAt !== requestTime) {
    return 'PERMISSION_DENIED';
  }
  if (!isAllowed(auth, allowlist)) return 'PERMISSION_DENIED';
  if (!parentExists) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('firestore.rules contains all Eight Pillars gates, allowlist enforcement, and blueprint sync', () => {
  assert.match(rulesSource, /rules_version = '2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /request\.auth\.token\.email\.lower\(\) == 'davidvanheck@gmail\.com'/);
  assert.match(rulesSource, /match \/allowedEmails\/\{emailKey\}/);
  assert.match(rulesSource, /allow list: if isAdmin\(\) && existing\(\)\.addedBy == request\.auth\.uid;/);
  assert.match(rulesSource, /isValidAllowedEmail\(incoming\(\), emailKey\)/);
  assert.match(rulesSource, /isAllowedAccount\(\)/);
  assert.match(rulesSource, /parentWorkspaceExists\(userId\)/);
  assert.match(rulesSource, /match \/workspaces\/\{workspaceId\}/);
  assert.match(rulesSource, /isValidWorkspace\(incoming\(\), userId\)/);
  assert.match(rulesSource, /data\.name\.size\(\) <= 40/);
  assert.match(rulesSource, /data\.bucket in \['active', 'ideas', 'backlog', 'completed', 'obe'\]/);
  assert.match(rulesSource, /data\.title\.size\(\) <= 500/);
  assert.match(rulesSource, /data\.notes\.size\(\) <= 4000/);
  assert.match(rulesSource, /data\.area\.size\(\) <= 32/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.equal(blueprint.entities.Task.properties.title.maxLength, 500);
  assert.ok(blueprint.entities.AllowedEmail);
  assert.ok(blueprint.firestore['/allowedEmails/{emailKey}']);
});

test('Dirty Dozen adversarial payloads and allowlist isolation rules all return PERMISSION_DENIED', () => {
  const now = 1700000000000;
  const allowlist = new Set(['alice@gmail.com', 'bob@gmail.com']);
  const admin: SimAuth = { uid: 'admin-uid', email: ADMIN_EMAIL, emailVerified: true };
  const spoofedAdmin: SimAuth = { uid: 'spoof-uid', email: ADMIN_EMAIL, emailVerified: false };
  const alice: SimAuth = { uid: 'alice-uid', email: 'alice@gmail.com', emailVerified: true };
  const bob: SimAuth = { uid: 'bob-uid', email: 'bob@gmail.com', emailVerified: true };
  const stranger: SimAuth = { uid: 'stranger-uid', email: 'stranger@gmail.com', emailVerified: true };

  const validTask = {
    ownerId: 'alice-uid',
    workspaceId: 'ws-work',
    title: 'Investigate HTTP/3 connection pooling\nBenchmark QUIC handshake latency',
    notes: 'Check QUIC handshake latency',
    bucket: 'ideas',
    priority: 2,
    area: 'research',
    order: 0,
    createdAt: now,
    updatedAt: now,
  };

  // Legitimate allowlisted & admin actions pass
  assert.equal(evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', validTask, true, now), 'ALLOW');
  assert.equal(
    evaluateTaskCreate(
      admin,
      new Set(),
      'admin-uid',
      'tsk-1',
      { ...validTask, ownerId: 'admin-uid' },
      true,
      now
    ),
    'ALLOW'
  );
  assert.equal(evaluateAllowlistOp('get', alice, 'alice@gmail.com'), 'ALLOW');
  assert.equal(evaluateAllowlistOp('list', admin, ''), 'ALLOW');
  assert.equal(
    evaluateAllowlistOp(
      'create',
      admin,
      'friend@gmail.com',
      { email: 'friend@gmail.com', note: 'Teammate', addedBy: 'admin-uid', createdAt: now, updatedAt: now },
      now
    ),
    'ALLOW'
  );

  // 1. Unauthenticated access
  assert.equal(evaluateTaskCreate(null, allowlist, 'alice-uid', 'tsk-1', validTask, true, now), 'PERMISSION_DENIED');
  assert.equal(evaluateAllowlistOp('get', null, 'alice@gmail.com'), 'PERMISSION_DENIED');

  // 2. Non-allowlisted verified Gmail account blocked
  assert.equal(
    evaluateTaskCreate(
      stranger,
      allowlist,
      'stranger-uid',
      'tsk-1',
      { ...validTask, ownerId: 'stranger-uid' },
      true,
      now
    ),
    'PERMISSION_DENIED'
  );

  // 3. Allowlist PII scraping blocked for non-admin
  assert.equal(evaluateAllowlistOp('list', alice, ''), 'PERMISSION_DENIED');
  assert.equal(evaluateAllowlistOp('get', alice, 'bob@gmail.com'), 'PERMISSION_DENIED');

  // 4. Self-allowlisting privilege escalation blocked
  assert.equal(
    evaluateAllowlistOp(
      'create',
      stranger,
      'stranger@gmail.com',
      { email: 'stranger@gmail.com', note: '', addedBy: 'stranger-uid', createdAt: now, updatedAt: now },
      now
    ),
    'PERMISSION_DENIED'
  );

  // 5. Email spoofing (unverified admin) blocked
  assert.equal(evaluateAllowlistOp('list', spoofedAdmin, ''), 'PERMISSION_DENIED');
  assert.equal(
    evaluateTaskCreate(
      spoofedAdmin,
      allowlist,
      'spoof-uid',
      'tsk-1',
      { ...validTask, ownerId: 'spoof-uid' },
      true,
      now
    ),
    'PERMISSION_DENIED'
  );

  // 6. Cross-tenant write (IDOR) blocked even between two allowlisted users
  assert.equal(evaluateTaskCreate(bob, allowlist, 'alice-uid', 'tsk-1', validTask, true, now), 'PERMISSION_DENIED');

  // 7. Identity spoofing on ownerId blocked
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, ownerId: 'bob-uid' }, true, now),
    'PERMISSION_DENIED'
  );

  // 8. Shadow field injection blocked
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, isAdmin: true }, true, now),
    'PERMISSION_DENIED'
  );

  // 9. Orphaned subcollection write blocked
  assert.equal(evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', validTask, false, now), 'PERMISSION_DENIED');

  // 10. Forged client timestamp blocked
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, createdAt: now - 5000 }, true, now),
    'PERMISSION_DENIED'
  );

  // 11. Path variable ID poisoning / invalid email key blocked
  assert.equal(evaluateTaskCreate(alice, allowlist, 'alice-uid', 'bad$id..space', validTask, true, now), 'PERMISSION_DENIED');
  assert.equal(evaluateAllowlistOp('get', admin, 'not-an-email'), 'PERMISSION_DENIED');
  assert.equal(evaluateAllowlistOp('delete', admin, ADMIN_EMAIL), 'PERMISSION_DENIED');

  // 12. Oversized denial-of-wallet string & invalid enums blocked
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, title: 'x'.repeat(501) }, true, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, bucket: 'admin' }, true, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, priority: 99 }, true, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateTaskCreate(alice, allowlist, 'alice-uid', 'tsk-1', { ...validTask, order: -1 }, true, now),
    'PERMISSION_DENIED'
  );
});
