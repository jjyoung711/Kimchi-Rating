import { GENRES, FORMATS, WORK_TAGS } from './genres';
import { MOODS_AND_THEMES } from './moods';
import { serviceLabel } from './services';

const TAG_LABEL: Record<string, string> = Object.fromEntries([...GENRES, ...MOODS_AND_THEMES, ...FORMATS, ...WORK_TAGS].map((t) => [t.id, t.label]));

export function tagLabel(id: string): string {
  return TAG_LABEL[id] ?? serviceLabel(id);
}
