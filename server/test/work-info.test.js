import { describe, it, expect, afterEach } from 'vitest';
import { makeTestApp, loginAs } from './helpers.js';
import { COMPETITIONS, getTrack } from '../../src/data/tracks.js';
import { getRequirements, submissionSummary } from '../../src/utils/requirements.js';
import { canEditWorkAfterSubmit } from '../../src/utils/workInfo.js';
import { listEntries, sanitizeData, saveDraft } from '../src/entries.js';
import { collectMemberRows, filterMemberRows, buildMembersZipPlan } from '../src/admin.js';

let ctx;
afterEach(async () => { await ctx?.app.close(); ctx = null; });

const photo = (db, key) => Number(db.prepare(`INSERT INTO files (university_id, entry_key, kind, sha256, size, mime, original_name, uploaded_by, created_at)
  VALUES (1, ?, 0, 'x', 1, 'image/jpeg', 'p.jpg', 1, 1)`).run(key).lastInsertRowid);

async function start(env) {
  ctx = await makeTestApp(env);
  const { app, db } = ctx;
  const kmutt = await loginAs(app, 'kmutt', 'pass-kmutt-1');
  const admin = await loginAs(app, 'admin1', 'pass-admin-1');
  const call = (method, url, payload, cookie = kmutt) => app.inject({ method, url, payload, headers: { cookie } });
  const toggle = (open) => call('PUT', '/api/admin/work-info', { open }, admin);
  const clipTeam = () => [
    { id: 'a', type: 'advisor', fullName: 'อ.', photo: { fileId: photo(db, 'clip') } },
    ...['1', '2', '3'].map(i => ({ id: `s${i}`, type: 'student', fullName: `น${i}`, photo: { fileId: photo(db, 'clip') } }))
  ];
  const register = async () => {
    listEntries(db, 1);
    await call('PUT', '/api/submissions/clip', { data: { members: clipTeam() }, version: 1 });
    return call('POST', '/api/submissions/clip/submit');
  };
  return { db, kmutt, admin, call, toggle, register };
}

describe('work info switch', () => {
  it('is closed by default, only an admin can change it, and clients are told', async () => {
    const t = await start();
    expect((await t.call('GET', '/api/me')).json().workInfo.open).toBe(false);
    expect((await t.call('PUT', '/api/admin/work-info', { open: true })).statusCode).toBe(403);
    expect((await t.call('GET', '/api/me')).json().workInfo.open).toBe(false);
    expect((await t.toggle(true)).json().workInfo).toEqual({ open: true, deadline: '2027-01-13T18:00:00+07:00' });
    expect((await t.call('GET', '/api/me')).json().workInfo.open).toBe(true);
    expect((await t.toggle('yes')).statusCode).toBe(400);
  });

  it('closed: a clip team registers with people only; open: work info is required', async () => {
    const t = await start();
    await t.toggle(true);
    const refused = await t.register();
    expect(refused.statusCode).toBe(422);
    expect(refused.json().failed.map(f => f.key)).toEqual(['projectName', 'deliverables']);
    await t.toggle(false);
    expect((await t.call('POST', '/api/submissions/clip/submit')).statusCode).toBe(200);
  });

  it('open: a registered team changes work fields but not its members, status or code', async () => {
    const t = await start();
    const { entry } = (await t.register()).json();
    const data = { ...entry, members: [], projectName: 'คลิป', links: { video: 'https://youtu.be/x' } };
    expect((await t.call('PUT', '/api/submissions/clip', { data, version: entry.version })).statusCode).toBe(423);
    await t.toggle(true);
    const res = await t.call('PUT', '/api/submissions/clip', { data, version: entry.version });
    expect(res.statusCode).toBe(200);
    expect(res.json().entry).toMatchObject({ projectName: 'คลิป', status: 'submitted', hash: entry.hash, submittedAt: entry.submittedAt });
    expect(res.json().entry.members).toEqual(entry.members);
    expect((await t.call('PUT', '/api/submissions/clip', { data, version: entry.version })).statusCode).toBe(409);
  });

  it('keeps working after registration closes, then stops at its own deadline', async () => {
    const t = await start();
    const { entry } = (await t.register()).json();
    await t.toggle(true);
    ctx.config.deadline = '2020-01-01T00:00:00Z';
    const save = (version) => t.call('PUT', '/api/submissions/clip', { data: { projectName: 'x' }, version });
    expect((await save(entry.version)).statusCode).toBe(200);
    expect((await t.call('PUT', '/api/submissions/hardware', { data: {}, version: 1 })).statusCode).toBe(403);
    ctx.config.workDeadline = '2020-01-02T00:00:00Z';
    expect((await save(entry.version + 1)).statusCode).toBe(403);
  });

  it('never unlocks other tracks', () => {
    const info = { open: true, deadline: '2999-01-01T00:00:00Z' };
    expect(canEditWorkAfterSubmit(getTrack('clip'), 'submitted', info)).toBe(true);
    expect(canEditWorkAfterSubmit(getTrack('hardware'), 'submitted', info)).toBe(false);
    expect(canEditWorkAfterSubmit(getTrack('clip'), 'draft', info)).toBe(false);
  });

  it('summarises the clip team until it has a project name', () => {
    const members = [{ type: 'student' }];
    expect(submissionSummary(getTrack('clip'), { members })).toBe('ผู้แข่งขัน 1 คน');
    expect(submissionSummary(getTrack('clip'), { members, projectName: 'ก' })).toBe('“ก”');
  });
});

