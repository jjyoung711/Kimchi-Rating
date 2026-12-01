import { isNativeApp } from '../lib/native';
import { CONTENT_TYPES, CONTENT_TYPE_LABEL, type ContentType, type DiaryEntry } from './types';
import { isValidHalfSteps, formatScore } from './rating';
import { normalizeTitle } from './normalize';

export const BACKUP_FORMAT = 'kimchi-rating-backup';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  entries: DiaryEntry[];
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function makeBackup(entries: DiaryEntry[], now = new Date()): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    entries: entries.map(({ syncState: _s, ...e }) => e as DiaryEntry),
  };
}

const strArr = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null);

/** Validates one entry from a backup. Returns a clean entry or a reason. */
export function validateEntry(raw: unknown): { entry?: DiaryEntry; error?: string } {
  if (!raw || typeof raw !== 'object') return { error: 'not an entry' };
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim() : '';
  if (!title) return { error: 'missing title' };
  if (title.length > 300) return { error: 'title too long' };
  if (!CONTENT_TYPES.includes(r.contentType as ContentType)) return { error: `unknown content type for “${title}”` };
  const rating = r.ratingHalfSteps === null || r.ratingHalfSteps === undefined ? null : r.ratingHalfSteps;
  if (rating !== null && !isValidHalfSteps(rating)) return { error: `invalid Kimchi Rating for “${title}”` };
  const genres = strArr(r.genres ?? []);
  const moods = strArr(r.moods ?? []);
  if (!genres || !moods) return { error: `invalid tags for “${title}”` };
  const watched = Array.isArray(r.watchedOn) ? r.watchedOn : [];
  const watchedOn = watched
    .filter((w): w is { id: string; detail?: unknown } => !!w && typeof w === 'object' && typeof (w as { id?: unknown }).id === 'string')
    .map((w) => (typeof w.detail === 'string' && w.detail ? { id: w.id, detail: w.detail.slice(0, 200) } : { id: w.id }));
  const now = new Date().toISOString();
  const okDate = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : now);
  const year = typeof r.year === 'number' && Number.isInteger(r.year) && r.year >= 1900 && r.year <= 2100 ? r.year : null;
  return {
    entry: {
      id: typeof r.id === 'string' && r.id ? r.id : newId(),
      contentType: r.contentType as ContentType,
      catalogId: typeof r.catalogId === 'string' && r.catalogId ? r.catalogId : null,
      seasonId: typeof r.seasonId === 'string' && r.seasonId ? r.seasonId : null,
      title,
      year,
      genres,
      customGenres: strArr(r.customGenres ?? []) ?? [],
      moods,
      customMoods: strArr(r.customMoods ?? []) ?? [],
      ratingHalfSteps: rating as number | null,
      watchedOn,
      note: typeof r.note === 'string' ? r.note.slice(0, 5000) : '',
      publicReview: typeof r.publicReview === 'string' ? r.publicReview.slice(0, 2000) : '',
      keepPrivate: r.keepPrivate === true,
      createdAt: okDate(r.createdAt),
      updatedAt: okDate(r.updatedAt),
    },
  };
}

export interface ParsedBackup {
  entries: DiaryEntry[];
  errors: string[];
}

export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not a Kimchi Rating backup (it is not valid JSON).');
  }
  const d = data as Partial<BackupFile>;
  if (!d || d.format !== BACKUP_FORMAT || !Array.isArray(d.entries)) throw new Error('This file is not a Kimchi Rating backup.');
  if (typeof d.version === 'number' && d.version > BACKUP_VERSION) throw new Error('This backup was made by a newer version of Kimchi Rating. Please update the app first.');
  const entries: DiaryEntry[] = [];
  const errors: string[] = [];
  d.entries.forEach((raw, i) => {
    const v = validateEntry(raw);
    if (v.entry) entries.push(v.entry);
    else errors.push(`Entry ${i + 1}: ${v.error}`);
  });
  return { entries, errors };
}

const keyOf = (e: DiaryEntry) =>
  e.catalogId ? `c:${e.catalogId}:${e.seasonId ?? ''}` : `m:${e.contentType}:${normalizeTitle(e.title)}:${e.createdAt}`;

export interface ImportPlan {
  /** New entries (with fresh ids) that can be added. */
  toAdd: DiaryEntry[];
  /** Already in the diary with the same details: skipped. */
  duplicates: DiaryEntry[];
  /** Same title already in the diary but with different details. Never overwritten silently. */
  conflicts: { incoming: DiaryEntry; existing: DiaryEntry }[];
}

function sameContent(a: DiaryEntry, b: DiaryEntry) {
  const pick = (e: DiaryEntry) =>
    JSON.stringify([e.ratingHalfSteps, [...e.genres].sort(), [...e.moods].sort(), e.watchedOn.map((w) => w.id).sort(), e.note, e.publicReview ?? '']);
  return pick(a) === pick(b);
}

/**
 * Plan an import. Catalog titles match by catalog id (+ season). Manual titles only match
 * the exact same entry (same title, type and creation time), so different manual titles are never merged.
 */
export function mergeImport(current: DiaryEntry[], incoming: DiaryEntry[]): ImportPlan {
  const byKey = new Map(current.map((e) => [keyOf(e), e]));
  const byId = new Map(current.map((e) => [e.id, e]));
  const seen = new Set<string>();
  const plan: ImportPlan = { toAdd: [], duplicates: [], conflicts: [] };
  for (const inc of incoming) {
    const k = keyOf(inc);
    if (seen.has(k)) {
      plan.duplicates.push(inc);
      continue;
    }
    seen.add(k);
    const existing = byKey.get(k) ?? (byId.get(inc.id) && keyOf(byId.get(inc.id)!) === k ? byId.get(inc.id) : undefined);
    if (existing) {
      if (sameContent(existing, inc)) plan.duplicates.push(inc);
      else plan.conflicts.push({ incoming: inc, existing });
      continue;
    }
    plan.toAdd.push({ ...inc, id: newId(), syncState: undefined });
  }
  return plan;
}

function csvCell(v: string) {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(entries: DiaryEntry[], labelOf: (id: string) => string): string {
  const head = ['Title', 'Type', 'Year', 'Kimchi Rating', 'Genres', 'Moods & themes', 'Where I watched', 'Private note', 'Public review', 'Kept private', 'Added', 'Updated'];
  const rows = entries.map((e) => [
    e.title,
    CONTENT_TYPE_LABEL[e.contentType],
    e.year ? String(e.year) : '',
    e.ratingHalfSteps === null ? 'Not rated' : formatScore(e.ratingHalfSteps),
    [...e.genres.map(labelOf), ...(e.customGenres ?? [])].join('; '),
    [...e.moods.map(labelOf), ...(e.customMoods ?? [])].join('; '),
    e.watchedOn.map((w) => labelOf(w.id) + (w.detail ? ` (${w.detail})` : '')).join('; '),
    e.note,
    e.publicReview ?? '',
    e.keepPrivate ? 'Yes' : 'No',
    e.createdAt.slice(0, 10),
    e.updatedAt.slice(0, 10),
  ]);
  // BOM so spreadsheet apps open it as UTF-8.
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function downloadText(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  // In the iPhone app a download link does nothing, so hand the file to the phone's share sheet (Save to Files, Mail, ...).
  if (isNativeApp && typeof File !== 'undefined' && navigator.canShare) {
    const file = new File([blob], filename, { type });
    if (navigator.canShare({ files: [file] })) {
      void navigator.share({ files: [file], title: filename }).catch(() => undefined);
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
