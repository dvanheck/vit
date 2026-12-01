# Triage Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Strict Tenant Isolation**: A user may only read, list, create, update, or delete their own `/users/{userId}` document, `/users/{userId}/workspaces/{workspaceId}` subcollection, and `/users/{userId}/tasks/{taskId}` subcollection documents where `userId == request.auth.uid`.
2. **Verified Identity**: All reads and writes require an authenticated user (`request.auth != null`) with a verified email (`request.auth.token.email_verified == true`).
3. **Master Gate Parent Integrity**: No workspace or task may be created, updated, or deleted unless the parent `/users/{userId}` document exists and its `ownerId == request.auth.uid`.
4. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` can never change after creation.
5. **Server-Enforced Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
6. **Strict Schema & Volumetric Bounds**: No shadow/ghost keys allowed; every string has explicit `.size()` bounds matching `firebase-blueprint.json` (`workspace.name <= 40`, `title <= 240`, `notes <= 4000`, `area <= 32`, `obeReason <= 240`, `displayName <= 120`, `id <= 128`).
7. **Zero PII Exposure**: Email addresses are never stored in Firestore documents; only the owner can read `/users/{userId}`.

## 2. The "Dirty Dozen" Attack Payloads

1. **Unauthenticated Read**: Anonymous client tries `get(/users/alice/tasks/tsk-1)`. Expected: `PERMISSION_DENIED`.
2. **Cross-Tenant Read (IDOR)**: Authenticated `bob` tries `get(/users/alice/tasks/tsk-1)`. Expected: `PERMISSION_DENIED`.
3. **Cross-Tenant List Scraping**: Authenticated `bob` tries `list(/users/alice/tasks)`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a task under their own UID. Expected: `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: `alice` creates `/users/alice/tasks/tsk-1` with `ownerId: "bob"`. Expected: `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: `alice` creates or updates a task with extra field `isAdmin: true` or `role: "admin"`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: `alice` writes `/users/alice/tasks/tsk-1` when parent `/users/alice` does not exist. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: `alice` updates an existing task to change `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `alice` creates a task with a forged past `createdAt` or updates without `updatedAt == request.time`. Expected: `PERMISSION_DENIED`.
10. **Path Variable / ID Poisoning**: `alice` tries to write `/users/alice/tasks/bad$id..with..spaces` or a 200-char ID. Expected: `PERMISSION_DENIED`.
11. **Denial-of-Wallet Oversized String**: `alice` submits a 10,000-char `title` or 50,000-char `notes` payload. Expected: `PERMISSION_DENIED`.
12. **Invalid Enum / Value Poisoning**: `alice` updates `bucket: "superuser"` or `priority: 99` or `order: -5`. Expected: `PERMISSION_DENIED`.
