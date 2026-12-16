// Who you play and who flies with you. Six students and five shapes Pip can take, all data: the
// painter (paint.ts) turns a look into frames, so a new design is a new entry here.

export type HairStyle = 'short' | 'curly' | 'spiky' | 'long' | 'bob' | 'bun';
export type TopStyle = 'hoodie' | 'jacket' | 'overalls' | 'sweater' | 'labcoat' | 'cardigan';
export type HeadGear = 'none' | 'bucket' | 'goggles' | 'headphones' | 'glasses';
export type Gear = 'none' | 'backpack' | 'satchel' | 'scarf';

export interface HeroLook {
  id: string;
  name: string;
  blurb: string;
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  top: number;
  /** The second clothing colour: the shirt under a jacket, a pocket, a coat's tie. */
  top2: number;
  topStyle: TopStyle;
  bottom: number;
  shoes: number;
  head: HeadGear;
  gear: Gear;
  /** The colour of the headgear and gear. */
  accent: number;
}

export type PipKind = 'bolt' | 'hoot' | 'wisp' | 'glow' | 'sprout';

export interface PipLook {
  id: PipKind;
  name: string;
  blurb: string;
  main: number;
  accent: number;
  glow: number;
}

export const HEROES: readonly HeroLook[] = [
  { id: 'sam', name: 'Sam', blurb: 'Hoodie, backpack, ready', skin: 0xe0ac7e, hair: 0x4a2f22, hairStyle: 'short',
    top: 0xf2c14e, top2: 0xc9962c, topStyle: 'hoodie', bottom: 0x3b4a6b, shoes: 0xe9e4d8, head: 'none', gear: 'backpack', accent: 0x3fa7a0 },
  { id: 'juno', name: 'Juno', blurb: 'Field jacket and bucket hat', skin: 0x8d5a3b, hair: 0x1f1714, hairStyle: 'curly',
    top: 0x6b9a4b, top2: 0xf0e2c0, topStyle: 'jacket', bottom: 0x7a5b3a, shoes: 0x4b3326, head: 'bucket', gear: 'satchel', accent: 0xd9c48f },
  { id: 'kit', name: 'Kit', blurb: 'Overalls and workshop goggles', skin: 0xf3c9a6, hair: 0xd2572e, hairStyle: 'spiky',
    top: 0xe07b39, top2: 0xf4f0e6, topStyle: 'overalls', bottom: 0xe07b39, shoes: 0x5a4636, head: 'goggles', gear: 'none', accent: 0x7fd3e0 },
  { id: 'mira', name: 'Mira', blurb: 'Headphones on, scarf flying', skin: 0xc58c5c, hair: 0x221a2e, hairStyle: 'long',
    top: 0x7b5ea7, top2: 0xb79be0, topStyle: 'sweater', bottom: 0x2e2b3a, shoes: 0xc0566e, head: 'headphones', gear: 'scarf', accent: 0xf29bb2 },
  { id: 'theo', name: 'Theo', blurb: 'Lab coat and round glasses', skin: 0xf1d0b0, hair: 0xe8c56a, hairStyle: 'bob',
    top: 0xf1f3ee, top2: 0x5d8fc9, topStyle: 'labcoat', bottom: 0x4a5560, shoes: 0x2f2f35, head: 'glasses', gear: 'none', accent: 0x2b2b2b },
  { id: 'ada', name: 'Ada', blurb: 'Cardigan, a pencil in her bun', skin: 0x6e4530, hair: 0x2a1a12, hairStyle: 'bun',
    top: 0xe88aa5, top2: 0xf6efe0, topStyle: 'cardigan', bottom: 0x34495e, shoes: 0xf2d16b, head: 'none', gear: 'satchel', accent: 0x9b6b43 },
];

export const PIPS: readonly PipLook[] = [
  { id: 'bolt', name: 'Robot', blurb: 'A little robot with a thruster', main: 0x9fb8c0, accent: 0x7fd3e0, glow: 0xf2d16b },
  { id: 'hoot', name: 'Owl', blurb: 'An owl who reads everything', main: 0xb07a4a, accent: 0xf0d9b5, glow: 0xf2b84b },
  { id: 'wisp', name: 'Chalk wisp', blurb: 'A puff of chalk dust that came alive', main: 0xe4f7f9, accent: 0x7fd3e0, glow: 0x7fd3e0 },
  { id: 'glow', name: 'Firefly', blurb: 'A firefly with a bright idea', main: 0x3a4f63, accent: 0xd8f0ff, glow: 0xf7e27c },
  { id: 'sprout', name: 'Seedling', blurb: 'A seedling that keeps growing', main: 0x8ccf6a, accent: 0x4f8f3a, glow: 0xf29bb2 },
];

/** The entry with this id, or the first one when the id is unknown (an old save, a typo). */
const byId = <T extends { id: string }>(list: readonly T[], id: string | null | undefined): T => list.find(x => x.id === id) ?? list[0];
export const heroLook = (id: string | null | undefined): HeroLook => byId(HEROES, id);
export const pipLook = (id: string | null | undefined): PipLook => byId(PIPS, id);

/** Step through a list of looks, wrapping round at both ends. */
export function cycle<T extends { id: string }>(list: readonly T[], id: string, step: number): T {
  const i = Math.max(0, list.findIndex(x => x.id === id));
  return list[(i + step + list.length * Math.abs(step)) % list.length];
}

export interface Choice { hero: string; pip: string }

/** Read a saved choice; anything unreadable falls back to the defaults. */
export function parseChoice(raw: string | null): Choice {
  try {
    const v = raw ? JSON.parse(raw) as Partial<Choice> : {};
    return { hero: heroLook(v.hero).id, pip: pipLook(v.pip).id };
  } catch {
    return parseChoice(null);
  }
}

const KEY = 'lecture-quest:look';

/** The player's choice, kept across lectures. */
export function loadChoice(): Choice {
  try { return parseChoice(localStorage.getItem(KEY)); } catch { return parseChoice(null); }
}

export function saveChoice(c: Choice): void {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* private mode: keep it for this visit */ }
}
