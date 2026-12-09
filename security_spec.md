# Kachow Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Invite-Only Cloud Allowlist**: Only the verified bootstrap admin (`davidvanheck@gmail.com`) or verified users whose normalized lowercase email exists at `/allowedEmails/{email}` may read or write any `/users/{userId}`, `/users/{userId}/workspaces/{workspaceId}`, or `/users/{userId}/tasks/{taskId}` document.
2. **Admin-Only Allowlist Management & PII Isolation**: Only `davidvanheck@gmail.com` (with `email_verified == true`) may list, create, update, or delete `/allowedEmails/{emailKey}`. Non-admin verified users may only `get` their own exact `/allowedEmails/{theirOwnEmail}` document—never read or list other users' emails.
3. **Strict Tenant Isolation**: Even among allowlisted accounts, a user may only read, list, create, update, or delete their own `/users/{userId}` subtree where `userId == request.auth.uid`.
4. **Master Gate Parent Integrity**: No workspace or task may be created, updated, or deleted unless the parent `/users/{userId}` document exists and its `ownerId == request.auth.uid`.
5. **Immutable Ownership & Creation Time**: `ownerId`, `addedBy`, `email`, and `createdAt` can never change after creation.
6. **Server-Enforced Timestamps**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
7. **Strict Schema & Volumetric Bounds**: No shadow/ghost keys allowed; every string has explicit `.size()` bounds matching `firebase-blueprint.json` (`email <= 254`, `note <= 120`, `workspace.name <= 40`, `title <= 500`, `notes <= 4000`, `area <= 32`, `obeReason <= 240`, `displayName <= 120`, `id <= 128`).

## 2. The "Dirty Dozen" Attack Payloads

1. **Unauthenticated Read/Write**: Anonymous client tries `get(/users/alice/tasks/tsk-1)` or `get(/allowedEmails/alice@gmail.com)`. Expected: `PERMISSION_DENIED`.
2. **Non-Allowlisted Google Account**: Verified Google user `stranger@gmail.com` (not in `/allowedEmails`) attempts to create `/users/stranger-uid` or `/users/stranger-uid/tasks/tsk-1`. Expected: `PERMISSION_DENIED`.
3. **Allowlist PII Scraping**: Non-admin user tries `list(/allowedEmails)` or `get(/allowedEmails/someone-else@gmail.com)`. Expected: `PERMISSION_DENIED`.
4. **Self-Allowlisting Privilege Escalation**: Non-admin user tries `create(/allowedEmails/stranger@gmail.com)`. Expected: `PERMISSION_DENIED`.
5. **Email Spoofing (Unverified Admin Email)**: Token claims `email: "davidvanheck@gmail.com"` with `email_verified: false`. Expected: `PERMISSION_DENIED`.
6. **Cross-Tenant Read/Write (IDOR)**: Allowlisted `bob` tries to access `/users/alice/tasks/tsk-1`. Expected: `PERMISSION_DENIED`.
7. **Identity Spoofing on Create**: Allowlisted `alice` creates `/users/alice/tasks/tsk-1` with `ownerId: "bob"`. Expected: `PERMISSION_DENIED`.
8. **Shadow / Ghost Field Injection**: User creates or updates a task or allowlist entry with extra field `isAdmin: true` or `role: "admin"`. Expected: `PERMISSION_DENIED`.
9. **Orphaned Subcollection Write**: Allowlisted `alice` writes `/users/alice/tasks/tsk-1` when parent `/users/alice` does not exist. Expected: `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User creates a task or allowlist entry with a forged past `createdAt` or updates without `updatedAt == request.time`. Expected: `PERMISSION_DENIED`.
11. **Path Variable / ID Poisoning**: User writes `/users/alice/tasks/bad$id..space` or invalid email key `/allowedEmails/not-an-email`. Expected: `PERMISSION_DENIED`.
12. **Denial-of-Wallet Oversized String / Invalid Enum**: User submits a 501-char `title`, 5000-char `notes`, `bucket: "superuser"`, `priority: 99`, or `order: -1`. Expected: `PERMISSION_DENIED`.
