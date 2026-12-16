// The rules of every mechanic, as plain functions with no Phaser in them, so Vitest can prove
// each level is winnable and each check judges fairly.

import type { Evidence, Link, LevelData } from './spec';

/** A deterministic random source (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** A shuffle that is never already solved (for 2+ distinct items). */
export function scramble<T>(xs: readonly T[], rand: () => number): T[] {
  if (xs.length < 2) return xs.slice();
  for (let tries = 0; tries < 20; tries++) {
    const s = shuffle(xs, rand);
    if (s.some((x, i) => x !== xs[i])) return s;
  }
  return [...xs.slice(1), xs[0]];
}

// ---- order (sequence, timeline): which slots hold the right card ------------------------
/** placed[i] is the index (into the correct order) of the card in slot i, or -1 for empty. */
export function checkOrder(placed: number[]): boolean[] {
  return placed.map((card, slot) => card === slot);
}

// ---- sort -------------------------------------------------------------------------------
export function checkSort(itemGroup: string, chosenBin: string): boolean {
  return norm(itemGroup) === norm(chosenBin);
}

// ---- pairs (match, debate): left i belongs with right j ---------------------------------
export function checkPair(leftIndex: number, rightIndex: number): boolean {
  return leftIndex === rightIndex;
}

// ---- causal ------------------------------------------------------------------------------
export interface Wire { cause: string; effect: string; direction: 'increases' | 'decreases' }

export function causalParts(links: Link[]): { causes: string[]; effects: string[] } {
  const causes: string[] = [], effects: string[] = [];
  for (const l of links) {
    if (!causes.some(c => norm(c) === norm(l.cause))) causes.push(l.cause);
    if (!effects.some(e => norm(e) === norm(l.effect))) effects.push(l.effect);
  }
  return { causes, effects };
}

/** Each wire judged right or wrong, and how many links are still missing. */
export function checkWires(links: Link[], wires: Wire[]): { right: boolean[]; missing: number } {
  const key = (x: Wire | Link) => `${norm(x.cause)}|${norm(x.effect)}|${x.direction}`;
  const want = new Set(links.map(key));
  const right = wires.map(w => want.has(key(w)));
  const got = new Set(wires.filter((_, i) => right[i]).map(key));
  return { right, missing: [...want].filter(k => !got.has(k)).length };
}

