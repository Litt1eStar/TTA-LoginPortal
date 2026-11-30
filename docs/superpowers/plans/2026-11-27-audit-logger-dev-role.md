# Audit Logger, Dev Role & Multi-Layer Backup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record an evidence-grade SQLite audit log for every coordinator and admin action (including structured before/after diffs on draft saves), upgrade backups to run every 4 hours with automatic Google Drive off-site sync and one-click `.zip` download, and expose a dedicated `/dev` web interface accessible exclusively to a new `dev` user role (`role = 2`).

**Architecture:** Migration `004_audit_logs.sql` adds the `audit_logs` table. `server/src/audit.js` provides `writeAuditLog`, `diffEntryData` (computes field, member, file, and video changes between before/after `Entry` objects), and query/CSV helpers. `server/src/users.js`, `auth.js`, and `scripts/seed.js` add the `dev` role (`role = 2`) and `app.requireDev`. `server/scripts/backup.js` and `server/src/drive.js` add Google Drive off-site backup sync (`TTA2027/_สำรองฐานข้อมูล`) and a 4-hour schedule. `server/src/dev.js` and `src/components/dev/DevLogsView.jsx` power the `/dev` log explorer and backup manager while keeping logs and backups completely hidden from `admin` and `coordinator`.

**Tech Stack:** Node.js ≥ 22.13 (`node:sqlite`), Fastify 5, `archiver@8.0.0`, React 18, React Router 7, `@phosphor-icons/react`, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-27-audit-logger-dev-role-design.md`

## Global Constraints

- **Runtime & DB:** Built-in `node:sqlite` (`DatabaseSync`), no external ORM or logger dependencies. Timestamps in SQLite are epoch seconds (`nowSec()`); timestamps in API responses are ISO strings.
- **Role separation:** `role = 0` is `'coordinator'`, `role = 1` is `'admin'`, `role = 2` is `'dev'`. `app.requireAdmin` allows ONLY `'admin'`. `app.requireDev` allows ONLY `'dev'`. Neither `admin` nor `coordinator` can call `/api/dev/*` or view `/dev`.
- **Security & privacy:** Never store plaintext passwords, session cookies, or OAuth tokens in `audit_logs` or inside exported backup zips (note: `settings` table in `portal.db` stores `google.refresh_token` encrypted with `TOKEN_KEY`, which stays encrypted on disk; `GET /api/dev/backup.zip` is restricted to `requireDev`). Sanitize CSV cells through `csvCell` from `server/src/csv.js`.
- **No-op autosave suppression:** When `PUT /api/submissions/:key` runs on an already-draft entry (`prevStatus === 1`) and `diffEntryData(beforeEntry, afterEntry).hasChanges === false`, skip inserting a duplicate `submission.save_draft` row in `audit_logs`.
- **Resilient backups:** If Google Drive is disconnected or returns an error during `runBackup`, local SQLite and `uploads/` backups must still succeed and return `{ dest, copied, pruned, drive: { uploaded: false, error: '...' } }` without throwing.
- **Never commit `dist/`:** If `npm run build` is run for verification, clean `dist/` afterwards if modified.

## Review Focus

1. **Admin trying to access `/api/dev/*` or `/dev`:** Must receive `403 forbidden` on `/api/dev/logs`, `/api/dev/backups`, `/api/dev/backup.zip`, and be redirected to `/admin` on the frontend.
2. **Failed coordinator actions (`version_conflict`, `locked`, `incomplete`, `deadline_passed`, `bad_credentials`):** Must still be written to `audit_logs` with `status: 'error'` and `error_code` even though the route throws an `httpError`.
3. **Member photo/field edits during autosave:** `diffEntryData(before, after)` must clearly identify which member was added, removed, or edited (by member `id` and `fullName`) and which fields on that member changed.
4. **Live backup `.zip` consistency (`GET /api/dev/backup.zip`):** Must use SQLite online backup (`sqlite.backup` or `VACUUM INTO` a temp file) rather than reading raw `portal.db` bytes while WAL writes may be in flight, and must clean up the temp `.db` file after the zip stream finishes.
5. **Google Drive backup failure isolation:** A 503 / network error from Google Drive during `runBackup` must never break `install-on-server.ps1` pre-update backups or local scheduled backups.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `server/migrations/004_audit_logs.sql` | Create | `audit_logs` table and indexes |
| `server/src/users.js` | Modify | Map `role === 2` to `'dev'` |
| `server/scripts/seed.js` | Modify | Parse optional `## Devs` table and seed with `role = 2` |
| `server/src/auth.js` | Modify | Add `app.requireDev`; log `auth.login`, `auth.login_failed`, `auth.logout` |
| `server/src/audit.js` | Create | `diffEntryData(before, after)`, `summarizeDraftDiff`, `writeAuditLog(db, event)`, `queryAuditLogs(db, filters)`, `getAuditLogById(db, id)`, `buildAuditLogsCsv(rows)` |
| `server/src/submissions.js` | Modify | Log `submission.save_draft`, `submission.save_failed`, `submission.submit`, `submission.submit_failed` |
| `server/src/files.js` | Modify | Allow `dev` on `GET /api/files/:id`; log `file.upload`, `file.upload_failed`, `file.delete` |
| `server/src/video.js` | Modify | Log `video.session`, `video.confirm`, `video.delete` |
| `server/src/admin.js` | Modify | Log `admin.unlock`, `admin.export` |
| `server/src/drive.js` | Modify | Add `BACKUP_FOLDER_NAME = '_สำรองฐานข้อมูล'`, `BACKUP_FOLDER_KEY = 'drive.backup_folder'`, `ensureBackupFolder()`, `uploadBackupFile({ name, mime, bytes })` |
| `server/scripts/backup.js` | Modify | Add optional `drive` sync to `runBackup`, `listBackupStatus({ backupDir, uploadDir, db, drive })`, `buildFullBackupZipPlan({ dbPath, uploadDir, tempDbPath })` |
| `deploy/kmutt/install-on-server.ps1` | Modify | Schedule `TTA-Portal-Backup` every 4 hours (`-RepetitionInterval (New-TimeSpan -Hours 4)`) instead of once daily |
| `server/src/dev.js` | Create | Fastify plugin: `GET /api/dev/logs`, `GET /api/dev/logs/:id`, `GET /api/dev/logs.csv`, `GET /api/dev/backups`, `POST /api/dev/backups/run`, `GET /api/dev/backup.zip` |
| `server/src/app.js` | Modify | Register `devPlugin` with `{ db, config, drive }` |
| `server/test/helpers.js` | Modify | Seed `dev1` (`pass-dev-1`, `role = 2`) in `makeTestApp` |
| `server/test/audit.test.js` | Create | Unit & integration tests for migration, `diffEntryData`, action logging, `/api/dev/logs*`, and `/api/dev/backup*` |
| `server/test/backup.test.js` | Modify | Test Google Drive backup sync, failure resilience, and live `.zip` backup generation |
| `src/context/PortalContext.jsx` | Modify | Expose `isDev: user?.role === 'dev'` |
| `src/App.jsx` | Modify | Add `DevLayout` at `/dev` and update `homeFor(user)` & route guards for `'dev'` |
| `src/components/layout/Navbar.jsx` | Modify | Show Dev nav item (`บันทึกการทำงานระบบ`) and user badge for `dev` users |
| `src/components/dev/DevLogsView.jsx` | Create | Dev page: Backup & Disaster Recovery card + Audit Log explorer (stats strip, filters, table, CSV export) |
| `src/components/dev/DevLogDetailModal.jsx` | Create | Modal displaying actor metadata, request info, structured diff of fields/members/files, and raw JSON |

---

### Task 1: Migration `004_audit_logs.sql`, `dev` Role in `users.js` & `seed.js`

**Files:**
- Create: `server/migrations/004_audit_logs.sql`
- Modify: `server/src/users.js:15-27`
- Modify: `server/scripts/seed.js:44-86`
- Modify: `server/test/helpers.js:17-22`
- Test: `server/test/users.test.js`, `server/test/seed.test.js`

**Interfaces:**
- Produces:
  - `audit_logs` SQLite table (migration version 4)
  - `getUserAuth(db, id)` returning `user.role: 'coordinator' | 'admin' | 'dev'`
  - `parseAccounts(md)` returning `{ coordinators, admins, devs }`
  - `seed(db, { coordinators, admins, devs = [] }, cost)` returning `{ coordinators: number, admins: number, devs: number }`
  - `makeTestApp()` seeding `dev1` / `'pass-dev-1'` with `role = 2`

- [ ] **Step 1: Write failing tests in `server/test/users.test.js` and `server/test/seed.test.js`**

Add to `server/test/users.test.js`:
```js
  it('maps role 2 to dev', () => {
    db.prepare("INSERT INTO users (id, username, password_hash, name, university_id, role) VALUES (3, 'dev1', 'h', 'System Dev', NULL, 2)").run();
    expect(getUserById(db, 3)).toEqual({
      id: 3, username: 'dev1', name: 'System Dev', role: 'dev',
      universityId: null, university: null, universityCode: null
    });
  });
```

Add to `server/test/seed.test.js`:
```js
  it('parses optional ## Devs table and seeds role = 2 users', () => {
    const mdWithDevs = `${MD}\n## Devs\n\n| Username | Password | Name |\n|---|---|---|\n| dev1 | test-pass-e | นักพัฒนาระบบ |\n`;
    const parsed = parseAccounts(mdWithDevs);
    expect(parsed.devs).toEqual([{ username: 'dev1', password: 'test-pass-e', name: 'นักพัฒนาระบบ' }]);
    const db = openDb(':memory:');
    const counts = seed(db, parsed, 4);
    expect(counts.devs).toBe(1);
    const devRow = db.prepare("SELECT * FROM users WHERE username = 'dev1'").get();
    expect(devRow).toMatchObject({ role: 2, university_id: null, name: 'นักพัฒนาระบบ' });
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server; npx vitest run test/users.test.js test/seed.test.js`
Expected: FAIL (`role` is `'coordinator'` instead of `'dev'`; `parsed.devs` is `undefined`).

- [ ] **Step 3: Create `server/migrations/004_audit_logs.sql` and update `users.js`, `seed.js`, and `test/helpers.js`**

Create `server/migrations/004_audit_logs.sql` with the exact SQL from Section 3 of the spec.

In `server/src/users.js`:
```js
const ROLE_NAMES = { 0: 'coordinator', 1: 'admin', 2: 'dev' };
// inside getUserAuth:
role: ROLE_NAMES[row.role] || 'coordinator',
```

In `server/scripts/seed.js`:
- In `parseAccounts(md)`, add:
  ```js
  const devs = tableAfter(lines, '## Devs')
    .map(([username, password, name]) => ({ username, password, name: !name || name === PLACEHOLDER_NAME ? username : name }));
  return { coordinators, admins, devs };
  ```
- In `seed(db, { coordinators, admins, devs = [] }, cost = 12)`:
  Include `...devs.map(d => ({ ...d, role: 2 }))` in `hashed`, insert with `upsertUser.run(u.username, u.hash, u.name, null, u.role)` when `u.role !== 0`, and return `{ coordinators: coordinators.length, admins: admins.length, devs: devs.length }`.

In `server/test/helpers.js`, add after `admin1`:
```js
  addUser.run('dev1', bcrypt.hashSync('pass-dev-1', 4), 'System Dev', null, 2);
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server; npx vitest run test/users.test.js test/seed.test.js test/db.test.js`
Expected: PASS. (If `test/db.test.js` asserts `user_version`, update its expected version from `3` to `4`.)

- [ ] **Step 5: Commit**

```powershell
git add server/migrations/004_audit_logs.sql server/src/users.js server/scripts/seed.js server/test/helpers.js server/test/users.test.js server/test/seed.test.js server/test/db.test.js
git commit -m "feat(server): add audit_logs migration and dev user role"
```

---

### Task 2: Audit Diff Engine & Logger Service (`server/src/audit.js`)

**Files:**
- Create: `server/src/audit.js`
- Test: `server/test/audit.test.js`

**Interfaces:**
- Produces in `server/src/audit.js`:
  - `diffEntryData(beforeEntry, afterEntry) -> { hasChanges: boolean, fields: Array<{ field: string, before: string, after: string }>, membersAdded: Array<{ id: string, type: string, role: string, fullName: string, studentId: string }>, membersRemoved: Array<{ id: string, type: string, role: string, fullName: string, studentId: string }>, membersUpdated: Array<{ id: string, fullName: string, changes: Array<{ field: string, before: any, after: any }> }>, filesAdded: Array<{ fileId: number, name: string, size: number }>, filesRemoved: Array<{ fileId: number, name: string, size: number }>, videoChanged: { before: object | null, after: object | null } | null }`
  - `summarizeDraftDiff(key, diff, previousStatus) -> string`
  - `writeAuditLog(db, { request, user, action, entryKey, targetId, universityId, universityCode, status, errorCode, summary, details }) -> number`
  - `queryAuditLogs(db, filters) -> { logs: Array<AuditLogItem>, total: number, stats: { total: number, errors: number, submits: number, saves: number } }`
  - `getAuditLogById(db, id) -> AuditLogDetail | null`
  - `buildAuditLogsCsv(rows) -> string`

- [ ] **Step 1: Write failing unit tests in `server/test/audit.test.js` for `diffEntryData`, `writeAuditLog`, `queryAuditLogs`, and `buildAuditLogsCsv`**

```js
import { describe, it, expect, beforeEach } from 'vitest';
import { openDb } from '../src/db.js';
import { diffEntryData, summarizeDraftDiff, writeAuditLog, queryAuditLogs, getAuditLogById, buildAuditLogsCsv } from '../src/audit.js';
import { blankData } from '../src/entries.js';

describe('diffEntryData', () => {
  it('detects no changes on identical entries', () => {
    const a = blankData('theory.g0');
    const b = blankData('theory.g0');
    const diff = diffEntryData(a, b);
    expect(diff.hasChanges).toBe(false);
  });

  it('detects project field changes, member additions/updates/removals, file changes, and video changes', () => {
    const before = {
      ...blankData('clip'),
      projectName: 'เดิม',
      members: [
        { id: 'm1', type: 'student', title: 'นาย', fullName: 'ก', studentId: '111', role: 'ผู้แข่งขัน', isLeader: true, photo: null },
        { id: 'm2', type: 'student', title: 'นางสาว', fullName: 'ข', studentId: '222', role: 'ผู้แข่งขัน', isLeader: false, photo: null }
      ],
      files: [{ fileId: 10, name: 'old.pdf', size: 100 }]
    };
    const after = {
      ...blankData('clip'),
      projectName: 'ใหม่',
      links: { video: 'https://youtu.be/123' },
      members: [
        { id: 'm1', type: 'student', title: 'นาย', fullName: 'ก แก้ชื่อ', studentId: '111', role: 'ผู้แข่งขัน', isLeader: true, photo: { fileId: 55, name: 'p.webp' } },
        { id: 'm3', type: 'advisor', title: 'ดร.', fullName: 'ค', studentId: '', role: 'อาจารย์', isLeader: false, photo: null }
      ],
      files: [{ fileId: 11, name: 'new.pdf', size: 200 }],
      video: { driveFileId: 'drv1', name: 'v.mp4', size: 999, mime: 'video/mp4' }
    };
    const diff = diffEntryData(before, after);
    expect(diff.hasChanges).toBe(true);
    expect(diff.fields).toEqual([
      { field: 'projectName', before: 'เดิม', after: 'ใหม่' },
      { field: 'links.video', before: '', after: 'https://youtu.be/123' }
    ]);
    expect(diff.membersAdded).toMatchObject([{ id: 'm3', fullName: 'ค' }]);
    expect(diff.membersRemoved).toMatchObject([{ id: 'm2', fullName: 'ข' }]);
    expect(diff.membersUpdated).toHaveLength(1);
    expect(diff.membersUpdated[0].id).toBe('m1');
    expect(diff.membersUpdated[0].changes).toEqual([
      { field: 'fullName', before: 'ก', after: 'ก แก้ชื่อ' },
      { field: 'photoFileId', before: null, after: 55 }
    ]);
    expect(diff.filesAdded).toEqual([{ fileId: 11, name: 'new.pdf', size: 200 }]);
    expect(diff.filesRemoved).toEqual([{ fileId: 10, name: 'old.pdf', size: 100 }]);
    expect(diff.videoChanged).toEqual({
      before: null,
      after: { driveFileId: 'drv1', name: 'v.mp4', size: 999, mime: 'video/mp4' }
    });
  });
});

describe('writeAuditLog and queryAuditLogs', () => {
  let db;
  beforeEach(() => {
    db = openDb(':memory:');
    db.prepare("INSERT INTO universities (id, code, name) VALUES (1, 'kmutt', 'มจธ.')").run();
    db.prepare("INSERT INTO users (id, username, password_hash, name, university_id, role) VALUES (1, 'kmutt', 'h', 'ผู้ประสานงาน มจธ.', 1, 0)").run();
  });

  it('inserts and filters audit logs and exports formula-safe CSV', () => {
    const id1 = writeAuditLog(db, {
      user: { id: 1, username: 'kmutt', role: 'coordinator', universityId: 1, universityCode: 'kmutt' },
      action: 'submission.submit',
      entryKey: 'theory.g0',
      status: 'ok',
      ip: '10.0.0.1',
      userAgent: 'Mozilla/5.0',
      summary: 'ส่งผลงาน theory.g0 (รหัสอ้างอิง abc123def456)',
      details: { hash: 'abc123def456' }
    });
    writeAuditLog(db, {
      user: { id: null, username: '=cmd()', role: 'anonymous' },
      action: 'auth.login_failed',
      status: 'error',
      errorCode: 'bad_credentials',
      ip: '10.0.0.2',
      summary: 'เข้าสู่ระบบไม่สำเร็จ',
      details: { attemptedUsername: '=cmd()' }
    });

    const all = queryAuditLogs(db, {});
    expect(all.total).toBe(2);
    expect(all.stats).toEqual({ total: 2, errors: 1, submits: 1, saves: 0 });

    const onlyUni1 = queryAuditLogs(db, { universityId: '1' });
    expect(onlyUni1.total).toBe(1);
    expect(onlyUni1.logs[0].id).toBe(id1);

    const detail = getAuditLogById(db, id1);
    expect(detail.details).toEqual({ hash: 'abc123def456' });

    const csv = buildAuditLogsCsv(all.logs);
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    expect(csv).toContain("'=cmd()");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server; npx vitest run test/audit.test.js`
Expected: FAIL (`Cannot find module '../src/audit.js'`).

- [ ] **Step 3: Implement `server/src/audit.js`**

Implement `diffEntryData`, `summarizeDraftDiff`, `writeAuditLog`, `queryAuditLogs`, `getAuditLogById`, and `buildAuditLogsCsv` in `server/src/audit.js`:
- Compare top-level scalar fields: `projectName`, `summary`, `notes`, `links.video`.
- Compare `members` by `m.id`:
  - Member scalar fields to compare: `type`, `title`, `fullName`, `studentId`, `year`, `role`, `email`, `phone`, `dept`, `isLeader`, and `photoFileId` (`m.photo?.fileId ?? null`).
- Compare `files` by `f.fileId`.
- Compare `video` by `v?.driveFileId ?? null`.
- In `writeAuditLog(db, opts)`:
  - Extract actor from `opts.user || opts.request?.user`: `userId = actor?.id ?? null`, `username = String(actor?.username || 'anonymous').slice(0, 100)`, `userRole = String(actor?.role || 'anonymous')`, `universityId = opts.universityId ?? actor?.universityId ?? null`, `universityCode = opts.universityCode ?? actor?.universityCode ?? null`.
  - Extract `ip = opts.ip ?? opts.request?.ip ?? null` and `userAgent = String(opts.userAgent ?? opts.request?.headers?.['user-agent'] ?? '').slice(0, 300) || null`.
  - Insert into `audit_logs` and return `Number(res.lastInsertRowid)`.
- In `queryAuditLogs(db, filters = {})`:
  - Support filters: `universityId`, `action` (exact match or prefix like `'submission.'` when ending in `.`), `status` (`'ok' | 'error'`), `role` (`'coordinator' | 'admin' | 'dev'`), `entryKey`, `q` (case-insensitive substring match against `username`, `summary`, `entry_key`, `university_code`, `ip`, `error_code`), `from` (ISO date/time), `to` (ISO date/time), `limit` (default 100, max 500), `offset` (default 0).
  - Order by `created_at DESC, id DESC`.
- In `buildAuditLogsCsv(rows)`:
  - Headers: `['ID', 'วันเวลา (เวลาไทย)', 'ผู้ใช้งาน', 'บทบาท', 'มหาวิทยาลัย', 'การกระทำ', 'รายการแข่งขัน', 'สถานะ', 'รหัสข้อผิดพลาด', 'IP Address', 'รายละเอียดสรุป']`
  - Format `createdAt` in `Asia/Bangkok` (`sv-SE` locale) and escape every cell with `csvCell` from `./csv.js`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd server; npx vitest run test/audit.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/src/audit.js server/test/audit.test.js
git commit -m "feat(server): add audit log service and submission diff engine"
```

---

### Task 3: Instrument Auth, Submissions, Files, Video, and Admin Routes + Add `requireDev`

**Files:**
- Modify: `server/src/auth.js:39-103`
- Modify: `server/src/submissions.js:17-67`
- Modify: `server/src/files.js:137-228`
- Modify: `server/src/video.js:23-130`
- Modify: `server/src/admin.js:306-360`
- Test: `server/test/audit.test.js`

**Interfaces:**
- Consumes: `writeAuditLog`, `diffEntryData`, `summarizeDraftDiff` from `server/src/audit.js`; `getEntryRow`, `rowToEntry`, `blankData` from `server/src/entries.js`.
- Produces:
  - `app.requireDev` decorator on Fastify instance in `server/src/auth.js`
  - Automatic audit log creation across all write/auth/export routes

- [ ] **Step 1: Add integration tests in `server/test/audit.test.js` for coordinator and admin actions**

Append tests to `server/test/audit.test.js`:
```js
import { makeTestApp, loginAs } from './helpers.js';

describe('route audit logging', () => {
  it('logs login failure, login success, draft save with diff, no-op save suppression, submit failure, submit success, admin unlock, and logout', async () => {
    const { app, db } = await makeTestApp();

    // 1. Failed login
    const badLogin = await app.inject({ method: 'POST', url: '/api/login', payload: { username: 'kmutt', password: 'wrong' } });
    expect(badLogin.statusCode).toBe(401);

    // 2. Successful login
    const coordCookie = await loginAs(app, 'kmutt', 'pass-kmutt-1');

    // 3. First draft save (creates diff)
    const member = {
      id: 'm1', type: 'student', title: 'นาย', fullName: 'สมชาย ใจดี',
      studentId: '6500001', year: '2', email: 's@kmutt.ac.th', phone: '0811111111',
      role: 'ผู้แข่งขัน', isLeader: true
    };
    const save1 = await app.inject({
      method: 'PUT',
      url: '/api/submissions/singing',
      headers: { cookie: coordCookie },
      payload: { data: { projectName: 'เพลงลูกทุ่ง', members: [member] }, version: 1 }
    });
    expect(save1.statusCode).toBe(200);

    // 4. Identical no-op save (should NOT create a second submission.save_draft row)
    const save2 = await app.inject({
      method: 'PUT',
      url: '/api/submissions/singing',
      headers: { cookie: coordCookie },
      payload: { data: { projectName: 'เพลงลูกทุ่ง', members: [member] }, version: 2 }
    });
    expect(save2.statusCode).toBe(200);

    // 5. Version conflict save failure (should log submission.save_failed)
    const saveConflict = await app.inject({
      method: 'PUT',
      url: '/api/submissions/singing',
      headers: { cookie: coordCookie },
      payload: { data: { projectName: 'แก้ซ้ำ' }, version: 1 }
    });
    expect(saveConflict.statusCode).toBe(409);

    // 6. Incomplete submit failure (missing photo/advisor -> 422, should log submission.submit_failed)
    const subFail = await app.inject({
      method: 'POST',
      url: '/api/submissions/singing/submit',
      headers: { cookie: coordCookie }
    });
    expect(subFail.statusCode).toBe(422);

    // 7. Logout
    await app.inject({ method: 'POST', url: '/api/logout', headers: { cookie: coordCookie } });

    const { logs } = queryAuditLogs(db, {});
    const actions = logs.map(l => `${l.action}:${l.status}`).reverse();
    expect(actions).toEqual([
      'auth.login_failed:error',
      'auth.login:ok',
      'submission.save_draft:ok',
      'submission.save_failed:error',
      'submission.submit_failed:error',
      'auth.logout:ok'
    ]);

    const draftLog = logs.find(l => l.action === 'submission.save_draft');
    expect(draftLog.details.diff.fields).toEqual([{ field: 'projectName', before: '', after: 'เพลงลูกทุ่ง' }]);
    expect(draftLog.details.diff.membersAdded).toHaveLength(1);
    expect(draftLog.details.diff.membersAdded[0].fullName).toBe('สมชาย ใจดี');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server; npx vitest run test/audit.test.js`
Expected: FAIL (`actions` is `[]`).

- [ ] **Step 3: Instrument `auth.js`, `submissions.js`, `files.js`, `video.js`, and `admin.js`**

1. **`server/src/auth.js`:**
   - Add `requireDev`:
     ```js
     async function requireDev(request) {
       await requireUser(request);
       if (request.user.role !== 'dev') throw httpError(403, 'forbidden');
     }
     app.decorate('requireDev', requireDev);
     ```
   - In `POST /api/login`: log `auth.login_failed` on invalid username, bad password, or disabled user; log `auth.login` on success.
   - In `POST /api/logout`: log `auth.logout`.
2. **`server/src/submissions.js`:**
   - In `PUT /api/submissions/:key`: snapshot `beforeEntry` prior to `saveDraft`, compute `diff = diffEntryData(beforeEntry, entry)`, and if `prevStatus === 0 || diff.hasChanges`, write `submission.save_draft` with `{ versionBefore, versionAfter, diff, before, after }`. Catch errors, write `submission.save_failed`, and rethrow.
   - In `POST /api/submissions/:key/submit`: write `submission.submit` on success and `submission.submit_failed` on error.
3. **`server/src/files.js`:**
   - Allow `request.user.role === 'dev'` alongside `'admin'` on `GET /files/:id`.
   - Log `file.upload`, `file.upload_failed`, and `file.delete`.
4. **`server/src/video.js`:**
   - Log `video.session`, `video.confirm`, and `video.delete`.
5. **`server/src/admin.js`:**
   - Log `admin.unlock` and `admin.export`.

- [ ] **Step 4: Run test suite to verify all existing and new tests pass**

Run: `cd server; npm test`
Expected: PASS across all test files.

- [ ] **Step 5: Commit**

```powershell
git add server/src/auth.js server/src/submissions.js server/src/files.js server/src/video.js server/src/admin.js server/test/audit.test.js
git commit -m "feat(server): record audit logs across auth, submissions, files, video, and admin routes"
```

---

### Task 4: Multi-Layer Backups (Every 4 Hours + Google Drive Sync + Live Zip Builder)

**Files:**
- Modify: `server/src/drive.js:17-20,358-378,497-504`
- Modify: `server/scripts/backup.js:1-72`
- Modify: `deploy/kmutt/install-on-server.ps1:144-146`
- Test: `server/test/backup.test.js`

**Interfaces:**
- Produces in `server/src/drive.js`:
  - `export const BACKUP_FOLDER_NAME = '_สำรองฐานข้อมูล';`
  - `export const BACKUP_FOLDER_KEY = 'drive.backup_folder';`
  - `drive.ensureBackupFolder() -> Promise<string>`
  - `drive.uploadBackupFile({ name, mime, bytes }) -> Promise<{ id, name, size, mimeType }>`
- Produces in `server/scripts/backup.js`:
  - `runBackup({ dbPath, uploadDir, backupDir, keepDays = 14, now = new Date(), drive = null, db = null }) -> Promise<{ dest, copied, pruned, drive: { uploaded: boolean, driveFileId?: string, uploadsSynced?: number, error?: string } }>`
  - `getBackupStatus({ backupDir, uploadDir, db, drive }) -> { lastBackupAt: string | null, snapshotCount: number, totalDbBytes: number, uploadCount: number, recentSnapshots: Array<{ name: string, size: number, createdAt: string }>, driveConnected: boolean, driveFolderUrl: string | null }`
  - `createLiveDbSnapshot(dbPath, destPath) -> Promise<string>`

- [ ] **Step 1: Write failing tests in `server/test/backup.test.js` for Google Drive backup sync, failure resilience, and `getBackupStatus`**

Append to `server/test/backup.test.js`:
```js
describe('runBackup with Google Drive off-site sync and getBackupStatus', () => {
  it('uploads the DB snapshot and new uploads to Google Drive when drive is connected', async () => {
    const s = setup();
    const uploadedFiles = [];
    const fakeDrive = {
      isConnected: () => true,
      uploadBackupFile: async ({ name, mime, bytes }) => {
        uploadedFiles.push({ name, mime, size: bytes.length });
        return { id: `drv-${uploadedFiles.length}`, name, size: bytes.length, mimeType: mime };
      }
    };
    const db = openDb(s.dbPath);
    try {
      const res = await runBackup({ ...s, now: new Date('2026-11-04T19:00:00Z'), drive: fakeDrive, db });
      expect(res.drive.uploaded).toBe(true);
      expect(res.drive.driveFileId).toBe('drv-1');
      expect(res.drive.uploadsSynced).toBe(1);
      expect(uploadedFiles.map(f => f.name)).toEqual([
        'portal-2026-11-04T19-00-00.db',
        'upload-aaa'
      ]);
    } finally {
      db.close();
    }
  });

  it('still succeeds locally when Google Drive upload throws an error', async () => {
    const s = setup();
    const brokenDrive = {
      isConnected: () => true,
      uploadBackupFile: async () => { throw new Error('Google Drive 503'); }
    };
    const res = await runBackup({ ...s, now: new Date('2026-11-04T19:00:00Z'), drive: brokenDrive });
    expect(fs.existsSync(res.dest)).toBe(true);
    expect(res.drive.uploaded).toBe(false);
    expect(res.drive.error).toMatch(/Google Drive 503/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server; npx vitest run test/backup.test.js`
Expected: FAIL (`res.drive` is `undefined`).

- [ ] **Step 3: Implement Drive backup methods in `server/src/drive.js`, update `server/scripts/backup.js`, and update `deploy/kmutt/install-on-server.ps1`**

1. In `server/src/drive.js`:
   - Export `BACKUP_FOLDER_NAME = '_สำรองฐานข้อมูล'` and `BACKUP_FOLDER_KEY = 'drive.backup_folder'`.
   - Protect `BACKUP_FOLDER_KEY` in `video.js` or `drive.js` alongside `drive.root_folder`.
   - Inside `createDrive`, add:
     ```js
     async function ensureBackupFolder() {
       const root = await ensureRootFolder();
       return ensureFolder(BACKUP_FOLDER_KEY, BACKUP_FOLDER_NAME, root, 'root');
     }
     async function withBackupFolder(fn) {
       for (let attempt = 0; ; attempt++) {
         try {
           return await fn(await ensureBackupFolder());
         } catch (err) {
           if (!err.parentMissing || attempt >= 2) throw err;
           if (err.parentKind === 'root') clearStaleFolder(null, null, 'root');
           deleteSetting(db, BACKUP_FOLDER_KEY);
         }
       }
     }
     const uploadBackupFile = (opts) => withBackupFolder(parent => uploadFile({ ...opts, parent }));
     ```
   - Export `ensureBackupFolder` and `uploadBackupFile` from `createDrive`.

2. In `server/scripts/backup.js`:
   - Extract `export async function createLiveDbSnapshot(dbPath, dest)`:
     ```js
     export async function createLiveDbSnapshot(dbPath, dest) {
       if (fs.existsSync(dest)) fs.rmSync(dest);
       const src = new sqlite.DatabaseSync(dbPath);
       try {
         if (typeof sqlite.backup === 'function') await sqlite.backup(src, dest);
         else src.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
       } finally {
         src.close();
       }
       return dest;
     }
     ```
   - In `runBackup({ dbPath, uploadDir, backupDir, keepDays = 14, now = new Date(), drive = null, db = null })`:
     - Run local DB snapshot + incremental uploads copy + pruning as before.
     - Initialize `let driveResult = { uploaded: false };`.
     - If `drive && typeof drive.isConnected === 'function' && drive.isConnected()`:
       - Inside `try / catch (err)`:
         - Read `fs.readFileSync(dest)` and call `const upDb = await drive.uploadBackupFile({ name: path.basename(dest), mime: 'application/vnd.sqlite3', bytes: fs.readFileSync(dest) })`.
         - Read setting `drive.backup_uploads` from `db` (if `db` is provided, else open a temporary `DatabaseSync(dbPath)`), upload any file in `uploadDir` (excluding `tmp`) not yet in the map as `upload-<sha256>`, and save the updated map back to `settings`.
         - Set `driveResult = { uploaded: true, driveFileId: upDb.id, uploadsSynced }`.
       - On catch: set `driveResult = { uploaded: false, error: err.message || 'drive_backup_failed' }`.
     - Return `{ dest, copied, pruned, drive: driveResult }`.
   - Export `getBackupStatus({ backupDir, uploadDir, db, drive })` returning snapshot list, total sizes, and `driveFolderUrl` (using `getSetting(db, 'drive.backup_folder')` or `drive.root_folder`).
   - When `backup.js` runs as main CLI (`npm run backup`), open `db = openDb(opts.dbPath)` and `drive = createDrive({ db, config })` so CLI / Task Scheduler runs automatically sync to Google Drive too!

3. In `deploy/kmutt/install-on-server.ps1`:
   - Change the `TTA-Portal-Backup` trigger from once daily to every 4 hours:
     ```powershell
     Register-ScheduledTask -TaskName $backupTask -Force -Principal $principal `
       -Action (New-ScheduledTaskAction -Execute "$InstallDir\server\run-backup.cmd" -WorkingDirectory "$InstallDir\server") `
       -Trigger (New-ScheduledTaskTrigger -Once -At (Get-Date).Date.AddHours(3) -RepetitionInterval (New-TimeSpan -Hours 4)) | Out-Null
     ```

- [ ] **Step 4: Run backup tests to verify they pass**

Run: `cd server; npx vitest run test/backup.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/src/drive.js server/scripts/backup.js deploy/kmutt/install-on-server.ps1 server/test/backup.test.js
git commit -m "feat(backup): sync backups to Google Drive and run every 4 hours"
```

---

### Task 5: Dev Audit & Backup API Plugin (`server/src/dev.js`)

**Files:**
- Create: `server/src/dev.js`
- Modify: `server/src/app.js:14-98`
- Test: `server/test/audit.test.js`

**Interfaces:**
- Consumes: `app.requireDev`, `queryAuditLogs`, `getAuditLogById`, `buildAuditLogsCsv`, `writeAuditLog`, `runBackup`, `getBackupStatus`, `createLiveDbSnapshot`, `ZipArchive`
- Produces HTTP endpoints:
  - `GET /api/dev/logs` -> `{ logs, total, stats, universities }`
  - `GET /api/dev/logs/:id` -> `{ log }` (or `404 not_found`)
  - `GET /api/dev/logs.csv` -> `text/csv; charset=utf-8` attachment `tta-audit-logs-YYYYMMDD.csv`
  - `GET /api/dev/backups` -> `{ lastBackupAt, snapshotCount, totalDbBytes, uploadCount, recentSnapshots, driveConnected, driveFolderUrl }`
  - `POST /api/dev/backups/run` -> `{ backup: { snapshotName, size, copied, prunedCount, drive } }`
  - `GET /api/dev/backup.zip` -> `application/zip` stream containing `portal.db`, `uploads/<sha256>`, and `manifest.json`

- [ ] **Step 1: Write failing API tests in `server/test/audit.test.js` for `/api/dev/logs*` and `/api/dev/backup*`**

Append to `server/test/audit.test.js`:
```js
describe('dev audit and backup API (/api/dev/*)', () => {
  it('blocks anonymous (401), coordinator (403), and admin (403) from /api/dev/*, and allows dev (200)', async () => {
    const { app } = await makeTestApp();
    const coordCookie = await loginAs(app, 'kmutt', 'pass-kmutt-1');
    const adminCookie = await loginAs(app, 'admin1', 'pass-admin-1');
    const devCookie = await loginAs(app, 'dev1', 'pass-dev-1');

    for (const [method, url] of [
      ['GET', '/api/dev/logs'],
      ['GET', '/api/dev/logs/1'],
      ['GET', '/api/dev/logs.csv'],
      ['GET', '/api/dev/backups'],
      ['POST', '/api/dev/backups/run'],
      ['GET', '/api/dev/backup.zip']
    ]) {
      const anon = await app.inject({ method, url });
      expect(anon.statusCode, `anon ${url}`).toBe(401);

      const coord = await app.inject({ method, url, headers: { cookie: coordCookie } });
      expect(coord.statusCode, `coord ${url}`).toBe(403);

      const adm = await app.inject({ method, url, headers: { cookie: adminCookie } });
      expect(adm.statusCode, `admin ${url}`).toBe(403);
    }

    // Verify dev cannot access admin or coordinator routes
    const devToAdmin = await app.inject({ method: 'GET', url: '/api/admin/overview', headers: { cookie: devCookie } });
    expect(devToAdmin.statusCode).toBe(403);
    const devToCoord = await app.inject({ method: 'GET', url: '/api/submissions', headers: { cookie: devCookie } });
    expect(devToCoord.statusCode).toBe(403);

    const listRes = await app.inject({ method: 'GET', url: '/api/dev/logs', headers: { cookie: devCookie } });
    expect(listRes.statusCode).toBe(200);
    const body = listRes.json();
    expect(body.universities).toHaveLength(2);
    expect(body.logs.length).toBeGreaterThanOrEqual(3);

    const firstId = body.logs[0].id;
    const detailRes = await app.inject({ method: 'GET', url: `/api/dev/logs/${firstId}`, headers: { cookie: devCookie } });
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.json().log.id).toBe(firstId);

    const csvRes = await app.inject({ method: 'GET', url: '/api/dev/logs.csv', headers: { cookie: devCookie } });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/);

    const bkStatus = await app.inject({ method: 'GET', url: '/api/dev/backups', headers: { cookie: devCookie } });
    expect(bkStatus.statusCode).toBe(200);
    expect(bkStatus.json()).toHaveProperty('snapshotCount');

    const bkRun = await app.inject({ method: 'POST', url: '/api/dev/backups/run', headers: { cookie: devCookie } });
    expect(bkRun.statusCode).toBe(200);
    expect(bkRun.json().backup.snapshotName).toMatch(/^portal-.*\.db$/);

    const bkZip = await app.inject({ method: 'GET', url: '/api/dev/backup.zip', headers: { cookie: devCookie } });
    expect(bkZip.statusCode).toBe(200);
    expect(bkZip.headers['content-type']).toBe('application/zip');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server; npx vitest run test/audit.test.js`
Expected: FAIL (`404` on `/api/dev/logs`).

- [ ] **Step 3: Create `server/src/dev.js` and register in `server/src/app.js`**

In `server/src/dev.js`:
- Implement `GET /api/dev/logs`, `GET /api/dev/logs/:id`, `GET /api/dev/logs.csv`.
- Implement `GET /api/dev/backups` using `getBackupStatus`.
- Implement `POST /api/dev/backups/run`:
  - If `config.dbPath === ':memory:'` or file doesn't exist on disk yet, use `sqlite.backup(db, dest)` directly on the active `db` handle so in-memory test DBs also snapshot cleanly!
  - Log `dev.backup_run` via `writeAuditLog`.
- Implement `GET /api/dev/backup.zip`:
  - Snapshot active `db` into a temp file `path.join(os.tmpdir(), 'tta-live-bk-<random>.db')` via `sqlite.backup(db, tmpDbPath)` or `db.exec("VACUUM INTO ...")`.
  - Stream a `ZipArchive` containing `portal.db`, all files in `config.uploadDir` under `uploads/<sha256>`, and `manifest.json` (`{ createdAt, exportedBy: request.user.username }`).
  - Clean up `tmpDbPath` when archive finalizes/closes.
  - Log `dev.backup_download` via `writeAuditLog`.
- Register `app.register(devPlugin, { db, config, drive });` in `server/src/app.js`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd server; npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add server/src/dev.js server/src/app.js server/test/audit.test.js
git commit -m "feat(server): add /api/dev/logs and /api/dev/backups endpoints"
```

---

### Task 6: Frontend Dev Role Routing, Backup Dashboard & Detailed Audit Log Explorer (`/dev`)

**Files:**
- Modify: `src/context/PortalContext.jsx:479-485`
- Modify: `src/App.jsx:14-154`
- Modify: `src/components/layout/Navbar.jsx:54-69`
- Create: `src/components/dev/DevLogsView.jsx`
- Create: `src/components/dev/DevLogDetailModal.jsx`

**Interfaces:**
- Consumes: `GET /api/dev/logs`, `GET /api/dev/logs/:id`, `GET /api/dev/logs.csv`, `GET /api/dev/backups`, `POST /api/dev/backups/run`, `GET /api/dev/backup.zip`, `src/components/admin/admin.css`
- Produces:
  - `isDev` in `usePortal()`
  - `/dev` route guarded by `DevLayout` (redirects `admin` to `/admin`, `coordinator` to `/dashboard`, unauthenticated to `/login`)
  - Redirects `dev` users away from `/admin` and coordinator routes to `/dev`
  - `DevLogsView` & `DevLogDetailModal` components

- [ ] **Step 1: Update `PortalContext.jsx`, `App.jsx`, and `Navbar.jsx` for the `dev` role**

1. In `src/context/PortalContext.jsx`:
   Add `isDev: user?.role === 'dev'` to the `PortalContext.Provider` value.
2. In `src/App.jsx`:
   - Lazy-load `DevLogsView`:
     ```js
     const DevLogsView = lazy(() => import('./components/dev/DevLogsView').then(m => ({ default: m.DevLogsView })));
     ```
   - Update `homeFor(user)`:
     ```js
     const homeFor = (user) => (user?.role === 'dev' ? '/dev' : user?.role === 'admin' ? '/admin' : '/dashboard');
     ```
   - In `ProtectedLayout`: if `user.role === 'admin'` navigate to `/admin`; if `user.role === 'dev'` navigate to `/dev`.
   - In `AdminLayout`: if `user.role !== 'admin'` navigate to `homeFor(user)`.
   - Add `DevLayout` guarding `/dev` so only `user.role === 'dev'` can render `<DevLogsView />`.
   - Update `PublicLoginRoute` to send `dev` users to `/dev`.
   - Add `<Route path="/dev" element={<DevLayout />} />` in `App()`.
3. In `src/components/layout/Navbar.jsx`:
   - Import `TerminalWindow` from `@phosphor-icons/react`.
   - Add `const isDev = user.role === 'dev';` and `const isStaff = isAdmin || isDev;`.
   - Set `homePath = isDev ? '/dev' : isAdmin ? '/admin' : '/dashboard'`.
   - When `isDev`, set `navItems = [{ id: 'dev', path: '/dev', label: 'บันทึกการทำงานระบบ (Dev)', icon: TerminalWindow, isActive: location.pathname === '/dev' }]`.
   - Hide `<SaveIndicator />` and `<MobileTabBar />` when `isStaff` (`!isStaff`).

- [ ] **Step 2: Create `src/components/dev/DevLogDetailModal.jsx` and `src/components/dev/DevLogsView.jsx`**

1. **`src/components/dev/DevLogDetailModal.jsx`:**
   - Displays full evidence for a selected log entry (`log`):
     - **Actor & Session Card:** Timestamp (Thai locale with seconds + UTC ISO), Username, Role badge (`coordinator` / `admin` / `dev`), University name & code, IP Address, User-Agent.
     - **Action & Outcome Card:** Action code + Thai label, Target Entry Key (`track.th` + subject group), Target ID / Confirmation Hash, Status (`ok` / `error` with `errorCode`).
     - **Structured Diff Section (when `log.details?.diff` is present):**
       - Changed project fields table (`Field`, `Before`, `After`).
       - Team member changes: Added (`+`), Removed (`-`), and Edited (`~` with each changed field `before → after`).
       - File changes (added/removed work files) and clip video changes.
     - **Before / After / Raw JSON Snapshot:** Collapsible `<pre>` block with a `"คัดลอกหลักฐาน (JSON)"` button.

2. **`src/components/dev/DevLogsView.jsx`:**
   - Reuses `../admin/admin.css` (`<div className="adm" data-theme="admin">`).
   - **Backup & Disaster Recovery Section (`.adm-drive` card at top or footer):**
     - Shows latest snapshot time, snapshot count (kept 14 days, runs every 4 hours), uploaded blob count, and Google Drive off-site sync status (`เชื่อมต่อแล้ว` + link to Drive folder, or `สำรองเฉพาะในเครื่อง`).
     - Button `"สำรองข้อมูลทันที (Local + Google Drive)"` (`POST /api/dev/backups/run`).
     - Download link `"ดาวน์โหลด Full Backup (.zip)"` (`href="/api/dev/backup.zip"`).
   - **Pulse strip (`.adm-pulse`):**
     1. บันทึกทั้งหมด (`stats.total`)
     2. การส่งผลงานยืนยันแล้ว (`stats.submits`)
     3. การแก้ไขฉบับร่าง (`stats.saves`)
     4. รายการที่เกิดข้อผิดพลาด (`stats.errors`)
   - **Filter bar (`.adm-filters`) + Export CSV button (`/api/dev/logs.csv?...`):**
     - Search box (`q`), University (`universityId`), Action category (`action`), Entry/Track (`entryKey`), Status (`status`), Role (`role`).
   - **Logs Table (`.adm-table`):**
     - Columns: `วัน-เวลา`, `ผู้ใช้งาน / มหาวิทยาลัย`, `การกระทำ`, `รายการแข่งขัน`, `สรุปสิ่งที่เปลี่ยนแปลง`, `IP`, `สถานะ`, `ดูหลักฐาน`
     - Opens `DevLogDetailModal` on click.

- [ ] **Step 3: Run frontend and backend tests and verify production build**

Run: `npm test; cd server; npm test; cd ..; npm run build`
Expected: All frontend tests PASS, all server tests PASS, and `vite build` succeeds with zero errors. Clean `dist/` if modified (`git checkout -- dist; git clean -fq dist`).

- [ ] **Step 4: Commit**

```powershell
git add src/context/PortalContext.jsx src/App.jsx src/components/layout/Navbar.jsx src/components/dev/DevLogsView.jsx src/components/dev/DevLogDetailModal.jsx
git commit -m "feat(dev): add /dev audit log viewer, backup manager, and dev role routing"
```
