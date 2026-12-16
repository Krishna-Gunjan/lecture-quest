// Content checks: every lecture the pipeline has built must be playable. Reads public/lectures/,
// so it lives apart from the unit tests (which touch no files).
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isFair, solution } from '../../src/logic';
import { validateSpec, type GameSpec } from '../../src/spec';

const LECTURES = join(__dirname, '../../public/lectures');
const built: [string, GameSpec][] = existsSync(LECTURES)
  ? readdirSync(LECTURES, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(LECTURES, d.name, 'spec.json')))
    .map(d => [d.name, JSON.parse(readFileSync(join(LECTURES, d.name, 'spec.json'), 'utf8')) as GameSpec])
  : [];

describe.skipIf(built.length === 0)('every built lecture', () => {
  for (const [id, raw] of built) {
    describe(id, () => {
      const spec = validateSpec(raw);
      it('loads', () => expect(spec.levels.length).toBeGreaterThan(0));
      for (const lv of spec.levels) {
        it(`${lv.id} (${lv.data.mechanic}) has one fair solution and evidence inside the video`, () => {
          expect(isFair(lv.data)).toBe(true);
          expect(solution(lv.data)).toBeTruthy();
          for (const e of lv.evidence) {
            expect(e.t0).toBeGreaterThanOrEqual(0);
            expect(e.t1).toBeLessThanOrEqual(spec.lecture.duration + 0.01);
            expect(e.t1).toBeGreaterThan(e.t0);
          }
        });
      }
      it('every probe and boss attack has exactly one right answer', () => {
        for (const q of [...spec.probes, ...(spec.boss?.attacks ?? [])]) expect(q.options.filter(o => o.correct)).toHaveLength(1);
      });
    });
  }
});
