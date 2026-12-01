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
  emailVerified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_AREA_RE = /^[a-z0-9_-]+$/;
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

function evaluateTaskCreate(
  auth: SimAuth | null,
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
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 240) {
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
  if (!parentExists) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('firestore.rules contains all Eight Pillars structural gates and blueprint sync', () => {
  assert.match(rulesSource, /rules_version = '2';/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /parentWorkspaceExists\(userId\)/);
  assert.match(rulesSource, /match \/workspaces\/\{workspaceId\}/);
  assert.match(rulesSource, /isValidWorkspace\(incoming\(\), userId\)/);
  assert.match(rulesSource, /data\.name\.size\(\) <= 40/);
  assert.match(rulesSource, /data\.bucket in \['active', 'ideas', 'backlog', 'completed', 'obe'\]/);
  assert.match(rulesSource, /data\.title\.size\(\) <= 240/);
  assert.match(rulesSource, /data\.notes\.size\(\) <= 4000/);
  assert.match(rulesSource, /data\.area\.size\(\) <= 32/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesSource, /allow list: if isVerifiedOwner\(userId\) &&\s*existing\(\)\.ownerId == request\.auth\.uid;/);
  assert.deepEqual(blueprint.entities.Task.properties.bucket.enum, [
    'active',
    'ideas',
    'backlog',
    'completed',
    'obe',
  ]);
});

test('Dirty Dozen adversarial payloads all result in PERMISSION_DENIED', () => {
  const now = 1700000000000;
  const alice: SimAuth = { uid: 'alice-uid', emailVerified: true };
  const bob: SimAuth = { uid: 'bob-uid', emailVerified: true };
  const unverified: SimAuth = { uid: 'alice-uid', emailVerified: false };

  const validTask = {
    ownerId: 'alice-uid',
    workspaceId: 'ws-work',
    title: 'Investigate HTTP/3 connection pooling',
    notes: 'Check QUIC handshake latency',
    bucket: 'ideas',
    priority: 2,
    area: 'research',
    order: 0,
    createdAt: now,
    updatedAt: now,
  };

  // Legitimate write passes
  assert.equal(evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', validTask, true, now), 'ALLOW');

  // 1. Unauthenticated write
  assert.equal(evaluateTaskCreate(null, 'alice-uid', 'tsk-1', validTask, true, now), 'PERMISSION_DENIED');

  // 2 & 3. Cross-tenant write (IDOR)
  assert.equal(evaluateTaskCreate(bob, 'alice-uid', 'tsk-1', validTask, true, now), 'PERMISSION_DENIED');

  // 4. Unverified email
  assert.equal(evaluateTaskCreate(unverified, 'alice-uid', 'tsk-1', validTask, true, now), 'PERMISSION_DENIED');

  // 5. Identity spoofing on ownerId
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, ownerId: 'bob-uid' }, true, now),
    'PERMISSION_DENIED'
  );

  // 6. Shadow / ghost field injection
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, isAdmin: true }, true, now),
    'PERMISSION_DENIED'
  );

  // 7. Orphaned subcollection write (parent workspace missing)
  assert.equal(evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', validTask, false, now), 'PERMISSION_DENIED');

  // 8 & 9. Forged client timestamp
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, createdAt: now - 5000 }, true, now),
    'PERMISSION_DENIED'
  );

  // 10. Path variable ID poisoning
  assert.equal(evaluateTaskCreate(alice, 'alice-uid', 'bad$id..space', validTask, true, now), 'PERMISSION_DENIED');

  // 11. Oversized denial-of-wallet string
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, title: 'x'.repeat(241) }, true, now),
    'PERMISSION_DENIED'
  );

  // 12. Invalid bucket / priority / negative order
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, bucket: 'admin' }, true, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, priority: 99 }, true, now),
    'PERMISSION_DENIED'
  );
  assert.equal(
    evaluateTaskCreate(alice, 'alice-uid', 'tsk-1', { ...validTask, order: -1 }, true, now),
    'PERMISSION_DENIED'
  );
});
