import type { ContentType } from '../domain/types';

export interface TagDef {
  id: string;
  label: string;
  /** Extra search words. Searching any alias finds this tag. Stored ids never change. */
  aliases?: string[];
  /** Parent genre ids. A filter on a parent also matches this genre. */
  parents?: string[];
  /** Content types where this tag is most relevant (shown first). */
  focus?: ContentType[];
}

// One shared id per meaning. "Travel", "Food & Cooking", "Music", "Comedy" appear in
// several groups in the spec; they are defined once here and reused.
export const GENRES: TagDef[] = [
  { id: 'comedy', label: 'Comedy', aliases: ['funny', 'humor', 'humour'], focus: ['drama', 'movie'] },
  { id: 'romance', label: 'Romance', aliases: ['love', 'romantic'], focus: ['drama', 'movie'] },
  { id: 'romantic_comedy', label: 'Romantic Comedy', aliases: ['rom-com', 'romcom'], parents: ['comedy', 'romance'], focus: ['drama', 'movie'] },
  { id: 'drama', label: 'Drama', focus: ['drama', 'movie'] },
  { id: 'melodrama', label: 'Melodrama', aliases: ['melo'], parents: ['drama'], focus: ['drama', 'movie'] },
  { id: 'action', label: 'Action', focus: ['drama', 'movie'] },
  { id: 'adventure', label: 'Adventure', focus: ['movie'] },
  { id: 'thriller', label: 'Thriller', aliases: ['suspense'], focus: ['drama', 'movie'] },
  { id: 'mystery', label: 'Mystery', focus: ['drama', 'movie'] },
  { id: 'crime', label: 'Crime', aliases: ['police', 'detective'], focus: ['drama', 'movie'] },
  { id: 'horror', label: 'Horror', aliases: ['scary', 'ghost', 'zombie'], focus: ['movie', 'drama'] },
  { id: 'fantasy', label: 'Fantasy', focus: ['drama', 'movie'] },
  { id: 'sci_fi', label: 'Sci-Fi', aliases: ['science fiction', 'scifi', 'sf'], focus: ['movie', 'drama'] },
  { id: 'historical', label: 'Historical', aliases: ['history', 'sageuk', 'joseon'], focus: ['drama', 'movie'] },
  { id: 'period_drama', label: 'Period Drama', aliases: ['sageuk', 'costume'], parents: ['historical', 'drama'], focus: ['drama'] },
  { id: 'war', label: 'War', focus: ['movie'] },
  { id: 'family', label: 'Family', focus: ['drama', 'movie', 'tv_show'] },
  { id: 'slice_of_life', label: 'Slice of Life', aliases: ['everyday'], focus: ['drama'] },
  { id: 'coming_of_age', label: 'Coming-of-Age', aliases: ['youth', 'growing up'], focus: ['drama', 'movie'] },
  { id: 'teen', label: 'Teen', aliases: ['youth'], focus: ['drama'] },
  { id: 'school', label: 'School', aliases: ['high school', 'campus'], focus: ['drama'] },
  { id: 'medical', label: 'Medical', aliases: ['doctor', 'hospital'], focus: ['drama'] },
  { id: 'legal', label: 'Legal', aliases: ['lawyer', 'court', 'law'], focus: ['drama'] },
  { id: 'political', label: 'Political', aliases: ['politics'], focus: ['drama', 'movie'] },
  { id: 'workplace', label: 'Workplace', aliases: ['office', 'work'], focus: ['drama'] },
  { id: 'business', label: 'Business', aliases: ['company', 'corporate'], focus: ['drama'] },
  { id: 'sports', label: 'Sports', aliases: ['sport', 'baseball', 'football', 'soccer'], focus: ['drama', 'movie', 'tv_show'] },
  { id: 'music', label: 'Music', aliases: ['k-pop', 'kpop', 'song', 'singing'], focus: ['tv_show', 'youtube', 'movie'] },
  { id: 'musical', label: 'Musical', focus: ['movie'] },
  { id: 'animation', label: 'Animation', aliases: ['animated', 'cartoon', 'anime'], focus: ['movie'] },
  { id: 'documentary', label: 'Documentary', aliases: ['docu'], focus: ['movie', 'tv_show'] },
  { id: 'true_crime', label: 'True Crime', parents: ['crime', 'documentary'], focus: ['tv_show', 'movie'] },
  // Variety / broadcast
  { id: 'variety', label: 'Variety', aliases: ['entertainment'], focus: ['tv_show'] },
  { id: 'reality', label: 'Reality', aliases: ['observation', 'observational'], focus: ['tv_show'] },
  { id: 'travel', label: 'Travel', aliases: ['trip'], focus: ['tv_show', 'youtube'] },
  { id: 'food_cooking', label: 'Food & Cooking', aliases: ['food', 'cooking', 'recipe', 'chef'], focus: ['tv_show', 'youtube'] },
  { id: 'talk_show', label: 'Talk Show', aliases: ['talk'], focus: ['tv_show'] },
  { id: 'interview', label: 'Interview', focus: ['tv_show'] },
  { id: 'game_show', label: 'Game Show', aliases: ['games'], focus: ['tv_show'] },
  { id: 'quiz_show', label: 'Quiz Show', aliases: ['quiz'], parents: ['game_show'], focus: ['tv_show'] },
  { id: 'competition', label: 'Competition', aliases: ['audition', 'contest'], focus: ['tv_show'] },
  { id: 'survival', label: 'Survival', aliases: ['audition'], parents: ['competition'], focus: ['tv_show'] },
  { id: 'dating', label: 'Dating & Relationships', aliases: ['dating', 'love', 'relationship'], focus: ['tv_show'] },
  { id: 'parenting', label: 'Parenting', aliases: ['kids', 'children', 'baby'], focus: ['tv_show'] },
  { id: 'lifestyle', label: 'Lifestyle', focus: ['tv_show', 'youtube'] },
  { id: 'educational', label: 'Educational', aliases: ['education', 'learning', 'knowledge'], focus: ['tv_show', 'youtube'] },
  { id: 'science_tech', label: 'Science & Technology', aliases: ['science', 'technology', 'tech'], focus: ['tv_show', 'youtube'] },
  { id: 'nature', label: 'Nature & Wildlife', aliases: ['nature', 'animals', 'wildlife'], focus: ['tv_show'] },
  { id: 'arts_culture', label: 'Arts & Culture', aliases: ['art', 'culture'], focus: ['tv_show'] },
  { id: 'news', label: 'News & Current Affairs', aliases: ['news', 'current affairs'], focus: ['tv_show'] },
  // YouTube
  { id: 'vlog', label: 'Vlog', aliases: ['daily life'], focus: ['youtube'] },
  { id: 'mukbang', label: 'Mukbang', aliases: ['eating show', 'eating'], parents: ['food_cooking'], focus: ['youtube'] },
  { id: 'asmr', label: 'ASMR', focus: ['youtube'] },
  { id: 'beauty', label: 'Beauty', aliases: ['makeup', 'skincare', 'k-beauty'], focus: ['youtube'] },
  { id: 'fashion', label: 'Fashion', aliases: ['style', 'clothes'], focus: ['youtube'] },
  { id: 'fitness', label: 'Fitness', aliases: ['exercise', 'workout', 'health'], focus: ['youtube'] },
  { id: 'gaming', label: 'Gaming', aliases: ['games', 'video games'], focus: ['youtube'] },
  { id: 'dance', label: 'Dance', aliases: ['choreography'], focus: ['youtube'] },
  { id: 'comedy_sketch', label: 'Comedy & Sketch', aliases: ['sketch', 'funny'], parents: ['comedy'], focus: ['youtube'] },
  { id: 'education', label: 'Education', aliases: ['learning', 'lesson'], parents: ['educational'], focus: ['youtube'] },
  { id: 'korean_language', label: 'Korean Language', aliases: ['learn korean', 'hangul'], parents: ['educational'], focus: ['youtube'] },
  { id: 'tech', label: 'Tech', aliases: ['gadgets', 'technology'], parents: ['science_tech'], focus: ['youtube'] },
  { id: 'pets_animals', label: 'Pets & Animals', aliases: ['pets', 'dogs', 'cats', 'animals'], focus: ['youtube'] },
  { id: 'home_living', label: 'Home & Living', aliases: ['home', 'interior'], focus: ['youtube'] },
  { id: 'diy_crafts', label: 'DIY & Crafts', aliases: ['diy', 'crafts', 'making'], focus: ['youtube'] },
  { id: 'other', label: 'Other' },
];

