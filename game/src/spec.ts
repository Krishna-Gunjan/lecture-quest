// The game's view of pipeline/lq/spec.py (GameSpec). Keep the two in step.

export type Mechanic = 'sequence' | 'sort' | 'match' | 'causal' | 'timeline' | 'debate';

export interface Evidence { t0: number; t1: number; quote: string; source: 'speech' | 'slide'; score: number }
export interface SortItem { text: string; group: string }
export interface Pair { term: string; meaning: string }
export interface Link { cause: string; effect: string; direction: 'increases' | 'decreases' }
export interface Event { label: string; when: string }
export interface Claim { claim: string; support: string }

export type LevelData =
  | { mechanic: 'sequence'; steps: string[] }
  | { mechanic: 'sort'; bins: string[]; items: SortItem[] }
  | { mechanic: 'match'; pairs: Pair[] }
  | { mechanic: 'causal'; links: Link[] }
  | { mechanic: 'timeline'; events: Event[] }
  | { mechanic: 'debate'; claims: Claim[] };

export interface Level { id: string; concept_id: string; title: string; brief: string; data: LevelData; evidence: Evidence[] }
export interface Option { text: string; correct: boolean; why: string }
export interface Probe { id: string; concept_id: string; prompt: string; options: Option[]; evidence: Evidence[] }
export interface CompanionLine { id: string; concept_id: string; line: string; is_true: boolean; explanation: string; evidence: Evidence[] }
export interface BossAttack { id: string; concept_id: string; attack: string; options: Option[]; evidence: Evidence[] }
export interface ConceptCard { id: string; name: string; type: string; summary: string; evidence: Evidence[] }
export interface Report {
  concepts_extracted: number; concepts_kept: number; evidence_matched: number; evidence_total: number;
  corrected_by: string; corrections: number; removed: number; stage_seconds: Record<string, number>;
}
export interface GameSpec {
  version: 1;
  lecture: { id: string; title: string; duration: number; video: string; attribution: string };
  concepts: ConceptCard[];
  levels: Level[];
  probes: Probe[];
  companion: CompanionLine[];
  boss: { name: string; attacks: BossAttack[] } | null;
  report: Report;
}

const MECHANICS: Mechanic[] = ['sequence', 'sort', 'match', 'causal', 'timeline', 'debate'];

/** Throws with a readable message when the data cannot be played. */
export function validateSpec(raw: unknown): GameSpec {
  const s = raw as GameSpec;
  const fail = (why: string): never => { throw new Error(`Bad game file: ${why}`); };
  if (!s || typeof s !== 'object') fail('not an object');
  if (s.version !== 1) fail(`version ${String((s as { version?: unknown }).version)} (expected 1)`);
  if (!s.lecture?.id || !s.lecture.video) fail('lecture id or video missing');
  if (!Array.isArray(s.levels) || !Array.isArray(s.concepts) || !Array.isArray(s.probes) || !Array.isArray(s.companion)) {
    fail('levels, concepts, probes or companion missing');
  }
  const concepts = new Set(s.concepts.map(c => c.id));
  for (const lv of s.levels) {
    if (!MECHANICS.includes(lv.data?.mechanic)) fail(`level ${lv.id} has unknown mechanic`);
    if (!concepts.has(lv.concept_id)) fail(`level ${lv.id} points at unknown concept ${lv.concept_id}`);
    if (!lv.evidence?.length) fail(`level ${lv.id} has no evidence`);
  }
  for (const q of [...s.probes, ...(s.boss?.attacks ?? [])]) {
    if (q.options.filter(o => o.correct).length !== 1) fail(`${q.id} needs exactly one right answer`);
  }
  return s;
}

export async function loadSpec(lectureId: string): Promise<GameSpec> {
  const r = await fetch(`lectures/${encodeURIComponent(lectureId)}/spec.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`No game for lecture "${lectureId}" (HTTP ${r.status}). Build it with: python -m lq build <video>`);
  return validateSpec(await r.json());
}

export interface LectureEntry { id: string; title: string; levels: number; duration: number }

export async function loadIndex(): Promise<LectureEntry[]> {
  const r = await fetch('lectures/index.json', { cache: 'no-cache' });
  return r.ok ? r.json() : [];
}

export function videoUrl(spec: GameSpec): string {
  return `lectures/${encodeURIComponent(spec.lecture.id)}/${encodeURIComponent(spec.lecture.video)}`;
}