export function norm(s: string): string {
  return s.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** The items of an ordering level in their right order, with their dates for a timeline. */
export function orderItems(data: LevelData): { labels: string[]; whens: string[] } {
  if (data.mechanic === 'sequence') return { labels: data.steps, whens: [] };
  if (data.mechanic === 'timeline') return { labels: data.events.map(e => e.label), whens: data.events.map(e => e.when) };
  return { labels: [], whens: [] };
}

/** The pairs of a matching level: [term, meaning] or [claim, reason]. */
export function pairsOf(data: LevelData): (readonly [string, string])[] {
  if (data.mechanic === 'match') return data.pairs.map(p => [p.term, p.meaning] as const);
  if (data.mechanic === 'debate') return data.claims.map(c => [c.claim, c.support] as const);
  return [];
}

/** The winning moves for a level: used by the tests and by ?debug=1 to prove it can be won. */
export function solution(data: LevelData): unknown {
  switch (data.mechanic) {
    case 'sequence': return data.steps.map((_, i) => i);
    case 'timeline': return data.events.map((_, i) => i);
    case 'sort': return data.items.map(it => it.group);
    case 'match': return data.pairs.map((_, i) => i);
    case 'debate': return data.claims.map((_, i) => i);
    case 'causal': return data.links.map(l => ({ ...l }));
  }
}

/** True when the level's data allows exactly one fair solution. */
export function isFair(data: LevelData): boolean {
  switch (data.mechanic) {
    case 'sequence': return new Set(data.steps.map(norm)).size === data.steps.length && data.steps.length >= 3;
    case 'timeline': return new Set(data.events.map(e => norm(e.label))).size === data.events.length && data.events.length >= 3;
    case 'sort': {
      const bins = new Set(data.bins.map(norm));
      return bins.size === data.bins.length && data.items.every(i => bins.has(norm(i.group)))
        && data.bins.every(b => data.items.some(i => norm(i.group) === norm(b)));
    }
    case 'match': return new Set(data.pairs.map(p => norm(p.meaning))).size === data.pairs.length && data.pairs.length >= 3;
    case 'debate': return new Set(data.claims.map(c => norm(c.support))).size === data.claims.length && data.claims.length >= 2;
    case 'causal': return checkWires(data.links, data.links.map(l => ({ ...l }))).missing === 0 && data.links.length >= 2;
  }
}

/** Stars for a finished level from its mistakes. */
export function stars(mistakes: number): 1 | 2 | 3 {
  return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}

// ---- which minigame plays a level ---------------------------------------------------------
// Each kind of idea has two games that test it in different ways. Odd-numbered stops (1, 3, 5)
// open with the newer game and even ones with the first, so a lecture shows both; the player
// can switch any level to its other game.
export type GameKind = 'bridge' | 'river' | 'train' | 'gates' | 'bubbles' | 'doors' | 'debate' | 'flip' | 'machine' | 'gauges';

export const GAMES: Record<LevelData['mechanic'], readonly [GameKind, GameKind]> = {
  sequence: ['bridge', 'train'],
  timeline: ['river', 'train'],
  sort: ['gates', 'bubbles'],
  match: ['doors', 'flip'],
  debate: ['debate', 'flip'],
  causal: ['machine', 'gauges'],
};

/** The Phaser scene that runs each game. */
export const SCENE_OF: Record<GameKind, string> = {
  bridge: 'order', river: 'order', train: 'train', gates: 'sort', bubbles: 'bubbles',
  doors: 'pair', debate: 'pair', flip: 'flip', machine: 'causal', gauges: 'gauges',
};

export const GAME_NAME: Record<GameKind, string> = {
  bridge: 'Bridge', river: 'River', train: 'Train', gates: 'Gates', bubbles: 'Bubbles',
  doors: 'Doors', debate: 'Debate', flip: 'Memory', machine: 'Machine', gauges: 'Gauges',
};

export function gameFor(mechanic: LevelData['mechanic'], levelIndex: number, swapped = false): GameKind {
  const v = (levelIndex + 1) % 2;
  return GAMES[mechanic][swapped ? 1 - v : v];
}

export function otherGame(mechanic: LevelData['mechanic'], game: GameKind): GameKind {
  const [a, b] = GAMES[mechanic];
  return game === a ? b : a;
}

// ---- memory (flip): when is a miss the player's mistake? ---------------------------------
/** A pair that does not match is a mistake only when the first card's partner had already been
 * seen: then the player could have found it. A blind second flip is a fair guess. */
export function avoidableMiss(seenBefore: ReadonlySet<string>, first: string): boolean {
  return seenBefore.has(partnerOf(first));
}

/** Memory cards are 'L3' (a term or claim) and 'R3' (its meaning or reason). */
export function partnerOf(id: string): string {
  return (id[0] === 'L' ? 'R' : 'L') + id.slice(1);
}

// ---- chalk dash: statements the lecture marks true or false ------------------------------
export interface Statement { text: string; isTrue: boolean; why: string; conceptId: string; evidence: Evidence[] }

/** Every statement the game file already judges: the companion's lines, and the options of the
 * side quests (each asks "which of these is true?", so its right option is true and the rest
 * are false). One copy of each text, in a fixed shuffled order. */
export function statements(spec: {
  companion: { line: string; is_true: boolean; explanation: string; concept_id: string; evidence: Evidence[] }[];
  probes: { prompt: string; options: { text: string; correct: boolean; why: string }[]; concept_id: string; evidence: Evidence[] }[];
  lecture: { id: string };
}, max = 10): Statement[] {
  const key = `${max}`;
  const cached = POOL.get(spec)?.get(key);
  if (cached) return cached;
  const seen = new Set<string>();
  const out: Statement[] = [];
  const add = (s: Statement) => {
    const k = norm(s.text);
    if (k && !seen.has(k)) { seen.add(k); out.push(s); }
  };
  for (const l of spec.companion) add({ text: l.line, isTrue: l.is_true, why: l.explanation, conceptId: l.concept_id, evidence: l.evidence });
  for (const p of spec.probes) {
    if (!/which of these is true/i.test(p.prompt)) continue;
    for (const o of p.options) add({ text: o.text, isTrue: o.correct, why: o.why, conceptId: p.concept_id, evidence: p.evidence });
  }
  const picked = shuffle(out, rng(hashSeed(`dash:${spec.lecture.id}`)));
  // Keep both kinds in the round: never all true or all false when the pool has both.
  const chosen = picked.slice(0, max);
  const kinds = new Set(chosen.map(s => s.isTrue));
  if (kinds.size === 1) {
    const other = picked.slice(max).find(s => s.isTrue !== chosen[0].isTrue);
    if (other) chosen[chosen.length - 1] = other;
  }
  POOL.set(spec, (POOL.get(spec) ?? new Map()).set(key, chosen));
  return chosen;
}

/** The game file does not change while it is played: build each pool once. */
const POOL = new WeakMap<object, Map<string, Statement[]>>();
