// The escape-room world as plain rules (no Phaser, so Vitest can check them): which setting a
// lecture gets, how its ideas are split into rooms, and which objects from the topic itself
// stand in a room.
import { hashSeed, norm, rng, shuffle } from '../logic';

export type ThemeId = 'garden' | 'mine' | 'lab' | 'space' | 'library' | 'classroom';

/** Words that place a lecture in a setting. 'classroom' is the fallback when none match. */
export const THEME_WORDS: Record<Exclude<ThemeId, 'classroom'>, string[]> = {
  garden: ['plant', 'plants', 'photosynthesis', 'leaf', 'leaves', 'flower', 'seed', 'soil', 'garden', 'chlorophyll',
    'botany', 'root', 'roots', 'crop', 'pollination', 'stomata', 'xylem', 'tree', 'ecosystem', 'germination'],
  mine: ['mineral', 'minerals', 'rock', 'rocks', 'crystal', 'crystals', 'ore', 'geology', 'metal', 'metals', 'mining',
    'sediment', 'sedimentary', 'igneous', 'metamorphic', 'quartz', 'fossil', 'fossils', 'magma', 'erosion', 'volcano'],
  lab: ['chemistry', 'chemical', 'reaction', 'atom', 'atoms', 'molecule', 'molecules', 'acid', 'base', 'element',
    'compound', 'enzyme', 'cell', 'cells', 'experiment', 'circuit', 'electricity', 'voltage', 'electron', 'protein'],
  space: ['planet', 'planets', 'star', 'stars', 'orbit', 'gravity', 'galaxy', 'solar system', 'moon', 'astronomy',
    'universe', 'rocket', 'comet', 'telescope', 'asteroid', 'spacecraft'],
  library: ['history', 'war', 'empire', 'revolution', 'literature', 'philosophy', 'economics', 'law', 'poem', 'poetry',
    'century', 'king', 'queen', 'treaty', 'novel', 'ancient', 'democracy', 'religion'],
};

const THEME_ORDER = Object.keys(THEME_WORDS) as Exclude<ThemeId, 'classroom'>[];

/** Count how often each setting's words appear in the lecture's text; the most wins.
 * Ties go to the earlier setting in THEME_WORDS; no hits at all gives the classroom. */
export function pickTheme(texts: string[]): ThemeId {
  const body = ` ${texts.map(norm).join(' ').replace(/[^a-z0-9 ]+/g, ' ')} `;
  let best: ThemeId = 'classroom', bestScore = 0;
  for (const id of THEME_ORDER) {
    const score = THEME_WORDS[id].reduce((n, w) => n + (body.split(` ${w} `).length - 1), 0);
    if (score > bestScore) { best = id; bestScore = score; }
  }
  return best;
}

export interface RoomPlan {
  index: number;
  levelIds: string[];
  /** The last room: the way out, guarded by the boss. */
  final: boolean;
}

/** Ideas in lecture order, a few to a room, then the final room when there is a boss. A last
 * room of one idea joins the room before it, so no room is nearly empty. */
export function planRooms(levelIds: string[], hasBoss: boolean, perRoom = 2): RoomPlan[] {
  const groups: string[][] = [];
  for (let i = 0; i < levelIds.length; i += perRoom) groups.push(levelIds.slice(i, i + perRoom));
  if (groups.length > 1 && groups[groups.length - 1].length === 1 && perRoom > 1) {
    groups[groups.length - 2].push(...groups.pop()!);
  }
  const rooms: RoomPlan[] = groups.map((ids, index) => ({ index, levelIds: ids, final: false }));
  if (hasBoss || rooms.length === 0) rooms.push({ index: rooms.length, levelIds: [], final: true });
  return rooms;
}

/** Objects drawn from the topic itself, and the words that call for them. */
export const TOPIC_PROPS = {
  sunlamp: ['light', 'sun', 'sunlight', 'solar', 'energy'],
  barrel: ['water', 'rain', 'liquid', 'river', 'ocean'],
  leafpot: ['leaf', 'leaves', 'plant', 'chlorophyll', 'glucose', 'sugar'],
  thermometer: ['temperature', 'heat', 'warm', 'warmer', 'cold', 'degrees', 'celsius'],
  clock: ['century', 'year', 'years', 'history', 'time', 'date', 'era'],
  gears: ['machine', 'force', 'engine', 'motion', 'mechanism', 'process'],
  atom: ['atom', 'atoms', 'molecule', 'molecules', 'electron', 'element', 'carbon', 'oxygen', 'dioxide'],
  crystal: ['crystal', 'mineral', 'quartz', 'ore', 'rock'],
  books: ['experiment', 'theory', 'law', 'evidence', 'scientist', 'study'],
  battery: ['electricity', 'circuit', 'voltage', 'current', 'battery'],
  planet: ['planet', 'orbit', 'moon', 'star', 'gravity'],
} as const;

export type TopicProp = keyof typeof TOPIC_PROPS;

/** The topic objects a piece of text calls for, most hits first, at most `max`. */
export function topicProps(text: string, max = 2): TopicProp[] {
  const words = ` ${norm(text).replace(/[^a-z0-9 ]+/g, ' ')} `;
  return (Object.keys(TOPIC_PROPS) as TopicProp[])
    .map(k => ({ k, n: TOPIC_PROPS[k].reduce((s, w) => s + (words.includes(` ${w} `) ? 1 : 0), 0) }))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, max)
    .map(x => x.k);
}

// ---- where things stand in a room ---------------------------------------------------------
// The board is 1280 x 720: the back wall runs along the top (y 40-170) with the TV and the door
// in it; the floor is below. Puzzles stand round the edge so the middle stays free to walk.

export interface Spot { x: number; y: number }

// None stands under the door (x 980-1100) or blocks the way from the start up to it.
export const PUZZLE_SPOTS: Spot[] = [
  { x: 290, y: 345 }, { x: 300, y: 565 }, { x: 980, y: 570 }, { x: 640, y: 330 }, { x: 860, y: 430 },
];
export const DECOR_SPOTS: Spot[] = [
  { x: 110, y: 455 }, { x: 1175, y: 460 }, { x: 470, y: 615 }, { x: 790, y: 625 }, { x: 105, y: 255 }, { x: 1185, y: 275 },
];
export const START: Spot = { x: 640, y: 560 };
export const DOOR: Spot = { x: 1040, y: 120 };
export const TV: Spot = { x: 230, y: 108 };

/** Puzzle and decoration spots for a room, in a fixed shuffled order per lecture and room. */
export function spotsFor(lectureId: string, room: number): { puzzles: Spot[]; decor: Spot[] } {
  const r = rng(hashSeed(`${lectureId}:room:${room}`));
  return { puzzles: shuffle(PUZZLE_SPOTS, r), decor: shuffle(DECOR_SPOTS, r) };
}
