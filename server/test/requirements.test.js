import { describe, it, expect } from 'vitest';
import { getRequirements } from '../../src/utils/requirements.js';
import { getTrack } from '../../src/data/tracks.js';

const clip = getTrack('clip');
const deliverables = (sub) => getRequirements(clip, sub, { workOpen: true }).find(r => r.key === 'deliverables');

describe('deliverables rule (clip)', () => {
  it('fails with no link or video', () => {
    expect(deliverables({}).ok).toBe(false);
    expect(deliverables({ files: [], links: { video: '' }, video: null }).ok).toBe(false);
  });

  it('passes with a Drive video only', () => {
    const sub = { files: [], links: { video: '' },
      video: { driveFileId: '1AbCdEfGhIjK', name: 'clip.mp4', size: 1000, mime: 'video/mp4' } };
    expect(deliverables(sub).ok).toBe(true);
  });

  it('does not pass with a video object that has no driveFileId', () => {
    expect(deliverables({ video: { name: 'clip.mp4' } }).ok).toBe(false);
  });

  it('passes with a YouTube link', () => {
    expect(deliverables({ links: { video: 'https://youtu.be/x' } }).ok).toBe(true);
    expect(deliverables({ links: { video: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' } }).ok).toBe(true);
  });

  it('rejects a non-URL placeholder in links.video such as "-" or "ไม่มี"', () => {
    expect(deliverables({ links: { video: '-' } }).ok).toBe(false);
    expect(deliverables({ links: { video: 'ไม่มี' } }).ok).toBe(false);
    expect(deliverables({ links: { video: 'not a url' } }).ok).toBe(false);
    expect(deliverables({ links: { video: 'javascript:alert(1)' } }).ok).toBe(false);
  });

  it('no longer counts an uploaded work file: the file section was removed', () => {
    expect(deliverables({ files: [{ status: 'done' }] }).ok).toBe(false);
    expect(deliverables({}).label).not.toContain('ไฟล์');
  });

  it('points its error at the links section, which stays on the page', () => {
    expect(deliverables({}).section).toBe('links');
  });

  it('mentions the video in the label', () => {
    expect(deliverables({}).label).toContain('วิดีโอ');
  });
});

describe('per-track role validation', () => {
  const adv = { id: 'a1', type: 'advisor', fullName: 'อ.', dept: 'D', photo: { dataUrl: '/x' } };
  const stu = (id, role, extra = {}) => ({ id, type: 'student', fullName: id, dept: 'D', role, photo: { dataUrl: '/x' }, ...extra });
  const team = (trackId, members) => getRequirements(getTrack(trackId), { members }).find(r => r.key === 'team');

  it('theory requires both ผู้สอนหลัก and ผู้ช่วยสอน without requiring isLeader', () => {
    expect(team('theory.g0', [adv, stu('s1', 'ผู้สอนหลัก')]).ok).toBe(false);
    expect(team('theory.g0', [adv, stu('s1', 'ผู้สอนหลัก'), stu('s2', 'ผู้ช่วยสอน')]).ok).toBe(true);
  });

  it('dance allows up to 16 (10 performers + 4 backstage + 1 light + 1 sound) and rejects over-cap or unknown roles', () => {
    const many = (n, id, role) => Array.from({ length: n }, (_, i) => stu(`${id}${i}`, role));
    const full = [
      adv,
      ...many(10, 'd', 'นักแสดง'),
      ...many(4, 'b', 'Backstage'),
      stu('f1', 'ผู้ควบคุมไฟ'),
      stu('s1', 'ผู้ควบคุมเสียง')
    ];
    expect(team('dance', full).ok).toBe(true);
    expect(team('dance', [adv, ...many(11, 'd', 'นักแสดง')]).ok).toBe(false);
    expect(team('dance', [adv, ...many(5, 'b', 'Backstage')]).ok).toBe(false);
    expect(team('dance', [adv, ...many(2, 'f', 'ผู้ควบคุมไฟ')]).ok).toBe(false);
    expect(team('dance', [adv, ...many(2, 's', 'ผู้ควบคุมเสียง')]).ok).toBe(false);
    expect(team('dance', [adv, stu('x', 'ตัวปลอม')]).ok).toBe(false);
  });

  it('hardware requires 3 students and clip requires 3-5 students', () => {
    expect(team('hardware', [adv, stu('s1', 'ผู้แข่งขัน'), stu('s2', 'ผู้แข่งขัน')]).ok).toBe(false);
    expect(team('hardware', [adv, stu('s1', 'ผู้แข่งขัน'), stu('s2', 'ผู้แข่งขัน'), stu('s3', 'ผู้แข่งขัน')]).ok).toBe(true);
    expect(team('clip', [adv, stu('s1', 'ผู้แข่งขัน'), stu('s2', 'ผู้แข่งขัน')]).ok).toBe(false);
    expect(team('clip', [adv, ...Array.from({ length: 5 }, (_, i) => stu(`c${i}`, 'ผู้แข่งขัน'))]).ok).toBe(true);
    expect(team('software', [adv, ...Array.from({ length: 3 }, (_, i) => stu(`w${i}`, 'ผู้แข่งขัน'))]).ok).toBe(true);
    expect(team('robot', [adv, ...Array.from({ length: 3 }, (_, i) => stu(`r${i}`, 'ผู้แข่งขัน'))]).ok).toBe(true);
  });

  it('participants requires 1-10 members with photos and no advisors or dept', () => {
    const pTrack = getTrack('participants');
    const emptyReqs = getRequirements(pTrack, { members: [] });
    expect(emptyReqs.map(r => r.key)).toEqual(['team', 'photos']);
    expect(emptyReqs.every(r => !r.ok)).toBe(true);

    const valid = {
      members: [{ id: 'p1', type: 'student', fullName: 'สมชาย', role: 'คณบดี', photo: { dataUrl: '/x' } }]
    };
    expect(getRequirements(pTrack, valid).every(r => r.ok)).toBe(true);
  });
});
