import { describe, it, expect } from 'vitest';
import { getTrackStatus, isResolved } from './entries';
import { historyRows } from './history';
import { entryData } from './autosave';
import { TRACKS, canDecline } from '../data/tracks';

const theory = TRACKS.find(t => t.id === 'theory');
const theoryWith = (...statuses) => Object.fromEntries(statuses.map((status, i) => [`theory.g${i}`, { status }]));

describe('declined entries', () => {
  it('combine into the status of the whole track', () => {
    const d = 'declined';
    const s = 'submitted';
    expect(getTrackStatus(theory, theoryWith(d, d, d, d, d))).toBe('declined');
    expect(getTrackStatus(theory, theoryWith(s, d, d, d, d))).toBe('submitted');
    expect(getTrackStatus(theory, theoryWith(s, d, d, d))).toBe('draft');
  });

  it('count as resolved', () => {
    expect(['submitted', 'declined', 'draft', 'not_started'].map(isResolved)).toEqual([true, true, false, false]);
  });

  it('have their own label, time and action in the history', () => {
    const row = historyRows({ robot: { status: 'declined', declinedAt: '2026-12-24T10:00:00+07:00' } }).find(r => r.key === 'robot');
    expect(row).toMatchObject({ isSubmitted: false, isResolved: true, hash: null, action: 'ดูรายละเอียด' });
    expect(row.meta.label).toBe('ไม่เข้าร่วม');
    expect(row.timestamp).not.toBe('-');
  });

  it('never send declinedAt back as data', () => {
    expect(entryData({ notes: 'x', declinedAt: 'y', status: 'declined' })).toEqual({ notes: 'x' });
  });

  it('are offered for competitions only', () => {
    expect(TRACKS.filter(t => !canDecline(t)).map(t => t.id)).toEqual(['participants', 'others']);
  });
});