describe('อื่น ๆ advisors', () => {
  const others = getTrack('others');
  const person = (id, competition) => ({ id, type: 'student', fullName: id, competition, photo: { fileId: 5 } });

  it('offers 17 competitions, and the track limit matches', () => {
    expect(COMPETITIONS).toHaveLength(17);
    expect(new Set(COMPETITIONS.map(c => c.label)).size).toBe(17);
    expect(others.maxCompetitors).toBe(17);
    expect(others.roles[0].max).toBe(17);
  });

  it('stores a known competition only, and no photo', () => {
    const { members } = sanitizeData('others', { members: [person('a', 'practice.g0'), person('b', 'others'), person('c', 'nope')] });
    expect(members.map(m => m.competition)).toEqual(['practice.g0', '', '']);
    expect(members.every(m => m.photo === null)).toBe(true);
    expect(sanitizeData('others', { members: COMPETITIONS.map(c => person(c.key, c.key)) }).members).toHaveLength(17);
  });

  it('needs one competition each, no repeats, and never a photo', () => {
    const failed = (...m) => getRequirements(others, { members: m }).filter(r => !r.ok).map(r => r.key);
    expect(getRequirements(others, {}).map(r => r.key)).toEqual(['team', 'competition']);
    expect(failed(person('a', 'clip'), person('b', 'theory.g0'))).toEqual([]);
    expect(failed(person('a', ''))).toEqual(['competition']);
    expect(failed(person('a', 'clip'), person('b', 'clip'))).toEqual(['competition']);
  });

  it('names the competition on certificates and stays out of the missing-photo lists', async () => {
    await start();
    listEntries(ctx.db, 1);
    saveDraft(ctx.db, 1, 'others', { members: [person('a', 'theory.g0')] }, 1);
    const rows = collectMemberRows(ctx.db, ctx.config);
    expect(rows[0]).toMatchObject({ certCompetition: 'สอนทฤษฎี (กลุ่มสาขาวิชาไฟฟ้า)', subType: 'สอนทฤษฎี · ไฟฟ้า', needsPhoto: false });
    expect(filterMemberRows(rows, { missingPhoto: '1' })).toEqual([]);
    expect(filterMemberRows(rows, { group: 'consultant' })).toHaveLength(1);
    expect(buildMembersZipPlan(ctx.db, ctx.config).some(i => i.name.endsWith('_missing.txt'))).toBe(false);
  });
});
