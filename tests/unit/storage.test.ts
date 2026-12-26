import { entryToRow } from '../../src/storage/rowMapping';
import { describe, expect, it, beforeEach } from 'vitest';
import { LocalRepo, DuplicateEntryError } from '../../src/storage/repo';
import { deleteSpace } from '../../src/storage/idb';
import type { DiaryEntry } from '../../src/domain/types';
import { makeBackup, mergeImport, parseBackup, toCsv } from '../../src/domain/backup';

const base = (p: Partial<DiaryEntry>): DiaryEntry => ({
  id: 'id1', contentType: 'drama', catalogId: 'kd-x-2020', title: 'X', genres: [], moods: [], ratingHalfSteps: 15, watchedOn: [], note: 'secret',
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...p,
});

describe('guest diary (test space only)', () => {
  beforeEach(async () => {
    await deleteSpace('test');
  });
  it('saves and reads back; saving the same id twice does not duplicate', async () => {
    const repo = new LocalRepo('test');
    await repo.save(base({}));
    await repo.save(base({ ratingHalfSteps: 16 }));
    const all = await repo.list();
    expect(all).toHaveLength(1);
    expect(all[0].ratingHalfSteps).toBe(16);
  });
  it('blocks a second entry for the same catalog title and season', async () => {
    const repo = new LocalRepo('test');
    await repo.save(base({}));
    await expect(repo.save(base({ id: 'id2' }))).rejects.toBeInstanceOf(DuplicateEntryError);
    await repo.save(base({ id: 'id3', seasonId: 'kd-x-2-2022' })); // a season is separate
    expect(await repo.list()).toHaveLength(2);
  });
  it('never merges manual titles', async () => {
    const repo = new LocalRepo('test');
    await repo.save(base({ id: 'm1', catalogId: null, title: 'Home Video' }));
    await repo.save(base({ id: 'm2', catalogId: null, title: 'Home Video' }));
    expect(await repo.list()).toHaveLength(2);
  });
  it('the test space is separate from the guest diary', async () => {
    await new LocalRepo('test').save(base({}));
    expect(await new LocalRepo('guest').list()).toHaveLength(0);
  });
});

describe('backup', () => {
  it('round-trips and skips duplicates on re-import', () => {
    const entries = [base({}), base({ id: 'm', catalogId: null, title: 'My home movie', ratingHalfSteps: 0 })];
    const file = JSON.stringify(makeBackup(entries));
    const parsed = parseBackup(file);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[1].ratingHalfSteps).toBe(0);
    const plan = mergeImport(entries, parsed.entries);
    expect(plan.toAdd).toHaveLength(0);
    expect(plan.duplicates).toHaveLength(2);
  });
  it('reports a changed entry as a conflict instead of overwriting', () => {
    const plan = mergeImport([base({})], [base({ ratingHalfSteps: 4 })]);
    expect(plan.conflicts).toHaveLength(1);
    expect(plan.toAdd).toHaveLength(0);
  });
  it('sends 7.3 online as 73 tenths plus the nearest 0.5 for older app versions', () => {
    expect(entryToRow(base({ ratingHalfSteps: 14.6 }), 'u')).toMatchObject({ rating_tenths: 73, rating_half_steps: 15 });
    expect(entryToRow(base({ ratingHalfSteps: null }), 'u')).toMatchObject({ rating_tenths: null, rating_half_steps: null });
  });
  it('rejects invalid files and bad entries', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"a":1}')).toThrow();
    const p = parseBackup(JSON.stringify({ format: 'kimchi-rating-backup', version: 1, entries: [{ title: '' }, { title: 'A', contentType: 'drama', ratingHalfSteps: 50 }, { title: 'B', contentType: 'movie', ratingHalfSteps: null }] }));
    expect(p.entries.map((e) => e.title)).toEqual(['B']);
    expect(p.errors).toHaveLength(2);
  });
  it('CSV escapes commas and quotes', () => {
    const csv = toCsv([base({ title: 'Hello, "World"', note: 'a\nb' })], (x) => x);
    expect(csv).toContain('"Hello, ""World"""');
    expect(csv).toContain('7.5');
  });
});
