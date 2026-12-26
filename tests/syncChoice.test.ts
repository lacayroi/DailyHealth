import { describe, expect, it } from 'vitest';
import { fingerprint, resumeDecision } from '../src/lib/syncChoice';
import { demoData } from '../src/lib/model';

describe('resuming a remembered sync', () => {
  const mine = { a: 1, b: { c: [1, 2], d: undefined } }, other = { a: 2 };
  it('ignores key order and undefined but notices any content change', () => {
    expect(fingerprint(mine)).toBe(fingerprint({ b: { c: [1, 2] }, a: 1 }));
    expect(fingerprint(mine)).not.toBe(fingerprint({ a: 1, b: { c: [2, 1] } }));
    const data = demoData(), copy = structuredClone(data); copy.checkIns[0].mood = 3;
    expect(fingerprint(copy)).not.toBe(fingerprint(data));
  });
  it('resumes only from the revision this device last held', () => {
    expect(resumeDecision({ revision: 4, saved: 'x' }, 4, null, 'y')).toBe('resume');
    expect(resumeDecision({ revision: 4, saved: 'x' }, 5, other, fingerprint(mine))).toBe('changed');
  });
  it('recognizes its own save when the reply was lost', () => {
    expect(resumeDecision({ revision: 4, saved: 'x', pending: fingerprint(mine) }, 5, mine, 'newer local edit')).toBe('ours');
    expect(resumeDecision({ revision: 4, saved: 'x', pending: fingerprint(mine) }, 5, other, 'newer local edit')).toBe('changed');
  });
  it('does not re-create a cloud copy that was deleted elsewhere', () => {
    expect(resumeDecision({ revision: 4, saved: 'x' }, 0, null, 'x')).toBe('changed');
  });
});
