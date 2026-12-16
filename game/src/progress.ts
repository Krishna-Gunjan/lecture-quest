// What the player has done, per lecture, kept in localStorage; and per-concept mastery as a
// Bayesian knowledge-tracing estimate (the chance the player knows the concept).

export const BKT = { prior: 0.3, slip: 0.1, guess: 0.2, learn: 0.15 } as const;
export const SHAKY = 0.6; // below this after trying a concept's level, its side quest opens

/** One answer: the posterior given right or wrong, then the chance of learning from it. */
export function bktUpdate(p: number, correct: boolean): number {
  const { slip, guess, learn } = BKT;
  const post = correct
    ? (p * (1 - slip)) / (p * (1 - slip) + (1 - p) * guess)
    : (p * slip) / (p * slip + (1 - p) * (1 - guess));
  return post + (1 - post) * learn;
}

export interface Progress {
  stars: Record<string, number>;        // level id -> best stars
  attempted: string[];                  // concept ids whose level was tried
  mastery: Record<string, number>;      // concept id -> P(known)
  probesDone: string[];
  linesSeen: string[];
  hints: number;                        // earned by teaching the companion
  bossBeaten: boolean;
  node: number;                         // where the player stands on the map
  movesSinceCompanion: number;
  dashBest: number;                     // best chalk dash score (right answers)
  room: number;                         // furthest escape room reached
  escaped: boolean;
}

const fresh = (): Progress => ({
  stars: {}, attempted: [], mastery: {}, probesDone: [], linesSeen: [], hints: 1,
  bossBeaten: false, node: 0, movesSinceCompanion: 0, dashBest: 0, room: 0, escaped: false,
});

const key = (lectureId: string) => `lecture-quest:${lectureId}`;

export function loadProgress(lectureId: string): Progress {
  try {
    const raw = localStorage.getItem(key(lectureId));
    return raw ? { ...fresh(), ...JSON.parse(raw) } : fresh();
  } catch {
    return fresh();
  }
}

export function saveProgress(lectureId: string, p: Progress): void {
  try { localStorage.setItem(key(lectureId), JSON.stringify(p)); } catch { /* private mode: play on */ }
}

export function resetProgress(lectureId: string): Progress {
  try { localStorage.removeItem(key(lectureId)); } catch { /* ignore */ }
  return fresh();
}

export function mastery(p: Progress, conceptId: string): number {
  return p.mastery[conceptId] ?? BKT.prior;
}

export function record(p: Progress, conceptId: string, correct: boolean): void {
  p.mastery[conceptId] = bktUpdate(mastery(p, conceptId), correct);
}

/** Concepts whose side quest is open: level tried, mastery still low, probe not yet cleared. */
export function shakyConcepts(p: Progress): Set<string> {
  return new Set(p.attempted.filter(c => mastery(p, c) < SHAKY));
}

/** Stars won across every level. */
export function totalStars(p: Progress): number {
  return Object.values(p.stars).reduce((a, b) => a + b, 0);
}

/** A level counts as solved once it has any stars. */
export function isSolved(p: Progress, levelId: string): boolean {
  return (p.stars[levelId] ?? 0) > 0;
}
