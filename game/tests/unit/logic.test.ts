import { describe, expect, it } from 'vitest';
import {
  avoidableMiss, causalParts, checkOrder, checkPair, checkSort, checkWires, gameFor, GAMES, otherGame, partnerOf, rng, scramble,
  SCENE_OF, stars, statements,
} from '../../src/logic';
import { BKT, bktUpdate } from '../../src/progress';
import { validateSpec } from '../../src/spec';

describe('the rules', () => {
  it('order: only the card that belongs in a slot counts', () => {
    expect(checkOrder([0, 1, 2])).toEqual([true, true, true]);
    expect(checkOrder([1, 0, 2])).toEqual([false, false, true]);
    expect(checkOrder([-1, 1, 2])).toEqual([false, true, true]);
  });

  it('sort ignores case and spacing, nothing else', () => {
    expect(checkSort('Inputs', ' inputs ')).toBe(true);
    expect(checkSort('Inputs', 'Outputs')).toBe(false);
  });

  it('pairs match by index', () => {
    expect(checkPair(2, 2)).toBe(true);
    expect(checkPair(2, 1)).toBe(false);
  });

  it('causal: a wire needs the right cause, effect and direction', () => {
    const links = [
      { cause: 'More light', effect: 'Rate', direction: 'increases' as const },
      { cause: 'Heat above 40 C', effect: 'Rate', direction: 'decreases' as const },
    ];
    expect(causalParts(links)).toEqual({ causes: ['More light', 'Heat above 40 C'], effects: ['Rate'] });
    expect(checkWires(links, [{ cause: 'more light', effect: 'rate', direction: 'increases' }])).toEqual({ right: [true], missing: 1 });
    expect(checkWires(links, [{ cause: 'More light', effect: 'Rate', direction: 'decreases' }]).right).toEqual([false]);
    expect(checkWires(links, links).missing).toBe(0);
  });

  it('a scramble is never already solved', () => {
    const r = rng(1);
    for (let n = 2; n < 8; n++) {
      const xs = Array.from({ length: n }, (_, i) => i);
      for (let k = 0; k < 50; k++) expect(scramble(xs, r)).not.toEqual(xs);
    }
  });

  it('stars fall with mistakes', () => {
    expect([stars(0), stars(1), stars(2), stars(3), stars(9)]).toEqual([3, 2, 2, 1, 1]);
  });
});

describe('mastery (knowledge tracing)', () => {
  it('right answers raise it, wrong ones lower it, and it stays a probability', () => {
    let p: number = BKT.prior;
    const up = bktUpdate(p, true), down = bktUpdate(p, false);
    expect(up).toBeGreaterThan(p);
    expect(down).toBeLessThan(p);
    for (let i = 0; i < 30; i++) p = bktUpdate(p, i % 3 !== 0);
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(1);
  });
});

describe('the spec loader', () => {
  it('rejects a level with an unknown mechanic or a probe with two right answers', () => {
    const base = { version: 1, lecture: { id: 'x', title: 'X', duration: 10, video: 'v.mp4', attribution: '' },
      concepts: [{ id: 'c', name: 'C', type: 'sequence', summary: '', evidence: [] }], probes: [], companion: [], boss: null, report: {} };
    const ev = [{ t0: 0, t1: 5, quote: 'q', source: 'speech', score: 1 }];
    expect(() => validateSpec({ ...base, levels: [{ id: 'L1', concept_id: 'c', title: '', brief: '', evidence: ev, data: { mechanic: 'quiz' } }] })).toThrow(/mechanic/);
    expect(() => validateSpec({ ...base, levels: [], probes: [{ id: 'P1', concept_id: 'c', prompt: '', evidence: ev,
      options: [{ text: 'a', correct: true, why: '' }, { text: 'b', correct: true, why: '' }] }] })).toThrow(/exactly one/);
    expect(() => validateSpec({ ...base, version: 2, levels: [] })).toThrow(/version/);
  });
});


describe('which minigame plays a level', () => {
  it('alternates the two games of a kind along the map, newer game on odd-numbered stops', () => {
    // Arrange: stops 1-4 (indexes 0-3) of the same kind
    const picks = [0, 1, 2, 3].map(i => gameFor('sequence', i));
    // Assert
    expect(picks).toEqual(['train', 'bridge', 'train', 'bridge']);
  });

  it('a switched level plays its other game, and every game has a scene', () => {
    for (const [mechanic, pair] of Object.entries(GAMES) as [keyof typeof GAMES, readonly [string, string]][]) {
      expect(gameFor(mechanic, 0, true)).toBe(pair[0]);
      expect(otherGame(mechanic, pair[0] as never)).toBe(pair[1]);
      expect(otherGame(mechanic, pair[1] as never)).toBe(pair[0]);
      for (const g of pair) expect(SCENE_OF[g as keyof typeof SCENE_OF]).toBeTruthy();
    }
  });
});

describe('memory: when a miss is a mistake', () => {
  it('a miss counts only when the first card\'s partner was already seen', () => {
    // Arrange
    const seen = new Set(['R2', 'L0']);
    // Act + Assert
    expect(partnerOf('L2')).toBe('R2');
    expect(partnerOf('R10')).toBe('L10');
    expect(avoidableMiss(seen, 'L2')).toBe(true);    // its meaning R2 was on show before
    expect(avoidableMiss(seen, 'R1')).toBe(false);   // L1 never seen: a fair guess
    expect(avoidableMiss(seen, 'R0')).toBe(true);
  });
});

describe('chalk dash statements', () => {
  const ev = [{ t0: 1, t1: 2, quote: 'q', source: 'speech' as const, score: 1 }];
  const spec = (companion: { line: string; is_true: boolean }[], options: { text: string; correct: boolean }[]) => ({
    lecture: { id: 'x' },
    companion: companion.map(c => ({ ...c, explanation: 'e', concept_id: 'c', evidence: ev })),
    probes: [{ prompt: 'Which of these is true?', concept_id: 'c', evidence: ev, options: options.map(o => ({ ...o, why: 'w' })) }],
  });

  it('takes truth from the companion and from side-quest options, once per text', () => {
    // Arrange
    const s = spec([{ line: 'Plants need light.', is_true: true }],
      [{ text: 'plants need  light.', correct: true }, { text: 'Plants eat soil.', correct: false }]);
    // Act
    const out = statements(s);
    // Assert
    expect(out).toHaveLength(2);
    expect(out.find(x => x.text === 'Plants eat soil.')?.isTrue).toBe(false);
    expect(out.every(x => x.evidence.length === 1)).toBe(true);
  });

  it('ignores side quests that do not ask which statement is true', () => {
    const s = spec([], [{ text: 'A', correct: true }, { text: 'B', correct: false }]);
    s.probes[0].prompt = 'What comes first?';
    expect(statements(s)).toHaveLength(0);
  });

  it('keeps both true and false statements in a round when the pool has both', () => {
    // Arrange: forty true lines and one false line, a round of two. The fixed shuffle leaves the
    // false line out of the first two, so only the swap can bring it in (checked by disabling it).
    const lines = Array.from({ length: 40 }, (_, i) => ({ line: `True ${i}`, is_true: true }));
    const s = spec([...lines, { line: 'False one', is_true: false }], []);
    // Act
    const out = statements(s, 2);
    // Assert
    expect(out).toHaveLength(2);
    expect(out.some(x => !x.isTrue)).toBe(true);
  });
});
