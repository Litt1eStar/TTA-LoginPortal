import { describe, it, expect, afterEach } from 'vitest';
import { makeTestApp, loginAs } from './helpers.js';
import { buildMembersZipPlan, buildZipPlan, collectMemberRows } from '../src/admin.js';

let ctx;
afterEach(async () => { await ctx?.app.close(); ctx = null; });

const start = async (overrides) => {
  ctx = await makeTestApp(overrides);
  const cookie = await loginAs(ctx.app, 'kmutt', 'pass-kmutt-1');
  return (method, url, payload) => ctx.app.inject({ method, url: `/api/submissions${url}`, headers: { cookie }, payload });
};
const draft = { members: [{ id: 's1', type: 'student', fullName: 'สมชาย ใจดี' }] };
const actions = () => ctx.db.prepare("SELECT action, username FROM audit_logs WHERE action LIKE 'submission.%decline%' ORDER BY id").all().map(r => ({ ...r }));

describe('/api/submissions/:key/decline', () => {
  it('declines one group only, for this university only, with a time and no code', async () => {
    const req = await start();
    const res = await req('POST', '/theory.g0/decline');
    expect(res.statusCode).toBe(200);
    expect(res.json().entry).toMatchObject({ status: 'declined', submittedAt: null, hash: null, version: 2 });
    expect(Date.parse(res.json().entry.declinedAt)).toBeGreaterThan(Date.now() - 60000);
    const mine = (await req('GET', '')).json().submissions;
    expect(mine['theory.g0'].status).toBe('declined');
    expect(mine['theory.g1'].status).toBe('not_started');
    const other = await loginAs(ctx.app, 'rmutt', 'pass-rmutt-1');
    const theirs = await ctx.app.inject({ method: 'GET', url: '/api/submissions', headers: { cookie: other } });
    expect(theirs.json().submissions['theory.g0'].status).toBe('not_started');
  });

  it('the university cannot undo it; an admin unlock brings back a blank entry, or the draft with its people', async () => {
    const req = await start();
    const admin = await loginAs(ctx.app, 'admin1', 'pass-admin-1');
    const unlock = async (key) => (await ctx.app.inject({
      method: 'POST', url: `/api/admin/submissions/1/${key}/unlock`, headers: { cookie: admin }, payload: {}
    })).json().entry;
    await req('POST', '/robot/decline');
    expect((await req('DELETE', '/robot/decline')).statusCode).toBe(404);
    expect(await unlock('robot')).toMatchObject({ status: 'not_started', declinedAt: null, draftAt: null });
    await req('PUT', '/hardware', { data: draft, version: 1 });
    await req('POST', '/hardware/decline');
    const back = await unlock('hardware');
    expect(back).toMatchObject({ status: 'draft', declinedAt: null });
    expect(back.members[0].fullName).toBe('สมชาย ใจดี');
    expect((await req('PUT', '/hardware', { data: draft, version: back.version })).statusCode).toBe(200);
    expect(actions()).toEqual([
      { action: 'submission.decline', username: 'kmutt' },
      { action: 'submission.decline', username: 'kmutt' }
    ]);
  });

  it('423 declined on save, submit, upload and a second decline', async () => {
    const req = await start();
    const { version } = (await req('POST', '/hardware/decline')).json().entry;
    for (const res of [
      await req('PUT', '/hardware', { data: draft, version }),
      await req('POST', '/hardware/submit'),
      await req('POST', '/hardware/files?kind=photo'),
      await req('POST', '/hardware/decline')
    ]) {
      expect(res.statusCode).toBe(423);
      expect(res.json().error).toBe('declined');
    }
  });

  it('cannot decline a registered entry', async () => {
    const req = await start();
    await req('GET', '');
    ctx.db.prepare("UPDATE submissions SET status = 2 WHERE university_id = 1 AND entry_key = 'robot'").run();
    const res = await req('POST', '/robot/decline');
    expect(res.statusCode).toBe(423);
    expect(res.json().error).toBe('locked');
  });

  it('refuses ผู้เข้าร่วม, อื่น ๆ and unknown keys', async () => {
    const req = await start();
    for (const key of ['participants', 'others', 'theory', 'nope']) {
      expect((await req('POST', `/${key}/decline`)).statusCode).toBe(400);
    }
  });

  it('is closed after the deadline', async () => {
    const req = await start({ DEADLINE: '2000-01-01T00:00:00Z' });
    const res = await req('POST', '/robot/decline');
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('deadline_passed');
  });

  it('shows in the admin overview, and its people stay out of the lists and exports', async () => {
    const req = await start();
    await req('PUT', '/hardware', { data: draft, version: 1 });
    expect(collectMemberRows(ctx.db, ctx.config)).toHaveLength(1);
    await req('POST', '/hardware/decline');
    expect(collectMemberRows(ctx.db, ctx.config)).toEqual([]);
    expect(buildMembersZipPlan(ctx.db, ctx.config)).toEqual([]);
    expect(buildZipPlan(ctx.db, ctx.config, 'hardware')).toEqual([]);
    const cookie = await loginAs(ctx.app, 'admin1', 'pass-admin-1');
    const o = (await ctx.app.inject({ method: 'GET', url: '/api/admin/overview', headers: { cookie } })).json();
    expect(o.entries[1].hardware.status).toBe('declined');
    expect(o.members).toEqual([]);
  });
});