/** Quick picks shown before "More genres" (6–8 per content type). */
export const QUICK_GENRES: Record<ContentType, string[]> = {
  drama: ['romance', 'comedy', 'romantic_comedy', 'melodrama', 'thriller', 'historical', 'fantasy', 'family'],
  movie: ['action', 'thriller', 'comedy', 'drama', 'crime', 'horror', 'romance', 'documentary'],
  tv_show: ['variety', 'reality', 'travel', 'food_cooking', 'music', 'competition', 'talk_show', 'family'],
  youtube: ['mukbang', 'food_cooking', 'vlog', 'music', 'beauty', 'travel', 'korean_language', 'pets_animals'],
};

/** Broadcast format / work classification tags kept separate from genres. */
export const FORMATS: TagDef[] = [
  { id: 'miniseries', label: 'Miniseries' },
  { id: 'weekend_drama', label: 'Weekend drama' },
  { id: 'daily_drama', label: 'Daily drama' },
  { id: 'morning_drama', label: 'Morning drama' },
  { id: 'long_family_drama', label: 'Long family drama' },
  { id: 'sitcom', label: 'Sitcom' },
  { id: 'single_episode', label: 'Single-episode drama' },
  { id: 'web_drama', label: 'Web drama' },
  { id: 'ott_original', label: 'Streaming original' },
  { id: 'feature_film', label: 'Feature film' },
  { id: 'short_film', label: 'Short film' },
];

export const WORK_TAGS: TagDef[] = [
  { id: 'independent', label: 'Independent' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'award_winning', label: 'Award-winning' },
];
