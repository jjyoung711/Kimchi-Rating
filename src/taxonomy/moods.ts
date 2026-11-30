import type { TagDef } from './genres';

// Personal feelings and themes. These are the user's own, never derived from catalog genres.
export const MOODS: TagDef[] = [
  { id: 'funny', label: 'Funny', aliases: ['fun', 'laugh', 'hilarious', 'humor'] },
  { id: 'happy', label: 'Happy', aliases: ['joy', 'cheerful'] },
  { id: 'feel_good', label: 'Feel-good', aliases: ['fun', 'feel good', 'uplifting'] },
  { id: 'sad', label: 'Sad', aliases: ['cry', 'crying', 'tears'] },
  { id: 'tearjerker', label: 'Tearjerker', aliases: ['cry', 'tears', 'sad'] },
  { id: 'moving', label: 'Moving', aliases: ['touching', 'emotional'] },
  { id: 'heartwarming', label: 'Heartwarming', aliases: ['warm', 'sweet'] },
  { id: 'comforting', label: 'Comforting', aliases: ['cozy', 'cosy', 'soothing'] },
  { id: 'relaxing', label: 'Relaxing', aliases: ['calm', 'chill'] },
  { id: 'exciting', label: 'Exciting', aliases: ['fun', 'thrilling'] },
  { id: 'tense', label: 'Tense', aliases: ['nervous', 'edge'] },
  { id: 'suspenseful', label: 'Suspenseful', aliases: ['suspense'] },
  { id: 'scary', label: 'Scary', aliases: ['frightening', 'creepy', 'horror'] },
  { id: 'romantic', label: 'Romantic', aliases: ['love', 'swoon'] },
  { id: 'inspiring', label: 'Inspiring', aliases: ['motivating'] },
  { id: 'hopeful', label: 'Hopeful', aliases: ['hope'] },
  { id: 'thought_provoking', label: 'Thought-provoking', aliases: ['deep', 'thoughtful'] },
  { id: 'educational', label: 'Educational', aliases: ['learned', 'informative'] },
  { id: 'nostalgic', label: 'Nostalgic', aliases: ['memories', 'retro'] },
  { id: 'bittersweet', label: 'Bittersweet' },
  { id: 'dark', label: 'Dark', aliases: ['grim', 'heavy'] },
  { id: 'lighthearted', label: 'Lighthearted', aliases: ['fun', 'light'] },
];

export const THEMES: TagDef[] = [
  { id: 'theme_family', label: 'Family', aliases: ['parents', 'siblings'] },
  { id: 'friendship', label: 'Friendship', aliases: ['friends'] },
  { id: 'love', label: 'Love' },
  { id: 'healing', label: 'Healing', aliases: ['recovery'] },
  { id: 'personal_growth', label: 'Personal Growth', aliases: ['growth'] },
  { id: 'revenge', label: 'Revenge' },
  { id: 'justice', label: 'Justice' },
  { id: 'school_life', label: 'School Life', aliases: ['school'] },
  { id: 'work_life', label: 'Work Life', aliases: ['work', 'office'] },
  { id: 'food', label: 'Food', aliases: ['eating', 'cooking'] },
  { id: 'theme_travel', label: 'Travel', aliases: ['trip'] },
  { id: 'culture', label: 'Culture' },
  { id: 'history', label: 'History' },
  // A personal tag chosen by the user; not an official age rating.
  { id: 'family_friendly', label: 'Family-friendly', aliases: ['kids', 'all ages'] },
];

export const MOODS_AND_THEMES: TagDef[] = [...MOODS, ...THEMES];

export const QUICK_MOODS = ['funny', 'feel_good', 'sad', 'tense', 'scary', 'comforting', 'educational', 'theme_family'];
